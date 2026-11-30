import asyncio
import os
import secrets
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException
from starlette.requests import Request

os.environ.setdefault("SECRET_KEY", secrets.token_hex(32))

from app.api import engine as engine_api
from app.engine.model_catalog import MODEL_CATALOG
from app.engine.request_manager import RequestManager
from app.schemas.engine import ModelSwitchRequest


class ModelSwitchTests(unittest.TestCase):
    def setUp(self):
        self.previous_model = MODEL_CATALOG[0]["id"]
        self.target_model = MODEL_CATALOG[1]["id"]
        self.previous_loader = object()
        self.previous_engine = object()
        self.request_manager = RequestManager()
        self.app = SimpleNamespace(
            state=SimpleNamespace(
                request_manager=self.request_manager,
                loader=self.previous_loader,
                engine=self.previous_engine,
                model_name=self.previous_model,
                model_status="ready",
            )
        )
        self.request = Request(
            {
                "type": "http",
                "method": "POST",
                "path": "/engine/model",
                "headers": [],
                "query_string": b"",
                "app": self.app,
            }
        )

    def run_switch(self, model_name=None):
        selection = ModelSwitchRequest(
            model_name=model_name or self.target_model,
        )
        return asyncio.run(
            engine_api.switch_model(selection, self.request),
        )

    def test_switch_loads_and_persists_selected_model(self):
        new_loader = object()
        new_engine = object()
        with (
            patch.object(engine_api, "_release_model_memory"),
            patch.object(
                engine_api,
                "_load_engine",
                return_value=(new_loader, new_engine),
            ),
            patch.object(engine_api, "set_application_setting") as persist,
        ):
            result = self.run_switch()

        self.assertEqual(result["model_name"], self.target_model)
        self.assertIs(self.app.state.loader, new_loader)
        self.assertIs(self.app.state.engine, new_engine)
        self.assertEqual(self.app.state.model_status, "ready")
        persist.assert_called_once_with("model_name", self.target_model)
        self.assertFalse(self.request_manager.model_switching)

    def test_catalog_keeps_only_default_and_three_smaller_options(self):
        self.assertEqual(len(MODEL_CATALOG), 4)
        self.assertEqual(
            [model["id"] for model in MODEL_CATALOG],
            [
                "Qwen/Qwen1.5-0.5B",
                "Qwen/Qwen2.5-0.5B-Instruct",
                "HuggingFaceTB/SmolLM2-360M-Instruct",
                "HuggingFaceTB/SmolLM2-135M-Instruct",
            ],
        )

    def test_engine_load_reports_completed_progress(self):
        model = object()
        tokenizer = object()
        loader = SimpleNamespace(
            model_name=self.target_model,
            device="cpu",
            load=lambda: (model, tokenizer),
        )
        progress = []

        with patch.object(engine_api, "ModelLoader", return_value=loader):
            _, engine = engine_api._load_engine(
                self.target_model,
                lambda *update: progress.append(update),
            )

        self.assertEqual(engine.model_name, self.target_model)
        self.assertEqual(progress, [("complete", 4, "Model loaded and ready")])

    def test_load_failure_restores_previous_model(self):
        with (
            patch.object(engine_api, "_release_model_memory"),
            patch.object(
                engine_api,
                "_load_engine",
                side_effect=[
                    RuntimeError("model load failed"),
                    (self.previous_loader, self.previous_engine),
                ],
            ),
            patch.object(engine_api, "set_application_setting") as persist,
        ):
            with self.assertRaises(HTTPException) as raised:
                self.run_switch()

        self.assertEqual(raised.exception.status_code, 500)
        self.assertIs(self.app.state.loader, self.previous_loader)
        self.assertIs(self.app.state.engine, self.previous_engine)
        self.assertEqual(self.app.state.model_name, self.previous_model)
        self.assertEqual(self.app.state.model_status, "ready")
        persist.assert_not_called()
        self.assertFalse(self.request_manager.model_switching)

    def test_persistence_failure_restores_previous_model(self):
        new_loader = object()
        new_engine = object()
        with (
            patch.object(engine_api, "_release_model_memory"),
            patch.object(
                engine_api,
                "_load_engine",
                side_effect=[
                    (new_loader, new_engine),
                    (self.previous_loader, self.previous_engine),
                ],
            ),
            patch.object(
                engine_api,
                "set_application_setting",
                side_effect=RuntimeError("database unavailable"),
            ),
        ):
            with self.assertRaises(HTTPException) as raised:
                self.run_switch()

        self.assertEqual(raised.exception.status_code, 500)
        self.assertIs(self.app.state.loader, self.previous_loader)
        self.assertIs(self.app.state.engine, self.previous_engine)
        self.assertEqual(self.app.state.model_name, self.previous_model)
        self.assertEqual(self.app.state.model_status, "ready")
        self.assertFalse(self.request_manager.model_switching)

    def test_switch_is_rejected_while_benchmark_is_active(self):
        self.request_manager.begin_benchmark()
        with patch.object(engine_api, "_load_engine") as load_engine:
            with self.assertRaises(HTTPException) as raised:
                self.run_switch()

        self.assertEqual(raised.exception.status_code, 409)
        load_engine.assert_not_called()
        self.assertEqual(self.app.state.engine, self.previous_engine)
        self.assertFalse(self.request_manager.model_switching)

    def test_switch_is_rejected_during_generation(self):
        async def attempt_switch():
            await self.request_manager.acquire()
            try:
                with patch.object(engine_api, "_load_engine") as load_engine:
                    with self.assertRaises(HTTPException) as raised:
                        await engine_api.switch_model(
                            ModelSwitchRequest(model_name=self.target_model),
                            self.request,
                        )

                self.assertEqual(raised.exception.status_code, 409)
                load_engine.assert_not_called()
            finally:
                self.request_manager.release()

        asyncio.run(attempt_switch())


if __name__ == "__main__":
    unittest.main()
