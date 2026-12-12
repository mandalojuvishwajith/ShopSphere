from typing import Any, Dict
from ..models.entities import (
    AutomationExecution,
    Category,
    Order,
    Payment,
    Product,
    SecurityTestResult,
    User,
)


def serialize_user(user: User) -> Dict[str, Any]:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "role": user.role,
        "tier": user.tier,
        "isActive": user.is_active,
        "createdAt": user.created_at.isoformat() if user.created_at else "",
    }


def serialize_category(cat: Category) -> Dict[str, Any]:
    return {
        "id": cat.id,
        "slug": cat.slug,
        "title": cat.title,
        "subtitle": cat.subtitle,
        "description": cat.description,
        "image": cat.image,
        "accentLabel": cat.accent_label,
        "itemCount": len([p for p in cat.products if p.is_active]),
    }


def serialize_product(prod: Product) -> Dict[str, Any]:
    stock = prod.inventory.quantity if prod.inventory else 0
    low_thresh = prod.inventory.low_stock_threshold if prod.inventory else 20
    return {
        "id": prod.id,
        "slug": prod.slug,
        "name": prod.name,
        "tagline": prod.tagline,
        "category": prod.category_rel.slug if prod.category_rel else "Accessories",
        "price": prod.price,
        "compareAtPrice": prod.compare_at_price,
        "badge": prod.badge,
        "rating": prod.rating,
        "reviewCount": prod.review_count,
        "stock": stock,
        "lowStockThreshold": low_thresh,
        "sku": prod.sku,
        "isFeatured": prod.is_featured,
        "isTrending": prod.is_trending,
        "has3DModel": prod.has_3d_model,
        "model3DType": prod.model_3d_type,
        "heroImage": prod.hero_image,
        "gallery": prod.gallery_json or [],
        "finishes": prod.finishes_json or [],
        "capacities": prod.capacities_json,
        "description": prod.description,
        "highlights": prod.highlights_json or [],
        "specs": prod.specs_json or [],
        "reviews": [
            {
                "id": f"rev-{r.id}",
                "author": r.author_name,
                "role": r.author_role,
                "rating": r.rating,
                "date": r.created_at.strftime("%Y-%m-%d") if r.created_at else "",
                "comment": r.comment,
            }
            for r in prod.reviews
        ],
    }


def serialize_order(order: Order) -> Dict[str, Any]:
    latest_payment: Payment | None = (
        sorted(order.payments, key=lambda p: p.id, reverse=True)[0]
        if order.payments
        else None
    )
    return {
        "id": str(order.id),
        "orderNumber": order.order_number,
        "date": order.created_at.strftime("%Y-%m-%d %H:%M") if order.created_at else "",
        "status": order.status,
        "paymentMethod": latest_payment.method if latest_payment else "UPI",
        "paymentStatus": latest_payment.status if latest_payment else "Pending",
        "transactionRef": latest_payment.transaction_ref if latest_payment else None,
        "subtotal": order.subtotal_inr,
        "shippingFee": order.shipping_inr,
        "gstAmount": order.gst_inr,
        "total": order.total_inr,
        "shippingAddress": order.shipping_address_snapshot,
        "addressDetails": order.address_json or None,
        "items": [
            {
                "productId": item.product_id,
                "name": item.product_name_snapshot,
                "finishName": item.finish_name_snapshot,
                "capacity": item.capacity_snapshot,
                "quantity": item.quantity,
                "price": item.unit_price_inr,
                "image": item.hero_image_snapshot,
            }
            for item in order.items
        ],
    }


def serialize_execution(ex: AutomationExecution) -> Dict[str, Any]:
    return {
        "id": ex.id,
        "workflowKey": ex.workflow_key,
        "workflowName": ex.workflow_name,
        "n8nWorkflowId": ex.n8n_workflow_id,
        "n8nExecutionId": ex.n8n_execution_id,
        "status": ex.status,
        "source": ex.source,
        "durationMs": ex.duration_ms,
        "requestPayload": ex.request_payload,
        "responsePayload": ex.response_payload,
        "errorMessage": ex.error_message,
        "createdAt": ex.created_at.isoformat() if ex.created_at else "",
    }


def serialize_security_result(res: SecurityTestResult) -> Dict[str, Any]:
    return {
        "id": res.id,
        "scenarioKey": res.scenario_key,
        "mode": res.mode,
        "attackDetected": res.attack_detected,
        "blocked": res.blocked,
        "httpStatus": res.http_status,
        "summary": res.summary,
        "evidence": res.evidence_json or {},
        "createdAt": res.created_at.isoformat() if res.created_at else "",
    }
