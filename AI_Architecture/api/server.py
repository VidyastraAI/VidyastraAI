import os
import uuid
import json
import logging
import threading
from concurrent.futures import ThreadPoolExecutor
import re
import random
from hmac import compare_digest
from pathlib import Path
from fastapi import FastAPI, Depends, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from typing import Literal

from ai.llm_service import GenerationUnavailable, LLMService
from ai.fusion_engine import NoVideoText

logger = logging.getLogger(__name__)
project_root = Path(__file__).resolve().parents[2]
upload_root = (project_root / "backend" / "uploads").resolve()
jobs_root = project_root / "AI_Architecture" / "outputs" / "jobs"
token_file = project_root / "AI_Architecture" / ".service-token"

def verify_service(request: Request, x_ai_service_token: str = Header(default="")):
    if request.url.path == "/api/ai/health":
        return
    secret = os.environ.get("AI_SERVICE_TOKEN")
    if not secret:
        try:
            secret = token_file.read_text(encoding="utf-8").strip()
        except FileNotFoundError:
            pass
    if not secret:
        raise HTTPException(status_code=503, detail="AI service authentication is not configured")
    if not compare_digest(secret.encode(), x_ai_service_token.encode()):
        raise HTTPException(status_code=401, detail="Unauthorized service request")


app = FastAPI(
    title="Vidyastra AI Server",
    description="Python API server handling VidyAstra AI Processing & RAG pipelines",
    version="1.2.0",
    dependencies=[Depends(verify_service)]
)

processing_pool = ThreadPoolExecutor(max_workers=1)
jobs_db = {}
jobs_lock = threading.Lock()


@app.exception_handler(GenerationUnavailable)
async def generation_unavailable(request: Request, error: GenerationUnavailable):
    return JSONResponse(status_code=503, content={"detail": str(error)})


class ProcessRequest(BaseModel):
    filename: str
    job_id: uuid.UUID


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=1200)


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    collection_name: str | None = None
    history: list[ChatTurn] = Field(default_factory=list, max_length=6)


def write_atomic(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(text, encoding="utf-8")
    temporary.replace(path)


def write_quiz_materials(root, study_text):
    questions = generate_quiz_endpoint(QuizGenerationRequest(topic=study_text, difficulty="Medium"))["questions"]
    quiz_text = "\n\n".join(f"{i}. {q.question}\n" + "\n".join(q.options) +
                              f"\nAnswer: {q.correctAnswer}\n{q.explanation}" for i, q in enumerate(questions, 1))
    cards = [{"front": q.question, "back": f"{q.correctAnswer}. {q.explanation}", "type": "concept"} for q in questions]
    write_atomic(root / "quizzes" / "mcq.txt", quiz_text)
    write_atomic(root / "flashcards" / "cards.json", json.dumps(cards, ensure_ascii=False))


def retry_quiz_task(job_id, retry_id):
    root = jobs_root / job_id
    manifest = root / "result.json"
    receipt = root / f"quiz-retry-{retry_id}.json"
    result = {"status": "failed", "error": "Quiz generation is still unavailable. The existing notes were kept."}
    try:
        study = root / "fusion" / "study-excerpts.txt"
        if not study.is_file():
            study = root / "fusion" / "knowledge.txt"
        saved = json.loads(manifest.read_text(encoding="utf-8"))
        if saved.get("quiz_ready") is not True:
            write_quiz_materials(root, study.read_text(encoding="utf-8")[:12000])
            saved["quiz_ready"] = True
            saved["message"] = ("Notes and quiz ready. Assignment unavailable."
                                if saved.get("assignment_ready") is False else "Study materials ready")
            write_atomic(manifest, json.dumps(saved))
            jobs_db[job_id] = saved
        result = {"status": "completed", "message": saved.get("message", "Quiz and flashcards ready.")}
    except Exception as error:
        logger.warning("Quiz retry failed for job %s (%s).", job_id, type(error).__name__)
    try:
        write_atomic(receipt, json.dumps(result))
    except OSError:
        logger.exception("Could not persist quiz retry result for job %s.", job_id)
    finally:
        jobs_db[retry_id] = result


def run_pipeline_task(job_id: str, filename: str):
    root = jobs_root / job_id
    collection_name = f"lecture_{job_id.replace('-', '')}"

    def update(progress, message):
        jobs_db[job_id] = {"status": "processing", "progress": progress, "message": message}

    try:
        from ai.processing_pipeline import VidyastraPipeline
        pipeline = VidyastraPipeline(root)
        if Path(filename).name.startswith("document-"):
            from ai.document_text import extract_document
            update(20, "Extracting document text…")
            knowledge_file = pipeline.output_file("fusion/knowledge.txt")
            Path(knowledge_file).write_text(extract_document(filename), encoding="utf-8")
        else:
            knowledge_file = pipeline.extract_video_knowledge(filename, update)

        content = Path(knowledge_file).read_text(encoding="utf-8").strip()
        if not content:
            raise ValueError("The source contains no readable text or speech.")
        # The tutor retains the full source. Keep generation inputs within a local model's context.
        if len(content) > 12000:
            positions = [round((len(content) - 3000) * i / 3) for i in range(4)]
            excerpt = "\n\n".join(content[start:start + 3000] for start in positions)
            study_file = pipeline.output_file("fusion/study-excerpts.txt")
            Path(study_file).write_text(excerpt, encoding="utf-8")
        else:
            study_file = knowledge_file
        update(65, "Generating study notes…")
        pipeline.generate_notes(study_file)
        if len(content) > 6000:
            update(78, "Indexing lecture text…")
            try:
                pipeline.create_vector_db(knowledge_file, collection_name)
            except Exception as error:
                print(f"Job {job_id} will use source text for retrieval ({type(error).__name__}).")

        update(88, "Preparing practice questions, flashcards and assignments…")
        study_text = Path(study_file).read_text(encoding="utf-8")[:12000]
        missing = []
        try:
            write_quiz_materials(root, study_text)
        except Exception as error:
            logger.warning("Quiz generation unavailable for job %s (%s).", job_id, type(error).__name__)
            missing.extend(["quiz", "flashcards"])
        try:
            assignment = LLMService().generate(
                "Write three short application exercises a student can solve using only this course material. "
                "Number the exercises.\n\n" + study_text, max_tokens=500, local_tokens=160
            )
        except Exception as error:
            logger.warning("Assignment generation unavailable for job %s (%s).", job_id, type(error).__name__)
            missing.append("assignment")
        else:
            Path(pipeline.output_file("assignments/assignment.txt")).write_text(assignment, encoding="utf-8")
        message = "Notes ready. Unavailable materials include " + ", ".join(missing) + "." if missing else "Study materials ready"
        result = {
            "status": "completed", "progress": 100, "message": message, "collection_name": collection_name,
            "quiz_ready": "quiz" not in missing, "assignment_ready": "assignment" not in missing,
        }
        # An API restart can recover a finished job without repeating inference.
        temporary = root / "result.tmp"
        temporary.write_text(json.dumps(result), encoding="utf-8")
        temporary.replace(root / "result.json")
        jobs_db[job_id] = result
    except Exception as error:
        print(f"Processing job {job_id} failed ({type(error).__name__}): {str(error)[:240]}")
        reason = (str(error) if isinstance(error, (GenerationUnavailable, NoVideoText))
                  else "Check that the uploaded file is readable and contains speech or text.")
        jobs_db[job_id] = {"status": "failed", "progress": 100, "message": "Processing failed", "error": reason}


@app.get("/api/ai/health")
def health_check():
    return {"status": "ok", "version": app.version}


@app.get("/api/ai/ready")
def readiness():
    llm = LLMService()
    return {"status": "ok", "version": app.version, "text_provider": llm.provider}


@app.post("/api/ai/process")
def process_video_endpoint(request: ProcessRequest):
    if not re.fullmatch(r"(?:video-[a-f0-9-]+\.(?:mp4|mkv|avi|mov|webm)|document-[a-f0-9-]+\.(?:pdf|docx|txt|md))", request.filename):
        raise HTTPException(status_code=400, detail="Invalid upload name")
    video_path = (upload_root / request.filename).resolve()
    if video_path.parent != upload_root or not video_path.is_file():
        raise HTTPException(status_code=404, detail="Upload not found")

    job_id = str(request.job_id)
    with jobs_lock:
        if (jobs_root / job_id / "result.json").is_file():
            return {"success": True, "job_id": job_id, "message": "Lecture processing already completed."}
        if job_id not in jobs_db:
            jobs_db[job_id] = {
                "status": "pending",
                "progress": 0,
                "message": "Queued processing job",
                "error": None
            }
            processing_pool.submit(run_pipeline_task, job_id, str(video_path))

    return {
        "success": True,
        "job_id": job_id,
        "message": "Lecture processing has been started in the background."
    }


@app.get("/api/ai/status/{job_uuid}")
def get_job_status(job_uuid: uuid.UUID):
    job_id = str(job_uuid)
    if job_id not in jobs_db:
        result = jobs_root / job_id / "result.json"
        if result.is_file():
            return json.loads(result.read_text(encoding="utf-8"))
        raise HTTPException(status_code=404, detail="Job not found")
    return jobs_db[job_id]


@app.post("/api/ai/quiz-retry/{job_uuid}/{retry_uuid}")
def retry_quiz_endpoint(job_uuid: uuid.UUID, retry_uuid: uuid.UUID):
    job_id, retry_id = str(job_uuid), str(retry_uuid)
    if job_id == retry_id:
        raise HTTPException(status_code=400, detail="Retry ID must differ from the lecture job ID")
    root = jobs_root / job_id
    manifest = root / "result.json"
    if not manifest.is_file():
        raise HTTPException(status_code=404, detail="Completed lecture job not found")
    receipt = root / f"quiz-retry-{retry_id}.json"
    with jobs_lock:
        if receipt.is_file():
            return json.loads(receipt.read_text(encoding="utf-8"))
        if retry_id not in jobs_db:
            jobs_db[retry_id] = {"status": "pending"}
            try:
                processing_pool.submit(retry_quiz_task, job_id, retry_id)
            except Exception:
                jobs_db.pop(retry_id, None)
                raise
        return jobs_db[retry_id]


@app.post("/api/ai/ask")
def ask_question(request: AskRequest):
    history = "\n".join(f"{turn.role}: {turn.text}" for turn in request.history)
    if request.collection_name:
        from ai.prompt_builder import PromptBuilder
        # Short sources fit in one prompt, including when optional vector indexing failed.
        source = ""
        match = re.fullmatch(r"lecture_([a-f0-9]{32})", request.collection_name)
        if match:
            file = jobs_root / str(uuid.UUID(match.group(1))) / "fusion" / "knowledge.txt"
            if file.is_file():
                source = file.read_text(encoding="utf-8").strip()
        context = source
        if not source or len(source) > 6000:
            try:
                from ai.rag_pipeline import VidyastraRAG
                retriever = VidyastraRAG(collection_name=request.collection_name)
                context = retriever.retrieve_context(request.question)["context"] or source
            except Exception:
                context = source
        if not context:
            raise GenerationUnavailable("The searchable text for this lecture is unavailable. Reprocess its source file.")
        if len(context) > 6000:
            passages = [context[start:start+1000] for start in range(0, len(context), 900)]
            terms = set(re.findall(r"\w+", request.question.casefold()))
            passages.sort(key=lambda p: len(terms.intersection(re.findall(r"\w+", p.casefold()))), reverse=True)
            context = "\n".join(passages[:5])
        question = f"Previous discussion:\n{history}\n\nCurrent question: {request.question}" if history else request.question
        answer = LLMService().generate(PromptBuilder.build_tutor_prompt(question, context), local_tokens=185)
    else:
        answer = LLMService().generate(
            "You are a study tutor. Answer the latest student question in up to 45 words. "
            f"Use the prior discussion only for context.\n\n{history}\nStudent: {request.question}",
            max_tokens=768,
            local_tokens=105
        )
    return {"success": True, "answer": answer, "collection_name": request.collection_name}


class QuizGenerationRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=12_500)
    difficulty: Literal["Easy", "Medium", "Hard"]


class QuizQuestion(BaseModel):
    question: str
    options: list[str]
    correctAnswer: str
    explanation: str


@app.post("/api/ai/generate-quiz")
def generate_quiz_endpoint(request: QuizGenerationRequest):
    prompt = (
        f"Write exactly three distinct {request.difficulty.lower()} multiple choice questions "
        f"about the material below. Output only a JSON array with three rows. Each row is an array "
        'of exactly six strings in this order: ["question?", "correct answer", "wrong option 1", '
        '"wrong option 2", "wrong option 3", "short explanation"]. '
        "Use four distinct options. Keep each question and explanation under twelve words, "
        "and each option under six words.\n\nMaterial:\n"
        f"{request.topic}"
    )
    questions = []
    seen = set()
    for attempt in range(2):
        remaining = 3 - len(questions)
        instruction = prompt
        if attempt:
            instruction += f"\nReturn exactly {remaining} more valid rows. Avoid these questions: {sorted(seen)}"
        output = LLMService().generate_json(instruction, schema_class=list[list[str]], local_tokens=320)
        # Decode rows independently so a truncated final row doesn't discard good questions.
        start = output.find("[")
        if start < 0:
            continue
        decoder = json.JSONDecoder()
        text = output[start + 1:].lstrip()
        while text and len(questions) < 3:
            try:
                row, end = decoder.raw_decode(text)
            except ValueError:
                break
            text = text[end:].lstrip().removeprefix(",").lstrip()
            if not isinstance(row, list) or len(row) != 6 or not all(isinstance(v, str) and v.strip() for v in row):
                continue
            question, correct, wrong1, wrong2, wrong3, explanation = [item.strip() for item in row]
            options = [correct, wrong1, wrong2, wrong3]
            if question.casefold() in seen or len({option.casefold() for option in options}) != 4:
                continue
            seen.add(question.casefold())
            random.shuffle(options)
            questions.append(QuizQuestion(question=question, correctAnswer=correct, options=options, explanation=explanation))
        if len(questions) == 3:
            break
    if len(questions) != 3:
        raise GenerationUnavailable("The model could not produce three valid questions. Try a more specific topic.")
    return {"success": True, "title": f"{request.topic.splitlines()[0]} AI Quiz", "questions": questions}


@app.get("/api/ai/materials/{job_uuid}")
def get_generated_materials(job_uuid: uuid.UUID):
    """
    Returns generated contents for notes, OCR slide analysis, transcript, quizzes, flashcards and assignments.
    """
    outputs = {
        "notes": "outputs/notes/detailed_notes.txt",
        "quiz": "outputs/quizzes/mcq.txt",
        "assignment": "outputs/assignments/assignment.txt",
        "flashcards": "outputs/flashcards/cards.json",
        "ocr": "outputs/vision/vision_results.json"
    }
    
    result = {}
    output_root = jobs_root / str(job_uuid)
    manifest = output_root / "result.json"
    readiness = json.loads(manifest.read_text(encoding="utf-8")) if manifest.is_file() else {}
    for key, path in outputs.items():
        # An interrupted attempt with the same job ID may have left older optional files behind.
        if ((key in ("quiz", "flashcards") and readiness.get("quiz_ready") is False)
                or (key == "assignment" and readiness.get("assignment_ready") is False)):
            result[key] = None
            continue
        material = output_root / path.removeprefix("outputs/")
        if material.is_file():
            with material.open("r", encoding="utf-8") as f:
                if path.endswith(".json"):
                    result[key] = json.load(f)
                else:
                    result[key] = f.read()
        else:
            result[key] = None

    transcript_dir = output_root / "transcripts"
    transcript_text = None
    if transcript_dir.is_dir():
        txt_files = sorted(transcript_dir.glob("*.txt"))
        if txt_files:
            transcript_text = txt_files[0].read_text(encoding="utf-8").strip() or None
    result["transcript"] = transcript_text
            
    return result


class CopilotRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=6)
    system_prompt: str = Field(default="", max_length=1200)
    temperature: float = Field(default=0.4, ge=0, le=1)
    max_tokens: int = Field(default=1200, ge=512, le=2048)
    provider: Literal["auto", "gemini", "local"] = "auto"
    model: str = Field(default="auto", max_length=120)


class TranscriptRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=200)


@app.post("/api/ai/live-transcript")
def generate_live_transcript(request: TranscriptRequest):
    prompt = (
        "Draft a short university lecture script that an instructor can adapt for this topic. "
        'Output only a JSON object with a "paragraphs" key containing an array of 4 short, '
        "conversational spoken paragraphs (each under 40 words). "
        f"Topic: {request.topic}"
    )
    output = LLMService().generate_json(prompt, local_tokens=220)
    try:
        data = json.loads(output)
        paragraphs = data.get("paragraphs") if isinstance(data, dict) else None
        if not isinstance(paragraphs, list):
            raise ValueError("Missing paragraphs array")
        cleaned = [p.strip() for p in paragraphs if isinstance(p, str) and p.strip()]
        if not cleaned:
            raise ValueError("Empty paragraphs")
    except ValueError as error:
        raise GenerationUnavailable("Could not generate a live transcript. Try again.") from error
    return {"success": True, "paragraphs": cleaned}


@app.post("/api/ai/copilot")
def run_copilot(request: CopilotRequest):
    history = "\n".join(f"{turn.role}: {turn.text}" for turn in request.history)
    prompt = (
        f"You are a teaching assistant for faculty. {request.system_prompt}\n"
        f"Give a concise, practical answer in up to 100 words.\n{history}\nFaculty: {request.prompt}"
    )
    response = LLMService().faculty_answer(prompt, request.max_tokens, request.temperature, request.provider, request.model)
    return {"success": True, "answer": response}

class RuntimeUpdate(BaseModel):
    fallbackToPro: bool | None = None
    cacheResponses: bool | None = None


@app.get("/api/ai/runtime")
def get_runtime():
    from ai.runtime_controls import runtime
    llm = LLMService()
    return {
        **runtime.snapshot(), "provider": llm.provider, "models": [*llm.selectable_cloud_models, llm.local_name],
        "geminiDisabledReason": llm.gemini_disabled_reason, "localModel": llm.local_name, "geminiModel": llm.model_name,
    }


@app.post("/api/ai/runtime")
def update_runtime(request: RuntimeUpdate):
    from ai.runtime_controls import runtime
    return runtime.update(request.model_dump(exclude_none=True))


@app.post("/api/ai/runtime/flush")
def flush_runtime():
    from ai.runtime_controls import runtime
    return {"success": True, "cleared": runtime.clear()}


class RuntimeProbe(BaseModel):
    provider: Literal["gemini", "local", "whisper", "summarizer"]


@app.post("/api/ai/runtime/probe")
def probe_runtime(request: RuntimeProbe):
    from time import perf_counter
    started = perf_counter()
    llm = LLMService()
    disabled = None
    if request.provider == "gemini":
        disabled = llm.gemini_disabled_reason
    elif request.provider == "local" and llm.provider == "gemini":
        disabled = "Local generation is off in Gemini-only mode."
    if disabled:
        return {"success": False, "state": "disabled", "status": disabled}
    try:
        if request.provider == "whisper":
            import numpy as np
            from faster_whisper import WhisperModel
            model = WhisperModel("tiny", device="cpu", compute_type="int8", local_files_only=True)
            segments, _ = model.transcribe(np.zeros(16000, dtype=np.float32), language="en", beam_size=1)
            list(segments)
        elif request.provider == "gemini":
            llm.probe_gemini()
        elif request.provider == "local":
            llm._generate_local("Reply with OK.", 12, 0)
        else:
            llm._generate("Summarize this in a few words: Water freezes at zero degrees Celsius.", 128, 0, local_tokens=24)
    except GenerationUnavailable:
        raise
    except Exception as error:
        logger.warning("%s probe failed (%s)", request.provider, type(error).__name__)
        detail = ("Whisper could not transcribe the test audio. Check that its tiny model is installed on the worker."
                  if request.provider == "whisper" else "The text model could not complete the test. Check the worker model files.")
        raise HTTPException(status_code=503, detail=detail) from error
    return {"success": True, "state": "passed", "status": "Inference completed", "latencyMs": round((perf_counter() - started) * 1000)}
