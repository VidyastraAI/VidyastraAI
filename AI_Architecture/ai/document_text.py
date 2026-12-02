"""Extract the submitted course document without following external links."""
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile


def extract_document(filename):
    path = Path(filename)
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        from PyPDF2 import PdfReader
        from ai.vision import VisionAnalyzer
        pages = []
        for page in PdfReader(path).pages:
            text = (page.extract_text() or "").strip()
            if not text:
                reader = VisionAnalyzer()._get_ocr_reader()
                lines = []
                for image in page.images:
                    lines.extend(reader.readtext(image.data, detail=0, paragraph=True))
                text = "\n".join(lines)
            pages.append(text)
        content = "\n\n".join(pages)
    elif suffix == ".docx":
        ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
        with ZipFile(path) as archive, archive.open("word/document.xml") as xml:
            paragraphs = []
            for _, node in ElementTree.iterparse(xml, events=("end",)):
                if node.tag == ns + "p":
                    paragraphs.append("".join(run.text or "" for run in node.iter(ns + "t")))
                    node.clear()
        content = "\n".join(paragraphs)
    else:
        raw = path.read_bytes()
        encoding = "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
        content = raw.decode(encoding)
    if not content.strip():
        raise ValueError("No readable text was found in the document.")
    return content.strip()
