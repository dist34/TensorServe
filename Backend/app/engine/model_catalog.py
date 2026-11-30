MODEL_CATALOG = (
    {
        "id": "Qwen/Qwen1.5-0.5B",
        "label": "Qwen1.5 0.5B",
        "parameters": "0.5B",
        "description": "Current default model.",
        "url": "https://huggingface.co/Qwen/Qwen1.5-0.5B",
    },
    {
        "id": "Qwen/Qwen2.5-0.5B-Instruct",
        "label": "Qwen2.5 0.5B Instruct",
        "parameters": "0.49B",
        "description": "Compact multilingual instruction model.",
        "url": "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct",
    },
    {
        "id": "HuggingFaceTB/SmolLM2-360M-Instruct",
        "label": "SmolLM2 360M Instruct",
        "parameters": "360M",
        "description": "Small instruction model suited to lightweight experiments.",
        "url": "https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct",
    },
    {
        "id": "HuggingFaceTB/SmolLM2-135M-Instruct",
        "label": "SmolLM2 135M Instruct",
        "parameters": "135M",
        "description": "Very small instruction model for quick experiments.",
        "url": "https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct",
    },
)

MODEL_BY_ID = {model["id"]: model for model in MODEL_CATALOG}
