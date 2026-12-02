import json
import logging
from pathlib import Path

from PIL import Image
from ai.llm_service import LLMService

logger = logging.getLogger(__name__)


class VisionAnalyzer:
    _ocr_reader = None

    def __init__(self):
        self.llm = LLMService()

    def _get_ocr_reader(self):
        if VisionAnalyzer._ocr_reader is None:
            import easyocr
            import torch

            VisionAnalyzer._ocr_reader = easyocr.Reader(
                ["en"], gpu=torch.cuda.is_available(), verbose=False
            )
        return VisionAnalyzer._ocr_reader

    def _ocr_with_easyocr(self, image_path):
        try:
            reader = self._get_ocr_reader()
            lines = reader.readtext(str(image_path), detail=0, paragraph=True)
            return "\n".join(line.strip() for line in lines if isinstance(line, str) and line.strip())
        except Exception as error:
            logger.warning("Local EasyOCR fallback failed (%s).", type(error).__name__)
            return ""

    @staticmethod
    def _sample_frames(paths, max_frames=12):
        if len(paths) <= max_frames:
            return paths
        step = len(paths) / max_frames
        return [paths[int(i * step)] for i in range(max_frames)]

    def process_frames(self, frame_folder):
        image_paths = [
            path for path in sorted(Path(frame_folder).iterdir())
            if path.suffix.lower() in {".jpg", ".png", ".jpeg"}
        ]
        results = []
        for path in self._sample_frames(image_paths):
            analyzed = False
            if self.llm.cloud_available:
                try:
                    with Image.open(path) as image:
                        response_text = self.llm.generate_vision_json(
                            image.convert("RGB"),
                            "Analyze this lecture frame. Return JSON fields content_type "
                            "(Slide, Whiteboard, Diagram, Code, Table, or Unknown), "
                            "ocr_text (all visible text verbatim), and summary (a concise explanation).",
                            max_tokens=1200,
                        )
                    frame = json.loads(response_text)
                    ocr_text = (frame.get("ocr_text") or "").strip()
                    summary = (frame.get("summary") or "").strip()
                    if not ocr_text:
                        ocr_text = self._ocr_with_easyocr(path)
                    results.append({
                        "image": path.name,
                        "content_type": frame.get("content_type", "Slide"),
                        "ocr_text": ocr_text,
                        "analysis": summary,
                    })
                    analyzed = True
                except Exception:
                    pass

            if not analyzed:
                ocr_text = self._ocr_with_easyocr(path)
                if ocr_text:
                    results.append({
                        "image": path.name,
                        "content_type": "Slide (Local OCR)",
                        "ocr_text": ocr_text,
                        "analysis": f"Extracted visible slide text from {path.name}.",
                    })
        return results

    def save_results(self, results, output_file):
        path = Path(output_file)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(results, indent=4, ensure_ascii=False), encoding="utf-8")
