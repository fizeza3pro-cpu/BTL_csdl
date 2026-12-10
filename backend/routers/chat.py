from fastapi import APIRouter, HTTPException

from ..dependencies import Account
from ..schemas import ChatRequest, ChatResponse
from ..db import rows
from ..services import rag as service
from ..services.storage import open_file


router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.get("/courses")
def courses(account: Account):
    return service.chat_courses(account["sub"])


@router.get("/conversations")
def conversations(account: Account):
    return service.chat_conversations(account["sub"])


@router.get("/conversations/{conversation_id}")
def conversation(conversation_id: int, account: Account):
    result = service.chat_conversation(account["sub"], conversation_id)
    if result is None:
        raise HTTPException(404, "Không tìm thấy cuộc trò chuyện.")
    return result


@router.post("", response_model=ChatResponse)
def ask(data: ChatRequest, account: Account):
    available = service.chat_courses(account["sub"])
    if not any(item["MaHocPhan"] == data.subject_id for item in available):
        raise HTTPException(403, "Bạn không có học phần này trong danh sách hỏi đáp.")
    response = service.ask(account["sub"], data)
    response.conversation_id = service.save_chat_turn(account["sub"], data, response)
    return response


@router.get("/sources/{subject}/{file}/view")
def view_source(subject: str, file: str, account: Account):
    access = rows("usp_RAG_LayTepChoXem", account["sub"], subject, file)
    if not access:
        raise HTTPException(404, "Tài liệu không còn quyền truy cập.")
    return open_file(access[0], True)
