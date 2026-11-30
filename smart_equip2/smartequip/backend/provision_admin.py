import getpass

import main


def create_admin_account(email: str, name: str, village: str, phone: str, password: str) -> None:
    normalized_email = email.strip().lower()
    if "@" not in normalized_email or any(character.isspace() for character in normalized_email):
        raise ValueError("Enter a valid email address.")
    if not name.strip() or not village.strip() or not phone.strip():
        raise ValueError("Name, village/location, and phone are required.")
    if len(password) < 12:
        raise ValueError("Administrator passwords must be at least 12 characters.")

    conn = main.get_db_connection()
    existing_user = conn.execute(
        "SELECT id FROM users WHERE LOWER(email) = ?",
        (normalized_email,),
    ).fetchone()
    if existing_user:
        conn.close()
        raise ValueError("That email already belongs to an account; choose a different email.")
    conn.execute(
        """INSERT INTO users (
            name, email, password, role, village, phone,
            email_verified, account_verification_status
        ) VALUES (?, ?, ?, 'admin', ?, ?, 1, 'verified')""",
        (
            name.strip(),
            normalized_email,
            main._hash_password(password),
            village.strip(),
            phone.strip(),
        ),
    )
    conn.commit()
    conn.close()


def main_cli() -> None:
    main.init_db()
    email = input("Administrator email: ").strip()
    name = input("Administrator name: ").strip()
    village = input("Village/location: ").strip()
    phone = input("Phone: ").strip()
    password = getpass.getpass("Password (minimum 12 characters): ")
    confirmation = getpass.getpass("Confirm password: ")
    if password != confirmation:
        raise ValueError("Passwords do not match.")
    if not name or not village or not phone:
        raise ValueError("Name, village/location, and phone are required.")
    create_admin_account(email, name, village, phone, password)
    print(f"Administrator account created for {email.strip().lower()}.")


if __name__ == "__main__":
    try:
        main_cli()
    except ValueError as error:
        raise SystemExit(str(error))
