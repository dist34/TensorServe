import asyncio
import gc

import torch
from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.auth.database import set_application_setting
from app.auth.dependencies import get_current_user
from app.engine.inference_engine import InferenceEngine
from app.engine.model_catalog import MODEL_BY_ID, MODEL_CATALOG
from app.engine.model_loader import MODEL_NAME, ModelLoader
from app.engine.request_manager import (
    InferenceWorkloadActiveError,
    ModelSwitchInProgressError,
)
from app.schemas.engine import EngineInfoResponse, ModelSwitchRequest

router = APIRouter(
    prefix="/engine",
    tags=["Engine"],
)


@router.get(
    "/info",
    response_model=EngineInfoResponse,
)
def get_engine_info(request: Request):
    engine = getattr(request.app.state, "engine", None)
    model_name = getattr(request.app.state, "model_name", None)

    if not model_name and engine:
        model_name = getattr(engine, "model_name", None)

    if not model_name:
        from app.engine.model_loader import MODEL_NAME
        model_name = MODEL_NAME

    device = getattr(engine, "device", "unknown") if engine else "unknown"

    return {
        "model_name": model_name,
        "device": str(device),
        "status": getattr(
            request.app.state,
            "model_status",
            "ready" if engine else "loading",
        ),
        "backend": "tensorserve",
    }


@router.get(
    "/model",
    response_model=EngineInfoResponse,
)
def get_model_info(request: Request):
    return get_engine_info(request)


@router.get("/models")
async def get_available_models(request: Request):
    return {
        "models": list(MODEL_CATALOG),
        "current_model": getattr(request.app.state, "model_name", None),
        "status": getattr(request.app.state, "model_status", "ready"),
        "progress": getattr(
            request.app.state,
            "model_progress",
            {
                "stage": "complete",
                "step": 4,
                "total_steps": 4,
                "message": "Model loaded and ready",
            },
        ),
    }


def _release_model_memory() -> None:
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()


def _load_engine(
    model_name: str,
    progress_callback=None,
) -> tuple[ModelLoader, InferenceEngine]:
    loader = ModelLoader(
        model_name=model_name,
        progress_callback=progress_callback,
    )
    model, tokenizer = loader.load()
    engine = InferenceEngine(
        model=model,
        tokenizer=tokenizer,
        device=loader.device,
        model_name=loader.model_name,
    )
    if progress_callback is not None:
        progress_callback(
            "complete",
            4,
            "Model loaded and ready",
        )
    return loader, engine


@router.post("/model")
async def switch_model(
    selection: ModelSwitchRequest,
    request: Request,
    _current_user=Depends(get_current_user),
):
    model = MODEL_BY_ID.get(selection.model_name)
    if model is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Choose a model from the available model list",
        )

    app = request.app
    request_manager = app.state.request_manager
    previous_model = getattr(app.state, "model_name", MODEL_NAME)
    if (
        selection.model_name == previous_model
        and getattr(app.state, "model_status", "ready") == "ready"
        and getattr(app.state, "engine", None) is not None
    ):
        return {
            "model_name": previous_model,
            "status": "ready",
            "message": "This model is already active",
        }

    try:
        request_manager.begin_model_switch()
    except InferenceWorkloadActiveError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    except ModelSwitchInProgressError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error

    app.state.model_status = "loading"
    app.state.engine = None
    app.state.loader = None
    app.state.model_progress = {
        "stage": "preparing",
        "step": 0,
        "total_steps": 4,
        "message": "Preparing to load the selected model",
    }

    def report_progress(stage: str, step: int, message: str) -> None:
        app.state.model_progress = {
            "stage": stage,
            "step": step,
            "total_steps": 4,
            "message": message,
        }

    loader = None
    engine = None
    try:
        await asyncio.to_thread(_release_model_memory)
        loader, engine = await asyncio.to_thread(
            _load_engine,
            selection.model_name,
            report_progress,
        )
        await asyncio.to_thread(
            set_application_setting,
            "model_name",
            selection.model_name,
        )
    except Exception as switch_error:
        loader = None
        engine = None
        try:
            await asyncio.to_thread(_release_model_memory)
            restored_loader, restored_engine = await asyncio.to_thread(
                _load_engine,
                previous_model,
                report_progress,
            )
        except Exception as restore_error:
            app.state.model_status = "error"
            app.state.model_progress = {
                "stage": "error",
                "step": 0,
                "total_steps": 4,
                "message": "Model loading failed and the previous model could not be restored",
            }
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=(
                    f"Could not switch models ({switch_error}); "
                    f"restoring {previous_model} also failed ({restore_error})."
                ),
            ) from switch_error

        app.state.loader = restored_loader
        app.state.engine = restored_engine
        app.state.model_name = previous_model
        app.state.model_status = "ready"
        app.state.model_progress = {
            "stage": "complete",
            "step": 4,
            "total_steps": 4,
            "message": "Previous model restored and ready",
        }
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                f"Could not switch to {selection.model_name}; "
                f"the previous model {previous_model} was restored. "
                f"Details: {switch_error}"
            ),
        ) from switch_error

    else:
        app.state.loader = loader
        app.state.engine = engine
        app.state.model_name = selection.model_name
        app.state.model_status = "ready"
        app.state.model_progress = {
            "stage": "complete",
            "step": 4,
            "total_steps": 4,
            "message": "Model loaded and ready",
        }
        return {
            "model_name": selection.model_name,
            "status": "ready",
            "message": f"Loaded {model['label']}",
        }
    finally:
        request_manager.end_model_switch()
