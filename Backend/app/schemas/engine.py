from pydantic import BaseModel, Field
from typing import Optional


class EngineInfoResponse(BaseModel):
    model_name: str
    device: str
    status: str = "ready"
    backend: Optional[str] = "tensorserve"


class ModelSwitchRequest(BaseModel):
    model_name: str = Field(min_length=1, max_length=200)
