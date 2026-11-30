import asyncio
import uuid


class QueueFullError(Exception):
    """Raised when the inference queue is full."""
    pass


class ModelSwitchInProgressError(Exception):
    """Raised when inference is requested during a model reload."""


class InferenceWorkloadActiveError(Exception):
    """Raised when a model switch is requested during active work."""


class RequestManager:

    def __init__(
        self,
        max_queue_size: int = 10,
        acquire_timeout: float = 300.0,
    ):
        self.lock = asyncio.Lock()

        self.max_queue_size = max_queue_size
        self.acquire_timeout = acquire_timeout

        self.active_requests = 0
        self.queue_size = 0
        self.active_benchmarks = 0
        self.model_switching = False

    async def acquire(self) -> str:
        if self.model_switching:
            raise ModelSwitchInProgressError(
                "The model is being changed; try again shortly"
            )

        # Reject new requests if the waiting queue is full.
        if self.queue_size >= self.max_queue_size:
            raise QueueFullError(
                "Inference queue is full"
            )

        request_id = str(uuid.uuid4())

        self.queue_size += 1

        try:

            await asyncio.wait_for(
                self.lock.acquire(),
                timeout=self.acquire_timeout,
            )

        except asyncio.TimeoutError:

            raise TimeoutError(
                "Request waited too long for inference"
            )

        finally:

            self.queue_size -= 1

        self.active_requests += 1

        return request_id

    def begin_benchmark(self) -> None:
        if self.model_switching:
            raise ModelSwitchInProgressError(
                "The model is being changed; try again shortly"
            )
        self.active_benchmarks += 1

    def end_benchmark(self) -> None:
        if self.active_benchmarks > 0:
            self.active_benchmarks -= 1

    def begin_model_switch(self) -> None:
        if self.model_switching:
            raise ModelSwitchInProgressError(
                "Another model change is already in progress"
            )
        if (
            self.active_requests > 0
            or self.queue_size > 0
            or self.active_benchmarks > 0
            or self.lock.locked()
        ):
            raise InferenceWorkloadActiveError(
                "Stop active generation and benchmarks before changing models"
            )
        self.model_switching = True

    def end_model_switch(self) -> None:
        self.model_switching = False

    def release(self):

        if self.active_requests > 0:
            self.active_requests -= 1

        if self.lock.locked():
            self.lock.release()

    def get_status(self):

        return {
            "active_requests": self.active_requests,
            "queue_size": self.queue_size,
            "max_queue_size": self.max_queue_size,
            "model_switching": self.model_switching,
            "active_benchmarks": self.active_benchmarks,
        }