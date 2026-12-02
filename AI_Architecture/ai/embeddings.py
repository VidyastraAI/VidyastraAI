import threading
from sentence_transformers import SentenceTransformer


class EmbeddingService:
    _model = None
    _lock = threading.Lock()

    def __init__(self, device="cpu"):
        with EmbeddingService._lock:
            if EmbeddingService._model is None:
                # Force loading on CPU to save VRAM for the local environment
                EmbeddingService._model = SentenceTransformer(
                    "BAAI/bge-small-en-v1.5",
                    device=device
                )
            self.model = EmbeddingService._model

    def embed_text(self, text):
        return self.model.encode(text)

    def embed_batch(self, texts):
        return self.model.encode(texts)
