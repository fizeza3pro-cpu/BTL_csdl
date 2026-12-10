from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import ROOT
from .routers import auth, chat, files, library, management, shares, students, trash


app = FastAPI(title="Kho tài liệu")


@app.middleware("http")
async def api_requests(request, call_next):
    if request.url.path.startswith("/api/"):
        if request.method not in {"GET", "HEAD", "OPTIONS"} and request.headers.get("X-Kho-Action") != "1":
            return JSONResponse({"detail": "Yêu cầu không hợp lệ."}, status_code=403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response
    return await call_next(request)


app.include_router(auth.router)
app.include_router(chat.router)
app.include_router(students.router)
app.include_router(library.router)
app.include_router(files.router)
app.include_router(shares.router)
app.include_router(trash.router)
app.include_router(management.router)


if (ROOT / "frontend/dist/index.html").is_file():
    app.mount("/", StaticFiles(directory=ROOT / "frontend/dist", html=True), name="web")
