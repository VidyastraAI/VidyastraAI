import json
import os
import tempfile
import unittest
import uuid
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from ai import llm_service
from ai.llm_service import GenerationUnavailable, LLMService
from ai.runtime_controls import RuntimeControls
from api import server


class UploadRecoveryTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.enterContext(patch.object(server, "jobs_root", self.root / "jobs"))
        self.enterContext(patch.object(server, "upload_root", self.root))
        self.enterContext(patch.object(server, "jobs_db", {}))
        self.enterContext(patch.object(LLMService, "_instance", None))
        self.enterContext(patch.object(llm_service.genai, "Client"))
        self.source = self.root / "document-abcd.txt"
        self.source.write_text("Photosynthesis converts light into chemical energy.", encoding="utf-8")

    def test_each_optional_failure_preserves_the_other_materials_after_restart(self):
        rows = [[f"Question {n}?", "Yes", "No", "Maybe", "Neither", "Explanation"] for n in range(3)]
        for quiz_ok, assignment_ok in [(False, True), (True, False), (False, False), (True, True)]:
            with self.subTest(quiz_ok=quiz_ok, assignment_ok=assignment_ok):
                job = uuid.uuid4()
                unavailable = GenerationUnavailable("Provider unavailable")
                with patch.object(LLMService, "generate_json", return_value=json.dumps(rows),
                                  side_effect=None if quiz_ok else unavailable), patch.object(
                    LLMService, "generate", side_effect=[unavailable, "Practice exercises" if assignment_ok else unavailable]
                ) as generate:
                    server.run_pipeline_task(str(job), str(self.source))
                self.assertEqual(generate.call_count, 2)
                in_memory = server.jobs_db.pop(str(job))
                result = server.get_job_status(job)
                self.assertEqual(in_memory, result)
                self.assertEqual(result["status"], "completed")
                self.assertEqual(result["progress"], 100)
                self.assertEqual(result["collection_name"], "lecture_" + job.hex)
                self.assertEqual(result["quiz_ready"], quiz_ok)
                self.assertEqual(result["assignment_ready"], assignment_ok)
                materials = server.get_generated_materials(job)
                self.assertIn("Photosynthesis", materials["notes"])
                self.assertEqual(bool(materials["quiz"]), quiz_ok)
                self.assertEqual(len(materials["flashcards"] or []), 3 if quiz_ok else 0)
                self.assertEqual(materials["assignment"], "Practice exercises" if assignment_ok else None)
                self.assertEqual("assignment" in result["message"], not assignment_ok)
                self.assertEqual("quiz" in result["message"], not quiz_ok)
                with patch.object(server.processing_pool, "submit") as submit:
                    server.process_video_endpoint(server.ProcessRequest(filename=self.source.name, job_id=job))
                    submit.assert_not_called()

    def test_quiz_retry_reuses_saved_source_and_preserves_existing_artifacts(self):
        lecture, retry = uuid.uuid4(), uuid.uuid4()
        unavailable = GenerationUnavailable("Provider unavailable")
        with patch.object(LLMService, "generate_json", side_effect=unavailable), patch.object(
            LLMService, "generate", side_effect=[unavailable, "Saved assignment"]
        ):
            server.run_pipeline_task(str(lecture), str(self.source))
        before = server.get_generated_materials(lecture)
        self.assertIsNone(before["quiz"])
        self.source.unlink()  # A quiz-only retry never needs the uploaded original.
        with patch.object(LLMService, "generate_json", side_effect=unavailable), patch.object(
            LLMService, "generate", side_effect=AssertionError("Quiz retry regenerated notes or assignment")
        ):
            server.retry_quiz_task(str(lecture), str(retry))
        self.assertEqual(server.retry_quiz_endpoint(lecture, retry)["status"], "failed")
        self.assertEqual(server.get_generated_materials(lecture), before)
        retry = uuid.uuid4()
        rows = [[f"Question {n}?", "Yes", "No", "Maybe", "Neither", "Explanation"] for n in range(3)]
        with patch.object(LLMService, "generate_json", return_value=json.dumps(rows)), patch.object(
            LLMService, "generate", side_effect=AssertionError("Quiz retry regenerated notes or assignment")
        ), patch.object(server.processing_pool, "submit", side_effect=lambda work, *args: work(*args)) as submit:
            self.assertEqual(server.retry_quiz_endpoint(lecture, retry)["status"], "completed")
            server.jobs_db.clear()
            self.assertEqual(server.retry_quiz_endpoint(lecture, retry)["status"], "completed")
            submit.assert_called_once()
        after = server.get_generated_materials(lecture)
        self.assertEqual(after["notes"], before["notes"])
        self.assertEqual(after["assignment"], before["assignment"])
        self.assertIn("Question 0?", after["quiz"])
        self.assertEqual(len(after["flashcards"]), 3)
        self.assertTrue(server.get_job_status(lecture)["quiz_ready"])

    def test_silent_video_uses_slide_text_without_creating_a_transcript(self):
        from ai.processing_pipeline import VidyastraPipeline

        job = uuid.uuid4()
        slide = {"image": "slide.png", "content_type": "Slide", "ocr_text": "Photosynthesis captures light.", "analysis": ""}
        vision = self.root / "vision.json"
        vision.write_text(json.dumps([slide]), encoding="utf-8")
        frame = self.root / "frames" / "slide.png"
        unavailable = GenerationUnavailable("Mocked unavailable provider")
        with patch.object(VidyastraPipeline, "process_video", return_value=(None, [frame])), patch.object(
            VidyastraPipeline, "transcribe_audio", side_effect=AssertionError("Silent video reached transcription")
        ) as transcribe, patch.object(
            VidyastraPipeline, "analyze_frames", return_value=str(vision)
        ) as analyze, patch.object(
            LLMService, "generate", side_effect=unavailable
        ), patch.object(LLMService, "generate_json", side_effect=unavailable):
            server.run_pipeline_task(str(job), "video-abcd.avi")
        transcribe.assert_not_called()
        analyze.assert_called_once_with(frame.parent)
        self.assertEqual(server.get_job_status(job)["status"], "completed")
        materials = server.get_generated_materials(job)
        self.assertIn("Photosynthesis captures light.", materials["notes"])
        self.assertIsNone(materials["transcript"])
        job_root = server.jobs_root / str(job)
        knowledge = (job_root / "fusion" / "knowledge.txt").read_text(encoding="utf-8")
        self.assertNotIn("LECTURE TRANSCRIPT", knowledge)
        self.assertFalse((job_root / "transcripts").exists())

    def test_silent_video_with_no_slide_text_has_actionable_error(self):
        from ai.processing_pipeline import VidyastraPipeline

        job = uuid.uuid4()
        slide = {"image": "slide.png", "content_type": "Slide", "ocr_text": "", "analysis": ""}
        vision = self.root / "blank-vision.json"
        vision.write_text(json.dumps([slide]), encoding="utf-8")
        with patch.object(VidyastraPipeline, "process_video", return_value=(None, ["frames/slide.png"])), patch.object(
            VidyastraPipeline, "transcribe_audio"
        ) as transcribe, patch.object(
            VidyastraPipeline, "analyze_frames", return_value=str(vision)
        ), patch.object(VidyastraPipeline, "generate_notes") as notes:
            server.run_pipeline_task(str(job), "video-abcd.avi")
        transcribe.assert_not_called()
        notes.assert_not_called()
        result = server.get_job_status(job)
        self.assertEqual(result["status"], "failed")
        self.assertIn("Upload a video with clear narration or readable slides", result["error"])

    def test_narrated_video_still_transcribes_without_frames(self):
        from ai.processing_pipeline import VidyastraPipeline

        job = uuid.uuid4()
        transcript = self.root / "speech.json"
        transcript.write_text(json.dumps({"language": "en", "segments": [{"text": "Narration survives."}]}), encoding="utf-8")
        unavailable = GenerationUnavailable("Mocked unavailable provider")
        with patch.object(VidyastraPipeline, "process_video", return_value=("lecture.wav", [])), patch.object(
            VidyastraPipeline, "transcribe_audio", return_value={"json": str(transcript)}
        ) as transcribe, patch.object(
            VidyastraPipeline, "analyze_frames"
        ) as analyze, patch.object(
            LLMService, "generate", side_effect=unavailable
        ), patch.object(LLMService, "generate_json", side_effect=unavailable):
            server.run_pipeline_task(str(job), "video-abcd.avi")
        transcribe.assert_called_once_with("lecture.wav")
        analyze.assert_not_called()
        self.assertEqual(server.get_job_status(job)["status"], "completed")
        self.assertIn("Narration survives.", server.get_generated_materials(job)["notes"])

    def test_empty_source_still_fails(self):
        self.source.write_text(" ", encoding="utf-8")
        job = uuid.uuid4()
        server.run_pipeline_task(str(job), str(self.source))
        self.assertEqual(server.get_job_status(job)["status"], "failed")


class ModelFallbackTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"AI_TEXT_PROVIDER": "auto", "GEMINI_API_KEY": "test",
                                                  "GEMINI_MODEL": "primary"}))
        self.enterContext(patch.object(LLMService, "_instance", None))
        client = self.enterContext(patch.object(llm_service.genai, "Client"))
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.runtime = RuntimeControls(Path(folder.name) / "settings.json")
        self.enterContext(patch.object(llm_service, "runtime", self.runtime))
        self.llm = LLMService()
        self.generate = client.return_value.models.generate_content
        self.assertEqual(client.call_args.kwargs["http_options"].retry_options.attempts, 1)

    def test_local_mode_reports_gemini_off_and_probes_the_local_engine(self):
        self.llm.provider = "local"
        self.assertIn("local mode", server.get_runtime()["geminiDisabledReason"])
        result = server.probe_runtime(server.RuntimeProbe(provider="gemini"))
        self.assertEqual(result["state"], "disabled")
        self.assertFalse(result["success"])
        self.assertNotIn("latencyMs", result)
        self.generate.assert_not_called()
        with patch.object(self.llm, "_generate_local", return_value="OK") as local:
            result = server.probe_runtime(server.RuntimeProbe(provider="local"))
        local.assert_called_once()
        self.assertTrue(result["success"])
        self.assertGreaterEqual(result["latencyMs"], 0)

    def test_missing_key_is_distinct_from_a_temporarily_unavailable_cloud(self):
        client = self.llm.client
        self.llm.client = None
        self.assertIn("GEMINI_API_KEY", server.probe_runtime(server.RuntimeProbe(provider="gemini"))["status"])
        self.llm.client = client
        self.runtime.update({"fallbackToPro": False})
        error = RuntimeError("private provider response")
        error.code = 429
        self.generate.side_effect = error
        with self.assertRaisesRegex(GenerationUnavailable, "quota") as failure:
            server.probe_runtime(server.RuntimeProbe(provider="gemini"))
        self.assertNotIn("private", str(failure.exception))
        self.assertIsNone(server.get_runtime()["geminiDisabledReason"])
        with self.assertRaisesRegex(GenerationUnavailable, "cooldown"):
            server.probe_runtime(server.RuntimeProbe(provider="gemini"))

    def test_gemini_check_requires_a_real_cloud_response(self):
        self.generate.return_value = SimpleNamespace(text="OK")
        with patch.object(self.llm, "_generate_local") as local:
            result = server.probe_runtime(server.RuntimeProbe(provider="gemini"))
        self.assertTrue(result["success"])
        self.generate.assert_called_once()
        local.assert_not_called()

    def test_timeouts_only_defer_the_affected_model(self):
        for failure in [TimeoutError(), httpx.ReadTimeout("read timeout"), httpx.ConnectTimeout("connect timeout")]:
            with self.subTest(error=type(failure).__name__):
                self.llm._model_cooldowns.clear()
                self.generate.reset_mock()
                self.generate.side_effect = [failure, SimpleNamespace(text='["answer"]')]
                self.assertEqual(self.llm.generate_json("Question"), '["answer"]')
                calls = self.generate.call_args_list
                self.assertEqual([call.kwargs["model"] for call in calls], self.llm.fallback_models[:2])
                self.assertEqual(set(self.llm._model_cooldowns), {"primary"})
                self.assertGreater(calls[0].kwargs["config"].http_options.timeout, 15000)

    def test_cloud_attempts_share_a_deadline(self):
        clock = self.enterContext(patch.object(llm_service, "time"))
        clock.monotonic.return_value = 0
        timeouts = []

        def timeout(**kwargs):
            timeout_ms = kwargs["config"].http_options.timeout
            timeouts.append(timeout_ms)
            clock.monotonic.return_value += timeout_ms / 1000
            raise httpx.ReadTimeout("deadline")

        self.generate.side_effect = timeout
        with self.assertRaises(httpx.ReadTimeout):
            self.llm.generate_vision_json("image", "Describe the frame")
        self.assertEqual(sum(timeouts), llm_service.CLOUD_BUDGET_SECONDS * 1000)
        self.assertEqual(len(timeouts), 2)

    def test_connection_failure_still_falls_back_to_local(self):
        self.generate.side_effect = httpx.ConnectError("offline")
        with patch.object(self.llm, "_generate_local", return_value="Local answer") as local:
            self.assertEqual(self.llm.generate("Question"), "Local answer")
            local.assert_called_once()
        self.generate.assert_called_once()
        self.assertFalse(self.llm.cloud_available)

    def test_automatic_models_and_explicit_faculty_selections(self):
        self.assertIn("gemini-2.5-flash", self.llm.fallback_models)
        self.assertNotIn("gemini-flash-latest", self.llm.fallback_models)
        self.runtime.update({"fallbackToPro": False})
        self.assertEqual(self.llm._active_cloud_models(), ["primary"])
        self.generate.return_value = SimpleNamespace(text="Answer")
        for name in ["gemini-2.5-flash", "gemini-flash-latest"]:
            self.assertIn(name, server.get_runtime()["models"])
            self.assertEqual(self.llm.faculty_answer("Question", 512, 0.2, "gemini", name), "Answer")
            self.assertEqual(self.generate.call_args.kwargs["model"], name)
