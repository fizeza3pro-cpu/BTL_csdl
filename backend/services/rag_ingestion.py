import logging
import re

from ..config import (
    RAG_CHUNK_OVERLAP,
    RAG_CHUNK_SIZE,
    RAG_EMBEDDING_BATCH_SIZE,
)
from .rag_client import embed_texts
from .rag_store import index_sources, replace_document_chunks
from .storage import storage_file

log = logging.getLogger(__name__)


def _page_chunks(text: str):
    text = re.sub(r"\s+", " ", text).strip()
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + RAG_CHUNK_SIZE, len(text))
        if end < len(text):
            split_at = text.rfind(" ", start + RAG_CHUNK_SIZE // 2, end)
            if split_at > start:
                end = split_at
        content = text[start:end].strip()
        if content:
            chunks.append(content)
        if end >= len(text):
            break
        start = max(start + 1, end - RAG_CHUNK_OVERLAP)
    return chunks


def _index_material(document_id: str):
    import pymupdf

    sources = index_sources(document_id)
    extracted = []
    for source in sources:
        path = storage_file(source["StorageKey"])
        if path is None:
            log.warning("Skipping missing PDF source for document %s, file %s", document_id, source["SourceFileId"])
            continue
        if not source["FileName"].lower().endswith(".pdf"):
            log.warning("Skipping non-PDF source in document %s", document_id)
            continue
        with pymupdf.open(path) as pdf:
            for page_number, page in enumerate(pdf, start=1):
                for chunk_index, content in enumerate(_page_chunks(page.get_text("text"))):
                    extracted.append({
                        "document_id": source["DocumentId"],
                        "subject_id": source["SubjectId"],
                        "file_id": source["SourceFileId"],
                        "version_id": source["SourceVersionId"],
                        "file_name": source["FileName"],
                        "page": page_number,
                        "chunk_index": chunk_index,
                        "content": content,
                    })

    for start in range(0, len(extracted), RAG_EMBEDDING_BATCH_SIZE):
        batch = extracted[start:start + RAG_EMBEDDING_BATCH_SIZE]
        vectors = embed_texts([item["content"] for item in batch], "RETRIEVAL_DOCUMENT")
        for item, vector in zip(batch, vectors):
            item["embedding"] = vector

    replace_document_chunks(document_id, extracted)
    log.info("Indexed %s chunks for document %s", len(extracted), document_id)


def index_material(document_id: str):
    try:
        _index_material(document_id)
    except Exception:
        log.exception("RAG indexing failed for document %s", document_id)
        raise
