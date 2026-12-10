import json
import logging
from contextlib import closing

import pyodbc

from ..config import RAG_DISTANCE_THRESHOLD, RAG_EMBEDDING_BATCH_SIZE, RAG_TOP_K
from ..db import call, connection_string, rows

log = logging.getLogger(__name__)

_INSERT_CHUNK = """
INSERT dbo.DocumentChunks
    (DocumentId, SubjectId, SourceFileId, SourceVersionId, FileName, PageNumber, ChunkIndex, Content, Embedding)
SELECT ?, ?, ?, ?, ?, ?, ?, ?, CAST(CONVERT(nvarchar(max), ?) AS VECTOR(768))
WHERE EXISTS
(
    SELECT 1 FROM dbo.TaiLieu tl
    JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
    WHERE tl.TaiLieuID = ? AND cd.MaHocPhan = ? AND tl.XoaMemLuc IS NULL
)
AND EXISTS
(
    SELECT 1 FROM dbo.ufn_TepHienHanh(?) current_file
    WHERE current_file.TaiLieuID = ?
      AND current_file.TepTaiLieuID = ?
      AND current_file.PhienBanTepID = ?
      AND current_file.TenTepGoc = ?
)
"""


def index_sources(document_id: str):
    return rows("usp_RAG_LayNguonIndex", document_id)


def documents_to_index():
    return [item["TaiLieuID"] for item in rows("usp_RAG_DanhSachCanIndex")]


def replace_document_chunks(document_id: str, chunks: list[dict]):
    connection = pyodbc.connect(connection_string(), autocommit=False, timeout=15)
    try:
        cursor = connection.cursor()
        cursor.execute("DELETE FROM dbo.DocumentChunks WHERE DocumentId = ?", document_id)
        for start in range(0, len(chunks), RAG_EMBEDDING_BATCH_SIZE):
            batch = chunks[start:start + RAG_EMBEDDING_BATCH_SIZE]
            params = [(
                item["document_id"], item["subject_id"], item["file_id"], item["version_id"],
                item["file_name"], item["page"], item["chunk_index"], item["content"],
                json.dumps(item["embedding"], separators=(",", ":")), item["document_id"], item["subject_id"],
                item["document_id"], item["document_id"], item["file_id"], item["version_id"], item["file_name"],
            ) for item in batch]
            cursor.executemany(_INSERT_CHUNK, params)
        connection.commit()
    except Exception:
        connection.rollback()
        log.exception("Could not replace RAG chunks for document %s", document_id)
        raise
    finally:
        connection.close()


def search_chunks(student_id: str, subject_id: str, query_vector: list[float]):
    vector_json = json.dumps(query_vector, separators=(",", ":"))
    return rows(
        "usp_RAG_TimChunks", student_id, subject_id, vector_json,
        RAG_DISTANCE_THRESHOLD, RAG_TOP_K,
    )


def chat_courses(user_id: str):
    return rows("usp_RAG_HocPhanChoChat", user_id)


def chat_conversations(user_id: str):
    return rows("usp_RAG_DanhSachHoiThoai", user_id)


def chat_conversation(user_id: str, conversation_id: int):
    result = call("usp_RAG_LichSuHoiThoai", user_id, conversation_id)
    if not result or not result[0]:
        return None
    return result[0][0], result[1] if len(result) > 1 else []


def save_chat_turn(user_id: str, subject_id: str, conversation_id: int | None,
                   question: str, answer: str, sources_json: str):
    return rows(
        "usp_RAG_LuuHoiThoai", user_id, subject_id, conversation_id,
        question, answer, sources_json,
    )
