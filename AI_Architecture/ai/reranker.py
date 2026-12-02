import threading
from sentence_transformers import CrossEncoder


class LectureReranker:
    _model = None
    _lock = threading.Lock()

    def __init__(
        self,
        model_name="cross-encoder/ms-marco-MiniLM-L-6-v2",
        device="cpu"
    ):
        with LectureReranker._lock:
            if LectureReranker._model is None:
                # Force cross-encoder to load on CPU to keep local VRAM clear
                LectureReranker._model = CrossEncoder(
                    model_name,
                    device=device
                )
            self.model = LectureReranker._model

    def rerank(
        self,
        query,
        retrieved_chunks,
        top_k=5
    ):
        if not retrieved_chunks:
            return []

        pairs = [(query, chunk["text"]) for chunk in retrieved_chunks]
        scores = self.model.predict(pairs)

        ranked_results = [
            {**chunk, "rerank_score": float(score)}
            for chunk, score in zip(retrieved_chunks, scores)
        ]
        ranked_results.sort(key=lambda x: x["rerank_score"], reverse=True)
        return ranked_results[:top_k]

    def build_context(self, ranked_chunks):
        return "\n\n".join(chunk["text"] for chunk in ranked_chunks)
