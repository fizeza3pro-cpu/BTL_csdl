import logging
import json
import re
import unicodedata

from fastapi import HTTPException

from ..schemas import ChatRequest, ChatResponse, ChatSource
from .rag_client import embed_texts, generate_answer
from .rag_store import search_chunks

log = logging.getLogger(__name__)


def chat_courses(user_id: str):
    from .rag_store import chat_courses as list_courses

    return list_courses(user_id)


def chat_conversations(user_id: str):
    from .rag_store import chat_conversations as list_conversations

    return list_conversations(user_id)


def chat_conversation(user_id: str, conversation_id: int):
    from .rag_store import chat_conversation as load_conversation

    result = load_conversation(user_id, conversation_id)
    if result is None:
        return None
    conversation, messages = result
    for message in messages:
        raw_sources = message.pop("SourcesJson", None)
        message["sources"] = json.loads(raw_sources) if raw_sources else []
    return {"conversation": conversation, "messages": messages}


def save_chat_turn(user_id: str, request: ChatRequest, response: ChatResponse) -> int:
    from .rag_store import save_chat_turn as persist_turn

    sources = json.dumps([item.model_dump() for item in response.sources], ensure_ascii=False)
    result = persist_turn(
        user_id, request.subject_id, request.conversation_id,
        request.question, response.answer, sources,
    )
    return int(result[0]["ConversationId"])

SOCIAL_REPLY = "Chào bạn! Mình có thể giúp giải đáp câu hỏi dựa trên tài liệu của học phần. Bạn muốn tìm hiểu nội dung nào?"
_CITATION_FORMAT = re.compile(r"\(?\s*\[?\s*(?:Nguồn:\s*)?(?P<file>[^()\[\]\n]+?)\s*(?:-\s*Trang\s+(?P<page_a>\d+)|,\s*tr\.\s*(?P<page_b>\d+))\s*\]?\s*\)?", re.IGNORECASE)


def _is_social_message(question: str) -> bool:
    normalized = unicodedata.normalize("NFD", question.casefold())
    normalized = "".join(char for char in normalized if unicodedata.category(char) != "Mn")
    normalized = re.sub(r"[^a-z0-9]+", " ", normalized).strip()
    return bool(re.fullmatch(
        r"(?:xin chao(?: ban)?|chao(?: ban)?|hello|hi|hey|cam on(?: ban)?|thanks|thank you|tam biet|bye)(?: nhe| nha| rat nhieu)?",
        normalized,
    ))


def _clean_citations(answer: str, chunks: list[dict]):
    sources_by_name_page = {}
    for item in chunks:
        key = (str(item["file_name"]).strip().casefold(), int(item["page"]))
        sources_by_name_page.setdefault(key, ChatSource(
            document_id=str(item["document_id"]),
            file_name=str(item["file_name"]),
            page=int(item["page"]),
            subject_id=str(item["subject_id"]),
            file_id=str(item["file_id"]),
        ))

    cited = set()
    already_written = set()

    def normalize(match):
        file_name = match.group("file").strip()
        page = int(match.group("page_a") or match.group("page_b"))
        key = (file_name.casefold(), page)
        source = sources_by_name_page.get(key)
        if source is None:
            return ""
        cited.add(key)
        if key in already_written:
            return ""
        already_written.add(key)
        return f"({source.file_name}, tr. {page})"

    cleaned = _CITATION_FORMAT.sub(normalize, answer)
    cleaned = re.sub(r"[ \t]+([,.;:])", r"\1", cleaned)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    sources = [source for key, source in sources_by_name_page.items() if key in cited]
    return cleaned, sources


def ask(student_id: str, request: ChatRequest) -> ChatResponse:
    try:
        if _is_social_message(request.question):
            return ChatResponse(answer=SOCIAL_REPLY, sources=[])
        query_vector = embed_texts([request.question], "RETRIEVAL_QUERY")[0]
        chunks = search_chunks(student_id, request.subject_id, query_vector)
        if not chunks:
            return ChatResponse(answer=generate_answer(request.question, ""), sources=[])

        top_distance = float(chunks[0]["distance"])
        chunks = [item for item in chunks if float(item["distance"]) <= top_distance + 0.06]

        context = "\n\n".join(
            f"[Tài liệu: {item['file_name']} | Trang {item['page']}]\n{item['content']}"
            for item in chunks
        )
        answer = generate_answer(request.question, context)
        answer, sources = _clean_citations(answer, chunks)
        return ChatResponse(answer=answer, sources=sources)
    except HTTPException:
        raise
    except Exception as error:
        log.exception("RAG chat failed for subject %s", request.subject_id)
        status = 503 if getattr(error, "code", None) in {408, 429, 500, 502, 503, 504} else 502
        message = "chatbot đang bận hoặc đã chạm giới hạn. Hãy thử lại sau." if status == 503 else "Không thể xử lý câu hỏi lúc này. Hãy thử lại sau."
        raise HTTPException(status, message) from error
