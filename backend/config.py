import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv


ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")

RUNTIME = ROOT / ".runtime"
RUNTIME.mkdir(exist_ok=True)
FILE_ROOT = (ROOT / os.getenv("FILE_ROOT", ".runtime/files")).resolve()
FILE_ROOT.mkdir(parents=True, exist_ok=True)

COOKIE = "kho_session"
SESSION_AGE = timedelta(hours=8)
MAX_FILES_PER_UPLOAD = 10
MAX_FILES_PER_BULK_DOWNLOAD = 20
MAX_BULK_DOWNLOAD_SIZE_MB = 500
MAX_BULK_DOWNLOAD_SIZE_BYTES = MAX_BULK_DOWNLOAD_SIZE_MB * 1024 * 1024
MAX_FILE_SIZE_MB = 25
MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024
MAX_FILENAME_CHARS = 255
MAX_MATERIAL_METADATA_CHARS = 200_000
MAX_MATERIAL_TITLE_CHARS = 200
MAX_DESCRIPTION_CHARS = 10_000
MAX_TOPIC_TITLE_CHARS = 150
MAX_FILE_NOTE_CHARS = 500
MAX_STUDENT_CSV_CHARS = 32_000
MAX_STUDENT_CSV_BYTES = 32_000
MAX_STUDENTS_PER_IMPORT = 500
MAX_COHORTS_PER_CLASS_IMPORT = 100
UPLOAD_EXTENSIONS = {
    ".pdf", ".png", ".jpg", ".jpeg", ".webp", ".docx", ".doc", ".ppt", ".pptx",
    ".xls", ".xlsx", ".txt", ".csv", ".zip",
}
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
PREVIEW = {"application/pdf", "image/png", "image/jpeg", "image/webp", DOCX_MIME}

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
RAG_EMBEDDING_MODEL = os.getenv("RAG_EMBEDDING_MODEL", "gemini-embedding-001")
RAG_CHAT_MODEL = os.getenv("RAG_CHAT_MODEL", "gemini-3.5-flash-lite")
RAG_EMBEDDING_DIMENSIONS = 768
RAG_CHUNK_SIZE = 800
RAG_CHUNK_OVERLAP = 100
RAG_EMBEDDING_BATCH_SIZE = 50
RAG_API_REQUESTS_PER_MINUTE = 70
RAG_TOP_K = max(1, min(int(os.getenv("RAG_TOP_K", "5")), 50))
RAG_DISTANCE_THRESHOLD = max(0.0, min(float(os.getenv("RAG_DISTANCE_THRESHOLD", "0.45")), 2.0))
RAG_MAX_QUESTION_CHARS = 2000
RAG_MAX_OUTPUT_TOKENS = 2048
RAG_API_TIMEOUT_MS = 45_000

# Daily SQL cleanup worker (UTC hour).
CLEANUP_ENABLED = os.getenv("CLEANUP_ENABLED", "1").strip().lower() not in {"0", "false", "no"}
CLEANUP_UTC_HOUR = max(0, min(int(os.getenv("CLEANUP_UTC_HOUR", "2")), 23))


def session_secret() -> str:
    if configured := os.getenv("SESSION_SECRET"):
        return configured
    path = RUNTIME / "session-key"
    if not path.exists():
        import secrets
        from uuid import uuid4

        pending = RUNTIME / f"key-{uuid4().hex}"
        pending.write_text(secrets.token_urlsafe(48), encoding="ascii")
        try:
            os.link(pending, path)
        except FileExistsError:
            pass
        finally:
            pending.unlink()
    return path.read_text(encoding="ascii")
