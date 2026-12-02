"""
main.py

Vidyastra AI Entry Point

Features:
1. Process Lecture Video (with CPU transcribing + Gemini slide analysis)
2. Ask Questions (RAG using Gemini)
3. Interactive Tutor Chat
"""

import os
from pathlib import Path
from ai.processing_pipeline import VidyastraPipeline
from ai.rag_pipeline import VidyastraRAG


class VidyastraAI:

    def __init__(self, collection_name="lecture_knowledge"):
        self.pipeline = VidyastraPipeline()
        self.rag = VidyastraRAG(collection_name=collection_name)
        self.collection_name = collection_name

    def set_collection(self, collection_name):
        self.collection_name = collection_name
        self.rag = VidyastraRAG(collection_name=collection_name)

    def process_lecture(self, video_path):
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video not found: {video_path}")

        print("\nStarting Lecture Processing...")
        self.pipeline.run(video_path)
        
        # Calculate collection name automatically from the processed video path
        video_name = Path(video_path).stem
        collection_name = "".join(c if c.isalnum() else "_" for c in video_name).lower()
        self.set_collection(collection_name)
        
        print(f"\nLecture Processing Complete. Collection set to: {collection_name}")

    def ask(self, question):
        result = self.rag.ask(question)
        return result["answer"]

    def chat_mode(self):
        print(f"\n=====================================")
        print(f"Vidyastra AI Tutor (Collection: {self.collection_name})")
        print(f"=====================================")
        print("Type 'exit' to return to menu.\n")

        while True:
            question = input("You: ")
            if question.strip().lower() == "exit":
                break

            try:
                response = self.ask(question)
                print(f"\nAI: {response}\n")
            except Exception as e:
                print(f"\nError: {e}\n")


def show_menu():
    print("\n" + "=" * 50)
    print("                VIDYASTRA AI")
    print("=" * 50)
    print("1. Process Lecture Video")
    print("2. Set Active Lecture Collection")
    print("3. Ask a Question")
    print("4. Start Interactive Tutor Chat")
    print("5. Exit")
    print("=" * 50)


def main():
    # Make sure env is loaded
    from dotenv import load_dotenv
    load_dotenv()
    
    app = VidyastraAI()

    while True:
        show_menu()
        print(f"Active Collection: {app.collection_name}")
        choice = input("\nEnter Choice: ").strip()

        if choice == "1":
            video_path = input("\nEnter Video Path (e.g., sample_lecture.mp4): ").strip()
            try:
                app.process_lecture(video_path)
            except Exception as e:
                print(f"\nError: {e}")

        elif choice == "2":
            col_name = input("\nEnter Collection Name (all lowercase, no spaces): ").strip()
            if col_name:
                app.set_collection(col_name)
                print(f"\nActive collection set to: {col_name}")

        elif choice == "3":
            question = input("\nQuestion: ").strip()
            if question:
                try:
                    answer = app.ask(question)
                    print("\nAnswer:\n")
                    print(answer)
                except Exception as e:
                    print(f"\nError: {e}")

        elif choice == "4":
            app.chat_mode()

        elif choice == "5":
            print("\nGoodbye!")
            break
        else:
            print("\nInvalid Option")


if __name__ == "__main__":
    main()
