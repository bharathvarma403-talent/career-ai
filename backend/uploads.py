"""Bounded reads and structural validation before persistence."""
import io
import re
import zipfile
from fastapi import HTTPException
from pypdf import PdfReader
from docx import Document
from backend.config import MAX_FILE_SIZE

def read_validated_upload(file):
    filename = re.split(r'[/\\]', file.filename or '')[-1]
    filename = re.sub(r'[\x00-\x1f\x7f]', '', filename)[:255]
    extension = filename.rsplit('.', 1)[-1].lower() if '.' in filename else ''
    if extension not in ('pdf', 'docx'):
        raise HTTPException(415, 'Only PDF and DOCX files are supported')
    chunks, size = [], 0
    while True:
        chunk = file.file.read(65536)
        if not chunk:
            break
        size += len(chunk)
        if size > MAX_FILE_SIZE:
            raise HTTPException(413, 'File exceeds the 10MB limit')
        chunks.append(chunk)
    content = b''.join(chunks)
    if not content:
        raise HTTPException(422, 'Uploaded file is empty')
    try:
        if extension == 'pdf':
            if not content.startswith(b'%PDF-'):
                raise ValueError('Invalid header')
            reader = PdfReader(io.BytesIO(content))
            if reader.is_encrypted or len(reader.pages) == 0:
                raise ValueError('Unreadable PDF')
            for page in reader.pages:
                page.extract_text()
        else:
            if not content.startswith(b'PK\x03\x04'):
                raise ValueError('Invalid ZIP header')
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                if not {'[Content_Types].xml', 'word/document.xml'}.issubset(archive.namelist()):
                    raise ValueError('Not a DOCX')
                if sum(info.file_size for info in archive.infolist()) > 50 * 1024 * 1024:
                    raise ValueError('Expanded document too large')
                if archive.testzip() is not None:
                    raise ValueError('Corrupt archive')
            Document(io.BytesIO(content))
    except Exception:
        raise HTTPException(422, 'Document is corrupt, encrypted, or unparseable') from None
    return filename, extension, content
