import os
from collections.abc import Callable

import torch

from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
)


MODEL_NAME = os.getenv("MODEL_NAME", "Qwen/Qwen1.5-0.5B")


class ModelLoader:

    def __init__(
        self,
        model_name: str = MODEL_NAME,
        progress_callback: Callable[[str, int, str], None] | None = None,
    ):
        self.model_name = model_name
        self.model = None
        self.tokenizer = None
        self.device = self._get_device()
        self.progress_callback = progress_callback

    def _report_progress(self, stage: str, step: int, message: str) -> None:
        if self.progress_callback is not None:
            self.progress_callback(stage, step, message)

    def _get_device(self) -> str:
        if torch.cuda.is_available():
            return "cuda"

        return "cpu"

    def load(self):
        print(f"Loading model: {self.model_name}")
        print(f"Using device: {self.device}")

        self._report_progress(
            "tokenizer",
            1,
            "Downloading or loading tokenizer files",
        )
        print("Loading tokenizer...")

        self.tokenizer = AutoTokenizer.from_pretrained(
            self.model_name
        )

        self._report_progress(
            "weights",
            2,
            "Downloading or loading model weights",
        )
        print("Loading model...")

        self.model = AutoModelForCausalLM.from_pretrained(
            self.model_name,
            dtype=torch.float16,
        )

        self._report_progress(
            "device",
            3,
            f"Preparing model on {self.device.upper()}",
        )
        self.model = self.model.to(self.device)

        self.model.eval()

        print("Model loaded successfully.")

        if self.device == "cuda":
            print(
                "GPU:",
                torch.cuda.get_device_name(0)
            )

        return self.model, self.tokenizer