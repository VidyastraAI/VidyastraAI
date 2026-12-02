import os
import json
from ai.llm_service import LLMService


class FlashcardGenerator:

    def __init__(self):
        self.llm = LLMService()

    def load_knowledge(self, file_path):
        with open(file_path, "r", encoding="utf-8") as f:
            return f.read()

    def generate_flashcards(self, content):
        """
        Uses Gemini JSON mode to guarantee a parseable list of flashcards.
        """
        prompt = f"""
        Generate exactly 15 educational flashcards based on the lecture content.
        Each flashcard should be an object containing "front" (the question, formula, or term), "back" (the concise explanation or definition), and "type" (choose one of: "concept", "definition", "formula", "application").
        
        Return the result as a JSON array of objects.
        
        Lecture Content:
        {content}
        """
        # Call generate_json to enforce JSON response from the API
        return self.llm.generate_json(prompt)

    def parse_flashcards(self, llm_response):
        try:
            # Strip markdown formatting block if Gemini wraps it in ```json
            cleaned_response = llm_response.strip()
            if cleaned_response.startswith("```"):
                # strip opening ```json
                if cleaned_response.startswith("```json"):
                    cleaned_response = cleaned_response[7:]
                else:
                    cleaned_response = cleaned_response[3:]
                # strip closing ```
                if cleaned_response.endswith("```"):
                    cleaned_response = cleaned_response[:-3]
                cleaned_response = cleaned_response.strip()

            cards = json.loads(cleaned_response)
            return cards
        except Exception as e:
            print(f"Error parsing flashcards JSON: {e}")
            print("Raw response was:", llm_response)
            return []

    def save_json(self, flashcards, path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(flashcards, f, indent=4, ensure_ascii=False)

    def save_text(self, flashcards, path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            for i, card in enumerate(flashcards, start=1):
                f.write(f"Flashcard {i}\n")
                f.write(f"Front: {card.get('front', '')}\n")
                f.write(f"Back: {card.get('back', '')}\n")
                f.write(f"Type: {card.get('type', 'concept')}\n")
                f.write("-" * 50 + "\n")


def run_flashcard_pipeline():
    generator = FlashcardGenerator()
    knowledge = generator.load_knowledge("outputs/fusion/knowledge.txt")
    
    response = generator.generate_flashcards(knowledge)
    flashcards = generator.parse_flashcards(response)
    
    os.makedirs("outputs/flashcards", exist_ok=True)
    generator.save_json(flashcards, "outputs/flashcards/cards.json")
    generator.save_text(flashcards, "outputs/flashcards/cards.txt")
    print(f"Generated {len(flashcards)} flashcards")


if __name__ == "__main__":
    run_flashcard_pipeline()