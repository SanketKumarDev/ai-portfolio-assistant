"""Extract text from a single in-memory attachment. Never use its name as a path."""

from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from defusedxml import ElementTree
from fastapi import HTTPException
from pypdf import PdfReader

MAX_BYTES = 5 * 1024 * 1024
MAX_CHARS = 24_000


def _pdf(data: bytes) -> str:
    reader = PdfReader(BytesIO(data))
    if reader.is_encrypted:
        raise HTTPException(422, "Please remove the password from this PDF first.")
    if len(reader.pages) > 20:
        raise HTTPException(422, "Please use a PDF with at most 20 pages.")
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def _docx(data: bytes) -> str:
    with ZipFile(BytesIO(data)) as archive:
        part = archive.getinfo("word/document.xml")
        if part.file_size > MAX_BYTES * 2:
            raise HTTPException(422, "The Word document is too large to read.")
        root = ElementTree.fromstring(archive.read(part))
    ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    return "\n".join(
        "".join(node.text or "" for node in paragraph.iter(ns + "t"))
        for paragraph in root.iter(ns + "p")
    )


def read_document(filename: str, data: bytes) -> str:
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Please choose a file under 5 MB.")
    if not data:
        raise HTTPException(422, "That file is empty.")
    extension = Path(filename).suffix.lower()
    try:
        if extension == ".pdf":
            text = _pdf(data)
        elif extension == ".docx":
            text = _docx(data)
        elif extension == ".txt":
            text = data.decode("utf-8-sig")
            if "\0" in text:
                raise ValueError("Binary content")
        else:
            raise HTTPException(415, "Please use a PDF, DOCX or TXT file.")
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(422, "Couldn't read this file. Try another file or UTF-8 text.") from error

    text = text.strip()
    if not text:
        raise HTTPException(422, "No text found. For a scanned PDF, run OCR first.")
    if len(text) > MAX_CHARS:
        raise HTTPException(422, f"Please shorten the document to {MAX_CHARS:,} characters.")
    return text
