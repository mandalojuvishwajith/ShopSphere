import argparse

from app.config import settings
from app.database import SessionLocal
from app.models.entities import AuditLog, Cart, User
from app.security.auth import hash_password


def main() -> None:
    parser = argparse.ArgumentParser(description="Explicitly create or rotate a ShopSphere admin account.")
    parser.add_argument(
        "--reset-existing",
        action="store_true",
        help="Rotate the password for the configured existing administrator.",
    )
    args = parser.parse_args()

    email = settings.ADMIN_EMAIL.strip().lower()
    password = settings.ADMIN_PASSWORD
    if not email or not password:
        raise SystemExit("Set ADMIN_EMAIL and ADMIN_PASSWORD before running this command.")
    if len(password) < 14:
        raise SystemExit("ADMIN_PASSWORD must contain at least 14 characters.")
    if len(password.encode("utf-8")) > 72:
        raise SystemExit("ADMIN_PASSWORD must not exceed 72 UTF-8 bytes.")

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).first()
        if user:
            if user.role != "admin":
                raise SystemExit("The configured ADMIN_EMAIL belongs to a non-administrator account.")
            if not args.reset_existing:
                raise SystemExit("Administrator already exists; pass --reset-existing to rotate its password.")
            user.password_hash = hash_password(password)
            action = "ADMIN_PASSWORD_ROTATED"
        else:
            user = User(
                name=settings.ADMIN_NAME,
                email=email,
                phone=settings.ADMIN_PHONE,
                password_hash=hash_password(password),
                role="admin",
                tier="Platform Administrator",
            )
            db.add(user)
            db.flush()
            db.add(Cart(user_id=user.id))
            action = "ADMIN_ACCOUNT_CREATED"

        db.add(
            AuditLog(
                actor=email,
                action=action,
                target=f"user:{user.id}",
                detail="Administrator account provisioned by explicit operator command.",
            )
        )
        db.commit()
        print(f"Administrator account provisioned for {email}.")


if __name__ == "__main__":
    main()
