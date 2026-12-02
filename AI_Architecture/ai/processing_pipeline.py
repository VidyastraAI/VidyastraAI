from pathlib import Path

# VIDEO PROCESSOR IMPORTS
from video_processor.extract_audio import extract_audio
from video_processor.extract_frames import extract_frames

# AI MODULES IMPORTS
from ai.vision import VisionAnalyzer
from ai.fusion_engine import KnowledgeFusionEngine, NoVideoText
from ai.notes_generator import NotesGenerator
from ai.quiz_generator import QuizGenerator
from ai.assignment_generator import AssignmentGenerator
from ai.flashcard_generator import FlashcardGenerator
from ai.chunker import LectureChunker


class VidyastraPipeline:

    def __init__(self, output_root="outputs"):
        self.output_root = Path(output_root)
        self.output_root.mkdir(parents=True, exist_ok=True)

    def output_file(self, relative_path):
        output_file = self.output_root / relative_path
        output_file.parent.mkdir(parents=True, exist_ok=True)
        return str(output_file)

    def process_video(self, video_path):
        print("\n[1/9] Extracting Audio...")
        audio_path = extract_audio(video_path, self.output_root / "audio")
        print(f"Audio saved: {audio_path}")

        print("\n[2/9] Extracting Frames...")
        frames = extract_frames(video_path, self.output_root / "frames")
        print(f"{len(frames)} frames extracted")

        return audio_path, frames

    def transcribe_audio(self, audio_path):
        print("\n[3/9] Running Transcription...")
        from ai.transcription import process_audio
        result = process_audio(audio_path, self.output_root)
        print("Transcription Complete")
        return result

    def analyze_frames(self, frame_folder):
        print("\n[4/9] Running Vision Analysis...")
        analyzer = VisionAnalyzer()
        results = analyzer.process_frames(frame_folder)

        output_file = self.output_file("vision/vision_results.json")
        analyzer.save_results(results, output_file)
        print("Vision Analysis Complete")
        return output_file

    def build_knowledge(self, transcript_json, vision_json):
        print("\n[5/9] Building Knowledge Base...")
        engine = KnowledgeFusionEngine()
        transcript = engine.load_transcript(transcript_json) if transcript_json else {"segments": []}
        vision = engine.load_vision_results(vision_json)

        knowledge = engine.build_unified_document(transcript, vision)

        engine.save_knowledge(knowledge, self.output_file("fusion/knowledge.json"))
        knowledge_file = self.output_file("fusion/knowledge.txt")
        engine.save_text_version(knowledge, knowledge_file)
        print("Knowledge Fusion Complete")
        return knowledge_file

    def extract_video_knowledge(self, video_path, progress=None):
        if progress is None:
            def progress(_percent, _message):
                pass
        progress(15, "Extracting audio and keyframes.")
        audio_path, frames = self.process_video(video_path)
        transcript_json = None
        if audio_path is not None:
            progress(35, "Transcribing the lecture.")
            transcript_json = self.transcribe_audio(audio_path)["json"]

        progress(55, "Analyzing slides." if audio_path is not None else "No audio track. Analyzing slides.")
        if frames:
            vision_json = self.analyze_frames(Path(frames[0]).parent)
        else:
            vision_json = self.output_file("vision/vision_results.json")
            Path(vision_json).write_text("[]", encoding="utf-8")

        knowledge_file = self.build_knowledge(transcript_json, vision_json)
        if not Path(knowledge_file).read_text(encoding="utf-8").strip():
            raise NoVideoText("No speech or readable slide text was found. Upload a video with clear narration or readable slides, or upload the slides as a document.")
        return knowledge_file

    def generate_notes(self, knowledge_file):
        print("\n[6/9] Generating Notes...")
        generator = NotesGenerator()
        content = generator.load_knowledge(knowledge_file)
        if not content.strip():
            raise ValueError("No spoken transcript or visual slide text could be extracted from the video.")

        try:
            notes = generator.generate_detailed_notes(content)
        except Exception as err:
            print(f"LLM notes generation fell back to structured summary: {err}")
            notes = (
                "# Lecture Study Notes (Extracted Transcript & Slide OCR)\n\n"
                "Automatic LLM synthesis was temporarily unavailable, so the extracted "
                "lecture transcript and slide OCR content are presented below:\n\n"
                f"{content}"
            )
        generator.save_output(notes, self.output_file("notes/detailed_notes.txt"))
        print("Notes Generated")

    def generate_quizzes(self, knowledge_file):
        print("\n[7/9] Generating Quiz...")
        generator = QuizGenerator()
        content = generator.load_knowledge(knowledge_file)

        quiz = generator.generate_mcq_quiz(content)
        generator.save(quiz, self.output_file("quizzes/mcq.txt"))
        print("Quiz Generated")

    def generate_assignments(self, knowledge_file):
        print("\n[8/9] Generating Assignments...")
        generator = AssignmentGenerator()
        content = generator.load_knowledge(knowledge_file)

        assignment = generator.generate_medium_assignment(content)
        generator.save(assignment, self.output_file("assignments/assignment.txt"))
        print("Assignment Generated")

    def generate_flashcards(self, knowledge_file):
        print("\n[9/9] Generating Flashcards...")
        generator = FlashcardGenerator()
        content = generator.load_knowledge(knowledge_file)

        response = generator.generate_flashcards(content)
        cards = generator.parse_flashcards(response)

        generator.save_json(cards, self.output_file("flashcards/cards.json"))
        print(f"{len(cards)} flashcards generated")

    def create_vector_db(self, knowledge_file, collection_name):
        print(f"\n[FINAL] Creating Vector DB in Collection '{collection_name}'...")
        
        # Load and chunk text using Smart Paragraph Chunker
        chunker = LectureChunker(chunk_size=1000, overlap=200)
        with open(knowledge_file, "r", encoding="utf-8") as f:
            content = f.read()
            
        chunks = chunker.chunk_by_paragraphs(content)
        
        # Re-build chunks as simple list of text
        chunk_texts = [c for c in chunks if c.strip()]
        if not chunk_texts:
            raise ValueError("No searchable lecture content was extracted.")
        
        # Initialize Vector Store for this specific lecture collection
        from ai.vector_store import LectureVectorStore
        store = LectureVectorStore(collection_name=collection_name)
        # Clear existing to avoid duplicate IDs/stale data
        store.clear()
        # Add chunks
        store.add_chunks(chunk_texts)
        print("Vector Database Ready")

    def run(self, video_path):
        video_name = Path(video_path).stem
        # Use lecture video filename (sluggified) as collection name
        collection_name = "".join(c if c.isalnum() else "_" for c in video_name).lower()
        
        knowledge_file = self.extract_video_knowledge(video_path)

        self.generate_notes(knowledge_file)
        self.generate_quizzes(knowledge_file)
        self.generate_assignments(knowledge_file)
        self.generate_flashcards(knowledge_file)
        self.create_vector_db(knowledge_file, collection_name)

        print("\n================================")
        print("VIDYASTRA PIPELINE COMPLETE")
        print("================================")


if __name__ == "__main__":
    VIDEO_PATH = "sample_lecture.mp4"
    pipeline = VidyastraPipeline()
    pipeline.run(VIDEO_PATH)
