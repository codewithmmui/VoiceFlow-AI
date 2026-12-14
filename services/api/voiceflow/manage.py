import argparse

from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import engine
from .models import AuditLog, User


def manage():
    cli = argparse.ArgumentParser(description="Manage an existing VoiceFlow account from the server.")
    cli.add_argument("action", choices=["grant-platform-admin", "revoke-platform-admin"])
    cli.add_argument("email")
    args = cli.parse_args()
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.email == args.email.casefold()))
        if user is None:
            cli.error("The account does not exist.")
        user.role = "platform_admin" if args.action == "grant-platform-admin" else "user"
        db.add(AuditLog(user_id=user.id, action=args.action))
        db.commit()
    print("Role updated.")


if __name__ == "__main__":
    manage()
