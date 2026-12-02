import threading
from pathlib import Path
import chromadb
from ai.embeddings import EmbeddingService

_VECTOR_DB_DIR = str(Path(__file__).resolve().parents[1] / "vectordb")


class LectureVectorStore:
    _client = None
    _lock = threading.Lock()

    def __init__(self, collection_name="lecture_knowledge"):
        with LectureVectorStore._lock:
            if LectureVectorStore._client is None:
                LectureVectorStore._client = chromadb.PersistentClient(
                    path=_VECTOR_DB_DIR
                )
            self.client = LectureVectorStore._client
            self.collection_name = collection_name
            self.collection = self.client.get_or_create_collection(
                self.collection_name
            )
        # Load embedding model explicitly on CPU to preserve VRAM
        self.embedding_service = EmbeddingService(device="cpu")

    def clear(self):
        """
        Deletes the current collection and recreates it to ensure fresh indexing.
        """
        try:
            with LectureVectorStore._lock:
                self.client.delete_collection(self.collection_name)
                self.collection = self.client.get_or_create_collection(
                    self.collection_name
                )
            print(f"Collection '{self.collection_name}' has been cleared.")
        except Exception as e:
            print(f"Error clearing collection: {e}")

    def add_chunks(self, chunks):
        """
        Generates embeddings and adds chunks to ChromaDB.
        """
        if not chunks:
            return

        embeddings = self.embedding_service.embed_batch(chunks)
        ids = [f"chunk_{i}" for i in range(len(chunks))]

        self.collection.add(
            documents=chunks,
            embeddings=embeddings.tolist(),
            ids=ids
        )
        print(f"Successfully indexed {len(chunks)} chunks into '{self.collection_name}'.")

    def search(self, query, top_k=5):
        """
        Searches the collection for the query.
        """
        count = self.collection.count()
        if count == 0:
            return {"documents": [[]], "distances": [[]], "ids": [[]]}

        query_embedding = self.embedding_service.embed_text(query)
        n_results = min(top_k, count)

        return self.collection.query(
            query_embeddings=[query_embedding.tolist()],
            n_results=n_results
        )
