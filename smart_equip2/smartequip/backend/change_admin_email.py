import os

import main


def _normalize_email(email: str) -> str:
    normalized_email = email.strip().lower()
    if "@" not in normalized_email or any(character.isspace() for character in normalized_email):
        raise ValueError("Enter a valid email address.")
    return normalized_email


def change_admin_email(current_email: str, new_email: str) -> None:
    normalized_current_email = _normalize_email(current_email)
    normalized_new_email = _normalize_email(new_email)
    if normalized_current_email == normalized_new_email:
        raise ValueError("The new email must differ from the current email.")
    if not os.path.isfile(main.DB_PATH):
        raise ValueError("SmartEquip database not found. Start the backend before changing the admin email.")

    conn = main.get_db_connection()
    try:
        administrators = conn.execute(
            "SELECT id FROM users WHERE LOWER(email) = ? AND role = 'admin'",
            (normalized_current_email,),
        ).fetchall()
        if not administrators:
            raise ValueError("No administrator account was found with that email.")
        if len(administrators) > 1:
            raise ValueError("Multiple administrator accounts use that email; resolve the duplicates first.")

        existing_user = conn.execute(
            "SELECT id FROM users WHERE LOWER(email) = ? AND id != ?",
            (normalized_new_email, administrators[0]["id"]),
        ).fetchone()
        if existing_user:
            raise ValueError(
                "That email already belongs to another account. "
                "Run promote_admin.py to give that account administrator access instead."
            )

        conn.execute(
            "UPDATE users SET email = ? WHERE id = ?",
            (normalized_new_email, administrators[0]["id"]),
        )
        conn.execute(
            "UPDATE password_otps SET used = 1 WHERE LOWER(email) = ?",
            (normalized_current_email,),
        )
        conn.commit()
    finally:
        conn.close()


def main_cli() -> None:
    current_email = input("Current administrator email: ")
    new_email = input("New administrator email: ")
    confirmation = input("Confirm new administrator email: ")
    if new_email.strip().lower() != confirmation.strip().lower():
        raise ValueError("Email addresses do not match.")

    change_admin_email(current_email, new_email)
    print(f"Administrator email updated to {new_email.strip().lower()}.")


if __name__ == "__main__":
    try:
        main_cli()
    except ValueError as error:
        raise SystemExit(str(error))
