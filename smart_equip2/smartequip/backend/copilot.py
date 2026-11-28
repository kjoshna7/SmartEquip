
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from gemini_service import generate_ai_response

router = APIRouter(prefix="/copilot", tags=["AI Copilot"])


class ChatRequest(BaseModel):
    message: str


class ChatResponse(BaseModel):
    reply: str


@router.post("/chat", response_model=ChatResponse)
def chat_with_copilot(request: ChatRequest):
    try:
        if not request.message.strip():
            raise HTTPException(
                status_code=400,
                detail="Message cannot be empty"
            )

        answer = generate_ai_response(request.message)

        return ChatResponse(reply=answer)

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail="AI service failed. Check backend configuration."
        ) from error
 