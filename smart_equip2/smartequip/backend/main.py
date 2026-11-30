"""
SmartEquip 🌾 - Agricultural Equipment Rental and Purchase Platform
Tailored for Bellary (Ballari) & Surrounding Villages (Siruguppa, Kampli, Kurugodu, Hospet, etc.)
Backend REST API built with FastAPI, SQLite, and Pydantic.
"""

from fastapi import FastAPI, HTTPException, Query, status, File, UploadFile, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any, Literal
import sqlite3
import os
import json
import re
import uuid
import base64
import logging
import smtplib
import ssl
from email.message import EmailMessage
import urllib.request
import urllib.error
from urllib.parse import urlencode
from datetime import datetime, date, timedelta
import hashlib
import hmac
import secrets
from dotenv import load_dotenv

DB_PATH = os.path.join(os.path.dirname(__file__), "smartequip.db")
UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "uploads")
PRIVATE_UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "private_uploads")
load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
logger = logging.getLogger("smartequip.notifications")
copilot_logger = logging.getLogger("smartequip.copilot")
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(PRIVATE_UPLOAD_DIR, exist_ok=True)
MAX_OWNER_UPLOAD_BYTES = 10 * 1024 * 1024
DEMO_ENVIRONMENTS = {"development", "test"}


def _demo_mode_enabled() -> bool:
    return os.getenv("APP_ENV", "").strip().lower() in DEMO_ENVIRONMENTS

CATEGORY_DEFAULT_IMAGES = {
    "tractor": "/images/equipment/john_deere_tractor.jpg",
    "harvester": "/images/equipment/claas_combine.jpg",
    "power tiller": "/images/equipment/vst_shakti_tiller.jpg",
    "seed drill": "/images/equipment/monosem_planter.jpg",
    "rotavator": "/images/equipment/rotavator.jpg",
    "sprayer": "/images/equipment/boom_sprayer.jpg",
    "water pump": "/images/equipment/borewell_water_pump.jpg",
}

DEMO_EQUIPMENT_IMAGE_FIXES = (
    ("Claas Crop Tiger 30 Rubber-Track Paddy Harvester", "/images/equipment/claas_combine.jpg"),
    ("Powertrac 9.9HP Power Tiller", "/images/equipment/vst_shakti_tiller.jpg"),
    ("Shakti 11-Tyne Broad Bed Furrow (BBF) Seed Planter", "/images/equipment/monosem_planter.jpg"),
    ("Shaktiman Semi Champion 7ft Heavy Duty Rotavator", "/images/equipment/rotavator.jpg"),
    ("Neptune BS-12 16-ft Horizontal Boom Field Sprayer", "/images/equipment/boom_sprayer.jpg"),
    ("CRI 7.5HP High-Discharge River Canal Lifting Pump", "/images/equipment/borewell_water_pump.jpg"),
)


def _default_equipment_image(category: str) -> str:
    return CATEGORY_DEFAULT_IMAGES.get(
        category.strip().lower(),
        CATEGORY_DEFAULT_IMAGES["tractor"],
    )


app = FastAPI(
    title="SmartEquip Bellary Hub API 🌾",
    description="Agricultural Equipment Rental & Purchase Platform tailored for Bellary district villages",
    version="2.3.0"
)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


JWT_SECRET = os.getenv("SMART_EQUIP_JWT_SECRET", "change-this-in-production")
JWT_ALGORITHM = "HS256"


def _role_alias(role: str) -> str:
    role = role.strip().lower()
    return {"farmer": "renter", "owner": "lender", "equipment_owner": "lender"}.get(role, role)


def _hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 120000)
    return f"pbkdf2_sha256$120000${salt}${digest.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, rounds, salt, digest = stored.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return hmac.compare_digest(password, stored)
        candidate = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), salt.encode(), int(rounds)
        ).hex()
        return hmac.compare_digest(candidate, digest)
    except (ValueError, AttributeError):
        return hmac.compare_digest(password, stored)


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _create_jwt(user_id: int, role: str, token_type: str, minutes: int) -> str:
    header = _b64url(json.dumps({"alg": JWT_ALGORITHM, "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64url(json.dumps({
        "sub": str(user_id),
        "role": _role_alias(role),
        "type": token_type,
        "exp": int((datetime.utcnow() + timedelta(minutes=minutes)).timestamp()),
        "iat": int(datetime.utcnow().timestamp()),
        "jti": uuid.uuid4().hex,
    }, separators=(",", ":")).encode())
    unsigned = f"{header}.{payload}"
    signature = hmac.new(JWT_SECRET.encode(), unsigned.encode(), hashlib.sha256).digest()
    return f"{unsigned}.{_b64url(signature)}"


def _verify_jwt(token: str, token_type: str) -> Dict[str, Any]:
    try:
        header, payload, signature = token.split(".")
        unsigned = f"{header}.{payload}"
        expected = hmac.new(JWT_SECRET.encode(), unsigned.encode(), hashlib.sha256).digest()
        actual = base64.urlsafe_b64decode(signature + "=" * (-len(signature) % 4))
        if not hmac.compare_digest(expected, actual):
            raise ValueError("Invalid signature")
        data = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        if data.get("type") != token_type:
            raise ValueError("Invalid token type")
        if int(data["exp"]) < int(datetime.utcnow().timestamp()):
            raise ValueError("Expired token")
        return data
    except (ValueError, KeyError, json.JSONDecodeError, base64.binascii.Error):
        raise HTTPException(status_code=401, detail="Invalid or expired token.")


def get_current_user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    claims = _verify_jwt(authorization.split(None, 1)[1], "access")
    conn = get_db_connection()
    user = conn.execute("SELECT * FROM users WHERE id = ?", (int(claims["sub"]),)).fetchone()
    conn.close()
    if not user:
        raise HTTPException(status_code=401, detail="User no longer exists.")
    if user["is_active"] == 0:
        raise HTTPException(status_code=403, detail="This account is blocked.")
    if user["role"] in {"renter", "lender", "farmer", "owner"} and not user["email_verified"]:
        raise HTTPException(status_code=403, detail="Verify your email address before signing in.")
    return dict(user)


def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()

    # Users table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        name_kannada TEXT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL,
        village TEXT NOT NULL,
        phone TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        email_verified INTEGER NOT NULL DEFAULT 0,
        account_verification_status TEXT NOT NULL DEFAULT 'pending',
        account_verification_note TEXT,
        account_verification_reviewed_at TIMESTAMP,
        account_verification_reviewed_by INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    cursor.execute("PRAGMA table_info(users)")
    user_columns = {row["name"] for row in cursor.fetchall()}
    if "is_active" not in user_columns:
        cursor.execute("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1")
    if "email_verified" not in user_columns:
        cursor.execute("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0")
    if "account_verification_status" not in user_columns:
        cursor.execute(
            "ALTER TABLE users ADD COLUMN account_verification_status TEXT NOT NULL DEFAULT 'verified'"
        )
    for column, definition in (
        ("account_verification_note", "TEXT"),
        ("account_verification_reviewed_at", "TIMESTAMP"),
        ("account_verification_reviewed_by", "INTEGER"),
    ):
        if column not in user_columns:
            cursor.execute(f"ALTER TABLE users ADD COLUMN {column} {definition}")

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS refresh_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        token_hash TEXT UNIQUE NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS password_otps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL,
        otp TEXT NOT NULL,
        purpose TEXT NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        attempts INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)
    otp_columns = {row["name"] for row in cursor.execute("PRAGMA table_info(password_otps)").fetchall()}
    if "attempts" not in otp_columns:
        cursor.execute("ALTER TABLE password_otps ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0")

    # Equipment table with equipment_subtype field for ALL equipment
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS equipment (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        equipment_subtype TEXT, -- Specific subtype for every category
        description TEXT NOT NULL,
        specifications TEXT,
        location TEXT NOT NULL,
        village TEXT NOT NULL,
        distance_from_bellary TEXT NOT NULL,
        units_available INTEGER DEFAULT 1,
        suitable_crops TEXT,
        rental_price_per_day REAL NOT NULL,
        purchase_price REAL NOT NULL,
        is_available_for_rent BOOLEAN DEFAULT 1,
        is_available_for_purchase BOOLEAN DEFAULT 1,
        image_url TEXT,
        svg_theme TEXT,
        owner_name TEXT,
        owner_phone TEXT,
        owner_id INTEGER,
        approval_status TEXT NOT NULL DEFAULT 'approved',
        approval_note TEXT,
        approval_reviewed_at TIMESTAMP,
        approval_reviewed_by INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (owner_id) REFERENCES users(id)
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS owner_verifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id INTEGER NOT NULL UNIQUE,
        document_type TEXT NOT NULL CHECK (document_type IN ('aadhaar', 'pan', 'farm_registration')),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        stored_file TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TIMESTAMP,
        reviewed_by INTEGER,
        review_note TEXT,
        FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (reviewed_by) REFERENCES users(id)
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS equipment_media (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id INTEGER NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('photo', 'inspection')),
        stored_file TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS seasonal_rates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id INTEGER NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        daily_price REAL NOT NULL CHECK (daily_price > 0),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE,
        CHECK (end_date >= start_date)
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS maintenance_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id INTEGER NOT NULL,
        service_date TEXT NOT NULL,
        details TEXT NOT NULL,
        cost REAL NOT NULL DEFAULT 0 CHECK (cost >= 0),
        next_due_date TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS owner_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        enquiry_id INTEGER NOT NULL,
        owner_id INTEGER NOT NULL,
        amount REAL NOT NULL CHECK (amount > 0),
        paid_at TEXT NOT NULL,
        note TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (enquiry_id) REFERENCES enquiries(id),
        FOREIGN KEY (owner_id) REFERENCES users(id)
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id INTEGER NOT NULL,
        farmer_name TEXT NOT NULL,
        farmer_village TEXT NOT NULL,
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NOT NULL,
        crop_used TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE
    );
    """)

    # Enquiries table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS enquiries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id INTEGER NOT NULL,
        user_id INTEGER,
        owner_id INTEGER,
        request_type TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        village TEXT,
        start_date TEXT,
        rental_days INTEGER,
        estimated_amount REAL,
        status TEXT DEFAULT 'Pending',
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (equipment_id) REFERENCES equipment(id),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (owner_id) REFERENCES users(id)
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS equipment_categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)
    default_categories = (
        "Tractor", "Harvester", "Power tiller", "Seed drill", "Rotavator",
        "Sprayer", "Mini tractor", "Water pump",
    )
    cursor.executemany(
        "INSERT OR IGNORE INTO equipment_categories (name) VALUES (?)",
        [(name,) for name in default_categories],
    )
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS complaints (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        reporter_id INTEGER,
        subject TEXT NOT NULL,
        description TEXT NOT NULL,
        equipment_id INTEGER,
        enquiry_id INTEGER,
        status TEXT NOT NULL DEFAULT 'open'
            CHECK (status IN ('open', 'under_review', 'resolved', 'dismissed')),
        resolution_note TEXT,
        updated_by INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (reporter_id) REFERENCES users(id),
        FOREIGN KEY (equipment_id) REFERENCES equipment(id),
        FOREIGN KEY (enquiry_id) REFERENCES enquiries(id),
        FOREIGN KEY (updated_by) REFERENCES users(id)
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS disputes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        enquiry_id INTEGER NOT NULL,
        opened_by INTEGER NOT NULL,
        summary TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open'
            CHECK (status IN ('open', 'under_review', 'resolved', 'closed')),
        resolution_note TEXT,
        updated_by INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (enquiry_id) REFERENCES enquiries(id),
        FOREIGN KEY (opened_by) REFERENCES users(id),
        FOREIGN KEY (updated_by) REFERENCES users(id)
    );
    """)
    cursor.execute("""
    CREATE UNIQUE INDEX IF NOT EXISTS idx_disputes_one_active_per_booking
    ON disputes(enquiry_id)
    WHERE status IN ('open', 'under_review')
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS equipment_availability (
        equipment_id INTEGER NOT NULL,
        availability_date TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('booked')),
        PRIMARY KEY (equipment_id, availability_date),
        FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS booking_status_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        enquiry_id INTEGER NOT NULL,
        status TEXT NOT NULL,
        message TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE CASCADE
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        enquiry_id INTEGER,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (enquiry_id) REFERENCES enquiries(id)
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS notification_deliveries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        notification_id INTEGER NOT NULL,
        channel TEXT NOT NULL,
        recipient TEXT NOT NULL,
        status TEXT NOT NULL,
        error TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE
    );
    """)
    cursor.execute("""
    CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON notifications(user_id, created_at DESC)
    """)

    # Check and add owner_id to enquiries if not present
    cursor.execute("PRAGMA table_info(enquiries)")
    enq_cols = [c["name"] for c in cursor.fetchall()]
    if "owner_id" not in enq_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN owner_id INTEGER")
    for column, definition in (
        ("proposed_start_date", "TEXT"),
        ("proposed_rental_days", "INTEGER"),
        ("proposed_estimated_amount", "REAL"),
        ("status_updated_at", "TIMESTAMP"),
        ("status_note", "TEXT"),
    ):
        if column not in enq_cols:
            cursor.execute(f"ALTER TABLE enquiries ADD COLUMN {column} {definition}")
    cursor.execute("""
    UPDATE enquiries
    SET status_updated_at = COALESCE(status_updated_at, created_at)
    WHERE status_updated_at IS NULL
    """)
    cursor.execute("""
    INSERT INTO booking_status_history (enquiry_id, status, message, actor_role, created_at)
    SELECT e.id, e.status, COALESCE(e.status_note, 'Existing booking status: ' || e.status),
           'system', COALESCE(e.status_updated_at, e.created_at)
    FROM enquiries e
    WHERE NOT EXISTS (
        SELECT 1 FROM booking_status_history h WHERE h.enquiry_id = e.id
    )
    """)

    cursor.execute("PRAGMA table_info(equipment)")
    equipment_cols = [c["name"] for c in cursor.fetchall()]
    for column, definition in (
        ("is_active", "INTEGER NOT NULL DEFAULT 1"),
        ("is_deleted", "INTEGER NOT NULL DEFAULT 0"),
    ):
        if column not in equipment_cols:
            cursor.execute(f"ALTER TABLE equipment ADD COLUMN {column} {definition}")
    equipment_cols = {c["name"] for c in cursor.execute("PRAGMA table_info(equipment)").fetchall()}
    for column, definition in (
        ("approval_status", "TEXT NOT NULL DEFAULT 'approved'"),
        ("approval_note", "TEXT"),
        ("approval_reviewed_at", "TIMESTAMP"),
        ("approval_reviewed_by", "INTEGER"),
    ):
        if column not in equipment_cols:
            cursor.execute(f"ALTER TABLE equipment ADD COLUMN {column} {definition}")
    equipment_cols = {c["name"] for c in cursor.execute("PRAGMA table_info(equipment)").fetchall()}
    if "distance_from_bellary" not in equipment_cols:
        if "distance_from_bellari" in equipment_cols:
            cursor.execute("ALTER TABLE equipment RENAME COLUMN distance_from_bellari TO distance_from_bellary")
        else:
            cursor.execute("ALTER TABLE equipment ADD COLUMN distance_from_bellary TEXT NOT NULL DEFAULT 'Bellary Region'")

    conn.commit()

    # Seed demo users if empty
    cursor.execute("SELECT COUNT(*) as count FROM users")
    if cursor.fetchone()["count"] == 0 and _demo_mode_enabled():
        demo_users = [
            (
                "Basavaraj Patil",
                "ಬಸವರಾಜ್ ಪಾಟೀಲ್",
                "renter@smartequip.in",
                "renter123",
                "renter",
                "Kurugodu",
                "+91 94482 11223"
            ),
            (
                "Manjunath Gowda",
                "ಮಂಜುನಾಥ್ ಗೌಡ",
                "lender@smartequip.in",
                "lender123",
                "lender",
                "Siruguppa",
                "+91 98450 33445"
            ),
            (
                "Bellary Front Desk Officer",
                "ಬಳ್ಳಾರಿ ಕೇಂದ್ರ ಕಚೇರಿ",
                "frontdesk@smartequip.in",
                "admin123",
                "frontdesk",
                "Bellary City Hub",
                "+91 83922 45000"
            )
        ]
        hashed_demo_users = [
            (name, name_kn, email, _hash_password(password), role, village, phone)
            for name, name_kn, email, password, role, village, phone in demo_users
        ]
        cursor.executemany("""
        INSERT INTO users (
            name, name_kannada, email, password, role, village, phone,
            email_verified, account_verification_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'verified')
        """, hashed_demo_users)
        conn.commit()

    if _demo_mode_enabled():
        cursor.execute("""
        UPDATE users SET email_verified = 1
        WHERE LOWER(email) IN (
            'renter@smartequip.in', 'lender@smartequip.in', 'frontdesk@smartequip.in'
        )
        """)
        conn.commit()

    cursor.execute("SELECT id, password FROM users")
    for user in cursor.fetchall():
        if not str(user["password"]).startswith("pbkdf2_sha256$"):
            cursor.execute("UPDATE users SET password = ? WHERE id = ?", (
                _hash_password(user["password"]), user["id"]
            ))
    conn.commit()

    legacy_demo_admin = cursor.execute(
        "SELECT id, password FROM users WHERE LOWER(email) = ? AND role = 'admin'",
        ("admin@smartequip.in",),
    ).fetchone()
    if legacy_demo_admin and _verify_password("admin123", legacy_demo_admin["password"]):
        cursor.execute("UPDATE users SET is_active = 0 WHERE id = ?", (legacy_demo_admin["id"],))
        conn.commit()
    if not _demo_mode_enabled():
        legacy_demo_users = (
            ("renter@smartequip.in", "renter123"),
            ("lender@smartequip.in", "lender123"),
            ("frontdesk@smartequip.in", "admin123"),
        )
        for email, password in legacy_demo_users:
            user = cursor.execute(
                "SELECT id, password FROM users WHERE LOWER(email) = ?",
                (email,),
            ).fetchone()
            if user and _verify_password(password, user["password"]):
                cursor.execute("UPDATE users SET is_active = 0 WHERE id = ?", (user["id"],))
        conn.commit()

    cursor.executemany("""
    UPDATE equipment
    SET image_url = ?
    WHERE name = ? AND image_url LIKE 'https://images.unsplash.com/%'
    """, [(image_url, name) for name, image_url in DEMO_EQUIPMENT_IMAGE_FIXES])
    conn.commit()

    # Seed demo listings only for an empty database; never replace owner-created inventory.
    cursor.execute("SELECT COUNT(*) as count FROM equipment")
    equipment_count = cursor.fetchone()["count"]
    if equipment_count == 0:
        if not _demo_mode_enabled():
            conn.close()
            return
        demo_equipment = [
            (
                "John Deere 5050D 50HP 4WD Heavy Plowing Tractor",
                "Tractor",
                "4WD Heavy Plowing (4x4)",
                "Heavy-duty 50 HP 4-Wheel Drive diesel tractor equipped with power steering, dual clutch, and 1600kg hydraulic lift. Specially weighted for deep mouldboard plowing, sub-soiling, and laser leveling in Siruguppa black cotton soil.",
                json.dumps({
                    "Subtype": "4WD Heavy Plowing (4x4)",
                    "Engine Power": "50 HP @ 2100 RPM Turbo",
                    "Drive System": "4WD (All Wheel Drive)",
                    "Lifting Capacity": "1600 kg"
                }),
                "Siruguppa, Bellary District",
                "Siruguppa",
                "45 km from Bellary",
                3,
                "Cotton, Paddy, Chilli",
                1500.0,
                825000.0,
                1, 1,
                "/images/equipment/john_deere_tractor.jpg",
                "tractor_johndeere",
                "Manjunath Gowda (ಮಂಜುನಾಥ್ ಗೌಡ)",
                "+91 98450 33445", 2
            ),
            (
                "Claas Crop Tiger 30 Rubber-Track Paddy Harvester",
                "Harvester",
                "Rubber-Track Wetland Paddy Harvester",
                "Specialized rubber-track combine harvester engineered specifically for wetland paddy fields in the Tungabhadra river valley. Navigates soggy soils without sinking, with 98% grain recovery.",
                json.dumps({
                    "Subtype": "Rubber-Track Wetland Paddy Harvester",
                    "Engine Power": "76 HP Diesel Engine",
                    "Drive": "Full Rubber Tracks (Mud Floating)",
                    "Grain Tank": "1200 Liters Capacity"
                }),
                "Siruguppa, Bellary District",
                "Siruguppa",
                "45 km from Bellary",
                2,
                "Wetland Paddy (Rice)",
                3800.0,
                1850000.0,
                1, 1,
                "/images/equipment/claas_combine.jpg",
                "harvester_track",
                "Manjunath Gowda",
                "+91 98450 33445", 2
            ),
            (
                "Powertrac 9.9HP Power Tiller",
                "Power tiller",
                "9.9 HP Compact Paddy Power Tiller",
                "Compact and efficient 9.9 HP power tiller designed for small paddy fields, bund preparation, and interculture in the dry and wet zones of Bellary district.",
                json.dumps({
                    "Subtype": "Compact Paddy Power Tiller",
                    "Engine Power": "9.9 HP 4-Stroke",
                    "Transmission": "Belt and Gear Drive",
                    "Working Width": "Up to 95 cm"
                }),
                "Kampli, Bellary District",
                "Kampli",
                "32 km from Bellary",
                6,
                "Paddy, Cotton, Vegetables",
                780.0,
                145000.0,
                1, 1,
                "/images/equipment/vst_shakti_tiller.jpg",
                "power_tiller",
                "Rudrappa Shettar",
                "+91 94481 77889", 2
            ),
            (
                "Shakti 11-Tyne Broad Bed Furrow (BBF) Seed Planter",
                "Seed drill",
                "Broad Bed Furrow (BBF) Planter",
                "Forms raised broad beds and drainage furrows while concurrently sowing seeds. Protects cotton and groundnut crops from root drowning during heavy Bellary monsoon rains.",
                json.dumps({
                    "Subtype": "Broad Bed Furrow (BBF) Planter",
                    "Tynes": "11 Heavy Tynes with Bed Shaper",
                    "Bed Width": "120 cm Raised Bed",
                    "Drainage": "Dual Water Harvesting Furrows"
                }),
                "Bellary Rural, Bellary District",
                "Halakundi",
                "8 km from Bellary",
                2,
                "Cotton, Groundnut, Soybean",
                480.0,
                98000.0,
                1, 1,
                "/images/equipment/monosem_planter.jpg",
                "drill_bbf",
                "Somappa Nayak",
                "+91 97422 33441", 2
            ),
            (
                "Shaktiman Semi Champion 7ft Heavy Duty Rotavator",
                "Rotavator",
                "7-Foot Heavy Duty Rotavator",
                "Heavy-duty 7-foot rotavator with 54 boron steel L-blades and multi-speed gearbox. Creates a super-fine seedbed in Sandur red loamy soils in a single pass.",
                json.dumps({
                    "Subtype": "7-Foot Heavy Duty Rotavator",
                    "Working Width": "210 cm (7 Feet)",
                    "Blades": "54 L-Type Boron Steel Blades",
                    "Drive Type": "Gear Drive with Multi-speed Box"
                }),
                "Sandur, Bellary District",
                "Sandur",
                "30 km from Bellary",
                3,
                "Paddy, Sugarcane, Cotton, Maize",
                650.0,
                128000.0,
                1, 1,
                "/images/equipment/rotavator.jpg",
                "rotavator_heavy",
                "Vijaykumar Kulkarni",
                "+91 94490 66771", 2
            ),
            (
                "Neptune BS-12 16-ft Horizontal Boom Field Sprayer",
                "Sprayer",
                "16-Foot Motorized Boom Sprayer",
                "High-speed 16-foot folding boom crop sprayer with 100-liter chemical tank and dual-diaphragm electric pump. Essential for chilli and cotton pest control in Siruguppa.",
                json.dumps({
                    "Subtype": "16-Foot Motorized Boom Sprayer",
                    "Tank Capacity": "100 Liters",
                    "Boom Width": "16 Feet Foldable Wing",
                    "Coverage": "Up to 6 Acres / Hour"
                }),
                "Siruguppa, Bellary District",
                "Siruguppa",
                "45 km from Bellary",
                6,
                "Chilli, Cotton, Paddy, Tomato",
                350.0,
                46000.0,
                1, 1,
                "/images/equipment/boom_sprayer.jpg",
                "sprayer_boom",
                "Manjunath Gowda",
                "+91 98450 33445", 2
            ),
            (
                "Mahindra OJA 2127 4WD Orchard & Vineyard Mini Tractor",
                "Tractor",
                "Compact Orchard & Vineyard 4WD",
                "Ultra-compact 27 HP 4-wheel-drive tractor with 36-inch narrow track and 2.2-meter ultra-short turning radius. Engineered for Sandur valley pomegranate, fig, and vineyard inter-row spraying and weed mulching.",
                json.dumps({
                    "Subtype": "Compact Orchard & Vineyard 4WD",
                    "Engine Power": "27 HP 3-Cylinder mDiesel",
                    "Drive System": "4WD (Four Wheel Drive)",
                    "Track Width": "Ultra Narrow 36 inches"
                }),
                "Sandur, Bellary District",
                "Sandur",
                "30 km from Bellary",
                3,
                "Pomegranate, Grapes, Fig, Sugarcane Interculture",
                950.0,
                540000.0,
                1, 1,
                "/images/equipment/mini_tractor.jpg",
                "tractor_mini",
                "Rajashekar Reddy",
                "+91 98800 99887", 2
            ),
            (
                "CRI 7.5HP High-Discharge River Canal Lifting Pump",
                "Water pump",
                "7.5 HP High-Discharge Canal Lift Pump",
                "Heavy-duty 7.5 HP high-discharge pump set built for continuous lifting from the Tungabhadra river and major irrigation canals to elevate water to distant hillside fields.",
                json.dumps({
                    "Subtype": "7.5 HP High-Discharge Canal Lift Pump",
                    "Engine": "7.5 HP Heavy Diesel Water Cooled",
                    "Suction x Delivery": "4 x 4 inches (100 x 100 mm)",
                    "Discharge Rate": "1,10,000 Liters / Hour"
                }),
                "Kampli, Bellary District",
                "Kampli",
                "32 km from Bellary",
                3,
                "Paddy, Sugarcane, Banana",
                450.0,
                64000.0,
                1, 1,
                "/images/equipment/borewell_water_pump.jpg",
                "pump_highflow",
                "Veerabhadrappa",
                "+91 99001 22334", 2
            )
        ]

        cursor.executemany("""
        INSERT INTO equipment (
            name, category, equipment_subtype, description, specifications, location,
            village, distance_from_bellary, units_available, suitable_crops,
            rental_price_per_day, purchase_price, is_available_for_rent,
            is_available_for_purchase, image_url, svg_theme, owner_name, owner_phone, owner_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, demo_equipment)

        conn.commit()
        print(f"Seeded {len(demo_equipment)} Bellary agricultural machinery listings across all major equipment categories.")
        conn.close()
        return

    # Seed equipment if empty
    cursor.execute("SELECT COUNT(*) as count FROM equipment")
    if cursor.fetchone()["count"] == 0:
        demo_equipment = [
            # ====================================================
            # 1. TRACTORS (7 Distinct Types)
            # ====================================================
            (
                "John Deere 5050D 50HP 4WD Heavy Plowing Tractor",
                "Tractor",
                "4WD Heavy Plowing (4x4)",
                "Heavy-duty 50 HP 4-Wheel Drive diesel tractor equipped with power steering, dual clutch, and 1600kg hydraulic lift. Specially weighted for deep mouldboard plowing, sub-soiling, and laser leveling in Siruguppa black cotton soil.",
                json.dumps({
                    "Subtype": "4WD Heavy Plowing (4x4)",
                    "Engine Power": "50 HP @ 2100 RPM Turbo",
                    "Drive System": "4WD (All Wheel Drive)",
                    "Cylinders": "3 Cylinders Turbocharged",
                    "Lifting Capacity": "1600 kg",
                    "Village Hub": "Siruguppa APMC Yard"
                }),
                "Siruguppa, Bellary District",
                "Siruguppa",
                "45 km from Bellary",
                3,
                "Cotton, Paddy, Chilli",
                1500.0,
                825000.0,
                1, 1,
                "/images/equipment/john_deere_tractor.jpg",
                "tractor_johndeere",
                "Manjunath Gowda (ಮಂಜುನಾಥ್ ಗೌಡ)",
                "+91 98450 33445", 2
            ),
            (
                "Mahindra 575 DI Sarpanch 45HP 2WD Multi-Purpose Tractor",
                "Tractor",
                "2WD Multi-Purpose Utility",
                "Classic 45 HP 4-cylinder multi-purpose farm tractor. Renowned across Kampli for extraordinary fuel economy with rotavator, cultivator, disc harrow, and general field leveling. Oil-immersed disc brakes.",
                json.dumps({
                    "Subtype": "2WD Multi-Purpose Farm Tractor",
                    "Engine Power": "45 HP @ 1900 RPM",
                    "Drive System": "2WD (Rear Wheel Drive)",
                    "Lifting Capacity": "1500 kg",
                    "Village Hub": "Kampli Sugar Factory Cross"
                }),
                "Kampli, Bellary District",
                "Kampli",
                "32 km from Bellary",
                4,
                "Paddy, Sugarcane, Banana, Chilli",
                1350.0,
                695000.0,
                1, 1,
                "/images/equipment/mahindra_tractor.jpg",
                "tractor_mahindra",
                "Rudrappa Shettar",
                "+91 94481 77889", 2
            ),
            (
                "Kubota MU4501 4WD Wetland Paddy Puddling Tractor",
                "Tractor",
                "Wetland Paddy Puddling (Cage Wheels)",
                "Japanese engineered 45 HP 4WD tractor designed specifically for wet paddy puddling in the Tungabhadra river valley. Equipped with dual-cone waterproof mechanical seals and attachable steel paddle cage wheels that eliminate mud sticking.",
                json.dumps({
                    "Subtype": "Wetland Paddy Puddler (Cage Wheels)",
                    "Engine Power": "45 HP 4-Valve E-CDIS Engine",
                    "Drive System": "4WD with High Ground Clearance",
                    "Puddling Kit": "Paddle Cage Wheels Included",
                    "Village Hub": "Kampli River Road"
                }),
                "Kampli, Bellary District",
                "Kampli",
                "32 km from Bellary",
                3,
                "Wetland Paddy (Rice)",
                1600.0,
                890000.0,
                1, 1,
                "/images/equipment/kubota_tractor.jpg",
                "tractor_kubota",
                "Veerabhadrappa",
                "+91 99001 22334", 2
            ),
            (
                "Swaraj 855 FE 55HP High-Torque Hard Soil Deep Tiller",
                "Tractor",
                "High-Torque Hard Soil Deep Tiller",
                "Legendary 55 HP tractor with 3478cc high-displacement engine. Unbeatable pulling torque in Kurugodu black cotton soils during hardpan summer tilling, 9-tyne cultivator operations, and direct threshing.",
                json.dumps({
                    "Subtype": "High-Torque Deep Tillage Tractor",
                    "Engine Power": "55 HP @ 2000 RPM",
                    "Cylinders": "3 Cylinders 3478 cc High Torque",
                    "Lifting Capacity": "2000 kg Heavy-Duty",
                    "Village Hub": "Kurugodu Main Bus Stand"
                }),
                "Kurugodu, Bellary District",
                "Kurugodu",
                "24 km from Bellary",
                2,
                "Cotton, Chilli, Maize, Sunflower",
                1550.0,
                840000.0,
                1, 1,
                "/images/equipment/swaraj_tractor.jpg",
                "tractor_swaraj",
                "Sharanappa Goudar",
                "+91 97400 55667", 2
            ),
            (
                "Eicher 557 Heavy Haulage & APMC Transport 50HP Tractor",
                "Tractor",
                "Heavy Haulage & APMC Transport",
                "Specialized 50 HP haulage tractor with air-cooled fuel-efficient engine, reinforced rear axle, and heavy-duty hitch. The top choice in Tekkalakote and Siruguppa for transporting 10-12 ton sugarcane trolleys and cotton bails to market.",
                json.dumps({
                    "Subtype": "Heavy Haulage & Transport Tractor",
                    "Engine Power": "50 HP Air Cooled Engine",
                    "Haulage Rating": "Up to 12 Ton Trolley Capacity",
                    "Village Hub": "Tekkalakote Market Yard"
                }),
                "Tekkalakote, Bellary District",
                "Tekkalakote",
                "40 km from Bellary",
                3,
                "Sugarcane Haulage, Paddy Bags, Cotton Bails",
                1400.0,
                760000.0,
                1, 1,
                "/images/equipment/powertrac_tractor.jpg",
                "tractor_eicher",
                "Kotresh Doddamani",
                "+91 99455 66778", 2
            ),
            (
                "Powertrac Euro 50 Next Heavy Rotavator Specialist Tractor",
                "Tractor",
                "Rotavator & PTO Specialist",
                "52 HP tractor engineered with dual-clutch independent multi-speed PTO (540 & 1000 RPM) and Sensi-1 hydraulic control. Produces fine pulverized seedbed with 7-foot rotavators in a single pass across Moka fields.",
                json.dumps({
                    "Subtype": "Rotavator & Fine Seedbed Specialist",
                    "Engine Power": "52 HP 3-Cylinder AVL Technology",
                    "PTO System": "Dual Clutch Multi-Speed & Reverse PTO",
                    "Village Hub": "Moka Raitha Samparka Kendra"
                }),
                "Moka, Bellary District",
                "Moka",
                "18 km from Bellary",
                2,
                "Bengal Gram, Sunflower, Maize, Cotton",
                1450.0,
                795000.0,
                1, 1,
                "/images/equipment/powertrac_tractor.jpg",
                "tractor_powertrac",
                "Hampanna Badiger",
                "+91 97311 88990", 2
            ),
            (
                "Mahindra OJA 2127 4WD Orchard & Vineyard Mini Tractor",
                "Tractor",
                "Compact Orchard & Vineyard 4WD",
                "Ultra-compact 27 HP 4-wheel-drive tractor with 36-inch narrow track and 2.2-meter ultra-short turning radius. Engineered for Sandur valley pomegranate, fig, and vineyard inter-row spraying and weed mulching.",
                json.dumps({
                    "Subtype": "Compact Orchard & Vineyard 4WD",
                    "Engine Power": "27 HP 3-Cylinder mDiesel",
                    "Drive System": "4WD (Four Wheel Drive)",
                    "Track Width": "Ultra Narrow 36 inches",
                    "Village Hub": "Sandur Orchard Cooperative"
                }),
                "Sandur, Bellary District",
                "Sandur",
                "30 km from Bellary",
                3,
                "Pomegranate, Grapes, Fig, Sugarcane Interculture",
                950.0,
                540000.0,
                1, 1,
                "/images/equipment/mini_tractor.jpg",
                "tractor_mini",
                "Rajashekar Reddy",
                "+91 98800 99887", 2
            ),

            # ====================================================
            # 2. HARVESTERS (3 Distinct Types)
            # ====================================================
            (
                "Claas Crop Tiger 30 Rubber-Track Paddy Harvester",
                "Harvester",
                "Rubber-Track Wetland Paddy Harvester",
                "Specialized rubber-track combine harvester engineered specifically for wetland paddy fields in the Tungabhadra river valley. Navigates soggy soils without sinking, with 98% grain recovery.",
                json.dumps({
                    "Subtype": "Rubber-Track Wetland Paddy Harvester",
                    "Engine Power": "76 HP Diesel Engine",
                    "Drive": "Full Rubber Tracks (Mud Floating)",
                    "Cutter Bar Width": "7.2 Feet Wide",
                    "Grain Tank": "1200 Liters Capacity",
                    "Village Hub": "Siruguppa Tungabhadra Basin"
                }),
                "Siruguppa, Bellary District",
                "Siruguppa",
                "45 km from Bellary",
                2,
                "Wetland Paddy (Rice)",
                3800.0,
                1850000.0,
                1, 1,
                "/images/equipment/claas_combine.jpg",
                "harvester_track",
                "Manjunath Gowda",
                "+91 98450 33445", 2
            ),
            (
                "Preet 987 Self-Propelled Multi-Crop Combine Harvester",
                "Harvester",
                "Multi-Crop Self-Propelled Combine",
                "Heavy-duty multi-crop wheeled combine harvester with 14-foot cutter bar, double blower cleaning fan, and hydraulic grain unloading auger. Best suited for maize, sunflower, soybean, and bengal gram harvesting.",
                json.dumps({
                    "Subtype": "Multi-Crop Self-Propelled Combine",
                    "Engine Power": "101 HP 6-Cylinder Engine",
                    "Cutter Bar Width": "14 Feet Large Header",
                    "Grain Unloader": "High Speed Auger Pipe",
                    "Village Hub": "Kampli APMC Yard"
                }),
                "Kampli, Bellary District",
                "Kampli",
                "32 km from Bellary",
                2,
                "Maize, Sunflower, Bengal Gram, Soya",
                4200.0,
                2350000.0,
                1, 1,
                "/images/equipment/combine_harvester.jpg",
                "harvester_combine",
                "Veerabhadrappa",
                "+91 99001 22334", 2
            ),
            (
                "Kubota DC-68G Compact Track Rice Harvester",
                "Harvester",
                "Compact Track Rice Harvester",
                "Agile, fuel-efficient compact tracked combine designed for small terraced plots and medium canal basins in Kurugodu. Quick turning radius and low grain loss.",
                json.dumps({
                    "Subtype": "Compact Track Rice Harvester",
                    "Engine Power": "68 HP Direct Injection Turbo",
                    "Cutter Width": "6.5 Feet",
                    "Operating Speed": "1.8 m/sec Fast Harvest",
                    "Village Hub": "Kurugodu Canal Crossing"
                }),
                "Kurugodu, Bellary District",
                "Kurugodu",
                "24 km from Bellary",
                1,
                "Paddy, Wheat, Barley",
                3400.0,
                1620000.0,
                1, 1,
                "/images/equipment/paddy_harvester.jpg",
                "harvester_compact",
                "Basavaraj Patil",
                "+91 94482 11223", 1
            ),

            # ====================================================
            # 3. POWER TILLERS (3 Distinct Types)
            # ====================================================
            (
                "VST Shakti 130 DI 13HP Wetland Rotary Power Tiller",
                "Power tiller",
                "13 HP Wetland Rotary Tiller",
                "Lightweight, powerful single-cylinder 13 HP diesel tiller with 18-blade rotary tiller. Indispensable for small farmers in Kurugodu for vegetable inter-cultivation and paddy wet tilling.",
                json.dumps({
                    "Subtype": "13 HP Wetland Rotary Tiller",
                    "Engine Power": "13 HP @ 2400 RPM",
                    "Tilling Width": "600 mm Rotary",
                    "Blades": "18 Rotary Tilling Blades",
                    "Village Hub": "Kurugodu South Colony"
                }),
                "Kurugodu, Bellary District",
                "Kurugodu",
                "24 km from Bellary",
                5,
                "Paddy, Chilli, Vegetables, Onion",
                550.0,
                195000.0,
                1, 1,
                "/images/equipment/vst_shakti_tiller.jpg",
                "tiller_rotary",
                "Basavaraj Patil",
                "+91 94482 11223", 1
            ),
            (
                "Mega T 15 DI Deluxe Power Tiller with Seat & Trailer",
                "Power tiller",
                "15 HP Heavy Soil Tiller with Seat",
                "Heavy-duty 15 HP water-cooled tiller with operator riding seat attachment and tipping trailer hitch. Excellent for deep dry soil furrowing and nursery bed preparation.",
                json.dumps({
                    "Subtype": "15 HP Heavy Soil Tiller with Seat",
                    "Engine Power": "15 HP High Output",
                    "Attachments": "Driver Riding Seat & Furrower",
                    "Blades": "20 Hardened High Carbon Blades",
                    "Village Hub": "Tekkalakote Market Road"
                }),
                "Tekkalakote, Bellary District",
                "Tekkalakote",
                "40 km from Bellary",
                3,
                "Paddy, Groundnut, Cotton, Pulses",
                650.0,
                225000.0,
                1, 1,
                "/images/equipment/power_tiller.jpg",
                "tiller_seated",
                "Kotresh Doddamani",
                "+91 99455 66778", 2
            ),
            (
                "KisanKraft 7HP Compact Inter-Row Power Weeder",
                "Power tiller",
                "Compact Inter-Row Power Weeder",
                "Compact 7 HP petrol/diesel mini rotary weeder designed for inter-row de-weeding and soil aeration between cotton, chilli, and maize standing crops.",
                json.dumps({
                    "Subtype": "Compact Inter-Row Power Weeder",
                    "Engine Power": "7 HP 4-Stroke Engine",
                    "Weeding Width": "350 - 550 mm Adjustable",
                    "Weight": "72 kg Highly Portable",
                    "Village Hub": "Halakundi Village Center"
                }),
                "Halakundi, Bellary District",
                "Halakundi",
                "12 km from Bellary",
                4,
                "Chilli, Cotton, Tomato, Vegetables",
                400.0,
                68000.0,
                1, 1,
                "/images/equipment/mini_power_weeder.jpg",
                "tiller_weeder",
                "Somappa Nayak",
                "+91 97422 33441", 2
            ),

            # ====================================================
            # 4. SEED DRILLS (3 Distinct Types)
            # ====================================================
            (
                "National Agro Zero-Till 9-Row Seed-Cum-Fertilizer Drill",
                "Seed drill",
                "9-Row Zero-Till Seed Drill",
                "Precision 9-row zero-till sowing machine. Seeds bengal gram, groundnut, and wheat straight into unplowed crop residue, cutting fuel costs by 60% in Moka dryland farming.",
                json.dumps({
                    "Subtype": "9-Row Zero-Till Seed Drill",
                    "Working Rows": "9 Tyne Inverted-T Coulters",
                    "Row Spacing": "Adjustable 7-9 inches",
                    "Fertilizer Box": "50 kg Stainless Steel Hopper",
                    "Village Hub": "Moka Raitha Samparka Kendra"
                }),
                "Moka, Bellary District",
                "Moka",
                "18 km from Bellary",
                4,
                "Bengal Gram, Sunflower, Maize, Wheat",
                400.0,
                82000.0,
                1, 1,
                "/images/equipment/monosem_planter.jpg",
                "drill_zerotill",
                "Hampanna Badiger",
                "+91 97311 88990", 2
            ),
            (
                "Dasmesh Multi-Crop Precision Pneumatic Planter",
                "Seed drill",
                "Precision Multi-Crop Planter",
                "Advanced pneumatic disc planter that dispenses exact single seeds at uniform spacing and depth. The gold standard for hybrid BT Cotton, maize, and sunflower sowing in Sirigeri.",
                json.dumps({
                    "Subtype": "Precision Multi-Crop Planter",
                    "Metering": "Pneumatic Disc Singulation",
                    "Rows": "6 Rows with Marker Arm",
                    "Depth Control": "Gauge Wheel 1-3 inches",
                    "Village Hub": "Sirigeri Gram Panchayat Cross"
                }),
                "Sirigeri, Bellary District",
                "Sirigeri",
                "36 km from Bellary",
                2,
                "Cotton, Maize, Groundnut",
                500.0,
                115000.0,
                1, 1,
                "/images/equipment/monosem_planter.jpg",
                "drill_planter",
                "Nagaraj Swamy",
                "+91 98440 44556", 2
            ),
            (
                "Shakti 11-Tyne Broad Bed Furrow (BBF) Seed Planter",
                "Seed drill",
                "Broad Bed Furrow (BBF) Planter",
                "Forms raised broad beds and drainage furrows while concurrently sowing seeds. Protects cotton and groundnut crops from root drowning during heavy Bellary monsoon rains.",
                json.dumps({
                    "Subtype": "Broad Bed Furrow (BBF) Planter",
                    "Tynes": "11 Heavy Tynes with Bed Shaper",
                    "Bed Width": "120 cm Raised Bed",
                    "Drainage": "Dual Water Harvesting Furrows",
                    "Village Hub": "Bellary Rural Center"
                }),
                "Bellary Rural, Bellary District",
                "Halakundi",
                "8 km from Bellary",
                2,
                "Cotton, Groundnut, Soybean",
                480.0,
                98000.0,
                1, 1,
                "/images/equipment/monosem_planter.jpg",
                "drill_bbf",
                "Somappa Nayak",
                "+91 97422 33441", 2
            ),

            # ====================================================
            # 5. ROTAVATORS (3 Distinct Types)
            # ====================================================
            (
                "Shaktiman Semi Champion 7ft Heavy Duty Rotavator",
                "Rotavator",
                "7-Foot Heavy Duty Rotavator",
                "Heavy-duty 7-foot rotavator with 54 boron steel L-blades and multi-speed gearbox. Creates a super-fine seedbed in Sandur red loamy soils in a single pass.",
                json.dumps({
                    "Subtype": "7-Foot Heavy Duty Rotavator",
                    "Working Width": "210 cm (7 Feet)",
                    "Blades": "54 L-Type Boron Steel Blades",
                    "Drive Type": "Gear Drive with Multi-speed Box",
                    "Village Hub": "Sandur Mining Road Junction"
                }),
                "Sandur, Bellary District",
                "Sandur",
                "30 km from Bellary",
                3,
                "Paddy, Sugarcane, Cotton, Maize",
                650.0,
                128000.0,
                1, 1,
                "/images/equipment/rotavator.jpg",
                "rotavator_heavy",
                "Vijaykumar Kulkarni",
                "+91 94490 66771", 2
            ),
            (
                "Maschio Gaspardo Virat 6ft Waterproof Puddling Rotavator",
                "Rotavator",
                "6-Foot Paddy Puddling Rotavator",
                "Italian engineered heavy-duty 6ft rotavator with duo-cone mechanical waterproof seals. Highly durable for continuous paddy puddling in Halakundi village without water entering bearings.",
                json.dumps({
                    "Subtype": "6-Foot Paddy Puddling Rotavator",
                    "Working Width": "185 cm (6 Feet)",
                    "Blades": "42 C-Type Boron Blades",
                    "Seals": "Duo-Cone Waterproof Mud Seals",
                    "Village Hub": "Halakundi Village Center"
                }),
                "Halakundi, Bellary District",
                "Halakundi",
                "12 km from Bellary",
                3,
                "Wetland Paddy, Chilli, Groundnut",
                600.0,
                118000.0,
                1, 1,
                "/images/equipment/kuhn_rotavator.jpg",
                "rotavator_puddler",
                "Somappa Nayak",
                "+91 97422 33441", 2
            ),
            (
                "Fieldking 5ft Compact Orchard & Vegetable Rotavator",
                "Rotavator",
                "5-Foot Compact Orchard Rotavator",
                "Narrow 5-foot rotary tiller designed for small HP tractors (30-40 HP) working inside pomegranate, fig, and vineyard tree rows in Sandur.",
                json.dumps({
                    "Subtype": "5-Foot Compact Orchard Rotavator",
                    "Working Width": "150 cm (5 Feet)",
                    "Blades": "36 Blades Low Soil Drag",
                    "Tractor Req": "30-40 HP Compatible",
                    "Village Hub": "Sandur Orchard Cooperative"
                }),
                "Sandur, Bellary District",
                "Sandur",
                "30 km from Bellary",
                2,
                "Pomegranate, Grapes, Fig, Vegetables",
                500.0,
                98000.0,
                1, 1,
                "/images/equipment/howard_rotavator.jpg",
                "rotavator_compact",
                "Rajashekar Reddy",
                "+91 98800 99887", 2
            ),

            # ====================================================
            # 6. SPRAYERS (3 Distinct Types)
            # ====================================================
            (
                "Neptune BS-12 16-ft Horizontal Boom Field Sprayer",
                "Sprayer",
                "16-Foot Motorized Boom Sprayer",
                "High-speed 16-foot folding boom crop sprayer with 100-liter chemical tank and dual-diaphragm electric pump. Essential for Guntur-style intensive chilli and cotton pest control in Siruguppa.",
                json.dumps({
                    "Subtype": "16-Foot Motorized Boom Sprayer",
                    "Tank Capacity": "100 Liters",
                    "Boom Width": "16 Feet Foldable Wing",
                    "Nozzles": "12 Brass Mist Cones",
                    "Coverage": "Up to 6 Acres / Hour",
                    "Village Hub": "Siruguppa Agro Center"
                }),
                "Siruguppa, Bellary District",
                "Siruguppa",
                "45 km from Bellary",
                6,
                "Chilli, Cotton, Paddy, Tomato",
                350.0,
                46000.0,
                1, 1,
                "/images/equipment/boom_sprayer.jpg",
                "sprayer_boom",
                "Manjunath Gowda",
                "+91 98450 33445", 2
            ),
            (
                "ASPEE HTP 500-Liter Tractor-Mounted Power Sprayer",
                "Sprayer",
                "500-Liter Tractor-Mounted HTP Sprayer",
                "Large 500-liter poly-tank sprayer driven by tractor PTO with 50-meter heavy hose reel and twin spray guns. Covers high-canopy horticultural plantations and large chilli holdings in Kampli.",
                json.dumps({
                    "Subtype": "500-Liter Tractor-Mounted HTP Sprayer",
                    "Tank Capacity": "500 Liters Polyethylene",
                    "Pressure Pump": "Triple Piston HTP 35 kg/cm2",
                    "Hose Reel": "50 Meters Heavy Braided",
                    "Village Hub": "Kampli River Road"
                }),
                "Kampli, Bellary District",
                "Kampli",
                "32 km from Bellary",
                4,
                "Chilli, Banana, Cotton, Pomegranate",
                450.0,
                78000.0,
                1, 1,
                "/images/equipment/tractor_mounted_sprayer.jpg",
                "sprayer_htp",
                "Shivakumar Meti",
                "+91 99160 55443", 2
            ),
            (
                "Mitra Bullet Orchard Mist Spray Gun 200L Unit",
                "Sprayer",
                "Orchard High-Pressure Mist Gun",
                "Specialized turbo air-assisted mist sprayer with ceramic high-pressure nozzle gun for deep penetration into dense fruit tree canopies and vegetable pergolas.",
                json.dumps({
                    "Subtype": "Orchard High-Pressure Mist Gun",
                    "Tank Capacity": "200 Liters",
                    "Spray Reach": "Up to 25 Feet Vertical Throw",
                    "Pressure": "40 Bar High Atomization",
                    "Village Hub": "Sandur Orchard Cooperative"
                }),
                "Sandur, Bellary District",
                "Sandur",
                "30 km from Bellary",
                2,
                "Pomegranate, Grapes, Fig, Mango",
                400.0,
                62000.0,
                1, 1,
                "/images/equipment/orchard_mist_sprayer.jpg",
                "sprayer_mist",
                "Rajashekar Reddy",
                "+91 98800 99887", 2
            ),

            # ====================================================
            # 7. WATER PUMPS (3 Distinct Types)
            # ====================================================
            (
                "Kirloskar 5HP High-Head Diesel Irrigation Pump",
                "Water pump",
                "5 HP High-Head Diesel Pump",
                "Portable 5 HP self-priming 4-stroke diesel engine coupled to a high-volume centrifugal pump. Critical for canal and borewell lifting during summer water shortages in Kudligi dry belt.",
                json.dumps({
                    "Subtype": "5 HP High-Head Diesel Pump",
                    "Engine": "5 HP Kirloskar Diesel Engine",
                    "Suction x Delivery": "3 x 3 inches (80 x 80 mm)",
                    "Discharge Rate": "60,000 Liters / Hour",
                    "Head": "18 - 28 Meters High Lift",
                    "Village Hub": "Kudligi Taluk APMC"
                }),
                "Kudligi, Bellary District",
                "Kudligi",
                "65 km from Bellary",
                8,
                "Groundnut, Sunflower, Maize, Cotton",
                300.0,
                38500.0,
                1, 1,
                "/images/equipment/borewell_water_pump.jpg",
                "pump_diesel",
                "Devendrappa",
                "+91 94489 33221", 2
            ),
            (
                "CRI 7.5HP High-Discharge River Canal Lifting Pump",
                "Water pump",
                "7.5 HP High-Discharge Canal Lift Pump",
                "Heavy-duty 7.5 HP high-discharge pump set built for continuous lifting from the Tungabhadra river and major irrigation canals to elevate water to distant hillside fields.",
                json.dumps({
                    "Subtype": "7.5 HP High-Discharge Canal Lift Pump",
                    "Engine": "7.5 HP Heavy Diesel Water Cooled",
                    "Suction x Delivery": "4 x 4 inches (100 x 100 mm)",
                    "Discharge Rate": "1,10,000 Liters / Hour",
                    "Village Hub": "Kampli Riverbed Pumping Station"
                }),
                "Kampli, Bellary District",
                "Kampli",
                "32 km from Bellary",
                3,
                "Paddy, Sugarcane, Banana",
                450.0,
                64000.0,
                1, 1,
                "/images/equipment/borewell_water_pump.jpg",
                "pump_highflow",
                "Veerabhadrappa",
                "+91 99001 22334", 2
            ),
            (
                "Honda 3.5HP Lightweight Portable Wheelbarrow Water Pump",
                "Water pump",
                "3.5 HP Portable Wheelbarrow Pump",
                "Ultra-portable 3.5 HP OHV petrol/kerosene pump mounted on a two-wheeled wheelbarrow trolley. Can be pushed by one person directly to open well bunds or farm trenches.",
                json.dumps({
                    "Subtype": "3.5 HP Portable Wheelbarrow Pump",
                    "Engine": "3.5 HP Honda 4-Stroke OHV",
                    "Weight": "28 kg Ultra-Portable Frame",
                    "Discharge Rate": "35,000 Liters / Hour",
                    "Village Hub": "Moka Village Nursery"
                }),
                "Moka, Bellary District",
                "Moka",
                "18 km from Bellary",
                4,
                "Vegetables, Chilli Nursery, Drip Backup",
                250.0,
                29500.0,
                1, 1,
                "/images/equipment/borewell_water_pump.jpg",
                "pump_portable",
                "Hampanna Badiger",
                "+91 97311 88990", 2
            )
        ]

        cursor.executemany("""
        INSERT INTO equipment (
            name, category, equipment_subtype, description, specifications, location,
            village, distance_from_bellary, units_available, suitable_crops,
            rental_price_per_day, purchase_price, is_available_for_rent,
            is_available_for_purchase, image_url, svg_theme, owner_name, owner_phone, owner_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, demo_equipment)

        conn.commit()
        print(f"Seeded {len(demo_equipment)} Bellary agricultural machinery listings across all equipment categories with distinct subtypes.")

    cursor.execute("SELECT DISTINCT category FROM equipment WHERE TRIM(category) != ''")
    existing_categories = [row["category"].strip() for row in cursor.fetchall()]
    default_categories = (
        "Tractor", "Harvester", "Power tiller", "Seed drill", "Rotavator",
        "Sprayer", "Mini tractor", "Water pump",
    )
    for category_name in dict.fromkeys((*default_categories, *existing_categories)):
        cursor.execute(
            "INSERT OR IGNORE INTO equipment_categories (name) VALUES (?)",
            (category_name,),
        )

    conn.commit()
    conn.close()


@app.on_event("startup")
def on_startup():
    init_db()


class UserLogin(BaseModel):
    email: str
    password: str


class UserRegister(BaseModel):
    name: str = Field(..., min_length=2)
    name_kannada: Optional[str] = None
    email: str = Field(..., min_length=5)
    password: str = Field(..., min_length=4)
    role: str = "renter" # 'renter' or 'lender'
    village: str = "Bellary"
    phone: str = Field(..., min_length=8)


class UploadPayload(BaseModel):
    image_base64: Optional[str] = None
    filename: Optional[str] = None
    mime_type: Optional[str] = None


class OwnerVerificationSubmission(BaseModel):
    document_type: Literal["aadhaar", "pan", "farm_registration"]
    filename: str = Field(..., min_length=1, max_length=255)
    mime_type: str
    file_base64: str


class OwnerVerificationReview(BaseModel):
    status: Literal["approved", "rejected"]
    note: Optional[str] = Field(default=None, max_length=500)


class OwnerMediaUpload(BaseModel):
    kind: Literal["photo", "inspection"]
    filename: str = Field(..., min_length=1, max_length=255)
    mime_type: str
    file_base64: str


class EquipmentUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=3)
    category: Optional[str] = None
    equipment_subtype: Optional[str] = None
    description: Optional[str] = Field(default=None, min_length=10)
    village: Optional[str] = None
    rental_price_per_day: Optional[float] = Field(default=None, gt=0)
    purchase_price: Optional[float] = Field(default=None, gt=0)
    units_available: Optional[int] = Field(default=None, ge=1)
    suitable_crops: Optional[str] = None
    specifications: Optional[Dict[str, Any]] = None
    image_url: Optional[str] = None


class EquipmentActiveUpdate(BaseModel):
    is_active: bool


class SeasonalRateCreate(BaseModel):
    start_date: str
    end_date: str
    daily_price: float = Field(..., gt=0)


class MaintenanceCreate(BaseModel):
    service_date: str
    details: str = Field(..., min_length=3, max_length=1000)
    cost: float = Field(default=0, ge=0)
    next_due_date: Optional[str] = None


class OwnerPaymentCreate(BaseModel):
    enquiry_id: int
    amount: float = Field(..., gt=0)
    paid_at: str
    note: Optional[str] = Field(default=None, max_length=500)


class DemoLogin(BaseModel):
    role: str


class RefreshRequest(BaseModel):
    refresh_token: str


class OTPRequest(BaseModel):
    email: str
    purpose: Literal["verify_email", "reset_password"] = "reset_password"


class OTPVerify(BaseModel):
    email: str
    otp: str
    purpose: Literal["verify_email", "reset_password"]
    new_password: Optional[str] = Field(default=None, min_length=8)


class AccountStatusUpdate(BaseModel):
    is_active: bool


class AccountVerificationUpdate(BaseModel):
    status: Literal["pending", "verified", "rejected"]
    note: Optional[str] = Field(default=None, max_length=500)


class ListingReviewUpdate(BaseModel):
    status: Literal["approved", "rejected"]
    note: Optional[str] = Field(default=None, max_length=500)


class ComplaintCreate(BaseModel):
    subject: str = Field(..., min_length=3, max_length=160)
    description: str = Field(..., min_length=10, max_length=4000)
    equipment_id: Optional[int] = Field(default=None, gt=0)
    enquiry_id: Optional[int] = Field(default=None, gt=0)


class ComplaintUpdate(BaseModel):
    status: Literal["open", "under_review", "resolved", "dismissed"]
    resolution_note: Optional[str] = Field(default=None, max_length=2000)


class DisputeCreate(BaseModel):
    enquiry_id: int = Field(..., gt=0)
    summary: str = Field(..., min_length=10, max_length=4000)


class DisputeUpdate(BaseModel):
    status: Literal["open", "under_review", "resolved", "closed"]
    resolution_note: Optional[str] = Field(default=None, max_length=2000)


class EquipmentCategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)


class EquipmentCategoryStatusUpdate(BaseModel):
    is_active: bool


class UserResponse(BaseModel):
    id: int
    name: str
    name_kannada: Optional[str] = None
    email: str
    role: str
    village: str
    phone: str
    is_active: Optional[bool] = True
    email_verified: Optional[bool] = False
    account_verification_status: Optional[str] = "pending"
    account_verification_note: Optional[str] = None
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None


class EquipmentCreate(BaseModel):
    name: str = Field(..., min_length=3)
    category: str
    equipment_subtype: Optional[str] = None
    description: str = Field(..., min_length=10)
    village: str
    rental_price_per_day: float = Field(..., gt=0)
    purchase_price: float = Field(..., gt=0)
    units_available: int = Field(default=1, ge=1)
    suitable_crops: Optional[str] = "Paddy, Cotton, Chilli"
    specifications: Optional[Dict[str, Any]] = None
    svg_theme: Optional[str] = "tractor"
    image_url: Optional[str] = None
    owner_name: str
    owner_phone: str


class EquipmentResponse(BaseModel):
    id: int
    name: str
    category: str
    equipment_subtype: Optional[str] = None
    description: str
    specifications: Optional[Dict[str, Any]] = None
    location: str
    village: str
    distance_from_bellary: str
    units_available: int
    suitable_crops: Optional[str] = None
    rental_price_per_day: float
    purchase_price: float
    is_available_for_rent: bool
    is_available_for_purchase: bool
    image_url: Optional[str] = None
    svg_theme: Optional[str] = None
    owner_name: Optional[str] = None
    owner_phone: Optional[str] = None
    owner_id: Optional[int] = None
    created_at: Optional[str] = None
    is_active: Optional[bool] = True
    is_deleted: Optional[bool] = False
    approval_status: Literal["pending", "approved", "rejected"] = "approved"
    approval_note: Optional[str] = None
    photos: List[str] = Field(default_factory=list)
    owner_verification_status: Literal["not_submitted", "pending", "approved", "rejected"] = "not_submitted"


class EnquiryCreate(BaseModel):
    equipment_id: int
    user_id: Optional[int] = None
    request_type: str
    customer_name: str
    phone: str
    village: Optional[str] = "Bellary Region"
    start_date: Optional[str] = None
    rental_days: Optional[int] = None
    notes: Optional[str] = None


class AvailabilityUpdate(BaseModel):
    owner_id: int
    start_date: str
    end_date: str
    status: Literal["booked", "available"]


class EnquiryWorkflow(BaseModel):
    actor_id: int
    actor_role: Literal["renter", "lender", "frontdesk"]
    action: Literal[
        "accept", "decline", "propose", "confirm_proposal", "decline_proposal",
        "cancel", "dispatch", "complete"
    ]
    proposed_start_date: Optional[str] = None
    proposed_rental_days: Optional[int] = None
    note: Optional[str] = None


class BookingStatusHistoryItem(BaseModel):
    status: str
    message: str
    actor_role: str
    created_at: str


class ReviewCreate(BaseModel):
    farmer_name: str
    farmer_village: str
    rating: int = Field(ge=1, le=5)
    comment: str
    crop_used: Optional[str] = None

class ReviewResponse(BaseModel):
    id: int
    equipment_id: int
    farmer_name: str
    farmer_village: str
    rating: int
    comment: str
    crop_used: Optional[str] = None
    created_at: str



class EnquiryResponse(BaseModel):
    id: int
    equipment_id: int
    user_id: Optional[int] = None
    owner_id: Optional[int] = None
    request_type: str
    customer_name: str
    phone: str
    village: Optional[str] = None
    start_date: Optional[str] = None
    rental_days: Optional[int] = None
    estimated_amount: float
    status: str
    notes: Optional[str] = None
    owner_note: Optional[str] = None
    status_note: Optional[str] = None
    status_updated_at: Optional[str] = None
    proposed_start_date: Optional[str] = None
    proposed_rental_days: Optional[int] = None
    proposed_estimated_amount: Optional[float] = None
    status_history: List[BookingStatusHistoryItem] = Field(default_factory=list)
    created_at: str
    equipment_name: Optional[str] = None
    equipment_village: Optional[str] = None
    equipment_image: Optional[str] = None
    owner_name: Optional[str] = None
    owner_phone: Optional[str] = None


class StatusUpdate(BaseModel):
    status: str


class NotificationResponse(BaseModel):
    id: int
    enquiry_id: Optional[int] = None
    title: str
    message: str
    is_read: bool
    created_at: str
    deliveries: List[Dict[str, str]] = Field(default_factory=list)


class CopilotRequest(BaseModel):
    message: str
    village: Optional[str] = None
    crop: Optional[str] = None
    gemini_api_key: Optional[str] = None
    user_id: Optional[int] = None


class CopilotResponse(BaseModel):
    reply: str
    reply_kannada: Optional[str] = None
    recommended_equipment: List[EquipmentResponse] = []
    tips: List[str] = []


def row_to_equipment_dict(row: sqlite3.Row, include_photos: bool = False) -> dict:
    data = dict(row)
    data["is_available_for_rent"] = bool(data["is_available_for_rent"])
    data["is_available_for_purchase"] = bool(data["is_available_for_purchase"])
    if "is_active" in data:
        data["is_active"] = bool(data["is_active"])
    if "is_deleted" in data:
        data["is_deleted"] = bool(data["is_deleted"])
    if data.get("specifications"):
        try:
            data["specifications"] = json.loads(data["specifications"])
        except Exception:
            data["specifications"] = {}
    else:
        data["specifications"] = {}
    data["owner_verification_status"] = "not_submitted"
    if data.get("owner_id") is not None:
        conn = get_db_connection()
        verification = conn.execute(
            "SELECT status FROM owner_verifications WHERE owner_id = ?",
            (data["owner_id"],),
        ).fetchone()
        conn.close()
        if verification:
            data["owner_verification_status"] = verification["status"]
    if include_photos:
        conn = get_db_connection()
        photo_rows = conn.execute(
            "SELECT stored_file FROM equipment_media WHERE equipment_id = ? AND kind = 'photo' ORDER BY id",
            (data["id"],),
        ).fetchall()
        conn.close()
        data["photos"] = [
            f"http://127.0.0.1:8000/uploads/{photo['stored_file']}"
            for photo in photo_rows
        ]
    return data


def _decode_owner_upload(file_base64: str, mime_type: str, kind: str) -> tuple[bytes, str, str]:
    if "," in file_base64 and file_base64.startswith("data:"):
        header, file_base64 = file_base64.split(",", 1)
        declared_type = header[5:].split(";", 1)[0].lower()
        if mime_type.lower() != declared_type:
            raise HTTPException(status_code=400, detail="Uploaded file type does not match its data.")

    allowed_extensions = {
        "application/pdf": ".pdf",
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
    }
    allowed_types = (
        {"image/jpeg", "image/png", "image/webp"}
        if kind == "photo"
        else {"application/pdf", "image/jpeg", "image/png"}
    )
    normalized_type = mime_type.lower().strip()
    if normalized_type not in allowed_types:
        raise HTTPException(status_code=415, detail="Unsupported file type.")
    try:
        raw = base64.b64decode(file_base64, validate=True)
    except (ValueError, base64.binascii.Error):
        raise HTTPException(status_code=400, detail="Uploaded file is not valid base64 data.")
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw) > MAX_OWNER_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Files must be 10 MB or smaller.")

    valid_signature = (
        normalized_type == "application/pdf" and raw.startswith(b"%PDF-")
        or normalized_type == "image/jpeg" and raw.startswith(b"\xff\xd8\xff")
        or normalized_type == "image/png" and raw.startswith(b"\x89PNG\r\n\x1a\n")
        or normalized_type == "image/webp" and raw.startswith(b"RIFF") and raw[8:12] == b"WEBP"
    )
    if not valid_signature:
        raise HTTPException(status_code=400, detail="File contents do not match the selected type.")
    return raw, normalized_type, allowed_extensions[normalized_type]


def _save_owner_upload(raw: bytes, extension: str, is_private: bool) -> str:
    directory = PRIVATE_UPLOAD_DIR if is_private else UPLOAD_DIR
    os.makedirs(directory, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{extension}"
    with open(os.path.join(directory, stored_name), "xb") as uploaded_file:
        uploaded_file.write(raw)
    return stored_name


def _remove_owner_upload(stored_name: str, is_private: bool) -> None:
    directory = PRIVATE_UPLOAD_DIR if is_private else UPLOAD_DIR
    path = os.path.join(directory, os.path.basename(stored_name))
    try:
        os.remove(path)
    except FileNotFoundError:
        pass


def _get_owned_equipment(cursor: sqlite3.Cursor, equipment_id: int, owner_id: int) -> sqlite3.Row:
    row = cursor.execute(
        "SELECT * FROM equipment WHERE id = ? AND owner_id = ? AND is_deleted = 0",
        (equipment_id, owner_id),
    ).fetchone()
    if not row:
        cursor.connection.close()
        raise HTTPException(status_code=404, detail="Equipment listing not found.")
    return row


def _estimate_rental_amount(
    cursor: sqlite3.Cursor,
    equipment_id: int,
    start_date: date,
    rental_days: int,
    base_daily_price: float,
) -> float:
    rates = cursor.execute(
        "SELECT start_date, end_date, daily_price FROM seasonal_rates WHERE equipment_id = ?",
        (equipment_id,),
    ).fetchall()
    total = 0.0
    for offset in range(rental_days):
        rental_date = start_date + timedelta(days=offset)
        daily_price = next(
            (
                float(rate["daily_price"])
                for rate in rates
                if rate["start_date"] <= rental_date.isoformat() <= rate["end_date"]
            ),
            base_daily_price,
        )
        total += daily_price
    return float(total)


# -------------------------------------------------------------
# Endpoints
# -------------------------------------------------------------

@app.get("/")
def read_root():
    return {
        "message": "Welcome to SmartEquip Bellary Hub API 🌾 (ಬಳ್ಳಾರಿ ಕೃಷಿ ಯಂತ್ರೋಪಕರಣಗಳ ಕೇಂದ್ರ)",
        "district": "Bellary (Ballari), Karnataka",
        "version": "2.2.0"
    }


@app.get("/api/health")
def check_health():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) as count FROM equipment")
    count = cursor.fetchone()["count"]
    conn.close()
    return {
        "status": "healthy",
        "hub": "Bellary Central Agri Hub",
        "database": "connected",
        "equipment_count": count,
        "timestamp": datetime.utcnow().isoformat() + "Z"
    }


@app.get("/api/subtypes")
def get_all_subtypes():
    """Returns mapping of all equipment categories to their distinct subtypes."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT DISTINCT category, equipment_subtype FROM equipment WHERE equipment_subtype IS NOT NULL AND is_active = 1 AND is_deleted = 0 AND approval_status = 'approved' ORDER BY category, equipment_subtype")
    rows = cursor.fetchall()
    conn.close()

    result: Dict[str, List[str]] = {}
    for r in rows:
        cat = r["category"]
        st = r["equipment_subtype"]
        if cat not in result:
            result[cat] = []
        result[cat].append(st)

    return result


@app.get("/api/villages")
def get_villages():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT DISTINCT village FROM equipment WHERE is_active = 1 AND is_deleted = 0 AND approval_status = 'approved' ORDER BY village ASC")
    rows = cursor.fetchall()
    conn.close()
    return [row["village"] for row in rows]


@app.get("/api/categories")
def get_categories():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM equipment_categories WHERE is_active = 1 ORDER BY name COLLATE NOCASE ASC")
    rows = cursor.fetchall()
    conn.close()
    return [row["name"] for row in rows]


@app.get("/api/equipment", response_model=List[EquipmentResponse])
def get_equipment(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    subtype: Optional[str] = Query(default=None),
    tractor_type: Optional[str] = Query(default=None), # alias for backward compatibility
    village: Optional[str] = Query(default=None),
    crop: Optional[str] = Query(default=None),
    sort: Optional[str] = Query(default=None)
):
    if not isinstance(q, str): q = None
    if not isinstance(category, str): category = None
    if not isinstance(subtype, str): subtype = None
    if not isinstance(tractor_type, str): tractor_type = None
    if not isinstance(village, str): village = None
    if not isinstance(crop, str): crop = None
    if not isinstance(sort, str): sort = None

    selected_subtype = subtype or tractor_type

    conn = get_db_connection()
    cursor = conn.cursor()

    query = "SELECT * FROM equipment WHERE is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'"
    params = []

    if category and category.strip() and category.lower() != "all":
        query += " AND LOWER(category) = LOWER(?)"
        params.append(category.strip())

    if selected_subtype and selected_subtype.strip() and selected_subtype.lower() != "all" and not selected_subtype.lower().startswith("all"):
        query += " AND LOWER(equipment_subtype) LIKE ?"
        params.append(f"%{selected_subtype.strip().lower()}%")

    if village and village.strip() and village.lower() != "all":
        query += " AND LOWER(village) = LOWER(?)"
        params.append(village.strip())

    if crop and crop.strip():
        query += " AND LOWER(suitable_crops) LIKE ?"
        params.append(f"%{crop.strip().lower()}%")

    if q and q.strip():
        search_term = f"%{q.strip().lower()}%"
        query += " AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(location) LIKE ? OR LOWER(village) LIKE ? OR LOWER(equipment_subtype) LIKE ?)"
        params.extend([search_term, search_term, search_term, search_term, search_term])

    if sort == "price_asc":
        query += " ORDER BY rental_price_per_day ASC"
    elif sort == "price_desc":
        query += " ORDER BY rental_price_per_day DESC"
    elif sort == "units_desc":
        query += " ORDER BY units_available DESC"
    elif sort == "purchase_asc":
        query += " ORDER BY purchase_price ASC"
    else:
        query += " ORDER BY id ASC"

    cursor.execute(query, params)
    rows = cursor.fetchall()
    conn.close()

    return [row_to_equipment_dict(row, include_photos=True) for row in rows]


@app.get("/api/equipment/{equipment_id}", response_model=EquipmentResponse)
def get_equipment_detail(equipment_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT * FROM equipment WHERE id = ? AND is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'",
        (equipment_id,),
    )
    row = cursor.fetchone()
    conn.close()

    if not row:
        raise HTTPException(status_code=404, detail="Equipment not found.")

    return row_to_equipment_dict(row, include_photos=True)


@app.get("/api/equipment/{equipment_id}/seasonal-rates")
def get_public_seasonal_rates(equipment_id: int):
    conn = get_db_connection()
    listing = conn.execute(
        "SELECT id FROM equipment WHERE id = ? AND is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'",
        (equipment_id,),
    ).fetchone()
    if not listing:
        conn.close()
        raise HTTPException(status_code=404, detail="Equipment not found.")
    rows = conn.execute(
        "SELECT start_date, end_date, daily_price FROM seasonal_rates WHERE equipment_id = ? ORDER BY start_date",
        (equipment_id,),
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


def _parse_availability_date(value: str) -> date:
    try:
        parsed = date.fromisoformat(value)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Dates must use YYYY-MM-DD format.")
    if parsed.isoformat() != value:
        raise HTTPException(status_code=400, detail="Dates must use YYYY-MM-DD format.")
    return parsed


def _get_reserved_dates(
    cursor: sqlite3.Cursor,
    equipment_id: int,
    exclude_enquiry_id: Optional[int] = None
) -> set[str]:
    today = date.today()
    reserved_dates = set()

    query = """
    SELECT COALESCE(proposed_start_date, start_date) AS reserved_start_date,
           COALESCE(proposed_rental_days, rental_days) AS reserved_rental_days
    FROM enquiries
    WHERE equipment_id = ?
      AND request_type = 'Rental'
      AND status IN ('Pending', 'Proposed', 'Accepted', 'Confirmed', 'Dispatched')
      AND COALESCE(proposed_start_date, start_date) IS NOT NULL
      AND COALESCE(proposed_rental_days, rental_days) > 0
    """
    params: tuple = (equipment_id,)
    if exclude_enquiry_id is not None:
        query += " AND id != ?"
        params += (exclude_enquiry_id,)
    cursor.execute(query, params)
    for row in cursor.fetchall():
        try:
            start = date.fromisoformat(row["reserved_start_date"])
        except (TypeError, ValueError):
            continue
        end = start + timedelta(days=row["reserved_rental_days"] - 1)
        current = max(start, today)
        while current <= end:
            reserved_dates.add(current.isoformat())
            current += timedelta(days=1)

    return reserved_dates


def _get_booked_dates(
    cursor: sqlite3.Cursor,
    equipment_id: int,
    exclude_enquiry_id: Optional[int] = None
) -> set[str]:
    today = date.today()
    cursor.execute(
        "SELECT availability_date FROM equipment_availability "
        "WHERE equipment_id = ? AND status = 'booked' AND availability_date >= ?",
        (equipment_id, today.isoformat())
    )
    owner_booked_dates = {row["availability_date"] for row in cursor.fetchall()}
    return owner_booked_dates | _get_reserved_dates(cursor, equipment_id, exclude_enquiry_id)


def _add_booking_status_history(
    cursor: sqlite3.Cursor,
    enquiry_id: int,
    status_value: str,
    message: str,
    actor_role: str
) -> None:
    cursor.execute("""
    INSERT INTO booking_status_history (enquiry_id, status, message, actor_role)
    VALUES (?, ?, ?, ?)
    """, (enquiry_id, status_value, message, actor_role))


def _normalize_notification_phone(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    digits = re.sub(r"\D", "", phone)
    if not digits:
        return None
    if phone.strip().startswith("+"):
        return f"+{digits}"
    if len(digits) == 10:
        country_code = re.sub(r"\D", "", os.environ.get("SMS_DEFAULT_COUNTRY_CODE", "91"))
        return f"+{country_code}{digits}"
    if len(digits) == 12 and digits.startswith("91"):
        return f"+{digits}"
    return None


def _twilio_credentials() -> Optional[tuple[str, str]]:
    account_sid = os.environ.get("TWILIO_ACCOUNT_SID", "").strip()
    auth_token = os.environ.get("TWILIO_AUTH_TOKEN", "").strip()
    if account_sid and auth_token:
        return account_sid, auth_token
    return None


def _build_otp_email(otp: str, purpose: Literal["verify_email", "reset_password"]) -> tuple[str, str, str]:
    if purpose == "verify_email":
        subject = "SmartEquip email verification code"
        heading = "Verify your email"
        action = "verify your email address"
    else:
        subject = "SmartEquip password reset code"
        heading = "Reset your password"
        action = "reset your SmartEquip password"

    plain_message = (
        f"{heading}\n\n"
        f"Your SmartEquip verification code is {otp}.\n"
        "This code expires in 10 minutes.\n\n"
        "If you did not request this code, you can ignore this email. "
        "Never share your OTP with anyone."
    )
    html_message = f"""\
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{heading} | SmartEquip</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f1f5f2;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f2;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="width:100%;max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:24px 32px;background-color:#14532d;color:#ffffff;font-size:20px;font-weight:bold;">
                SmartEquip <span aria-hidden="true">🌾</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;color:#14532d;">{heading}</h1>
                <p style="margin:0 0 24px;font-size:16px;line-height:1.6;">
                  Use this one-time code to {action}.
                </p>
                <div style="padding:18px 12px;border:1px solid #d1fae5;border-radius:8px;background-color:#f0fdf4;text-align:center;">
                  <span style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#166534;">{otp}</span>
                </div>
                <p style="margin:20px 0 0;font-size:15px;line-height:1.6;">
                  This code expires in <strong>10 minutes</strong>.
                </p>
                <p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#4b5563;">
                  If you did not request this code, you can safely ignore this email.
                  Never share your OTP with anyone.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#f9fafb;font-size:12px;line-height:1.5;color:#6b7280;">
                SmartEquip · Bellary Agricultural Equipment Platform
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
"""
    return subject, plain_message, html_message


def _send_email_notification(
    recipient: str,
    title: str,
    message: str,
    html_message: Optional[str] = None,
) -> tuple[bool, str]:
    host = os.environ.get("SMTP_HOST", "").strip()
    sender = os.environ.get("SMTP_FROM", os.environ.get("SMTP_USERNAME", "")).strip()
    if not host or not sender:
        return False, "Email notifications are not configured."

    port = int(os.environ.get("SMTP_PORT", "587"))
    email = EmailMessage()
    email["Subject"] = title
    email["From"] = sender
    email["To"] = recipient
    email.set_content(message)
    if html_message:
        email.add_alternative(html_message, subtype="html")
    try:
        if os.environ.get("SMTP_USE_SSL", "").lower() == "true" or port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=10, context=ssl.create_default_context()) as server:
                username = os.environ.get("SMTP_USERNAME", "").strip()
                password = os.environ.get("SMTP_PASSWORD", "")
                if username:
                    server.login(username, password)
                server.send_message(email)
        else:
            with smtplib.SMTP(host, port, timeout=10) as server:
                server.ehlo()
                if os.environ.get("SMTP_STARTTLS", "true").lower() == "true":
                    server.starttls(context=ssl.create_default_context())
                    server.ehlo()
                username = os.environ.get("SMTP_USERNAME", "").strip()
                password = os.environ.get("SMTP_PASSWORD", "")
                if username:
                    server.login(username, password)
                server.send_message(email)
        return True, ""
    except (smtplib.SMTPException, OSError) as exc:
        return False, type(exc).__name__


def _send_twilio_notification(
    recipient: str,
    message: str,
    channel: Literal["sms", "whatsapp"]
) -> tuple[bool, str]:
    credentials = _twilio_credentials()
    if credentials is None:
        return False, "Twilio notifications are not configured."
    account_sid, auth_token = credentials
    sender = os.environ.get(
        "TWILIO_WHATSAPP_FROM" if channel == "whatsapp" else "TWILIO_FROM",
        ""
    ).strip()
    if not sender:
        return False, f"Twilio {channel} sender is not configured."

    destination = recipient
    source = sender
    if channel == "whatsapp":
        if not destination.startswith("whatsapp:"):
            destination = f"whatsapp:{destination}"
        if not source.startswith("whatsapp:"):
            source = f"whatsapp:{source}"

    endpoint = f"https://api.twilio.com/2010-04-01/Accounts/{account_sid}/Messages.json"
    payload = urlencode({"To": destination, "From": source, "Body": message}).encode("utf-8")
    request = urllib.request.Request(endpoint, data=payload, method="POST")
    request.add_header("Authorization", "Basic " + base64.b64encode(
        f"{account_sid}:{auth_token}".encode("utf-8")
    ).decode("ascii"))
    request.add_header("Content-Type", "application/x-www-form-urlencoded")
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            if 200 <= response.status < 300:
                return True, ""
            return False, f"Twilio returned HTTP {response.status}."
    except urllib.error.HTTPError as exc:
        return False, f"Twilio returned HTTP {exc.code}."
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return False, type(exc).__name__


def _deliver_notification(
    notification_id: int,
    email: Optional[str],
    phone: Optional[str],
    title: str,
    message: str
) -> None:
    enabled_channels = {
        channel.strip().lower()
        for channel in os.environ.get("NOTIFICATION_CHANNELS", "email,sms,whatsapp").split(",")
        if channel.strip()
    }
    attempts: List[tuple[str, str, bool, str]] = []
    email_is_configured = bool(
        os.environ.get("SMTP_HOST", "").strip()
        and os.environ.get("SMTP_FROM", os.environ.get("SMTP_USERNAME", "")).strip()
    )
    twilio_is_configured = _twilio_credentials() is not None
    if email and "email" in enabled_channels and email_is_configured:
        sent, error = _send_email_notification(email, title, message)
        attempts.append(("email", email, sent, error))

    normalized_phone = _normalize_notification_phone(phone)
    if normalized_phone and "sms" in enabled_channels and twilio_is_configured and os.environ.get("TWILIO_FROM", "").strip():
        sent, error = _send_twilio_notification(normalized_phone, f"{title}\n{message}", "sms")
        attempts.append(("sms", normalized_phone, sent, error))
    if normalized_phone and "whatsapp" in enabled_channels and twilio_is_configured and os.environ.get("TWILIO_WHATSAPP_FROM", "").strip():
        sent, error = _send_twilio_notification(normalized_phone, f"{title}\n{message}", "whatsapp")
        attempts.append(("whatsapp", normalized_phone, sent, error))

    if not attempts:
        return

    conn = get_db_connection()
    cursor = conn.cursor()
    for channel, recipient, sent, error in attempts:
        delivery_status = "sent" if sent else "failed"
        cursor.execute("""
        INSERT INTO notification_deliveries (notification_id, channel, recipient, status, error)
        VALUES (?, ?, ?, ?, ?)
        """, (notification_id, channel, recipient, delivery_status, error or None))
        if not sent:
            logger.error(
                "Notification delivery failed: notification_id=%s channel=%s reason=%s",
                notification_id,
                channel,
                error
            )
    conn.commit()

    conn.close()


def _notify_booking_parties(
    enquiry_id: int,
    event_message: str,
    actor_role: Optional[str] = None,
    is_new_request: bool = False
) -> None:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT e.id, e.user_id, e.owner_id, e.request_type, e.customer_name, e.phone,
           e.start_date, e.rental_days, e.proposed_start_date, e.proposed_rental_days,
           e.status, eq.name AS equipment_name, eq.owner_name, eq.owner_phone,
           renter.name AS renter_name, renter.email AS renter_email, renter.phone AS renter_phone,
           owner.name AS registered_owner_name, owner.email AS owner_email,
           owner.phone AS registered_owner_phone
    FROM enquiries e
    JOIN equipment eq ON eq.id = e.equipment_id
    LEFT JOIN users renter ON renter.id = e.user_id
    LEFT JOIN users owner ON owner.id = COALESCE(e.owner_id, eq.owner_id)
    WHERE e.id = ?
    """, (enquiry_id,))
    booking = cursor.fetchone()
    conn.close()
    if not booking:
        logger.error("Could not notify booking parties: booking_id=%s not found.", enquiry_id)
        return

    start_date = booking["proposed_start_date"] or booking["start_date"]
    rental_days = booking["proposed_rental_days"] or booking["rental_days"]
    booking_details = (
        f"{booking['request_type']} request #{enquiry_id}: {booking['equipment_name']}. "
        f"Status: {booking['status']}."
    )
    if booking["request_type"] == "Rental" and start_date:
        booking_details += f" Dates: {start_date} for {rental_days or 1} day(s)."
    message = f"{booking_details} {event_message}".strip()
    parties = [
        {
            "user_id": booking["user_id"],
            "role": "renter",
            "name": booking["renter_name"] or booking["customer_name"],
            "email": booking["renter_email"],
            "phone": booking["renter_phone"] or booking["phone"],
        },
        {
            "user_id": booking["owner_id"],
            "role": "lender",
            "name": booking["registered_owner_name"] or booking["owner_name"] or "Equipment owner",
            "email": booking["owner_email"],
            "phone": booking["registered_owner_phone"] or booking["owner_phone"],
        },
    ]

    seen: set[tuple[Optional[int], Optional[str], Optional[str]]] = set()
    for party in parties:
        if not is_new_request and actor_role in ("renter", "lender") and party["role"] == actor_role:
            continue
        party_key = (party["user_id"], party["email"], party["phone"])
        if party_key in seen:
            continue
        seen.add(party_key)
        title = "New equipment request" if is_new_request else f"Booking {booking['status']}"
        personalized_message = f"Hello {party['name']}, {message}"
        notification_id = None
        if party["user_id"] is not None:
            notification_conn = get_db_connection()
            notification_cursor = notification_conn.cursor()
            notification_cursor.execute("""
            INSERT INTO notifications (user_id, enquiry_id, title, message)
            VALUES (?, ?, ?, ?)
            """, (
                party["user_id"], enquiry_id, title, personalized_message
            ))
            notification_id = notification_cursor.lastrowid
            notification_conn.commit()
            notification_conn.close()
        elif party["email"] or party["phone"]:
            notification_conn = get_db_connection()
            notification_cursor = notification_conn.cursor()
            notification_cursor.execute("""
            INSERT INTO notifications (user_id, enquiry_id, title, message)
            VALUES (NULL, ?, ?, ?)
            """, (enquiry_id, title, personalized_message))
            notification_id = notification_cursor.lastrowid
            notification_conn.commit()
            notification_conn.close()

        if notification_id is not None:
            _deliver_notification(
                notification_id, party["email"], party["phone"], title, personalized_message
            )


@app.get("/api/equipment/{equipment_id}/availability")
def get_equipment_availability(equipment_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        """SELECT id FROM equipment
        WHERE id = ? AND is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'""",
        (equipment_id,),
    )
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Equipment not found.")

    booked_dates = sorted(_get_booked_dates(cursor, equipment_id))
    conn.close()
    return {"equipment_id": equipment_id, "booked_dates": booked_dates}


@app.put("/api/equipment/{equipment_id}/availability")
def update_equipment_availability(equipment_id: int, payload: AvailabilityUpdate, authorization: Optional[str] = Header(default=None)):
    actor = None
    if authorization:
        actor = get_current_user(authorization)
        if actor["role"] not in {"lender", "admin"}:
            raise HTTPException(status_code=403, detail="Only equipment owners or administrators can update availability.")
        if actor["role"] == "lender":
            payload.owner_id = actor["id"]
    start = _parse_availability_date(payload.start_date)
    end = _parse_availability_date(payload.end_date)
    if end < start:
        raise HTTPException(status_code=400, detail="End date must be on or after start date.")
    if (end - start).days >= 365:
        raise HTTPException(status_code=400, detail="Availability ranges cannot exceed 365 days.")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("BEGIN IMMEDIATE")
    cursor.execute("SELECT owner_id FROM equipment WHERE id = ?", (equipment_id,))
    equipment = cursor.fetchone()
    if not equipment:
        conn.rollback()
        conn.close()
        raise HTTPException(status_code=404, detail="Equipment not found.")
    if equipment["owner_id"] != payload.owner_id:
        conn.rollback()
        conn.close()
        raise HTTPException(status_code=403, detail="Only the equipment owner can update availability.")

    if payload.status == "available":
        reserved_dates = _get_reserved_dates(cursor, equipment_id)
        if any((start + timedelta(days=offset)).isoformat() in reserved_dates
               for offset in range((end - start).days + 1)):
            conn.rollback()
            conn.close()
            raise HTTPException(
                status_code=409,
                detail="These dates have an active rental request and cannot be marked available."
            )
        cursor.execute("""
        DELETE FROM equipment_availability
        WHERE equipment_id = ? AND availability_date BETWEEN ? AND ?
        """, (equipment_id, start.isoformat(), end.isoformat()))
    else:
        today = date.today()
        if start < today:
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=400, detail="Booked dates cannot be in the past.")
        already_reserved = _get_reserved_dates(cursor, equipment_id)
        for offset in range((end - start).days + 1):
            blocked_date = (start + timedelta(days=offset)).isoformat()
            if blocked_date in already_reserved:
                conn.rollback()
                conn.close()
                raise HTTPException(status_code=409, detail=f"{blocked_date} is already booked or requested.")
            cursor.execute("""
            INSERT INTO equipment_availability (equipment_id, availability_date, status)
            VALUES (?, ?, 'booked')
            ON CONFLICT(equipment_id, availability_date) DO UPDATE SET status = 'booked'
            """, (equipment_id, blocked_date))

    conn.commit()
    booked_dates = sorted(_get_booked_dates(cursor, equipment_id))
    conn.close()
    return {"equipment_id": equipment_id, "booked_dates": booked_dates}


@app.get("/api/equipment/{equipment_id}/similar", response_model=List[EquipmentResponse])
def get_similar_equipment(equipment_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT category FROM equipment WHERE id = ?", (equipment_id,))
    item = cursor.fetchone()
    if not item:
        conn.close()
        raise HTTPException(status_code=404, detail="Equipment not found")

    category = item["category"]
    cursor.execute(
        "SELECT * FROM equipment WHERE category = ? AND id != ? AND is_active = 1 AND is_deleted = 0 AND approval_status = 'approved' ORDER BY units_available DESC LIMIT 6",
        (category, equipment_id)
    )
    rows = cursor.fetchall()
    conn.close()

    return [row_to_equipment_dict(row, include_photos=True) for row in rows]


def _private_file_response(stored_name: str, mime_type: str) -> FileResponse:
    safe_name = os.path.basename(stored_name)
    path = os.path.join(PRIVATE_UPLOAD_DIR, safe_name)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Private document is unavailable.")
    extension = os.path.splitext(safe_name)[1]
    return FileResponse(
        path,
        media_type=mime_type,
        filename=f"owner-document{extension}",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@app.get("/api/owner/verification")
def get_owner_verification(actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    row = conn.execute(
        """SELECT document_type, status, submitted_at, reviewed_at, review_note
        FROM owner_verifications WHERE owner_id = ?""",
        (actor["id"],),
    ).fetchone()
    conn.close()
    if not row:
        return {"status": "not_submitted"}
    return dict(row)


@app.post("/api/owner/verification")
def submit_owner_verification(
    payload: OwnerVerificationSubmission,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    raw, mime_type, extension = _decode_owner_upload(
        payload.file_base64, payload.mime_type, "document"
    )
    stored_file = _save_owner_upload(raw, extension, is_private=True)
    conn = get_db_connection()
    previous = conn.execute(
        "SELECT id, stored_file FROM owner_verifications WHERE owner_id = ?",
        (actor["id"],),
    ).fetchone()
    if previous:
        conn.execute(
            """UPDATE owner_verifications
            SET document_type = ?, status = 'pending', stored_file = ?, mime_type = ?,
                submitted_at = CURRENT_TIMESTAMP, reviewed_at = NULL, reviewed_by = NULL,
                review_note = NULL
            WHERE owner_id = ?""",
            (payload.document_type, stored_file, mime_type, actor["id"]),
        )
    else:
        conn.execute(
            """INSERT INTO owner_verifications (owner_id, document_type, stored_file, mime_type)
            VALUES (?, ?, ?, ?)""",
            (actor["id"], payload.document_type, stored_file, mime_type),
        )
    conn.execute(
        """UPDATE users
        SET account_verification_status = 'pending', account_verification_note = NULL,
            account_verification_reviewed_at = NULL, account_verification_reviewed_by = NULL
        WHERE id = ?""",
        (actor["id"],),
    )
    conn.commit()
    conn.close()
    if previous:
        _remove_owner_upload(previous["stored_file"], is_private=True)
    return {"status": "pending", "document_type": payload.document_type}


@app.get("/api/admin/owner-verifications")
def get_pending_owner_verifications(actor: dict = Depends(get_current_user)):
    if actor["role"] != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")
    conn = get_db_connection()
    rows = conn.execute(
        """SELECT v.id, v.owner_id, v.document_type, v.status, v.submitted_at,
                  u.name AS owner_name, u.email AS owner_email, u.village AS owner_village
        FROM owner_verifications v
        JOIN users u ON u.id = v.owner_id
        WHERE v.status = 'pending'
        ORDER BY v.submitted_at ASC"""
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.post("/api/admin/owner-verifications/{verification_id}/review")
def review_owner_verification(
    verification_id: int,
    payload: OwnerVerificationReview,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")
    conn = get_db_connection()
    verification = conn.execute(
        "SELECT id, owner_id FROM owner_verifications WHERE id = ?",
        (verification_id,),
    ).fetchone()
    if not verification:
        conn.close()
        raise HTTPException(status_code=404, detail="Verification submission not found.")
    conn.execute(
        """UPDATE owner_verifications
        SET status = ?, reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ?, review_note = ?
        WHERE id = ?""",
        (payload.status, actor["id"], payload.note.strip() if payload.note else None, verification_id),
    )
    conn.execute(
        """UPDATE users
        SET account_verification_status = ?, account_verification_note = ?,
            account_verification_reviewed_at = CURRENT_TIMESTAMP,
            account_verification_reviewed_by = ?
        WHERE id = ?""",
        (
            "verified" if payload.status == "approved" else "rejected",
            payload.note.strip() if payload.note else None,
            actor["id"],
            verification["owner_id"],
        ),
    )
    conn.commit()
    conn.close()
    return {"id": verification_id, "status": payload.status}


@app.get("/api/owner-verifications/{verification_id}/document")
def get_owner_verification_document(
    verification_id: int,
    actor: dict = Depends(get_current_user),
):
    conn = get_db_connection()
    row = conn.execute(
        "SELECT owner_id, stored_file, mime_type FROM owner_verifications WHERE id = ?",
        (verification_id,),
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Verification submission not found.")
    if actor["role"] != "admin" and (
        actor["role"] != "lender" or actor["id"] != row["owner_id"]
    ):
        raise HTTPException(status_code=403, detail="You cannot access this verification document.")
    return _private_file_response(row["stored_file"], row["mime_type"])


@app.get("/api/owner/equipment", response_model=List[EquipmentResponse])
def get_owner_equipment(actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    rows = conn.execute(
        "SELECT * FROM equipment WHERE owner_id = ? AND is_deleted = 0 ORDER BY created_at DESC, id DESC",
        (actor["id"],),
    ).fetchall()
    conn.close()
    return [row_to_equipment_dict(row) for row in rows]


@app.put("/api/owner/equipment/{equipment_id}", response_model=EquipmentResponse)
def update_owner_equipment(
    equipment_id: int,
    payload: EquipmentUpdate,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    updates = payload.model_dump(exclude_unset=True, exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="Provide at least one listing field to update.")
    if "specifications" in updates:
        updates["specifications"] = json.dumps(updates["specifications"])
    if "village" in updates:
        updates["location"] = f"{updates['village']}, Bellary District"
        updates["distance_from_bellary"] = "Bellary Region"
    updates["owner_name"] = actor["name"]
    updates["owner_phone"] = actor["phone"]
    if "category" in updates:
        updates["category"] = updates["category"].strip()
    allowed_columns = {
        "name", "category", "equipment_subtype", "description", "village",
        "rental_price_per_day", "purchase_price", "units_available",
        "suitable_crops", "specifications", "image_url", "location",
        "distance_from_bellary", "owner_name", "owner_phone",
    }
    if not set(updates).issubset(allowed_columns):
        raise HTTPException(status_code=400, detail="Unsupported listing fields.")
    conn = get_db_connection()
    _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    if "category" in updates:
        category = conn.execute(
            "SELECT 1 FROM equipment_categories WHERE LOWER(name) = LOWER(?) AND is_active = 1",
            (updates["category"].strip(),),
        ).fetchone()
        if not category:
            conn.close()
            raise HTTPException(status_code=400, detail="Choose an active equipment category.")
    assignments = ", ".join(f"{column} = ?" for column in updates)
    conn.execute(
        f"UPDATE equipment SET {assignments}, approval_status = 'pending', approval_note = NULL, "
        "approval_reviewed_at = NULL, approval_reviewed_by = NULL WHERE id = ? AND owner_id = ?",
        (*updates.values(), equipment_id, actor["id"]),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM equipment WHERE id = ?", (equipment_id,)).fetchone()
    conn.close()
    return row_to_equipment_dict(row)


@app.patch("/api/owner/equipment/{equipment_id}/status", response_model=EquipmentResponse)
def set_owner_equipment_status(
    equipment_id: int,
    payload: EquipmentActiveUpdate,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    owned_listing = _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    if payload.is_active and owned_listing["approval_status"] != "approved":
        conn.close()
        raise HTTPException(status_code=409, detail="A listing must be approved before it can be activated.")
    conn.execute(
        "UPDATE equipment SET is_active = ? WHERE id = ? AND owner_id = ?",
        (int(payload.is_active), equipment_id, actor["id"]),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM equipment WHERE id = ?", (equipment_id,)).fetchone()
    conn.close()
    return row_to_equipment_dict(row)


@app.delete("/api/owner/equipment/{equipment_id}")
def delete_owner_equipment(equipment_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    conn.execute(
        "UPDATE equipment SET is_active = 0, is_deleted = 1 WHERE id = ? AND owner_id = ?",
        (equipment_id, actor["id"]),
    )
    conn.commit()
    conn.close()
    return {"id": equipment_id, "deleted": True}


@app.get("/api/owner/equipment/{equipment_id}/media")
def get_owner_equipment_media(equipment_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    rows = conn.execute(
        "SELECT id, kind, stored_file, mime_type, created_at FROM equipment_media WHERE equipment_id = ? ORDER BY id",
        (equipment_id,),
    ).fetchall()
    conn.close()
    return [
        {
            "id": row["id"],
            "kind": row["kind"],
            "mime_type": row["mime_type"],
            "created_at": row["created_at"],
            "url": f"http://127.0.0.1:8000/uploads/{row['stored_file']}" if row["kind"] == "photo" else None,
            "document_url": f"/api/owner/equipment/media/{row['id']}/document" if row["kind"] == "inspection" else None,
        }
        for row in rows
    ]


@app.post("/api/owner/equipment/{equipment_id}/media", status_code=status.HTTP_201_CREATED)
def add_owner_equipment_media(
    equipment_id: int,
    payload: OwnerMediaUpload,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    raw, mime_type, extension = _decode_owner_upload(
        payload.file_base64, payload.mime_type, payload.kind
    )
    stored_file = _save_owner_upload(
        raw, extension, is_private=payload.kind == "inspection"
    )
    conn.execute(
        "INSERT INTO equipment_media (equipment_id, kind, stored_file, mime_type) VALUES (?, ?, ?, ?)",
        (equipment_id, payload.kind, stored_file, mime_type),
    )
    media_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
    conn.commit()
    conn.close()
    return {"id": media_id, "kind": payload.kind}


@app.get("/api/owner/equipment/media/{media_id}/document")
def get_owner_equipment_document(media_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    row = conn.execute(
        """SELECT m.stored_file, m.mime_type FROM equipment_media m
        JOIN equipment e ON e.id = m.equipment_id
        WHERE m.id = ? AND m.kind = 'inspection' AND e.owner_id = ?""",
        (media_id, actor["id"]),
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Inspection document not found.")
    return _private_file_response(row["stored_file"], row["mime_type"])


@app.delete("/api/owner/equipment/media/{media_id}")
def delete_owner_equipment_media(media_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    row = conn.execute(
        """SELECT m.stored_file, m.kind FROM equipment_media m
        JOIN equipment e ON e.id = m.equipment_id
        WHERE m.id = ? AND e.owner_id = ?""",
        (media_id, actor["id"]),
    ).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Equipment media not found.")
    conn.execute("DELETE FROM equipment_media WHERE id = ?", (media_id,))
    conn.commit()
    conn.close()
    _remove_owner_upload(row["stored_file"], is_private=row["kind"] == "inspection")
    return {"id": media_id, "deleted": True}


@app.get("/api/owner/equipment/{equipment_id}/seasonal-rates")
def get_owner_seasonal_rates(equipment_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    rows = conn.execute(
        "SELECT id, start_date, end_date, daily_price FROM seasonal_rates WHERE equipment_id = ? ORDER BY start_date",
        (equipment_id,),
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.post("/api/owner/equipment/{equipment_id}/seasonal-rates", status_code=status.HTTP_201_CREATED)
def add_owner_seasonal_rate(
    equipment_id: int,
    payload: SeasonalRateCreate,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    start_date = _parse_availability_date(payload.start_date)
    end_date = _parse_availability_date(payload.end_date)
    if end_date < start_date:
        raise HTTPException(status_code=400, detail="Season end date must be on or after the start date.")
    conn = get_db_connection()
    _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    overlap = conn.execute(
        """SELECT 1 FROM seasonal_rates WHERE equipment_id = ?
        AND start_date <= ? AND end_date >= ? LIMIT 1""",
        (equipment_id, end_date.isoformat(), start_date.isoformat()),
    ).fetchone()
    if overlap:
        conn.close()
        raise HTTPException(status_code=409, detail="Seasonal rates cannot overlap for the same equipment.")
    cursor = conn.execute(
        "INSERT INTO seasonal_rates (equipment_id, start_date, end_date, daily_price) VALUES (?, ?, ?, ?)",
        (equipment_id, start_date.isoformat(), end_date.isoformat(), payload.daily_price),
    )
    rate_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return {"id": rate_id, "start_date": start_date, "end_date": end_date, "daily_price": payload.daily_price}


@app.delete("/api/owner/seasonal-rates/{rate_id}")
def delete_owner_seasonal_rate(rate_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    cursor = conn.execute(
        """DELETE FROM seasonal_rates WHERE id = ? AND equipment_id IN
        (SELECT id FROM equipment WHERE owner_id = ?)""",
        (rate_id, actor["id"]),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Seasonal rate not found.")
    conn.commit()
    conn.close()
    return {"id": rate_id, "deleted": True}


@app.get("/api/owner/equipment/{equipment_id}/maintenance")
def get_owner_maintenance(equipment_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    rows = conn.execute(
        """SELECT id, service_date, details, cost, next_due_date
        FROM maintenance_records WHERE equipment_id = ? ORDER BY service_date DESC, id DESC""",
        (equipment_id,),
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.post("/api/owner/equipment/{equipment_id}/maintenance", status_code=status.HTTP_201_CREATED)
def add_owner_maintenance(
    equipment_id: int,
    payload: MaintenanceCreate,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    service_date = _parse_availability_date(payload.service_date)
    next_due_date = (
        _parse_availability_date(payload.next_due_date).isoformat()
        if payload.next_due_date else None
    )
    conn = get_db_connection()
    _get_owned_equipment(conn.cursor(), equipment_id, actor["id"])
    cursor = conn.execute(
        """INSERT INTO maintenance_records
        (equipment_id, service_date, details, cost, next_due_date)
        VALUES (?, ?, ?, ?, ?)""",
        (equipment_id, service_date.isoformat(), payload.details.strip(), payload.cost, next_due_date),
    )
    record_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return {"id": record_id}


@app.delete("/api/owner/maintenance/{record_id}")
def delete_owner_maintenance(record_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    cursor = conn.execute(
        """DELETE FROM maintenance_records WHERE id = ? AND equipment_id IN
        (SELECT id FROM equipment WHERE owner_id = ?)""",
        (record_id, actor["id"]),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Maintenance record not found.")
    conn.commit()
    conn.close()
    return {"id": record_id, "deleted": True}


@app.get("/api/owner/insights")
def get_owner_insights(actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    stats = conn.execute(
        """SELECT
            COUNT(DISTINCT e.id) AS total_listings,
            COUNT(DISTINCT CASE WHEN e.is_active = 1 THEN e.id END) AS active_listings,
            COUNT(DISTINCT q.id) AS total_bookings,
            COUNT(DISTINCT CASE WHEN q.status IN ('Pending', 'Proposed') THEN q.id END) AS pending_bookings,
            COUNT(DISTINCT CASE WHEN q.status = 'Completed' THEN q.id END) AS completed_bookings,
            SUM(CASE WHEN q.status = 'Completed' THEN q.estimated_amount ELSE 0 END) AS completed_booking_value,
            COUNT(DISTINCT CASE WHEN q.status IN ('Completed', 'Declined', 'Cancelled') THEN q.id END) AS resolved_bookings
        FROM equipment e LEFT JOIN enquiries q ON q.equipment_id = e.id
        WHERE e.owner_id = ? AND e.is_deleted = 0""",
        (actor["id"],),
    ).fetchone()
    ratings = conn.execute(
        """SELECT AVG(r.rating) AS average_rating, COUNT(r.id) AS review_count
        FROM reviews r JOIN equipment e ON e.id = r.equipment_id
        WHERE e.owner_id = ? AND e.is_deleted = 0""",
        (actor["id"],),
    ).fetchone()
    verification = conn.execute(
        "SELECT status, document_type FROM owner_verifications WHERE owner_id = ?",
        (actor["id"],),
    ).fetchone()
    payments = conn.execute(
        """SELECT COALESCE(SUM(amount), 0) AS recorded_earnings, COUNT(*) AS payment_count
        FROM owner_payments WHERE owner_id = ?""",
        (actor["id"],),
    ).fetchone()
    conn.close()
    result = dict(stats)
    result["total_listings"] = result["total_listings"] or 0
    result["active_listings"] = result["active_listings"] or 0
    result["total_bookings"] = result["total_bookings"] or 0
    result["pending_bookings"] = result["pending_bookings"] or 0
    result["completed_bookings"] = result["completed_bookings"] or 0
    result["completed_booking_value"] = float(result["completed_booking_value"] or 0)
    resolved = result.pop("resolved_bookings") or 0
    result["fulfilment_rate"] = round(result["completed_bookings"] / resolved * 100, 1) if resolved else 0
    result["average_rating"] = round(float(ratings["average_rating"] or 0), 1)
    result["review_count"] = ratings["review_count"] or 0
    result["verification_status"] = verification["status"] if verification else "not_submitted"
    result["recorded_earnings"] = float(payments["recorded_earnings"] or 0)
    result["payment_count"] = payments["payment_count"] or 0
    return result


@app.get("/api/owner/payments")
def get_owner_payments(actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    payments = conn.execute(
        """SELECT p.id, p.enquiry_id, p.amount, p.paid_at, p.note, p.created_at,
                  eq.name AS equipment_name
        FROM owner_payments p
        JOIN enquiries q ON q.id = p.enquiry_id
        JOIN equipment eq ON eq.id = q.equipment_id
        WHERE p.owner_id = ? AND COALESCE(q.owner_id, eq.owner_id) = ?
        ORDER BY p.paid_at DESC, p.id DESC""",
        (actor["id"], actor["id"]),
    ).fetchall()
    eligible_bookings = conn.execute(
        """SELECT q.id AS enquiry_id, eq.name AS equipment_name, q.estimated_amount
        FROM enquiries q
        JOIN equipment eq ON eq.id = q.equipment_id
        WHERE q.status = 'Completed' AND COALESCE(q.owner_id, eq.owner_id) = ?
        ORDER BY q.status_updated_at DESC, q.id DESC""",
        (actor["id"],),
    ).fetchall()
    conn.close()
    return {
        "payments": [dict(row) for row in payments],
        "eligible_bookings": [dict(row) for row in eligible_bookings],
    }


@app.post("/api/owner/payments", status_code=status.HTTP_201_CREATED)
def add_owner_payment(
    payload: OwnerPaymentCreate,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    paid_at = _parse_availability_date(payload.paid_at).isoformat()
    if paid_at > date.today().isoformat():
        raise HTTPException(status_code=400, detail="Payment date cannot be in the future.")
    conn = get_db_connection()
    booking = conn.execute(
        """SELECT q.status FROM enquiries q
        JOIN equipment eq ON eq.id = q.equipment_id
        WHERE q.id = ? AND COALESCE(q.owner_id, eq.owner_id) = ?""",
        (payload.enquiry_id, actor["id"]),
    ).fetchone()
    if not booking:
        conn.close()
        raise HTTPException(status_code=404, detail="Completed booking not found for this owner.")
    if booking["status"] != "Completed":
        conn.close()
        raise HTTPException(status_code=409, detail="Payments can only be recorded for completed bookings.")
    cursor = conn.execute(
        """INSERT INTO owner_payments (enquiry_id, owner_id, amount, paid_at, note)
        VALUES (?, ?, ?, ?, ?)""",
        (
            payload.enquiry_id,
            actor["id"],
            payload.amount,
            paid_at,
            payload.note.strip() if payload.note else None,
        ),
    )
    payment_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return {"id": payment_id}


@app.delete("/api/owner/payments/{payment_id}")
def delete_owner_payment(payment_id: int, actor: dict = Depends(get_current_user)):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Equipment owner access required.")
    conn = get_db_connection()
    cursor = conn.execute(
        "DELETE FROM owner_payments WHERE id = ? AND owner_id = ?",
        (payment_id, actor["id"]),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Payment record not found.")
    conn.commit()
    conn.close()
    return {"id": payment_id, "deleted": True}


@app.post("/api/equipment", response_model=EquipmentResponse, status_code=status.HTTP_201_CREATED)
def create_equipment(
    data: EquipmentCreate,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Only authenticated equipment owners can create listings.")
    conn = get_db_connection()
    cursor = conn.cursor()
    category_name = data.category.strip()
    category = cursor.execute(
        "SELECT 1 FROM equipment_categories WHERE LOWER(name) = LOWER(?) AND is_active = 1",
        (category_name,),
    ).fetchone()
    if not category:
        conn.close()
        raise HTTPException(status_code=400, detail="Choose an active equipment category.")

    location = f"{data.village}, Bellary District"
    specs_json = json.dumps(data.specifications or {})
    final_img = data.image_url or _default_equipment_image(category_name)

    cursor.execute("""
    INSERT INTO equipment (
        name, category, equipment_subtype, description, specifications, location,
        village, distance_from_bellary, units_available, suitable_crops,
        rental_price_per_day, purchase_price, is_available_for_rent,
        is_available_for_purchase, image_url, svg_theme,         owner_name, owner_phone, owner_id, approval_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, 'pending')
    """, (
        data.name,
        category_name,
        data.equipment_subtype,
        data.description,
        specs_json,
        location,
        data.village,
        "Bellary Region",
        data.units_available,
        data.suitable_crops,
        data.rental_price_per_day,
        data.purchase_price,
        final_img,
        data.svg_theme or category_name.lower(),
        actor["name"],
        actor["phone"],
        actor["id"]
    ))

    new_id = cursor.lastrowid
    conn.commit()

    cursor.execute("SELECT * FROM equipment WHERE id = ?", (new_id,))
    row = cursor.fetchone()
    conn.close()

    return row_to_equipment_dict(row)


@app.post("/api/upload")
async def upload_image(payload: UploadPayload, actor: dict = Depends(get_current_user)):
    """Uploads equipment photograph from device or live camera."""
    if actor["role"] != "lender":
        raise HTTPException(status_code=403, detail="Only equipment owners can upload listing photos.")
    if not payload.image_base64:
        raise HTTPException(status_code=400, detail="No image_base64 payload received")
    encoded = payload.image_base64
    mime_type = payload.mime_type or "image/jpeg"
    if encoded.startswith("data:"):
        mime_type = encoded[5:].split(";", 1)[0].lower()
    raw, normalized_type, extension = _decode_owner_upload(encoded, mime_type, "photo")
    unique_name = _save_owner_upload(raw, extension, is_private=False)
    return {
        "url": f"http://127.0.0.1:8000/uploads/{unique_name}",
        "filename": unique_name,
        "mime_type": normalized_type,
    }


@app.post("/api/enquiries", response_model=EnquiryResponse, status_code=status.HTTP_201_CREATED)
def submit_enquiry(
    enquiry: EnquiryCreate,
    authorization: Optional[str] = Header(default=None),
):
    actor = get_current_user(authorization) if isinstance(authorization, str) and authorization else None
    if not actor:
        raise HTTPException(status_code=401, detail="Sign in to submit a booking request.")
    rental_start = None
    if enquiry.request_type not in {"Rental", "Purchase"}:
        raise HTTPException(status_code=400, detail="Request type must be Rental or Purchase.")
    if enquiry.request_type == "Rental":
        if actor and actor["role"] == "lender":
            raise HTTPException(
                status_code=403,
                detail="Lender accounts cannot submit rental requests. Sign in with a renter account to rent equipment.",
            )
        if not enquiry.start_date or enquiry.rental_days is None:
            raise HTTPException(status_code=400, detail="Rental requests require a start date and duration.")
        rental_start = _parse_availability_date(enquiry.start_date)
        if rental_start < date.today():
            raise HTTPException(status_code=400, detail="Rental start date cannot be in the past.")
        if enquiry.rental_days < 1 or enquiry.rental_days > 365:
            raise HTTPException(status_code=400, detail="Rental duration must be between 1 and 365 days.")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("BEGIN IMMEDIATE")

    cursor.execute("SELECT * FROM equipment WHERE id = ?", (enquiry.equipment_id,))
    equip = cursor.fetchone()
    if not equip:
        conn.close()
        raise HTTPException(status_code=404, detail="Equipment not found.")
    if not equip["is_active"] or equip["is_deleted"]:
        conn.close()
        raise HTTPException(status_code=404, detail="This equipment listing is not currently available.")
    if equip["approval_status"] != "approved":
        conn.close()
        raise HTTPException(status_code=404, detail="This equipment listing is not currently available.")
    if enquiry.request_type == "Rental" and not equip["is_available_for_rent"]:
        conn.close()
        raise HTTPException(status_code=409, detail="This equipment is not available for rent.")
    if enquiry.request_type == "Purchase" and not equip["is_available_for_purchase"]:
        conn.close()
        raise HTTPException(status_code=409, detail="This equipment is not available for purchase.")

    estimated_amount = 0.0
    if enquiry.request_type == "Rental":
        if rental_start is None:
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=400, detail="Rental start date is required.")
        booked_dates = _get_booked_dates(cursor, enquiry.equipment_id)
        conflict = next(
            (
                (rental_start + timedelta(days=offset)).isoformat()
                for offset in range(enquiry.rental_days)
                if (rental_start + timedelta(days=offset)).isoformat() in booked_dates
            ),
            None
        )
        if conflict:
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail=f"{conflict} is unavailable for rental.")
        days = enquiry.rental_days
        estimated_amount = _estimate_rental_amount(
            cursor, enquiry.equipment_id, rental_start, days, float(equip["rental_price_per_day"])
        )
    else:
        estimated_amount = float(equip["purchase_price"])

    owner_id = equip["owner_id"]

    cursor.execute("""
    INSERT INTO enquiries (
        equipment_id, user_id, owner_id, request_type, customer_name, phone,
        village, start_date, rental_days, estimated_amount, status, notes, status_updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, CURRENT_TIMESTAMP)
    """, (
        enquiry.equipment_id,
        actor["id"] if actor["role"] in {"renter", "lender"} else None,
        owner_id,
        enquiry.request_type,
        enquiry.customer_name.strip(),
        enquiry.phone.strip(),
        enquiry.village or equip["village"],
        enquiry.start_date,
        enquiry.rental_days,
        estimated_amount,
        enquiry.notes
    ))

    enquiry_id = cursor.lastrowid
    _add_booking_status_history(
        cursor,
        enquiry_id,
        "Pending",
        "Rental request submitted and waiting for owner review." if enquiry.request_type == "Rental"
        else "Purchase enquiry submitted and waiting for owner review.",
        "renter"
    )
    conn.commit()

    cursor.execute("""
    SELECT e.*, eq.name as equipment_name, eq.village as equipment_village,
           eq.image_url as equipment_image, eq.owner_name as owner_name, eq.owner_phone as owner_phone,
           e.notes as owner_note
    FROM enquiries e
    LEFT JOIN equipment eq ON e.equipment_id = eq.id
    WHERE e.id = ?
    """, (enquiry_id,))
    created_row = cursor.fetchone()
    created_enquiry = dict(created_row)
    conn.close()
    _notify_booking_parties(
        enquiry_id,
        "A new request needs your review.",
        is_new_request=True
    )

    return created_enquiry


@app.get("/api/enquiries", response_model=List[EnquiryResponse])
def get_enquiries(
    user_id: Optional[int] = None,
    owner_id: Optional[int] = None,
    role: Optional[str] = None
):
    conn = get_db_connection()
    cursor = conn.cursor()

    query = """
    SELECT e.*, eq.name as equipment_name, eq.village as equipment_village,
           eq.image_url as equipment_image, eq.owner_name as owner_name, eq.owner_phone as owner_phone,
           e.notes as owner_note
    FROM enquiries e
    LEFT JOIN equipment eq ON e.equipment_id = eq.id
    WHERE 1=1
    """
    params = []

    if user_id:
        if role == "renter":
            query += " AND e.user_id = ?"
            params.append(user_id)
        elif role == "lender":
            query += " AND (e.owner_id = ? OR eq.owner_id = ?)"
            params.extend([user_id, user_id])
    if owner_id:
        query += " AND (e.owner_id = ? OR eq.owner_id = ?)"
        params.extend([owner_id, owner_id])

    query += " ORDER BY e.created_at DESC"

    cursor.execute(query, params)
    rows = [dict(row) for row in cursor.fetchall()]
    for row in rows:
        cursor.execute("""
        SELECT status, message, actor_role, created_at
        FROM booking_status_history
        WHERE enquiry_id = ?
        ORDER BY id ASC
        """, (row["id"],))
        row["status_history"] = [dict(history) for history in cursor.fetchall()]
    conn.close()

    return rows


@app.post("/api/enquiries/{enquiry_id}/workflow")
def update_booking_workflow(enquiry_id: int, payload: EnquiryWorkflow, authorization: Optional[str] = Header(default=None)):
    if authorization:
        actor = get_current_user(authorization)
        payload.actor_id = actor["id"]
        payload.actor_role = "lender" if actor["role"] == "lender" else ("renter" if actor["role"] == "renter" else actor["role"])
    proposed_start_input = None
    if payload.action == "propose" and payload.proposed_start_date:
        proposed_start_input = _parse_availability_date(payload.proposed_start_date)

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("BEGIN IMMEDIATE")
    cursor.execute("""
    SELECT e.*, eq.owner_id AS equipment_owner_id, eq.rental_price_per_day
    FROM enquiries e
    JOIN equipment eq ON e.equipment_id = eq.id
    WHERE e.id = ?
    """, (enquiry_id,))
    enquiry = cursor.fetchone()
    if not enquiry:
        conn.rollback()
        conn.close()
        raise HTTPException(status_code=404, detail="Booking request not found.")

    is_owner = payload.actor_role == "lender" and enquiry["equipment_owner_id"] == payload.actor_id
    is_renter = payload.actor_role == "renter" and enquiry["user_id"] == payload.actor_id
    is_frontdesk = payload.actor_role == "frontdesk"
    is_admin = payload.actor_role == "admin"
    if not (is_owner or is_renter or is_frontdesk or is_admin):
        conn.rollback()
        conn.close()
        raise HTTPException(status_code=403, detail="You are not allowed to update this booking.")

    current_status = enquiry["status"]
    action = payload.action
    new_status = current_status
    note = payload.note.strip() if payload.note and payload.note.strip() else ""
    proposed_start = None
    proposed_days = None

    if action == "accept":
        if not is_owner or current_status != "Pending":
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail="Only the equipment owner can accept a pending request.")
        new_status = "Accepted"
        note = note or "Owner accepted the requested dates."
    elif action == "decline":
        if not is_owner or current_status not in ("Pending", "Proposed"):
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail="Only the equipment owner can decline a pending request or proposal.")
        new_status = "Declined"
        note = note or "Owner declined the request."
    elif action == "propose":
        if not is_owner or current_status not in ("Pending", "Proposed"):
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail="Only the equipment owner can propose dates for a pending request.")
        if enquiry["request_type"] != "Rental" or not payload.proposed_start_date or payload.proposed_rental_days is None:
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=400, detail="A proposed rental date and duration are required.")
        proposed_start = proposed_start_input
        if proposed_start is None:
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=400, detail="A proposed rental start date is required.")
        proposed_days = payload.proposed_rental_days
        if proposed_start < date.today() or proposed_days < 1 or proposed_days > 365:
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=400, detail="Proposed dates must be future dates with a duration from 1 to 365 days.")
        unavailable_dates = _get_booked_dates(
            cursor, enquiry["equipment_id"], exclude_enquiry_id=enquiry_id
        )
        conflict = next(
            (
                (proposed_start + timedelta(days=offset)).isoformat()
                for offset in range(proposed_days)
                if (proposed_start + timedelta(days=offset)).isoformat() in unavailable_dates
            ),
            None
        )
        if conflict:
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail=f"{conflict} is unavailable for this proposal.")
        new_status = "Proposed"
        note = note or "Owner proposed different rental dates. Please confirm or decline."
    elif action == "confirm_proposal":
        if not is_renter or current_status != "Proposed":
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail="Only the requesting farmer can confirm a proposed date.")
        new_status = "Accepted"
        proposed_start = _parse_availability_date(enquiry["proposed_start_date"])
        proposed_days = enquiry["proposed_rental_days"]
        note = note or "Farmer confirmed the owner's proposed dates."
    elif action == "decline_proposal":
        if not is_renter or current_status != "Proposed":
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail="Only the requesting farmer can decline a proposed date.")
        new_status = "Declined"
        note = note or "Farmer declined the owner's proposed dates."
    elif action == "cancel":
        if not (is_owner or is_renter) or current_status not in ("Pending", "Proposed", "Accepted", "Confirmed"):
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail="This booking can no longer be cancelled.")
        new_status = "Cancelled"
        note = note or ("Booking cancelled by equipment owner." if is_owner else "Booking cancelled by farmer.")
    elif action == "dispatch":
        if not (is_owner or is_frontdesk) or current_status not in ("Accepted", "Confirmed"):
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail="Only an accepted booking can be dispatched.")
        new_status = "Dispatched"
        note = note or "Equipment has been dispatched."
    elif action == "complete":
        if not (is_owner or is_renter or is_frontdesk) or current_status not in ("Accepted", "Confirmed", "Dispatched"):
            conn.rollback()
            conn.close()
            raise HTTPException(status_code=409, detail="Only an active booking can be marked complete.")
        new_status = "Completed"
        note = note or "Booking marked complete."

    if action == "propose":
        cursor.execute("""
        UPDATE enquiries
        SET status = ?, proposed_start_date = ?, proposed_rental_days = ?,
            proposed_estimated_amount = ?,
            status_note = ?, status_updated_at = CURRENT_TIMESTAMP,
            notes = COALESCE(?, notes)
        WHERE id = ?
        """, (
            new_status, proposed_start.isoformat(), proposed_days,
            _estimate_rental_amount(
                cursor, enquiry["equipment_id"], proposed_start, proposed_days,
                float(enquiry["rental_price_per_day"])
            ), note,
            payload.note.strip() if payload.note and payload.note.strip() else None,
            enquiry_id
        ))
    elif action == "confirm_proposal":
        cursor.execute("""
        UPDATE enquiries
        SET status = ?, start_date = ?, rental_days = ?, proposed_start_date = NULL,
            proposed_rental_days = NULL, proposed_estimated_amount = NULL,
            estimated_amount = ?, status_note = ?, status_updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """, (
            new_status, proposed_start.isoformat(), proposed_days,
            _estimate_rental_amount(
                cursor, enquiry["equipment_id"], proposed_start, proposed_days,
                float(enquiry["rental_price_per_day"])
            ), note, enquiry_id
        ))
    elif action == "decline_proposal":
        cursor.execute("""
        UPDATE enquiries
        SET status = ?, proposed_start_date = NULL, proposed_rental_days = NULL,
            proposed_estimated_amount = NULL,
            status_note = ?, status_updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """, (new_status, note, enquiry_id))
    else:
        cursor.execute("""
        UPDATE enquiries
        SET status = ?, status_note = ?, status_updated_at = CURRENT_TIMESTAMP,
            notes = COALESCE(?, notes)
        WHERE id = ?
        """, (
            new_status, note,
            payload.note.strip() if payload.note and payload.note.strip() else None,
            enquiry_id
        ))

    _add_booking_status_history(cursor, enquiry_id, new_status, note, payload.actor_role)
    conn.commit()
    conn.close()
    _notify_booking_parties(enquiry_id, note, actor_role=payload.actor_role)
    return {"id": enquiry_id, "status": new_status, "message": note}


@app.patch("/api/enquiries/{enquiry_id}/status")
def update_enquiry_status(
    enquiry_id: int,
    payload: StatusUpdate,
    actor: dict = Depends(get_current_user),
):
    if actor["role"] != "frontdesk":
        raise HTTPException(
            status_code=403,
            detail="Only the Bellary front desk can update dispatch and completion status.",
        )

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("BEGIN IMMEDIATE")
    cursor.execute("SELECT status FROM enquiries WHERE id = ?", (enquiry_id,))
    enquiry = cursor.fetchone()
    if not enquiry:
        conn.rollback()
        conn.close()
        raise HTTPException(status_code=404, detail="Booking request not found.")

    allowed_transitions = {
        "Pending": {"Confirmed", "Declined", "Cancelled"},
        "Proposed": {"Declined", "Cancelled"},
        "Accepted": {"Dispatched", "Completed", "Cancelled"},
        "Confirmed": {"Dispatched", "Completed", "Cancelled"},
        "Dispatched": {"Completed"},
    }
    if payload.status not in allowed_transitions.get(enquiry["status"], set()):
        conn.rollback()
        conn.close()
        raise HTTPException(
            status_code=409,
            detail=f"Cannot move booking from {enquiry['status']} to {payload.status}."
        )

    cursor.execute("""
    UPDATE enquiries
    SET status = ?, status_note = ?, status_updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
    """, (payload.status, f"Front desk updated booking to {payload.status}.", enquiry_id))
    _add_booking_status_history(
        cursor, enquiry_id, payload.status,
        f"Front desk updated booking to {payload.status}.", "frontdesk"
    )
    conn.commit()
    conn.close()
    _notify_booking_parties(
        enquiry_id,
        f"Front desk updated the booking status to {payload.status}.",
        actor_role="frontdesk"
    )
    return {"message": f"Booking status updated to {payload.status}."}


@app.get("/api/notifications", response_model=List[NotificationResponse])
def get_notifications(user_id: int = Query(..., gt=0), limit: int = Query(default=30, ge=1, le=100)):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT id, enquiry_id, title, message, is_read, created_at
    FROM notifications
    WHERE user_id = ?
    ORDER BY created_at DESC, id DESC
    LIMIT ?
    """, (user_id, limit))
    notifications = [dict(row) for row in cursor.fetchall()]
    for notification in notifications:
        cursor.execute("""
        SELECT channel, status
        FROM notification_deliveries
        WHERE notification_id = ?
        ORDER BY id ASC
        """, (notification["id"],))
        notification["deliveries"] = [dict(row) for row in cursor.fetchall()]
        notification["is_read"] = bool(notification["is_read"])
    conn.close()
    return notifications


@app.patch("/api/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, user_id: int = Query(..., gt=0)):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
        (notification_id, user_id)
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Notification not found.")
    conn.commit()
    conn.close()
    return {"id": notification_id, "is_read": True}


@app.get("/api/frontdesk/stats")
def get_frontdesk_stats():
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute(
        """SELECT COUNT(*) as count, SUM(units_available) as total_units
        FROM equipment
        WHERE is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'"""
    )
    eq_row = cursor.fetchone()

    cursor.execute(
        """SELECT COUNT(DISTINCT village) as village_count FROM equipment
        WHERE is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'"""
    )
    vil_row = cursor.fetchone()

    cursor.execute("SELECT status, COUNT(*) as count FROM enquiries GROUP BY status")
    enq_rows = cursor.fetchall()
    status_counts = {r["status"]: r["count"] for r in enq_rows}

    cursor.execute("""
    SELECT village, COUNT(*) as listings, SUM(units_available) as units
    FROM equipment
    WHERE is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'
    GROUP BY village
    ORDER BY units DESC
    """)
    village_breakdown = [dict(r) for r in cursor.fetchall()]
    conn.close()

    return {
        "total_listings": eq_row["count"] or 0,
        "total_physical_units": eq_row["total_units"] or 0,
        "villages_covered": vil_row["village_count"] or 0,
        "enquiries_pending": status_counts.get("Pending", 0),
        "enquiries_confirmed": status_counts.get("Accepted", 0) + status_counts.get("Confirmed", 0),
        "enquiries_dispatched": status_counts.get("Dispatched", 0),
        "village_breakdown": village_breakdown
    }



# -------------------------------------------------------------
# BELLARY AGRI WEATHER & OPERATIONS ADVISORY
# -------------------------------------------------------------
@app.get("/api/weather/bellary")
def get_bellary_agri_weather():
    return {
        "location": "Bellary District Hub • ಬಳ್ಳಾರಿ",
        "temp_c": 31,
        "condition": "Sunny & Clear (ಬಿಸಿಲು)",
        "humidity_pct": 38,
        "wind_speed_kmh": 8,
        "wind_direction": "NE (ಈಶಾನ್ಯ)",
        "soil_moisture_pct": 42,
        "rain_chance_pct": 5,
        "advisories": {
            "spraying": {
                "status": "Optimal (ಉತ್ತಮ)",
                "badge": "Safe Spraying",
                "detail": "Wind drift is low (8 km/h). Safe for horizontal boom & orchard mist spraying in Siruguppa & Sandur."
            },
            "harvesting": {
                "status": "Favorable (ಅನುಕೂಲ)",
                "badge": "Active Harvesting",
                "detail": "Dry field conditions and clear skies. Ideal for rubber-track & combine paddy harvesting."
            },
            "plowing": {
                "status": "Ready (ಸಿದ್ಧ)",
                "badge": "Prime Plowing",
                "detail": "Moderate soil moisture. Great for 50+ HP heavy plowing, rotavators, and seed drilling."
            }
        }
    }

# -------------------------------------------------------------
# BELLARY VILLAGE DISTANCE & TRANSIT FEE CALCULATOR
# -------------------------------------------------------------
BELLARY_VILLAGE_DISTANCES = {
    "Bellary City": 0,
    "Bellary Rural": 8,
    "Halakundi": 12,
    "Moka": 22,
    "Kurugodu": 28,
    "Sandur": 30,
    "Kampli": 32,
    "Tekkalakote": 40,
    "Siruguppa": 45,
    "Sirigeri": 52,
    "Kudligi": 75,
}

@app.get("/api/villages/distance")
def calculate_village_distance(origin: str, destination: str):
    orig_clean = origin.split(" (")[0].strip()
    dest_clean = destination.split(" (")[0].strip()
    
    dist_orig = BELLARY_VILLAGE_DISTANCES.get(orig_clean, 20)
    dist_dest = BELLARY_VILLAGE_DISTANCES.get(dest_clean, 20)
    
    if orig_clean.lower() == dest_clean.lower():
        distance_km = 3
    else:
        distance_km = abs(dist_orig - dist_dest)
        if distance_km == 0:
            distance_km = 15
            
    transit_time_mins = max(10, round((distance_km / 25) * 60))
    delivery_fee = 0 if distance_km <= 5 else round(distance_km * 25)
    
    return {
        "origin": orig_clean,
        "destination": dest_clean,
        "distance_km": distance_km,
        "transit_time_mins": transit_time_mins,
        "estimated_delivery_fee": delivery_fee,
        "fuel_estimate_liters": round(distance_km * 0.22, 1)
    }

# -------------------------------------------------------------
# EQUIPMENT REVIEWS (VERIFIED BELLARY FARMERS)
# -------------------------------------------------------------
@app.get("/api/equipment/{equipment_id}/reviews", response_model=List[ReviewResponse])
def get_equipment_reviews(equipment_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, equipment_id, farmer_name, farmer_village, rating, comment, crop_used, created_at
        FROM reviews WHERE equipment_id = ? ORDER BY id DESC
    """, (equipment_id,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/equipment/{equipment_id}/reviews", response_model=ReviewResponse, status_code=status.HTTP_201_CREATED)
def add_equipment_review(equipment_id: int, review: ReviewCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO reviews (equipment_id, farmer_name, farmer_village, rating, comment, crop_used)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (equipment_id, review.farmer_name, review.farmer_village, review.rating, review.comment, review.crop_used))
    conn.commit()
    new_id = cursor.lastrowid
    cursor.execute("SELECT * FROM reviews WHERE id = ?", (new_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row)


def _offline_copilot_reply(message: str, crop: Optional[str], is_kannada: bool) -> Optional[str]:
    normalized = re.sub(r"[^\w\s]", "", message.lower()).strip()
    if normalized in {"hi", "hello", "hey", "how are you", "how are you doing", "namaste", "namaskara"}:
        if is_kannada:
            return "ನಮಸ್ಕಾರ! ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ, ಧನ್ಯವಾದಗಳು. ಬೆಳೆ ಆರೈಕೆ ಅಥವಾ ಸ್ಥಳೀಯ ಕೃಷಿ ಯಂತ್ರಗಳ ಬಗ್ಗೆ ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?"
        return "I'm doing well, thanks! I can help with general crop-care guidance or SmartEquip's local equipment listings. What are you working on?"

    text = message.lower()
    pest_terms = ("pest", "insect", "disease", "fungus", "fungal", "yellow leaf", "spots", "ಕೀಟ", "ರೋಗ", "ಹಳದಿ")
    water_terms = ("irrigat", "watering", "water management", "ನೀರು", "ನೀರಾವರಿ")
    nutrient_terms = ("fertiliz", "fertilis", "nutrient", "soil health", "ಗೊಬ್ಬರ", "ಮಣ್ಣಿನ ಆರೋಗ್ಯ")
    advice_terms = (
        "advice", "guide", "how to grow", "how do i grow", "how can i grow",
        "what should i", "how to manage", "help me grow", "improve yield", "increase yield",
        "when should i sow", "when to sow", "planting time", "sowing time", "crop care",
        "ಬೆಳೆಸುವುದು", "ಬೆಳೆ ಆರೈಕೆ", "ಬಿತ್ತನೆ",
    )
    is_crop_care_question = any(
        term in text for term in pest_terms + water_terms + nutrient_terms + advice_terms
    )
    if not is_crop_care_question:
        return None

    if not crop:
        if is_kannada:
            return "ಯಾವ ಬೆಳೆ ಮತ್ತು ಯಾವ ಬೆಳವಣಿಗೆ ಹಂತದ ಬಗ್ಗೆ ಕೇಳುತ್ತಿದ್ದೀರಿ? ಬೆಳೆ ಮತ್ತು ಸಮಸ್ಯೆಯ ವಿವರ ತಿಳಿಸಿದರೆ ಸಾಮಾನ್ಯ ಮಾರ್ಗದರ್ಶನ ನೀಡುತ್ತೇನೆ."
        return "Which crop and growth stage are you asking about? Share those details and the issue you are seeing, and I can give general guidance."

    if any(term in text for term in pest_terms):
        if is_kannada:
            return (
                f"{crop} ಬೆಳೆಯಲ್ಲಿ ಮೊದಲು ಕೀಟ ಅಥವಾ ರೋಗವನ್ನು ಸರಿಯಾಗಿ ಗುರುತಿಸಿ: ಹಾನಿಯಿರುವ ಭಾಗಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, "
                "ಹರಡುವಿಕೆಯನ್ನು ಗಮನಿಸಿ, ಸಾಧ್ಯವಾದರೆ ಸ್ಪಷ್ಟ ಚಿತ್ರ ತೆಗೆದುಕೊಳ್ಳಿ. ಗುರುತಿಸದೇ ಔಷಧಿ ಸಿಂಪಡಿಸಬೇಡಿ; "
                "ನಿಖರ ಪರಿಹಾರಕ್ಕೆ ಸ್ಥಳೀಯ ಕೃಷಿ ಅಧಿಕಾರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ. ಯಾವುದೇ ಉತ್ಪನ್ನ ಬಳಸಿದರೆ ಲೇಬಲ್, ಸುರಕ್ಷತಾ ಸಾಧನಗಳು ಮತ್ತು ಕಾಯುವ ಅವಧಿಯನ್ನು ಪಾಲಿಸಿ."
            )
        return (
            f"For {crop}, first identify the pest or disease: inspect affected plants, note how widely it has spread, "
            "and take clear photos if possible. Avoid spraying until the problem is identified; ask your local agriculture "
            "extension officer for a crop-specific recommendation. If using any product, follow its label, protective-equipment "
            "instructions, and pre-harvest interval."
        )

    if any(term in text for term in water_terms):
        if is_kannada:
            return (
                f"{crop} ಬೆಳೆಗೆ ನೀರು ಕೊಡುವಾಗ ಮಣ್ಣಿನ ತೇವಾಂಶ ಮತ್ತು ಬೆಳವಣಿಗೆ ಹಂತವನ್ನು ಪರಿಶೀಲಿಸಿ. ಬೆಳೆ ಒತ್ತಡವಾಗದಂತೆ ನೀರು ನೀಡಿ, "
                "ಆದರೆ ಬೆಳೆ ಪದ್ಧತಿಗೆ ಅಗತ್ಯವಿಲ್ಲದಿದ್ದರೆ ನೀರು ನಿಲ್ಲದಂತೆ ಒಳಚರಂಡಿ ನೋಡಿಕೊಳ್ಳಿ. ಸ್ಥಳೀಯ ಮಣ್ಣು ಮತ್ತು ಹವಾಮಾನಕ್ಕೆ ತಕ್ಕ ವೇಳಾಪಟ್ಟಿಗೆ ಕೃಷಿ ಅಧಿಕಾರಿಯ ಸಲಹೆ ಪಡೆಯಿರಿ."
            )
        return (
            f"For {crop}, check soil moisture and the crop's growth stage before irrigating. Provide enough water to avoid "
            "stress, while maintaining drainage and avoiding waterlogging unless the crop's recommended practice calls for standing water. "
            "Use a schedule suited to your soil and local weather."
        )

    if any(term in text for term in nutrient_terms):
        if is_kannada:
            return (
                f"{crop} ಬೆಳೆಗೆ ಗೊಬ್ಬರದ ಪ್ರಮಾಣವನ್ನು ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ ಮತ್ತು ಸ್ಥಳೀಯ ಕೃಷಿ ಶಿಫಾರಸಿನ ಆಧಾರದಲ್ಲಿ ನಿರ್ಧರಿಸಿ. "
                "ಅಂದಾಜಿನಿಂದ ಹೆಚ್ಚುವರಿ ಗೊಬ್ಬರ ಹಾಕಬೇಡಿ; ಸರಿಯಾದ ಹಂತದಲ್ಲಿ ಮತ್ತು ಶಿಫಾರಸಿನಂತೆ ಮಾತ್ರ ಬಳಸಿ."
            )
        return (
            f"For {crop}, base fertilizer choices and amounts on a soil test and the local crop recommendation. "
            "Avoid adding extra nutrients by guesswork; apply only at the recommended crop stage and rate."
        )

    if is_kannada:
        return (
            f"{crop} ಬೆಳೆಗೆ ಸ್ಥಳೀಯವಾಗಿ ಶಿಫಾರಸು ಮಾಡಿದ ಪ್ರಮಾಣಿತ ಬೀಜ ಬಳಸಿ, ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ ಮಾಡಿಸಿ, ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ ಕಳೆ ನಿಯಂತ್ರಿಸಿ "
            "ಮತ್ತು ನೀರು ನಿಲ್ಲದಂತೆ ನೋಡಿಕೊಳ್ಳಿ. ವಾರಕ್ಕೊಮ್ಮೆ ಕೀಟ/ರೋಗ ಲಕ್ಷಣಗಳನ್ನು ಪರಿಶೀಲಿಸಿ. ಬಿತ್ತನೆ ಸಮಯ ಮತ್ತು ಗೊಬ್ಬರದ ಪ್ರಮಾಣಕ್ಕೆ "
            "ಸ್ಥಳೀಯ ಕೃಷಿ ಕೇಂದ್ರದ ಸಲಹೆ ಅನುಸರಿಸಿ."
        )
    return (
        f"For {crop}, start with certified seed of a locally recommended variety, test the soil, manage weeds early, "
        "and keep drainage appropriate for the crop. Scout regularly for pests or disease. Follow local extension advice "
        "for planting dates and fertilizer rates, since these depend on your soil and conditions."
    )


@app.post("/api/copilot/chat", response_model=CopilotResponse)
def copilot_chat(req: CopilotRequest):
    user_text = req.message.strip()
    msg_lower = user_text.lower()
    search_text = f"{user_text} {req.village or ''} {req.crop or ''}".lower()

    # Detect Kannada language input (Unicode Kannada or Kannada keywords)
    is_kannada_input = bool(re.search(r'[\u0C80-\u0CFF]', user_text)) or any(
        w in msg_lower for w in ["namaskara", "namaste", "beku", "estu", "hege", "kodtira", "bhadige", "badige", "oota", "raitha", "raita", "yantra", "kelsa", "hola", "bhatta", "hatti"]
    )

    asks_bookings = any(
        phrase in msg_lower
        for phrase in (
            "booking",
            "bookings",
            "booking history",
            "booking status",
            "rental request",
            "my enquiries",
            "my inquiries",
        )
    )
    if asks_bookings:
        if not req.user_id:
            return {
                "reply": "Please sign in to see bookings linked to your SmartEquip account.",
                "reply_kannada": None,
                "recommended_equipment": [],
                "tips": [],
            }

        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT role FROM users WHERE id = ?", (req.user_id,))
        user = cursor.fetchone()
        if not user:
            conn.close()
            return {
                "reply": "I couldn't find that account. Please sign in again to view your bookings.",
                "reply_kannada": None,
                "recommended_equipment": [],
                "tips": [],
            }

        booking_query = """
        SELECT e.id, e.request_type, e.status, e.start_date, e.rental_days,
               e.estimated_amount, eq.name AS equipment_name, eq.village AS equipment_village
        FROM enquiries e
        LEFT JOIN equipment eq ON e.equipment_id = eq.id
        """
        if user["role"] == "renter":
            booking_query += " WHERE e.user_id = ?"
            booking_params = (req.user_id,)
        elif user["role"] == "lender":
            booking_query += " WHERE e.owner_id = ? OR eq.owner_id = ?"
            booking_params = (req.user_id, req.user_id)
        else:
            conn.close()
            return {
                "reply": "Please sign in with a renter or equipment-owner account to view bookings.",
                "reply_kannada": None,
                "recommended_equipment": [],
                "tips": [],
            }

        booking_query += " ORDER BY e.created_at DESC LIMIT 10"
        cursor.execute(booking_query, booking_params)
        bookings = cursor.fetchall()
        conn.close()

        if not bookings:
            reply = (
                "I couldn't find any booking requests linked to your account yet."
                if user["role"] == "renter"
                else "There are no booking requests for your equipment yet."
            )
        else:
            heading = (
                "Your booking requests:"
                if user["role"] == "renter"
                else "Booking requests for your equipment:"
            )
            booking_details = []
            for booking in bookings:
                details = [
                    f"#{booking['id']}: {booking['request_type']} - {booking['equipment_name'] or 'equipment'}",
                    f"status: {booking['status']}",
                ]
                if booking["start_date"]:
                    details.append(f"start date: {booking['start_date']}")
                if booking["rental_days"]:
                    details.append(f"{booking['rental_days']} days")
                if booking["estimated_amount"] is not None:
                    details.append(f"estimated amount: ₹{booking['estimated_amount']:,.0f}")
                booking_details.append("; ".join(details))
            reply = heading + "\n" + "\n".join(booking_details)

        return {
            "reply": reply,
            "reply_kannada": None,
            "recommended_equipment": [],
            "tips": [],
        }

    conn = get_db_connection()
    cursor = conn.cursor()

    detected_village = req.village.strip() if req.village and req.village.strip() else None
    villages = ["siruguppa", "kampli", "kurugodu", "tekkalakote", "hospet", "sandur", "moka", "halakundi", "kudligi", "sirigeri"]
    for v in villages:
        if v in search_text:
            detected_village = v.capitalize()
            break

    detected_category = None
    category_map = {
        "tractor": "Tractor",
        "ಟ್ರಾಕ್ಟರ್": "Tractor",
        "ಟ್ರ್ಯಾಕ್ಟರ್": "Tractor",
        "harvester": "Harvester",
        "ಹಾರ್ವೆಸ್ಟರ್": "Harvester",
        "ಕೊಯ್ಲು": "Harvester",
        "tiller": "Power tiller",
        "ಟಿಲ್ಲರ್": "Power tiller",
        "drill": "Seed drill",
        "ಬೀಜ": "Seed drill",
        "planter": "Seed drill",
        "rotavator": "Rotavator",
        "ರೋಟಾವೇಟರ್": "Rotavator",
        "sprayer": "Sprayer",
        "ಸ್ಪ್ರೇಯರ್": "Sprayer",
        "pump": "Water pump",
        "ಪಂಪ್": "Water pump"
    }
    for kw, cat in category_map.items():
        if kw in search_text:
            detected_category = cat
            break

    crop_map = {
        "paddy": ["paddy", "rice", "ಭತ್ತ"],
        "cotton": ["cotton", "ಹತ್ತಿ"],
        "chilli": ["chilli", "chili", "ಮೆಣಸಿನಕಾಯಿ"],
        "maize": ["maize", "corn", "ಮೆಕ್ಕೆಜೋಳ"],
        "groundnut": ["groundnut", "peanut", "ಕಡಲೆಕಾಯಿ"],
        "sugarcane": ["sugarcane", "ಕಬ್ಬು"],
        "banana": ["banana", "ಬಾಳೆ"],
        "grapes": ["grapes", "grape", "ದ್ರಾಕ್ಷಿ"],
        "pomegranate": ["pomegranate", "ದಾಳಿಂಬೆ"],
        "vegetables": ["vegetable", "vegetables", "ತರಕಾರಿ"],
    }
    detected_crop = req.crop.strip() if req.crop and req.crop.strip() else None
    if not detected_crop:
        for crop_name, keywords in crop_map.items():
            if any(keyword in search_text for keyword in keywords):
                detected_crop = crop_name
                break

    asks_purchase = any(word in msg_lower for word in ("purchase", "buy", "own", "ಬೆಲೆ ನೀಡಿ ಖರೀದಿ", "ಖರೀದಿ"))
    asks_price = any(word in msg_lower for word in ("price", "cost", "rate", "ದರ", "ಬೆಲೆ", "ಎಷ್ಟು"))
    asks_rental = any(word in msg_lower for word in ("rent", "rental", "hire", "ಬಾಡಿಗೆ"))
    offline_reply = _offline_copilot_reply(user_text, detected_crop, is_kannada_input)

    sql = "SELECT * FROM equipment WHERE is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'"
    params = []
    if detected_village:
        sql += " AND LOWER(village) = LOWER(?)"
        params.append(detected_village)
    if detected_category:
        sql += " AND category = ?"
        params.append(detected_category)
    if detected_crop:
        crop_keywords = crop_map.get(detected_crop.lower(), [detected_crop.lower()])
        sql += " AND (" + " OR ".join("LOWER(suitable_crops) LIKE ?" for _ in crop_keywords) + ")"
        params.extend(f"%{keyword.lower()}%" for keyword in crop_keywords)

    sql += " ORDER BY units_available DESC, rental_price_per_day ASC LIMIT 3"
    recs = []
    if detected_village or detected_category or detected_crop:
        cursor.execute(sql, params)
        recs = [row_to_equipment_dict(r) for r in cursor.fetchall()]

    if not recs and (detected_category or detected_crop):
        # Relax the village filter first, retaining any category/crop the farmer specified.
        fallback_sql = "SELECT * FROM equipment WHERE is_active = 1 AND is_deleted = 0 AND approval_status = 'approved'"
        fallback_params = []
        if detected_village:
            fallback_sql += " AND LOWER(village) = LOWER(?)"
            fallback_params.append(detected_village)
        if detected_category:
            fallback_sql += " AND category = ?"
            fallback_params.append(detected_category)
        if detected_crop:
            crop_keywords = crop_map.get(detected_crop.lower(), [detected_crop.lower()])
            fallback_sql += " AND (" + " OR ".join("LOWER(suitable_crops) LIKE ?" for _ in crop_keywords) + ")"
            fallback_params.extend(f"%{keyword.lower()}%" for keyword in crop_keywords)
        fallback_sql += " ORDER BY units_available DESC, rental_price_per_day ASC LIMIT 3"
        cursor.execute(fallback_sql, fallback_params)
        recs = [row_to_equipment_dict(r) for r in cursor.fetchall()]

    conn.close()

    # 1. Check for Gemini API key (from frontend request or server environment)
    api_key = (req.gemini_api_key or os.environ.get("GEMINI_API_KEY", "")).strip()
    gemini_reply = None

    if api_key:
        try:
            url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
            system_instruction = (
                "You are SmartEquip Bellary Agri Copilot (ಬಳ್ಳಾರಿ ಕೃಷಿ ಸಹಾಯಕ 🌾). "
                "You advise farmers in Bellary district, Karnataka (Siruguppa, Kampli, Kurugodu, Tekkalakote, Hospet, Sandur, Moka, Kudligi). "
                "CRITICAL INSTRUCTION: If the farmer asks or speaks in Kannada (ಕನ್ನಡ) or Roman Kannada, "
                "you MUST reply completely and fluently in pure, polite Kannada (ಕನ್ನಡ ಲಿಪಿಯಲ್ಲಿಯೇ ಉತ್ತರಿಸಿ). "
                "If they write in English, answer in English with Kannada helpful translations. "
                "Give practical agronomic guidance for Bellary crops (Paddy / ಭತ್ತ, Cotton / ಹತ್ತಿ, Chilli / ಮೆಣಸಿನಕಾಯಿ, Maize / ಮೆಕ್ಕೆಜೋಳ, Groundnut / ಕಡಲೆಕಾಯಿ) "
                "and recommend suitable equipment from the local network (4WD tractors, wetland puddler tractors, track harvesters, boom sprayers). "
                "Keep answers direct, structured, and warm."
            )
            body = {
                "contents": [
                    {
                        "parts": [
                            {"text": f"{system_instruction}\n\nFarmer's Question: {user_text}\nVillage: {detected_village or 'not specified'}\nCrop: {detected_crop or 'not specified'}\nMatching local inventory: {', '.join(item['name'] for item in recs) or 'none'}"}
                        ]
                    }
                ],
                "generationConfig": {
                    "temperature": 0.4,
                    "maxOutputTokens": 600
                }
            }
            req_data = json.dumps(body).encode("utf-8")
            http_req = urllib.request.Request(
                url,
                data=req_data,
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": api_key,
                },
            )
            with urllib.request.urlopen(http_req, timeout=30) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                candidates = resp_json.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts:
                        gemini_reply = parts[0].get("text", "").strip()
                else:
                    copilot_logger.warning("Gemini returned no candidates for a Copilot request.")
        except urllib.error.HTTPError as e:
            copilot_logger.warning("Gemini API returned HTTP %s for a Copilot request.", e.code)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            copilot_logger.warning("Gemini API request failed for a Copilot request: %s", e)

    # 2. Formulate response
    reply_kannada = None
    if gemini_reply:
        reply = gemini_reply
        reply_kannada = gemini_reply if is_kannada_input else None
    elif offline_reply:
        reply = offline_reply
        reply_kannada = offline_reply if is_kannada_input else None
    elif recs:
        selected_names = ", ".join(item["name"] for item in recs[:2])
        location_text = f" in {detected_village}" if detected_village else " in the Bellary area"
        crop_text = f" for {detected_crop}" if detected_crop else ""
        if asks_purchase:
            price_summary = "; ".join(
                f"{item['name']}: ₹{item['purchase_price']:,.0f} to buy"
                for item in recs[:2]
            )
        elif asks_price or asks_rental:
            price_summary = "; ".join(
                f"{item['name']}: ₹{item['rental_price_per_day']:,.0f}/day to rent"
                for item in recs[:2]
            )
        else:
            price_summary = "; ".join(
                f"{item['name']} (₹{item['rental_price_per_day']:,.0f}/day)"
                for item in recs[:2]
            )
        subject = detected_category or "equipment"
        reply = (
            f"For your question about {subject}{crop_text}{location_text}, "
            f"the closest inventory matches are {selected_names}. {price_summary}. "
            "Prices are listed rates; confirm availability and terms with the owner before booking."
        )
        if is_kannada_input:
            reply_kannada = (
                f"{detected_village or 'ಬಳ್ಳಾರಿ'} ಭಾಗದಲ್ಲಿ {detected_crop or detected_category or 'ನಿಮ್ಮ ಅಗತ್ಯಕ್ಕೆ'} "
                f"ಹೊಂದುವ ಯಂತ್ರಗಳು: {selected_names}. "
                + "; ".join(
                    (
                        f"{item['name']}: ಖರೀದಿ ₹{item['purchase_price']:,.0f}"
                        if asks_purchase
                        else f"{item['name']}: ದಿನಕ್ಕೆ ₹{item['rental_price_per_day']:,.0f}"
                    )
                    for item in recs[:2]
                )
                + ". ಬುಕಿಂಗ್ ಮಾಡುವ ಮೊದಲು ಮಾಲೀಕರೊಂದಿಗೆ ಲಭ್ಯತೆ ಮತ್ತು ಷರತ್ತುಗಳನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."
            )
            reply = reply_kannada
    elif detected_village or detected_category or detected_crop:
        requested_details = [
            value for value in (detected_category, detected_crop, detected_village)
            if value
        ]
        if is_kannada_input:
            reply = (
                f"ಸ್ಥಳೀಯ ಪಟ್ಟಿಯಲ್ಲಿ {' / '.join(requested_details)} ಗೆ ಹೊಂದುವ ಯಂತ್ರ ಸಿಗಲಿಲ್ಲ. "
                "ಹತ್ತಿರದ ಊರನ್ನು ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಒಂದು ಆಯ್ಕೆಯನ್ನು ತೆಗೆದುಹಾಕಿ."
            )
            reply_kannada = reply
        else:
            reply = (
                f"I couldn't find a listing matching {' / '.join(requested_details)} in the local inventory. "
                "Try a nearby village or remove one filter, and I can check the available listings."
            )
            reply_kannada = None
    else:
        if is_kannada_input:
            reply = "ಯಂತ್ರಗಳ ಲಭ್ಯತೆ, ಬಾಡಿಗೆ/ಖರೀದಿ ದರ ಅಥವಾ ಬೆಳೆ-ಊರಿಗೆ ಸೂಕ್ತವಾದ ಯಂತ್ರಗಳ ಬಗ್ಗೆ ಸಹಾಯ ಮಾಡುತ್ತೇನೆ. ಯಾವ ಯಂತ್ರ, ಬೆಳೆ ಅಥವಾ ಊರಿನ ಬಗ್ಗೆ ತಿಳಿಯಬೇಕು?"
            reply_kannada = reply
        else:
            reply = (
                f"I couldn't answer \"{user_text}\" from SmartEquip's built-in help. "
                "I can look up equipment and prices, show your bookings, or offer general crop-care guidance."
            )
            reply_kannada = None

    return {
        "reply": reply,
        "reply_kannada": reply_kannada,
        "recommended_equipment": recs,
        "tips": [
            f"{item['name']} is listed in {item['village']} at ₹{item['rental_price_per_day']:,.0f} per day."
            for item in recs[:3]
        ]
    }


@app.post("/api/auth/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegister):
    if payload.role.lower() not in {"renter", "lender", "farmer", "owner"}:
        raise HTTPException(status_code=400, detail="Only farmer and equipment owner accounts can self-register.")
    normalized_role = _role_alias(payload.role)
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", (payload.email.strip(),))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    cursor.execute("""
    INSERT INTO users (
        name, name_kannada, email, password, role, village, phone,
        account_verification_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
    """, (
        payload.name.strip(),
        payload.name_kannada or payload.name.strip(),
        payload.email.strip().lower(),
        _hash_password(payload.password),
        normalized_role,
        payload.village.strip(),
        payload.phone.strip()
    ))
    new_id = cursor.lastrowid
    conn.commit()

    cursor.execute("SELECT * FROM users WHERE id = ?", (new_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row)


@app.post("/api/auth/demo-login", response_model=UserResponse)
def demo_login(payload: DemoLogin):
    if not _demo_mode_enabled():
        raise HTTPException(status_code=403, detail="Demo login is available only in development.")
    normalized_role = _role_alias(payload.role)
    if normalized_role == "admin":
        raise HTTPException(
            status_code=403,
            detail="Administrator accounts must sign in with provisioned credentials.",
        )
    if normalized_role not in {"renter", "lender", "frontdesk"}:
        raise HTTPException(status_code=400, detail="Unknown role.")
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE role = ? LIMIT 1", (normalized_role,))
    user = cursor.fetchone()
    conn.close()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if not user["is_active"]:
        raise HTTPException(status_code=403, detail="This account is blocked.")
    if user["role"] in {"renter", "lender", "farmer", "owner"} and not user["email_verified"]:
        raise HTTPException(status_code=403, detail="Verify your email address before signing in.")
    result = dict(user)
    result["access_token"] = _create_jwt(user["id"], normalized_role, "access", 30)
    result["refresh_token"] = _create_jwt(user["id"], normalized_role, "refresh", 60 * 24 * 7)
    return result


@app.post("/api/auth/login", response_model=UserResponse)
def login_user(payload: UserLogin):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", (payload.email.strip(),))
    user = cursor.fetchone()
    conn.close()
    if not user or not _verify_password(payload.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials.")
    if not user["is_active"]:
        raise HTTPException(status_code=403, detail="This account is blocked.")
    if user["role"] in {"renter", "lender", "farmer", "owner"} and not user["email_verified"]:
        raise HTTPException(status_code=403, detail="Verify your email address before signing in.")
    if not str(user["password"]).startswith("pbkdf2_sha256$"):
        conn = get_db_connection()
        conn.execute("UPDATE users SET password = ? WHERE id = ?", (_hash_password(payload.password), user["id"]))
        conn.commit()
        conn.close()
    result = dict(user)
    result["access_token"] = _create_jwt(user["id"], user["role"], "access", 30)
    result["refresh_token"] = _create_jwt(user["id"], user["role"], "refresh", 60 * 24 * 7)
    return result


@app.get("/api/auth/me", response_model=UserResponse)
def auth_me(user: dict = Depends(get_current_user)):
    return user


@app.post("/api/auth/refresh", response_model=UserResponse)
def refresh_auth(payload: RefreshRequest):
    claims = _verify_jwt(payload.refresh_token, "refresh")
    conn = get_db_connection()
    user = conn.execute("SELECT * FROM users WHERE id = ?", (int(claims["sub"]),)).fetchone()
    conn.close()
    if not user or not user["is_active"]:
        raise HTTPException(status_code=401, detail="Account unavailable.")
    if user["role"] in {"renter", "lender", "farmer", "owner"} and not user["email_verified"]:
        raise HTTPException(status_code=403, detail="Verify your email address before signing in.")
    result = dict(user)
    result["access_token"] = _create_jwt(user["id"], user["role"], "access", 30)
    result["refresh_token"] = _create_jwt(user["id"], user["role"], "refresh", 60 * 24 * 7)
    return result


@app.post("/api/auth/otp/request")
def request_auth_otp(payload: OTPRequest):
    conn = get_db_connection()
    user = conn.execute(
        "SELECT id, email_verified FROM users WHERE LOWER(email) = LOWER(?)",
        (payload.email.strip(),),
    ).fetchone()
    if payload.purpose == "reset_password" and not user:
        conn.close()
        raise HTTPException(status_code=404, detail="No account exists for this email.")
    if payload.purpose == "verify_email":
        if not user:
            conn.close()
            raise HTTPException(status_code=404, detail="No account exists for this email.")
        if user["email_verified"]:
            conn.close()
            raise HTTPException(status_code=409, detail="This email address is already verified.")
    recent_requests = conn.execute("""
    SELECT COUNT(*) AS count FROM password_otps
    WHERE LOWER(email) = LOWER(?) AND purpose = ?
      AND created_at >= datetime('now', '-15 minutes')
    """, (payload.email.strip(), payload.purpose)).fetchone()["count"]
    if recent_requests >= 5:
        conn.close()
        raise HTTPException(status_code=429, detail="Too many OTP requests. Try again in 15 minutes.")
    conn.close()

    otp = f"{secrets.randbelow(1000000):06d}"
    app_environment = os.getenv("APP_ENV", "").strip().lower()
    test_mode = app_environment == "test"
    development_mode = app_environment == "development"
    smtp_sender = os.getenv("SMTP_FROM", os.getenv("SMTP_USERNAME", "")).strip()
    should_send_email = not test_mode and (
        not development_mode
        or bool(os.getenv("SMTP_HOST", "").strip() and smtp_sender)
    )
    if should_send_email:
        subject, plain_message, html_message = _build_otp_email(otp, payload.purpose)
        sent, error = _send_email_notification(
            payload.email.strip(),
            subject,
            plain_message,
            html_message,
        )
        if not sent:
            logger.error("Could not send %s OTP email: %s", payload.purpose, error)
            raise HTTPException(status_code=503, detail="Email delivery is unavailable. Please try again later.")

    conn = get_db_connection()
    conn.execute("UPDATE password_otps SET used = 1 WHERE LOWER(email) = LOWER(?) AND purpose = ?",
                 (payload.email.strip(), payload.purpose))
    conn.execute("""
    INSERT INTO password_otps (email, otp, purpose, expires_at)
    VALUES (?, ?, ?, ?)
    """, (payload.email.strip().lower(), otp, payload.purpose,
          (datetime.utcnow() + timedelta(minutes=10)).isoformat()))
    conn.commit()
    conn.close()

    return {"message": "OTP sent.", "development_otp": None if should_send_email else otp}


@app.post("/api/auth/otp/verify")
def verify_auth_otp(payload: OTPVerify):
    conn = get_db_connection()
    row = conn.execute("""
    SELECT * FROM password_otps
    WHERE LOWER(email) = LOWER(?) AND purpose = ? AND used = 0
    ORDER BY id DESC LIMIT 1
    """, (payload.email.strip(), payload.purpose)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=400, detail="Invalid OTP.")
    if datetime.fromisoformat(row["expires_at"]) < datetime.utcnow():
        conn.execute("UPDATE password_otps SET used = 1 WHERE id = ?", (row["id"],))
        conn.commit()
        conn.close()
        raise HTTPException(status_code=400, detail="OTP expired.")
    if row["attempts"] >= 5:
        conn.execute("UPDATE password_otps SET used = 1 WHERE id = ?", (row["id"],))
        conn.commit()
        conn.close()
        raise HTTPException(status_code=429, detail="Too many incorrect OTP attempts. Request a new code.")
    if not hmac.compare_digest(str(row["otp"]), payload.otp.strip()):
        attempts = row["attempts"] + 1
        limit_reached = attempts >= 5
        conn.execute(
            "UPDATE password_otps SET attempts = ?, used = ? WHERE id = ?",
            (attempts, int(limit_reached), row["id"]),
        )
        conn.commit()
        conn.close()
        if limit_reached:
            raise HTTPException(status_code=429, detail="Too many incorrect OTP attempts. Request a new code.")
        raise HTTPException(status_code=400, detail="Invalid OTP.")

    if payload.purpose == "reset_password":
        if not payload.new_password:
            conn.close()
            raise HTTPException(status_code=400, detail="New password is required.")
        conn.execute("UPDATE users SET password = ? WHERE LOWER(email) = LOWER(?)",
                     (_hash_password(payload.new_password), payload.email.strip()))
    else:
        cursor = conn.execute(
            "UPDATE users SET email_verified = 1 WHERE LOWER(email) = LOWER(?)",
            (payload.email.strip(),),
        )
        if cursor.rowcount == 0:
            conn.close()
            raise HTTPException(status_code=404, detail="No account exists for this email.")
    conn.execute("UPDATE password_otps SET used = 1 WHERE id = ?", (row["id"],))
    conn.commit()
    conn.close()
    return {"message": "Verification completed."}


@app.patch("/api/admin/users/{user_id}/status")
def update_user_account_status(user_id: int, payload: AccountStatusUpdate,
                               authorization: Optional[str] = Header(default=None)):
    if not authorization:
        raise HTTPException(status_code=401, detail="Authentication required.")
    actor = get_current_user(authorization)
    if actor["role"] != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")
    conn = get_db_connection()
    user = conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found.")
    if user_id == actor["id"] and not payload.is_active:
        conn.close()
        raise HTTPException(status_code=400, detail="You cannot block your own administrator account.")
    target = conn.execute("SELECT role, is_active FROM users WHERE id = ?", (user_id,)).fetchone()
    if target["role"] == "admin" and target["is_active"] and not payload.is_active:
        active_admins = conn.execute(
            "SELECT COUNT(*) FROM users WHERE role = 'admin' AND is_active = 1"
        ).fetchone()[0]
        if active_admins <= 1:
            conn.close()
            raise HTTPException(status_code=409, detail="At least one active administrator must remain.")
    conn.execute("UPDATE users SET is_active = ? WHERE id = ?", (1 if payload.is_active else 0, user_id))
    conn.commit()
    conn.close()
    return {"id": user_id, "is_active": payload.is_active}


def _require_admin(actor: dict) -> None:
    if actor["role"] != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")


@app.get("/api/admin/overview")
def get_admin_overview(actor: dict = Depends(get_current_user)):
    _require_admin(actor)
    conn = get_db_connection()
    result = {
        "pending_accounts": conn.execute(
            "SELECT COUNT(*) FROM users WHERE role IN ('renter', 'lender') AND account_verification_status = 'pending'"
        ).fetchone()[0],
        "pending_owner_documents": conn.execute(
            "SELECT COUNT(*) FROM owner_verifications WHERE status = 'pending'"
        ).fetchone()[0],
        "pending_listings": conn.execute(
            "SELECT COUNT(*) FROM equipment WHERE approval_status = 'pending' AND is_deleted = 0"
        ).fetchone()[0],
        "open_complaints": conn.execute(
            "SELECT COUNT(*) FROM complaints WHERE status IN ('open', 'under_review')"
        ).fetchone()[0],
        "open_disputes": conn.execute(
            "SELECT COUNT(*) FROM disputes WHERE status IN ('open', 'under_review')"
        ).fetchone()[0],
        "active_categories": conn.execute(
            "SELECT COUNT(*) FROM equipment_categories WHERE is_active = 1"
        ).fetchone()[0],
        "total_users": conn.execute(
            "SELECT COUNT(*) FROM users WHERE role IN ('renter', 'lender')"
        ).fetchone()[0],
        "active_listings": conn.execute(
            "SELECT COUNT(*) FROM equipment WHERE approval_status = 'approved' AND is_active = 1 AND is_deleted = 0"
        ).fetchone()[0],
    }
    conn.close()
    return result


@app.get("/api/admin/users")
def get_admin_users(actor: dict = Depends(get_current_user)):
    _require_admin(actor)
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT u.id, u.name, u.email, u.role, u.village, u.phone, u.is_active,
               u.email_verified, u.account_verification_status, u.account_verification_note,
               u.created_at, v.status AS owner_document_status, v.document_type
        FROM users u
        LEFT JOIN owner_verifications v ON v.owner_id = u.id
        WHERE u.role IN ('renter', 'lender', 'frontdesk', 'admin')
        ORDER BY u.created_at DESC, u.id DESC
    """).fetchall()
    conn.close()
    users = [dict(row) for row in rows]
    for user in users:
        user["is_active"] = bool(user["is_active"])
        user["email_verified"] = bool(user["email_verified"])
    return users


@app.patch("/api/admin/users/{user_id}/verification")
def update_user_verification(
    user_id: int,
    payload: AccountVerificationUpdate,
    actor: dict = Depends(get_current_user),
):
    _require_admin(actor)
    if payload.status == "rejected" and not (payload.note and payload.note.strip()):
        raise HTTPException(status_code=400, detail="A reason is required when rejecting an account.")
    conn = get_db_connection()
    user = conn.execute(
        "SELECT id, role FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    if not user:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found.")
    if user["role"] not in {"renter", "lender"}:
        conn.close()
        raise HTTPException(status_code=400, detail="Only farmer and equipment-owner accounts can be verified here.")
    conn.execute(
        """UPDATE users
        SET account_verification_status = ?, account_verification_note = ?,
            account_verification_reviewed_at = CURRENT_TIMESTAMP,
            account_verification_reviewed_by = ?
        WHERE id = ?""",
        (payload.status, payload.note.strip() if payload.note else None, actor["id"], user_id),
    )
    conn.commit()
    conn.close()
    return {"id": user_id, "status": payload.status}


@app.get("/api/admin/listings")
def get_admin_listings(actor: dict = Depends(get_current_user)):
    _require_admin(actor)
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT e.id, e.name, e.category, e.village, e.rental_price_per_day,
               e.purchase_price, e.approval_status, e.approval_note, e.is_active,
               e.created_at, u.id AS owner_id, u.name AS owner_name,
               u.email AS owner_email, u.account_verification_status
        FROM equipment e
        LEFT JOIN users u ON u.id = e.owner_id
        WHERE e.is_deleted = 0
        ORDER BY CASE e.approval_status WHEN 'pending' THEN 0 ELSE 1 END,
                 e.created_at DESC, e.id DESC
    """).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.patch("/api/admin/listings/{equipment_id}/review")
def review_equipment_listing(
    equipment_id: int,
    payload: ListingReviewUpdate,
    actor: dict = Depends(get_current_user),
):
    _require_admin(actor)
    if payload.status == "rejected" and not (payload.note and payload.note.strip()):
        raise HTTPException(status_code=400, detail="A reason is required when rejecting a listing.")
    conn = get_db_connection()
    listing = conn.execute(
        "SELECT id FROM equipment WHERE id = ? AND is_deleted = 0",
        (equipment_id,),
    ).fetchone()
    if not listing:
        conn.close()
        raise HTTPException(status_code=404, detail="Listing not found.")
    conn.execute(
        """UPDATE equipment
        SET approval_status = ?, approval_note = ?, approval_reviewed_at = CURRENT_TIMESTAMP,
            approval_reviewed_by = ?,
            is_active = CASE WHEN ? = 'rejected' THEN 0 ELSE is_active END
        WHERE id = ?""",
        (
            payload.status,
            payload.note.strip() if payload.note else None,
            actor["id"],
            payload.status,
            equipment_id,
        ),
    )
    conn.commit()
    conn.close()
    return {"id": equipment_id, "status": payload.status}


@app.get("/api/admin/categories")
def get_admin_categories(actor: dict = Depends(get_current_user)):
    _require_admin(actor)
    conn = get_db_connection()
    rows = conn.execute(
        """SELECT c.id, c.name, c.is_active, c.created_at,
                  COUNT(e.id) AS listing_count
           FROM equipment_categories c
           LEFT JOIN equipment e ON LOWER(e.category) = LOWER(c.name) AND e.is_deleted = 0
           GROUP BY c.id
           ORDER BY c.name COLLATE NOCASE"""
    ).fetchall()
    conn.close()
    return [{**dict(row), "is_active": bool(row["is_active"])} for row in rows]


@app.post("/api/admin/categories", status_code=status.HTTP_201_CREATED)
def create_equipment_category(
    payload: EquipmentCategoryCreate,
    actor: dict = Depends(get_current_user),
):
    _require_admin(actor)
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Category name cannot be blank.")
    conn = get_db_connection()
    try:
        cursor = conn.execute(
            "INSERT INTO equipment_categories (name) VALUES (?)",
            (name,),
        )
        conn.commit()
        category_id = cursor.lastrowid
    except sqlite3.IntegrityError:
        conn.close()
        raise HTTPException(status_code=409, detail="A category with this name already exists.")
    conn.close()
    return {"id": category_id, "name": name, "is_active": True}


@app.patch("/api/admin/categories/{category_id}/status")
def update_equipment_category_status(
    category_id: int,
    payload: EquipmentCategoryStatusUpdate,
    actor: dict = Depends(get_current_user),
):
    _require_admin(actor)
    conn = get_db_connection()
    cursor = conn.execute(
        "UPDATE equipment_categories SET is_active = ? WHERE id = ?",
        (1 if payload.is_active else 0, category_id),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Category not found.")
    conn.commit()
    conn.close()
    return {"id": category_id, "is_active": payload.is_active}


@app.post("/api/complaints", status_code=status.HTTP_201_CREATED)
def create_complaint(
    payload: ComplaintCreate,
    actor: dict = Depends(get_current_user),
):
    conn = get_db_connection()
    if payload.equipment_id is not None and not conn.execute(
        "SELECT 1 FROM equipment WHERE id = ? AND is_deleted = 0",
        (payload.equipment_id,),
    ).fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Related listing not found.")
    if payload.enquiry_id is not None:
        enquiry = conn.execute(
            "SELECT id, user_id, owner_id, equipment_id FROM enquiries WHERE id = ?",
            (payload.enquiry_id,),
        ).fetchone()
        if not enquiry:
            conn.close()
            raise HTTPException(status_code=404, detail="Related booking not found.")
        is_party = actor["id"] in (enquiry["user_id"], enquiry["owner_id"])
        if actor["role"] not in {"admin", "frontdesk"} and not is_party:
            conn.close()
            raise HTTPException(status_code=404, detail="Related booking not found.")
        if payload.equipment_id is not None and payload.equipment_id != enquiry["equipment_id"]:
            conn.close()
            raise HTTPException(status_code=400, detail="The listing does not match the selected booking.")
    cursor = conn.execute(
        """INSERT INTO complaints (reporter_id, subject, description, equipment_id, enquiry_id)
        VALUES (?, ?, ?, ?, ?)""",
        (actor["id"], payload.subject.strip(), payload.description.strip(),
         payload.equipment_id, payload.enquiry_id),
    )
    conn.commit()
    complaint_id = cursor.lastrowid
    conn.close()
    return {"id": complaint_id, "status": "open"}


@app.get("/api/admin/complaints")
def get_admin_complaints(actor: dict = Depends(get_current_user)):
    _require_admin(actor)
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT c.id, c.subject, c.description, c.equipment_id, c.enquiry_id,
               c.status, c.resolution_note, c.created_at, c.updated_at,
               u.id AS reporter_id, u.name AS reporter_name, u.email AS reporter_email,
               e.name AS equipment_name
        FROM complaints c
        LEFT JOIN users u ON u.id = c.reporter_id
        LEFT JOIN equipment e ON e.id = c.equipment_id
        ORDER BY CASE c.status WHEN 'open' THEN 0 WHEN 'under_review' THEN 1 ELSE 2 END,
                 c.updated_at DESC, c.id DESC
    """).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.patch("/api/admin/complaints/{complaint_id}")
def update_admin_complaint(
    complaint_id: int,
    payload: ComplaintUpdate,
    actor: dict = Depends(get_current_user),
):
    _require_admin(actor)
    if payload.status == "resolved" and not (payload.resolution_note or "").strip():
        raise HTTPException(status_code=400, detail="Add a resolution note before resolving a complaint.")
    conn = get_db_connection()
    cursor = conn.execute(
        """UPDATE complaints
        SET status = ?, resolution_note = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?""",
        (payload.status, payload.resolution_note.strip() if payload.resolution_note else None,
         actor["id"], complaint_id),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Complaint not found.")
    conn.commit()
    conn.close()
    return {"id": complaint_id, "status": payload.status}


@app.get("/api/admin/disputes")
def get_admin_disputes(actor: dict = Depends(get_current_user)):
    _require_admin(actor)
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT d.id, d.enquiry_id, d.summary, d.status, d.resolution_note,
               d.created_at, d.updated_at, opener.name AS opened_by_name,
               e.customer_name, e.phone AS customer_phone, e.village,
               e.status AS booking_status, eq.name AS equipment_name,
               owner.name AS owner_name
        FROM disputes d
        JOIN enquiries e ON e.id = d.enquiry_id
        JOIN equipment eq ON eq.id = e.equipment_id
        LEFT JOIN users opener ON opener.id = d.opened_by
        LEFT JOIN users owner ON owner.id = e.owner_id
        ORDER BY CASE d.status WHEN 'open' THEN 0 WHEN 'under_review' THEN 1 ELSE 2 END,
                 d.updated_at DESC, d.id DESC
    """).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.post("/api/admin/disputes", status_code=status.HTTP_201_CREATED)
def create_admin_dispute(
    payload: DisputeCreate,
    actor: dict = Depends(get_current_user),
):
    _require_admin(actor)
    conn = get_db_connection()
    enquiry = conn.execute(
        "SELECT id FROM enquiries WHERE id = ?",
        (payload.enquiry_id,),
    ).fetchone()
    if not enquiry:
        conn.close()
        raise HTTPException(status_code=404, detail="Booking not found.")
    active = conn.execute(
        "SELECT id FROM disputes WHERE enquiry_id = ? AND status IN ('open', 'under_review')",
        (payload.enquiry_id,),
    ).fetchone()
    if active:
        conn.close()
        raise HTTPException(status_code=409, detail="This booking already has an active dispute.")
    try:
        cursor = conn.execute(
            "INSERT INTO disputes (enquiry_id, opened_by, summary) VALUES (?, ?, ?)",
            (payload.enquiry_id, actor["id"], payload.summary.strip()),
        )
    except sqlite3.IntegrityError:
        conn.close()
        raise HTTPException(status_code=409, detail="This booking already has an active dispute.")
    conn.commit()
    dispute_id = cursor.lastrowid
    conn.close()
    return {"id": dispute_id, "status": "open"}


@app.patch("/api/admin/disputes/{dispute_id}")
def update_admin_dispute(
    dispute_id: int,
    payload: DisputeUpdate,
    actor: dict = Depends(get_current_user),
):
    _require_admin(actor)
    if payload.status in {"resolved", "closed"} and not (payload.resolution_note or "").strip():
        raise HTTPException(status_code=400, detail="Add a resolution note before closing a dispute.")
    conn = get_db_connection()
    existing = conn.execute(
        "SELECT enquiry_id FROM disputes WHERE id = ?",
        (dispute_id,),
    ).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Dispute not found.")
    if payload.status in {"open", "under_review"}:
        another_active = conn.execute(
            """SELECT id FROM disputes
            WHERE enquiry_id = ? AND id != ? AND status IN ('open', 'under_review')""",
            (existing["enquiry_id"], dispute_id),
        ).fetchone()
        if another_active:
            conn.close()
            raise HTTPException(status_code=409, detail="This booking already has another active dispute.")
    cursor = conn.execute(
        """UPDATE disputes
        SET status = ?, resolution_note = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?""",
        (payload.status, payload.resolution_note.strip() if payload.resolution_note else None,
         actor["id"], dispute_id),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Dispute not found.")
    conn.commit()
    conn.close()
    return {"id": dispute_id, "status": payload.status}


@app.get("/api/admin/analytics/villages")
def get_admin_village_analytics(actor: dict = Depends(get_current_user)):
    _require_admin(actor)
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT COALESCE(NULLIF(TRIM(e.village), ''), eq.village, 'Unknown') AS village,
               COUNT(*) AS requests,
               SUM(CASE WHEN e.request_type = 'Rental' THEN 1 ELSE 0 END) AS rental_requests,
               SUM(CASE WHEN e.status = 'Completed' THEN 1 ELSE 0 END) AS completed_requests,
               COALESCE(SUM(e.estimated_amount), 0) AS estimated_demand
        FROM enquiries e
        JOIN equipment eq ON eq.id = e.equipment_id
        GROUP BY COALESCE(NULLIF(TRIM(e.village), ''), eq.village, 'Unknown')
        ORDER BY requests DESC, village COLLATE NOCASE
    """).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.get("/api/admin/reports")
def get_admin_reports(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    actor: dict = Depends(get_current_user),
):
    _require_admin(actor)
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=400, detail="Start date must be on or before end date.")

    booking_filters = []
    payment_filters = []
    booking_params: List[str] = []
    payment_params: List[str] = []
    if start_date:
        booking_filters.append("date(e.created_at) >= date(?)")
        payment_filters.append("date(p.paid_at) >= date(?)")
        booking_params.append(start_date.isoformat())
        payment_params.append(start_date.isoformat())
    if end_date:
        booking_filters.append("date(e.created_at) <= date(?)")
        payment_filters.append("date(p.paid_at) <= date(?)")
        booking_params.append(end_date.isoformat())
        payment_params.append(end_date.isoformat())
    booking_where = f"WHERE {' AND '.join(booking_filters)}" if booking_filters else ""
    payment_where = f"WHERE {' AND '.join(payment_filters)}" if payment_filters else ""

    conn = get_db_connection()
    payment_totals = conn.execute(
        f"""SELECT COALESCE(SUM(p.amount), 0) AS reported_revenue, COUNT(*) AS payment_count
            FROM owner_payments p {payment_where}""",
        payment_params,
    ).fetchone()
    booking_rows = conn.execute(
        f"""SELECT e.request_type, COUNT(*) AS request_count,
                   SUM(CASE WHEN e.status = 'Completed' THEN 1 ELSE 0 END) AS completed_count,
                   COALESCE(SUM(e.estimated_amount), 0) AS estimated_value
            FROM enquiries e {booking_where}
            GROUP BY e.request_type ORDER BY e.request_type""",
        booking_params,
    ).fetchall()
    village_rows = conn.execute(
        f"""SELECT COALESCE(NULLIF(TRIM(e.village), ''), eq.village, 'Unknown') AS village,
                   COUNT(*) AS requests,
                   SUM(CASE WHEN e.request_type = 'Rental' THEN 1 ELSE 0 END) AS rental_requests,
                   SUM(CASE WHEN e.status = 'Completed' THEN 1 ELSE 0 END) AS completed_requests,
                   COALESCE(SUM(e.estimated_amount), 0) AS estimated_demand
            FROM enquiries e JOIN equipment eq ON eq.id = e.equipment_id
            {booking_where}
            GROUP BY COALESCE(NULLIF(TRIM(e.village), ''), eq.village, 'Unknown')
            ORDER BY requests DESC, village COLLATE NOCASE""",
        booking_params,
    ).fetchall()
    conn.close()
    return {
        "start_date": start_date.isoformat() if start_date else None,
        "end_date": end_date.isoformat() if end_date else None,
        "reported_revenue": float(payment_totals["reported_revenue"] or 0),
        "payment_records": payment_totals["payment_count"] or 0,
        "booking_summary": [dict(row) for row in booking_rows],
        "village_demand": [dict(row) for row in village_rows],
    }
