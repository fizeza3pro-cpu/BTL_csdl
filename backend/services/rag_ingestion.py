import logging
import re
from datetime import UTC, datetime
from threading import Lock

from ..config import (
    RAG_CHUNK_OVERLAP,
    RAG_CHUNK_SIZE,
    RAG_EMBEDDING_BATCH_SIZE,
)
from .rag_client import embed_texts
from .rag_store import index_sources, indexed_source_versions, sync_document_chunks
from .storage import storage_file

log = logging.getLogger(__name__)
_status_lock = Lock()
_index_status: dict[tuple[str, str], dict] = {}


def queue_index_material(user_id: str, document_id: str, background_tasks):
    key = (user_id, document_id)
    with _status_lock:
        _index_status[key] = {
            "TaiLieuID": document_id, "TrangThai": "DANG_XU_LY",
            "CapNhatLuc": datetime.now(UTC).isoformat(),
        }
    background_tasks.add_task(index_material, document_id, False, user_id)


def index_statuses(user_id: str):
    with _status_lock:
        return [dict(item) for (owner, _), item in _index_status.items() if owner == user_id]


def dismiss_index_status(user_id: str, document_id: str):
    with _status_lock:
        item = _index_status.get((user_id, document_id))
        if item and item["TrangThai"] != "DANG_XU_LY":
            _index_status.pop((user_id, document_id), None)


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


def _index_material(document_id: str, force: bool = False):
    import pymupdf

    sources = index_sources(document_id)
    current_versions = [str(source["SourceVersionId"]) for source in sources]
    indexed_versions = set() if force else indexed_source_versions(document_id)
    sources_to_index = [
        source for source in sources
        if force or str(source["SourceVersionId"]) not in indexed_versions
    ]
    extracted = []
    for source in sources_to_index:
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

    replace_versions = [str(source["SourceVersionId"]) for source in sources_to_index]
    sync_document_chunks(document_id, extracted, current_versions, replace_versions)
    log.info(
        "Indexed %s chunks from %s new PDF version(s) for document %s",
        len(extracted), len(sources_to_index), document_id,
    )


def index_material(document_id: str, force: bool = False, user_id: str | None = None):
    try:
        _index_material(document_id, force)
        if user_id:
            with _status_lock:
                _index_status[(user_id, document_id)] = {
                    "TaiLieuID": document_id, "TrangThai": "HOAN_TAT",
                    "CapNhatLuc": datetime.now(UTC).isoformat(),
                }
    except Exception:
        log.exception("RAG indexing failed for document %s", document_id)
        if user_id:
            with _status_lock:
                _index_status[(user_id, document_id)] = {
                    "TaiLieuID": document_id, "TrangThai": "LOI",
                    "CapNhatLuc": datetime.now(UTC).isoformat(),
                }
        raise
