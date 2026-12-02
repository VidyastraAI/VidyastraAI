import os
from ai.llm_service import LLMService


class NotesGenerator:

    def __init__(self):
        # Use the singleton LLMService instance instead of loading a local model
        self.llm = LLMService()

    def load_knowledge(self, file_path):
        with open(file_path, "r", encoding="utf-8") as f:
            return f.read()

    def generate(self, prompt):
        # Run generation through Gemini via LLMService (capped local tokens for fast CPU fallback)
        return self.llm.generate(prompt, max_tokens=2048, local_tokens=550)

    def generate_detailed_notes(self, content):
        prompt = f"""
        You are an expert professor.
        Create detailed, comprehensive, and well-structured academic study notes from the following lecture content.
        
        Use clean Markdown headings, bullet points, and numbered lists where appropriate.
        Include definitions for technical terms, clear explanations of core concepts, and any examples discussed.
        
        Lecture Content:
        {content}
        """
        return self.generate(prompt)

    def generate_revision_notes(self, content):
        prompt = f"""
        You are an expert tutor.
        Create concise, high-yield revision notes (cheat sheet style) from the following lecture content.
        Focus on key formulas, main bullet points, exam facts, and crucial summaries.
        
        Lecture Content:
        {content}
        """
        return self.generate(prompt)

    def generate_key_concepts(self, content):
        prompt = f"""
        You are an educational assistant.
        Extract the most important concepts and definitions from this lecture content.
        For each concept, format it as follows:
        
        ### Concept: [Concept Name]
        - **Explanation**: [Brief clear explanation]
        - **Why it matters**: [Educational significance]
        
        Lecture Content:
        {content}
        """
        return self.generate(prompt)

    def generate_important_questions(self, content):
        prompt = f"""
        You are an exam examiner.
        Generate 15 high-quality exam-oriented study questions (mixture of conceptual, application, and numerical if applicable) based on this lecture content.
        
        Lecture Content:
        {content}
        """
        return self.generate(prompt)

    def save_output(self, text, output_file):
        os.makedirs(os.path.dirname(output_file), exist_ok=True)
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(text)


def run_notes_pipeline():
    generator = NotesGenerator()
    knowledge = generator.load_knowledge("outputs/fusion/knowledge.txt")
    
    os.makedirs("outputs/notes", exist_ok=True)
    
    detailed = generator.generate_detailed_notes(knowledge)
    revision = generator.generate_revision_notes(knowledge)
    concepts = generator.generate_key_concepts(knowledge)
    questions = generator.generate_important_questions(knowledge)
    
    generator.save_output(detailed, "outputs/notes/detailed_notes.txt")
    generator.save_output(revision, "outputs/notes/revision_notes.txt")
    generator.save_output(concepts, "outputs/notes/key_concepts.txt")
    generator.save_output(questions, "outputs/notes/important_questions.txt")
    print("Notes Generation Complete")


if __name__ == "__main__":
    run_notes_pipeline()