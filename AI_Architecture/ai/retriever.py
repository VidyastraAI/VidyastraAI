from ai.vector_store import LectureVectorStore


class LectureRetriever:

    def __init__(self, collection_name="lecture_knowledge"):
        self.vector_store = LectureVectorStore(
            collection_name=collection_name
        )

    def retrieve(
        self,
        query,
        top_k=5
    ):
        result = self.vector_store.search(
            query=query,
            top_k=top_k
        )

        documents = result.get("documents", [[]])[0]
        distances = result.get("distances", [[]])[0]
        ids = result.get("ids", [[]])[0]

        chunks = []
        for i in range(len(documents)):
            chunks.append(
                {
                    "id": ids[i],
                    "text": documents[i],
                    "distance": distances[i]
                }
            )

        return chunks

    def retrieve_context(
        self,
        query,
        top_k=5
    ):
        chunks = self.retrieve(query, top_k)
        context = []
        for chunk in chunks:
            context.append(chunk["text"])
        return "\n\n".join(context)


if __name__ == "__main__":
    retriever = LectureRetriever("test_lecture")
    results = retriever.retrieve("database", top_k=2)
    print("Retrieved chunks:", results)