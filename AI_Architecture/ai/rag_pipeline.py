from ai.retriever import LectureRetriever
from ai.reranker import LectureReranker
from ai.prompt_builder import PromptBuilder
from ai.llm_service import LLMService


class VidyastraRAG:

    def __init__(self, collection_name="lecture_knowledge"):
        self.retriever = LectureRetriever(
            collection_name=collection_name
        )

        self.reranker = LectureReranker()

        self.llm = LLMService()

    def retrieve_context(
        self,
        question,
        retrieval_k=20,
        final_k=5
    ):
        retrieved_chunks = self.retriever.retrieve(
            query=question,
            top_k=retrieval_k
        )

        ranked_chunks = self.reranker.rerank(
            query=question,
            retrieved_chunks=retrieved_chunks,
            top_k=final_k
        )

        context = self.reranker.build_context(ranked_chunks)

        return {
            "context": context,
            "chunks": ranked_chunks
        }

    def ask(
        self,
        question
    ):
        retrieval_result = self.retrieve_context(question)
        context = retrieval_result["context"]

        prompt = PromptBuilder.build_tutor_prompt(
            question,
            context
        )

        answer = self.llm.generate(
            prompt,
            max_tokens=1000,
            local_tokens=185
        )

        return {
            "question": question,
            "answer": answer,
            "context": context,
            "sources": retrieval_result["chunks"]
        }

    def ask_with_sources(
        self,
        question
    ):
        result = self.ask(question)
        answer = result["answer"]
        answer += "\n\n---\nSources Used:\n"
        for idx, source in enumerate(
            result["sources"],
            start=1
        ):
            answer += f"\n[{idx}] {source['id']}"
        return answer

    def get_sources(
        self,
        question
    ):
        retrieval_result = self.retrieve_context(question)
        return retrieval_result["chunks"]


if __name__ == "__main__":
    # Test RAG on a test collection
    rag = VidyastraRAG("test_lecture")
    res = rag.ask("Explain database normalisation.")
    print("Answer:", res["answer"])
