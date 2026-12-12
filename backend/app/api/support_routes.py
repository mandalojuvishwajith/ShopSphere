from typing import Optional
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session
from ..automation.n8n_client import trigger_n8n_workflow
from ..database import get_db
from ..models.entities import User
from ..schemas.schemas import SupportChatRequest
from ..security.auth import get_optional_user
from ..security.autoshield_connector import verify_via_autoshield
from ..services.ai_support_service import generate_support_reply
from ..utils.serializers import serialize_execution

router = APIRouter(prefix="/api/support", tags=["support"])


@router.post("/chat")
async def support_chat(
    request: Request,
    payload: SupportChatRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    await verify_via_autoshield(request, "ai_support_chat")
    reply, injection_flagged, mode = generate_support_reply(
        db=db,
        message=payload.message,
        user=current_user,
        order_number=payload.orderNumber,
    )
    wf5 = trigger_n8n_workflow(
        db,
        "ai_customer_support",
        {
            "userEmail": current_user.email if current_user else "guest",
            "injectionFlagged": injection_flagged,
            "mode": mode,
        },
        source="support_chat",
        actor=current_user.email if current_user else "guest",
    )
    return {
        "reply": reply,
        "injectionFlagged": injection_flagged,
        "mode": mode,
        "automation": serialize_execution(wf5),
    }