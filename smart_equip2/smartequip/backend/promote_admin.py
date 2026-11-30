import os

import main


def _normalize_email(email: str) -> str:
    normalized_email = email.strip().lower()
    if "@" not in normalized_email or any(character.isspace() for character in normalized_email):
        raise ValueError("Enter a valid email address.")
    return normalized_email


def promote_account_to_admin(email: str) -> None:
    normalized_email = _normalize_email(email)
    if not os.path.isfile(main.DB_PATH):
        raise ValueError("SmartEquip database not found. Start the backend before promoting an account.")

    conn = main.get_db_connection()
    try:
        accounts = conn.execute(
            "SELECT id, role, is_active FROM users WHERE LOWER(email) = ?",
            (normalized_email,),
        ).fetchall()
        if not accounts:
            raise ValueError("No account was found with that email.")
        if len(accounts) > 1:
            raise ValueError("Multiple accounts use that email; resolve the duplicates first.")

        account = accounts[0]
        if account["role"] == "admin":
            raise ValueError("That account is already an administrator.")
        if not account["is_active"]:
            raise ValueError("That account is inactive; reactivate it before promoting it.")

        conn.execute(
            """UPDATE users
            SET role = 'admin', email_verified = 1, account_verification_status = 'verified'
            WHERE id = ?""",
            (account["id"],),
        )
        conn.commit()
    finally:
        conn.close()


def main_cli() -> None:
    email = input("Email of the existing account to promote: ")
    confirmation = input("Confirm the email to promote: ")
    if email.strip().lower() != confirmation.strip().lower():
        raise ValueError("Email addresses do not match.")

    promote_account_to_admin(email)
    print(f"Account {email.strip().lower()} is now an administrator.")


if __name__ == "__main__":
    try:
        main_cli()
    except ValueError as error:
        raise SystemExit(str(error))
