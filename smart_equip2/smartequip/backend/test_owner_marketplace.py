import base64
import os
import re
import tempfile
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from fastapi import HTTPException

import main
import change_admin_email
import promote_admin
import provision_admin


class OwnerMarketplaceTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.original_paths = (main.DB_PATH, main.UPLOAD_DIR, main.PRIVATE_UPLOAD_DIR)
        self.original_app_env = os.environ.get("APP_ENV")
        os.environ["APP_ENV"] = "test"
        main.DB_PATH = os.path.join(self.temp_dir.name, "test.db")
        main.UPLOAD_DIR = os.path.join(self.temp_dir.name, "uploads")
        main.PRIVATE_UPLOAD_DIR = os.path.join(self.temp_dir.name, "private_uploads")
        os.makedirs(main.UPLOAD_DIR)
        os.makedirs(main.PRIVATE_UPLOAD_DIR)
        main.init_db()

        conn = main.get_db_connection()
        conn.execute(
            """INSERT INTO users (name, email, password, role, village, phone)
            VALUES (?, ?, ?, 'admin', ?, ?)""",
            (
                "Test Administrator",
                "test-admin@example.test",
                main._hash_password("test-admin-password"),
                "Bellary Central",
                "9999999998",
            ),
        )
        conn.commit()
        self.owner = dict(conn.execute("SELECT * FROM users WHERE role = 'lender' LIMIT 1").fetchone())
        self.renter = dict(conn.execute("SELECT * FROM users WHERE role = 'renter' LIMIT 1").fetchone())
        self.admin = dict(conn.execute("SELECT * FROM users WHERE role = 'admin' LIMIT 1").fetchone())
        conn.close()
        self.authorization_headers = {}
        for actor in (self.owner, self.renter, self.admin):
            token = main._create_jwt(actor["id"], actor["role"], "access", 30)
            self.authorization_headers[actor["role"]] = f"Bearer {token}"
            actor.update(main.get_current_user(f"Bearer {token}"))

        self.original_notifier = main._notify_booking_parties
        main._notify_booking_parties = lambda *args, **kwargs: None

    def tearDown(self):
        main._notify_booking_parties = self.original_notifier
        main.DB_PATH, main.UPLOAD_DIR, main.PRIVATE_UPLOAD_DIR = self.original_paths
        if self.original_app_env is None:
            os.environ.pop("APP_ENV", None)
        else:
            os.environ["APP_ENV"] = self.original_app_env
        self.temp_dir.cleanup()

    def create_listing(self):
        listing = main.create_equipment(
            main.EquipmentCreate(
                name="Marketplace Test Tractor",
                category="Tractor",
                description="A test listing for owner marketplace verification.",
                village="Siruguppa",
                rental_price_per_day=1000,
                purchase_price=500000,
                owner_name="Ignored client name",
                owner_phone="0000000000",
            ),
            self.owner,
        )
        main.review_equipment_listing(
            listing["id"],
            main.ListingReviewUpdate(status="approved"),
            self.admin,
        )
        return listing

    def test_lender_cannot_submit_rental_request(self):
        rental_date = (date.today() + timedelta(days=30)).isoformat()
        token = main._create_jwt(self.owner["id"], "lender", "access", 30)

        with self.assertRaises(HTTPException) as denied:
            main.submit_enquiry(
                main.EnquiryCreate(
                    equipment_id=1,
                    user_id=self.owner["id"],
                    request_type="Rental",
                    customer_name="Test Lender",
                    phone="9999999999",
                    start_date=rental_date,
                    rental_days=1,
                ),
                authorization=f"Bearer {token}",
            )

        self.assertEqual(denied.exception.status_code, 403)

    def test_lender_cannot_submit_purchase_request(self):
        token = main._create_jwt(self.owner["id"], "lender", "access", 30)

        with self.assertRaises(HTTPException) as denied:
            main.submit_enquiry(
                main.EnquiryCreate(
                    equipment_id=1,
                    user_id=self.owner["id"],
                    request_type="Purchase",
                    customer_name="Test Lender",
                    phone="9999999999",
                ),
                authorization=f"Bearer {token}",
            )

        self.assertEqual(denied.exception.status_code, 403)

    def test_anonymous_cannot_submit_booking_request(self):
        with self.assertRaises(HTTPException) as denied:
            main.submit_enquiry(
                main.EnquiryCreate(
                    equipment_id=1,
                    request_type="Purchase",
                    customer_name="Guest Farmer",
                    phone="9999999999",
                )
            )

        self.assertEqual(denied.exception.status_code, 401)

    def test_booking_is_linked_to_authenticated_user(self):
        listing = self.create_listing()
        enquiry = main.submit_enquiry(
            main.EnquiryCreate(
                equipment_id=listing["id"],
                user_id=self.owner["id"],
                request_type="Purchase",
                customer_name="Test Farmer",
                phone="9999999999",
            ),
            authorization=self.authorization_headers["renter"],
        )
        conn = main.get_db_connection()
        booking = conn.execute(
            "SELECT user_id FROM enquiries WHERE id = ?",
            (enquiry["id"],),
        ).fetchone()
        conn.close()

        self.assertEqual(booking["user_id"], self.renter["id"])

    def test_registration_requires_email_otp_before_login(self):
        registration = main.UserRegister(
            name="OTP Test Farmer",
            email="otp-farmer@example.test",
            password="test-password",
            role="renter",
            village="Siruguppa",
            phone="9999999997",
        )
        created_user = main.register_user(registration)
        self.assertFalse(created_user["email_verified"])
        self.assertNotIn("access_token", created_user)

        with self.assertRaises(HTTPException) as unverified_login:
            main.login_user(main.UserLogin(email=registration.email, password=registration.password))
        self.assertEqual(unverified_login.exception.status_code, 403)
        token = main._create_jwt(created_user["id"], "renter", "access", 30)
        with self.assertRaises(HTTPException) as unverified_request:
            main.get_current_user(f"Bearer {token}")
        self.assertEqual(unverified_request.exception.status_code, 403)

        otp_response = main.request_auth_otp(
            main.OTPRequest(email=registration.email, purpose="verify_email")
        )
        main.verify_auth_otp(main.OTPVerify(
            email=registration.email,
            otp=otp_response["development_otp"],
            purpose="verify_email",
        ))

        verified_login = main.login_user(
            main.UserLogin(email=registration.email, password=registration.password)
        )
        self.assertTrue(verified_login["email_verified"])
        with self.assertRaises(HTTPException):
            main.verify_auth_otp(main.OTPVerify(
                email=registration.email,
                otp=otp_response["development_otp"],
                purpose="verify_email",
            ))

    def test_otp_expiry_and_failed_attempt_limit(self):
        registration = main.UserRegister(
            name="OTP Expiry Farmer",
            email="otp-expiry@example.test",
            password="test-password",
            role="renter",
            village="Siruguppa",
            phone="9999999996",
        )
        main.register_user(registration)
        response = main.request_auth_otp(
            main.OTPRequest(email=registration.email, purpose="verify_email")
        )
        conn = main.get_db_connection()
        conn.execute(
            "UPDATE password_otps SET expires_at = ? WHERE LOWER(email) = LOWER(?)",
            ((main.datetime.utcnow() - main.timedelta(minutes=1)).isoformat(), registration.email),
        )
        conn.commit()
        conn.close()
        with self.assertRaises(HTTPException) as expired:
            main.verify_auth_otp(main.OTPVerify(
                email=registration.email,
                otp=response["development_otp"],
                purpose="verify_email",
            ))
        self.assertEqual(expired.exception.status_code, 400)

        response = main.request_auth_otp(
            main.OTPRequest(email=registration.email, purpose="verify_email")
        )
        for attempt in range(5):
            with self.assertRaises(HTTPException) as invalid:
                main.verify_auth_otp(main.OTPVerify(
                    email=registration.email,
                    otp="999998" if response["development_otp"] == "999999" else "999999",
                    purpose="verify_email",
                ))
            self.assertEqual(invalid.exception.status_code, 429 if attempt == 4 else 400)
        with self.assertRaises(HTTPException):
            main.verify_auth_otp(main.OTPVerify(
                email=registration.email,
                otp=response["development_otp"],
                purpose="verify_email",
            ))

    def test_non_development_otp_requires_email_delivery(self):
        registration = main.UserRegister(
            name="OTP Delivery Farmer",
            email="otp-delivery@example.test",
            password="test-password",
            role="renter",
            village="Siruguppa",
            phone="9999999995",
        )
        main.register_user(registration)
        os.environ["APP_ENV"] = "production"
        with patch.object(main, "_send_email_notification", return_value=(False, "SMTP unavailable")) as sender:
            with self.assertRaises(HTTPException) as unavailable:
                main.request_auth_otp(
                    main.OTPRequest(email=registration.email, purpose="verify_email")
                )
        self.assertEqual(unavailable.exception.status_code, 503)
        sender.assert_called_once()

        with patch.object(main, "_send_email_notification", return_value=(True, "")):
            response = main.request_auth_otp(
                main.OTPRequest(email=registration.email, purpose="verify_email")
            )
        self.assertIsNone(response["development_otp"])

    def test_development_otp_uses_configured_smtp(self):
        registration = main.UserRegister(
            name="OTP Gmail Farmer",
            email="otp-gmail@example.test",
            password="test-password",
            role="renter",
            village="Siruguppa",
            phone="9999999993",
        )
        main.register_user(registration)
        os.environ["APP_ENV"] = "development"
        with patch.dict(os.environ, {"SMTP_HOST": "smtp.gmail.com", "SMTP_FROM": "sender@gmail.com"}):
            with patch.object(main, "_send_email_notification", return_value=(True, "")) as sender:
                response = main.request_auth_otp(
                    main.OTPRequest(email=registration.email, purpose="verify_email")
                )
        self.assertIsNone(response["development_otp"])
        sender.assert_called_once()
        self.assertEqual(sender.call_args.args[0], registration.email)
        subject, plain_message, html_message = sender.call_args.args[1:]
        self.assertIn("verification", subject.lower())
        self.assertIn("10 minutes", plain_message)
        self.assertIn("10 minutes", html_message)
        code_match = re.search(r"\b\d{6}\b", plain_message)
        if code_match is None:
            self.fail("OTP email text did not contain a six-digit code.")
        self.assertIn(code_match.group(), html_message)
        self.assertIn("Never share your OTP", html_message)

    def test_password_reset_email_uses_reset_copy(self):
        subject, plain_message, html_message = main._build_otp_email("123456", "reset_password")

        self.assertIn("password reset", subject.lower())
        self.assertIn("reset your SmartEquip password", html_message)
        self.assertIn("123456", plain_message)
        self.assertIn("123456", html_message)

    def test_email_sender_includes_html_and_plain_text_alternatives(self):
        with patch.dict(os.environ, {
            "SMTP_HOST": "smtp.gmail.com",
            "SMTP_FROM": "sender@gmail.com",
            "SMTP_PORT": "587",
            "SMTP_STARTTLS": "false",
            "SMTP_USERNAME": "",
        }):
            with patch.object(main.smtplib, "SMTP") as smtp_factory:
                sent, error = main._send_email_notification(
                    "farmer@example.test",
                    "Verification code",
                    "Your code is 123456.",
                    "<p>Your code is <strong>123456</strong>.</p>",
                )

        self.assertTrue(sent, error)
        server = smtp_factory.return_value.__enter__.return_value
        email = server.send_message.call_args.args[0]
        self.assertEqual(email.get_content_type(), "multipart/alternative")
        parts = list(email.iter_parts())
        self.assertEqual(parts[0].get_content_type(), "text/plain")
        self.assertEqual(parts[1].get_content_type(), "text/html")
        self.assertIn("123456", parts[0].get_content())
        self.assertIn("123456", parts[1].get_content())

    def test_otp_requests_are_rate_limited(self):
        registration = main.UserRegister(
            name="OTP Rate Limit Farmer",
            email="otp-rate-limit@example.test",
            password="test-password",
            role="renter",
            village="Siruguppa",
            phone="9999999994",
        )
        main.register_user(registration)
        for _ in range(5):
            main.request_auth_otp(
                main.OTPRequest(email=registration.email, purpose="verify_email")
            )
        with self.assertRaises(HTTPException) as limited:
            main.request_auth_otp(
                main.OTPRequest(email=registration.email, purpose="verify_email")
            )
        self.assertEqual(limited.exception.status_code, 429)

    def test_password_reset_requires_valid_otp(self):
        registration = main.UserRegister(
            name="Password Reset Farmer",
            email="password-reset@example.test",
            password="old-password-123",
            role="renter",
            village="Siruguppa",
            phone="9999999992",
        )
        user = main.register_user(registration)
        conn = main.get_db_connection()
        conn.execute("UPDATE users SET email_verified = 1 WHERE id = ?", (user["id"],))
        conn.commit()
        conn.close()

        response = main.request_auth_otp(
            main.OTPRequest(email=registration.email, purpose="reset_password")
        )
        reset_payload = main.OTPVerify(
            email=registration.email,
            otp=response["development_otp"],
            purpose="reset_password",
            new_password="new-password-123",
        )
        main.verify_auth_otp(reset_payload)
        with self.assertRaises(HTTPException) as old_password:
            main.login_user(main.UserLogin(
                email=registration.email,
                password=registration.password,
            ))
        self.assertEqual(old_password.exception.status_code, 401)
        self.assertTrue(main.login_user(main.UserLogin(
            email=registration.email,
            password="new-password-123",
        ))["email_verified"])
        with self.assertRaises(HTTPException):
            main.verify_auth_otp(reset_payload)

    def test_verification_documents_are_private_and_admin_reviewable(self):
        listing = self.create_listing()
        self.assertEqual(
            main.get_equipment_detail(listing["id"])["owner_verification_status"],
            "not_submitted",
        )
        pdf_data = base64.b64encode(b"%PDF-1.7\nprivate test document").decode()
        result = main.submit_owner_verification(
            main.OwnerVerificationSubmission(
                document_type="farm_registration",
                filename="registration.pdf",
                mime_type="application/pdf",
                file_base64=f"data:application/pdf;base64,{pdf_data}",
            ),
            self.owner,
        )
        self.assertEqual(result["status"], "pending")
        self.assertEqual(
            main.get_equipment_detail(listing["id"])["owner_verification_status"],
            "pending",
        )

        conn = main.get_db_connection()
        submission = conn.execute(
            "SELECT id, stored_file FROM owner_verifications WHERE owner_id = ?",
            (self.owner["id"],),
        ).fetchone()
        conn.close()
        stored_path = os.path.join(main.PRIVATE_UPLOAD_DIR, submission["stored_file"])
        self.assertTrue(os.path.isfile(stored_path))
        self.assertFalse(os.path.isfile(os.path.join(main.UPLOAD_DIR, submission["stored_file"])))
        self.assertEqual(len(main.get_pending_owner_verifications(self.admin)), 1)

        with self.assertRaises(HTTPException) as denied:
            main.get_owner_verification_document(submission["id"], self.renter)
        self.assertEqual(denied.exception.status_code, 403)

        reviewed = main.review_owner_verification(
            submission["id"],
            main.OwnerVerificationReview(status="approved", note="Registration checked."),
            self.admin,
        )
        self.assertEqual(reviewed["status"], "approved")
        self.assertEqual(main.get_owner_verification(self.owner)["status"], "approved")
        self.assertEqual(
            main.get_equipment_detail(listing["id"])["owner_verification_status"],
            "approved",
        )

    def test_admin_demo_login_is_disabled(self):
        with self.assertRaises(HTTPException) as denied:
            main.demo_login(main.DemoLogin(role="admin"))
        self.assertEqual(denied.exception.status_code, 403)

    def test_admin_verifies_and_reactivates_accounts(self):
        reviewed = main.update_user_verification(
            self.renter["id"],
            main.AccountVerificationUpdate(status="verified", note="Identity checked."),
            self.admin,
        )
        self.assertEqual(reviewed["status"], "verified")
        renter_row = next(
            user for user in main.get_admin_users(self.admin)
            if user["id"] == self.renter["id"]
        )
        self.assertEqual(renter_row["account_verification_status"], "verified")

        admin_token = f"Bearer {main._create_jwt(self.admin['id'], 'admin', 'access', 30)}"
        main.update_user_account_status(
            self.renter["id"], main.AccountStatusUpdate(is_active=False), admin_token
        )
        with self.assertRaises(HTTPException) as blocked:
            renter_token = main._create_jwt(self.renter["id"], "renter", "access", 30)
            main.get_current_user(f"Bearer {renter_token}")
        self.assertEqual(blocked.exception.status_code, 403)
        main.update_user_account_status(
            self.renter["id"], main.AccountStatusUpdate(is_active=True), admin_token
        )
        self.assertTrue(next(
            user for user in main.get_admin_users(self.admin)
            if user["id"] == self.renter["id"]
        )["is_active"])

        with self.assertRaises(HTTPException) as forbidden:
            main.get_admin_users(self.renter)
        self.assertEqual(forbidden.exception.status_code, 403)

        new_user = main.register_user(
            main.UserRegister(
                name="New Farmer",
                email="new-farmer@example.test",
                password="test-password",
                role="renter",
                village="Kampli",
                phone="9999999997",
            )
        )
        self.assertEqual(new_user["account_verification_status"], "pending")

        with self.assertRaises(HTTPException) as self_block:
            main.update_user_account_status(
                self.admin["id"],
                main.AccountStatusUpdate(is_active=False),
                admin_token,
            )
        self.assertEqual(self_block.exception.status_code, 400)

    def test_admin_rejections_require_reasons_and_return_account_note(self):
        with self.assertRaises(HTTPException) as missing_account_reason:
            main.update_user_verification(
                self.renter["id"],
                main.AccountVerificationUpdate(status="rejected", note="  "),
                self.admin,
            )
        self.assertEqual(missing_account_reason.exception.status_code, 400)

        account_reason = "Please upload a clearer identity document."
        main.update_user_verification(
            self.renter["id"],
            main.AccountVerificationUpdate(status="rejected", note=account_reason),
            self.admin,
        )
        renter_profile = main.UserResponse(
            **main.get_current_user(self.authorization_headers["renter"])
        )
        self.assertEqual(renter_profile.account_verification_note, account_reason)

        listing = self.create_listing()
        with self.assertRaises(HTTPException) as missing_listing_reason:
            main.review_equipment_listing(
                listing["id"],
                main.ListingReviewUpdate(status="rejected", note=" "),
                self.admin,
            )
        self.assertEqual(missing_listing_reason.exception.status_code, 400)

        listing_reason = "Please correct the equipment photos."
        main.review_equipment_listing(
            listing["id"],
            main.ListingReviewUpdate(status="rejected", note=listing_reason),
            self.admin,
        )
        reviewed_listing = next(
            item for item in main.get_admin_listings(self.admin)
            if item["id"] == listing["id"]
        )
        self.assertEqual(reviewed_listing["approval_note"], listing_reason)

    def test_new_listings_require_admin_approval_before_publication(self):
        listing = main.create_equipment(
            main.EquipmentCreate(
                name="Approval Queue Test Tractor",
                category="Tractor",
                description="A listing created to verify the approval workflow.",
                village="Siruguppa",
                rental_price_per_day=900,
                purchase_price=450000,
                owner_name="Ignored client name",
                owner_phone="0000000000",
            ),
            self.owner,
        )
        self.assertEqual(listing["approval_status"], "pending")
        self.assertNotIn(listing["id"], [item["id"] for item in main.get_equipment()])
        with self.assertRaises(HTTPException) as hidden:
            main.get_equipment_detail(listing["id"])
        self.assertEqual(hidden.exception.status_code, 404)

        decision = main.review_equipment_listing(
            listing["id"],
            main.ListingReviewUpdate(status="approved", note="Listing details checked."),
            self.admin,
        )
        self.assertEqual(decision["status"], "approved")
        self.assertIn(listing["id"], [item["id"] for item in main.get_equipment()])

    def test_category_complaint_dispute_and_reporting_workflows(self):
        category = main.create_equipment_category(
            main.EquipmentCategoryCreate(name="Grain thresher"),
            self.admin,
        )
        self.assertIn("Grain thresher", main.get_categories())
        main.update_equipment_category_status(
            category["id"], main.EquipmentCategoryStatusUpdate(is_active=False), self.admin
        )
        self.assertNotIn("Grain thresher", main.get_categories())
        with self.assertRaises(HTTPException) as inactive_category:
            main.create_equipment(
                main.EquipmentCreate(
                    name="Inactive Category Equipment",
                    category="Grain thresher",
                    description="An equipment listing with an inactive category.",
                    village="Siruguppa",
                    rental_price_per_day=800,
                    purchase_price=400000,
                    owner_name="Ignored client name",
                    owner_phone="0000000000",
                ),
                self.owner,
            )
        self.assertEqual(inactive_category.exception.status_code, 400)

        enquiry = main.submit_enquiry(
            main.EnquiryCreate(
                equipment_id=1,
                user_id=self.renter["id"],
                request_type="Rental",
                customer_name="Complaint Test Farmer",
                phone="9999999999",
                village="Kampli",
                start_date=(date.today() + timedelta(days=40)).isoformat(),
                rental_days=2,
            ),
            authorization=self.authorization_headers["renter"],
        )
        complaint = main.create_complaint(
            main.ComplaintCreate(
                subject="Late equipment delivery",
                description="The equipment arrived later than the agreed booking time.",
                enquiry_id=enquiry["id"],
            ),
            self.renter,
        )
        with self.assertRaises(HTTPException) as missing_resolution:
            main.update_admin_complaint(
                complaint["id"],
                main.ComplaintUpdate(status="resolved"),
                self.admin,
            )
        self.assertEqual(missing_resolution.exception.status_code, 400)
        main.update_admin_complaint(
            complaint["id"],
            main.ComplaintUpdate(status="resolved", resolution_note="Delivery issue reviewed."),
            self.admin,
        )
        self.assertEqual(main.get_admin_complaints(self.admin)[0]["status"], "resolved")

        dispute = main.create_admin_dispute(
            main.DisputeCreate(
                enquiry_id=enquiry["id"],
                summary="The renter and owner disagree about the booking charges.",
            ),
            self.admin,
        )
        with self.assertRaises(HTTPException) as duplicate:
            main.create_admin_dispute(
                main.DisputeCreate(
                    enquiry_id=enquiry["id"],
                    summary="Duplicate dispute for the same booking.",
                ),
                self.admin,
            )
        self.assertEqual(duplicate.exception.status_code, 409)
        main.update_admin_dispute(
            dispute["id"],
            main.DisputeUpdate(status="resolved", resolution_note="Parties agreed to the corrected amount."),
            self.admin,
        )
        self.assertEqual(main.get_admin_disputes(self.admin)[0]["status"], "resolved")

        conn = main.get_db_connection()
        conn.execute(
            "INSERT INTO owner_payments (enquiry_id, owner_id, amount, paid_at) VALUES (?, ?, ?, ?)",
            (enquiry["id"], self.owner["id"], 1800, date.today().isoformat()),
        )
        conn.commit()
        conn.close()
        report = main.get_admin_reports(date.today(), date.today(), self.admin)
        self.assertEqual(report["reported_revenue"], 1800)
        village = next(row for row in report["village_demand"] if row["village"] == "Kampli")
        self.assertEqual(village["requests"], 1)

    def test_production_initialization_does_not_seed_demo_accounts_or_listings(self):
        original_db_path = main.DB_PATH
        production_db_path = os.path.join(self.temp_dir.name, "production.db")
        os.environ["APP_ENV"] = "production"
        main.DB_PATH = production_db_path
        try:
            main.init_db()
            conn = main.get_db_connection()
            user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            equipment_count = conn.execute("SELECT COUNT(*) FROM equipment").fetchone()[0]
            conn.close()
        finally:
            main.DB_PATH = original_db_path
            os.environ["APP_ENV"] = "test"
        self.assertEqual(user_count, 0)
        self.assertEqual(equipment_count, 0)

    def test_legacy_seeded_demo_credentials_are_disabled_in_production(self):
        conn = main.get_db_connection()
        conn.execute(
            """INSERT INTO users (name, email, password, role, village, phone)
            VALUES (?, ?, ?, 'admin', ?, ?)""",
            (
                "Legacy Demo Administrator",
                "admin@smartequip.in",
                main._hash_password("admin123"),
                "Bellary Central",
                "9999999994",
            ),
        )
        conn.commit()
        conn.close()

        os.environ["APP_ENV"] = "production"
        try:
            main.init_db()
        finally:
            os.environ["APP_ENV"] = "test"
        with self.assertRaises(HTTPException) as denied:
            main.login_user(main.UserLogin(email="admin@smartequip.in", password="admin123"))
        self.assertEqual(denied.exception.status_code, 403)
        with self.assertRaises(HTTPException) as demo_disabled:
            main.demo_login(main.DemoLogin(role="lender"))
        self.assertEqual(demo_disabled.exception.status_code, 403)
        with self.assertRaises(HTTPException) as lender_disabled:
            main.login_user(main.UserLogin(email="lender@smartequip.in", password="lender123"))
        self.assertEqual(lender_disabled.exception.status_code, 403)

    def test_admin_provisioning_requires_unique_email_and_strong_password(self):
        provision_admin.create_admin_account(
            "provisioned-admin@example.test",
            "Provisioned Administrator",
            "Bellary Central",
            "9999999997",
            "a-strong-admin-password",
        )
        conn = main.get_db_connection()
        provisioned = conn.execute(
            "SELECT email, role, password FROM users WHERE email = ?",
            ("provisioned-admin@example.test",),
        ).fetchone()
        conn.close()
        self.assertEqual(provisioned["role"], "admin")
        self.assertTrue(main._verify_password("a-strong-admin-password", provisioned["password"]))

        with self.assertRaises(ValueError):
            provision_admin.create_admin_account(
                "provisioned-admin@example.test",
                "Duplicate Administrator",
                "Bellary Central",
                "9999999996",
                "a-strong-admin-password",
            )
        with self.assertRaises(ValueError):
            provision_admin.create_admin_account(
                "another-admin@example.test",
                "Weak Administrator",
                "Bellary Central",
                "9999999995",
                "short",
            )

    def test_admin_email_change_updates_only_target_admin_and_rejects_conflicts(self):
        admin_id = self.admin["id"]
        original_password = self.admin["password"]
        change_admin_email.change_admin_email(
            " TEST-ADMIN@example.test ",
            "  new-admin@example.test  ",
        )

        conn = main.get_db_connection()
        updated_admin = conn.execute(
            "SELECT id, email, password, role FROM users WHERE id = ?",
            (admin_id,),
        ).fetchone()
        conn.close()
        self.assertEqual(updated_admin["email"], "new-admin@example.test")
        self.assertEqual(updated_admin["password"], original_password)
        self.assertEqual(updated_admin["role"], "admin")

        with self.assertRaisesRegex(ValueError, "already belongs"):
            change_admin_email.change_admin_email(
                "new-admin@example.test",
                self.renter["email"],
            )
        with self.assertRaisesRegex(ValueError, "No administrator"):
            change_admin_email.change_admin_email(
                "missing-admin@example.test",
                "another-admin@example.test",
            )

    def test_promoting_existing_account_preserves_its_identity_and_password(self):
        account_id = self.renter["id"]
        account_email = self.renter["email"]
        original_password = self.renter["password"]
        promote_admin.promote_account_to_admin(account_email)

        conn = main.get_db_connection()
        promoted_account = conn.execute(
            "SELECT id, email, password, role, email_verified, account_verification_status "
            "FROM users WHERE id = ?",
            (account_id,),
        ).fetchone()
        conn.close()
        self.assertEqual(promoted_account["id"], account_id)
        self.assertEqual(promoted_account["email"], account_email)
        self.assertEqual(promoted_account["password"], original_password)
        self.assertEqual(promoted_account["role"], "admin")
        self.assertEqual(promoted_account["email_verified"], 1)
        self.assertEqual(promoted_account["account_verification_status"], "verified")

    def test_listing_controls_media_seasonal_pricing_and_maintenance(self):
        baseline_insights = main.get_owner_insights(self.owner)
        listing = self.create_listing()
        equipment_id = listing["id"]
        self.assertEqual(listing["owner_id"], self.owner["id"])
        updated = main.update_owner_equipment(
            equipment_id,
            main.EquipmentUpdate(name="Updated Marketplace Tractor"),
            self.owner,
        )
        self.assertEqual(updated["name"], "Updated Marketplace Tractor")
        self.assertEqual(updated["approval_status"], "pending")
        main.review_equipment_listing(
            equipment_id,
            main.ListingReviewUpdate(status="approved"),
            self.admin,
        )
        main.init_db()
        self.assertIn(
            equipment_id,
            [item["id"] for item in main.get_owner_equipment(self.owner)],
        )

        start = date.today() + timedelta(days=40)
        end = start + timedelta(days=1)
        main.add_owner_seasonal_rate(
            equipment_id,
            main.SeasonalRateCreate(
                start_date=start.isoformat(),
                end_date=end.isoformat(),
                daily_price=2500,
            ),
            self.owner,
        )
        conn = main.get_db_connection()
        estimated = main._estimate_rental_amount(
            conn.cursor(), equipment_id, start, 2, listing["rental_price_per_day"]
        )
        conn.close()
        self.assertEqual(estimated, 5000)
        enquiry = main.submit_enquiry(
            main.EnquiryCreate(
                equipment_id=equipment_id,
                user_id=self.renter["id"],
                request_type="Rental",
                customer_name="Test Farmer",
                phone="9999999999",
                start_date=start.isoformat(),
                rental_days=2,
            ),
            authorization=self.authorization_headers["renter"],
        )
        self.assertEqual(enquiry["estimated_amount"], 5000)
        insights = main.get_owner_insights(self.owner)
        self.assertEqual(insights["active_listings"], baseline_insights["active_listings"] + 1)
        self.assertEqual(insights["pending_bookings"], baseline_insights["pending_bookings"] + 1)
        with self.assertRaises(HTTPException) as overlap:
            main.add_owner_seasonal_rate(
                equipment_id,
                main.SeasonalRateCreate(
                    start_date=start.isoformat(),
                    end_date=end.isoformat(),
                    daily_price=3000,
                ),
                self.owner,
            )
        self.assertEqual(overlap.exception.status_code, 409)

        png_data = base64.b64encode(b"\x89PNG\r\n\x1a\nmarketplace-test").decode()
        main.add_owner_equipment_media(
            equipment_id,
            main.OwnerMediaUpload(
                kind="photo",
                filename="tractor.png",
                mime_type="image/png",
                file_base64=png_data,
            ),
            self.owner,
        )
        pdf_data = base64.b64encode(b"%PDF-1.7\ninspection test").decode()
        main.add_owner_equipment_media(
            equipment_id,
            main.OwnerMediaUpload(
                kind="inspection",
                filename="inspection.pdf",
                mime_type="application/pdf",
                file_base64=pdf_data,
            ),
            self.owner,
        )
        owner_media = main.get_owner_equipment_media(equipment_id, self.owner)
        self.assertEqual([item["kind"] for item in owner_media], ["photo", "inspection"])
        inspection = next(item for item in owner_media if item["kind"] == "inspection")
        private_response = main.get_owner_equipment_document(inspection["id"], self.owner)
        self.assertTrue(private_response.path.startswith(main.PRIVATE_UPLOAD_DIR))
        public_listing = next(item for item in main.get_equipment() if item["id"] == equipment_id)
        self.assertEqual(len(public_listing["photos"]), 1)

        main.add_owner_maintenance(
            equipment_id,
            main.MaintenanceCreate(
                service_date=date.today().isoformat(),
                details="Seasonal service",
                cost=800,
                next_due_date=(date.today() + timedelta(days=90)).isoformat(),
            ),
            self.owner,
        )
        self.assertEqual(len(main.get_owner_maintenance(equipment_id, self.owner)), 1)

        main.set_owner_equipment_status(
            equipment_id, main.EquipmentActiveUpdate(is_active=False), self.owner
        )
        self.assertNotIn(equipment_id, [item["id"] for item in main.get_equipment()])
        main.set_owner_equipment_status(
            equipment_id, main.EquipmentActiveUpdate(is_active=True), self.owner
        )
        main.delete_owner_equipment(equipment_id, self.owner)
        self.assertNotIn(equipment_id, [item["id"] for item in main.get_owner_equipment(self.owner)])

    def test_owner_listing_and_media_are_isolated_by_owner(self):
        listing = self.create_listing()
        other_owner = main.register_user(
            main.UserRegister(
                name="Second Equipment Owner",
                email="another-owner@example.test",
                password="test-password",
                role="lender",
                village="Kampli",
                phone="9999999999",
            )
        )
        conn = main.get_db_connection()
        conn.execute("UPDATE users SET email_verified = 1 WHERE id = ?", (other_owner["id"],))
        conn.commit()
        conn.close()
        other_token = main._create_jwt(other_owner["id"], "lender", "access", 30)
        other_actor = main.get_current_user(f"Bearer {other_token}")
        with self.assertRaises(HTTPException) as denied:
            main.update_owner_equipment(
                listing["id"],
                main.EquipmentUpdate(name="Someone else's equipment"),
                other_actor,
            )
        self.assertEqual(denied.exception.status_code, 404)

    def test_owner_payment_records_require_completed_owned_bookings(self):
        listing = self.create_listing()
        enquiry = main.submit_enquiry(
            main.EnquiryCreate(
                equipment_id=listing["id"],
                user_id=self.renter["id"],
                request_type="Purchase",
                customer_name="Test Farmer",
                phone="9999999999",
            ),
            authorization=self.authorization_headers["renter"],
        )
        conn = main.get_db_connection()
        conn.execute(
            "UPDATE enquiries SET status = 'Completed' WHERE id = ?",
            (enquiry["id"],),
        )
        conn.commit()
        conn.close()

        payment = main.add_owner_payment(
            main.OwnerPaymentCreate(
                enquiry_id=enquiry["id"],
                amount=125000,
                paid_at=date.today().isoformat(),
                note="Initial settlement",
            ),
            self.owner,
        )
        self.assertGreater(payment["id"], 0)
        payment_data = main.get_owner_payments(self.owner)
        self.assertEqual(len(payment_data["payments"]), 1)
        self.assertEqual(payment_data["payments"][0]["amount"], 125000)
        self.assertEqual(
            [booking["enquiry_id"] for booking in payment_data["eligible_bookings"]],
            [enquiry["id"]],
        )
        self.assertEqual(main.get_owner_insights(self.owner)["recorded_earnings"], 125000)

        other_owner = main.register_user(
            main.UserRegister(
                name="Second Equipment Owner",
                email="another-owner@example.test",
                password="test-password",
                role="lender",
                village="Kampli",
                phone="9999999999",
            )
        )
        conn = main.get_db_connection()
        conn.execute("UPDATE users SET email_verified = 1 WHERE id = ?", (other_owner["id"],))
        conn.commit()
        conn.close()
        other_token = main._create_jwt(other_owner["id"], "lender", "access", 30)
        other_actor = main.get_current_user(f"Bearer {other_token}")
        with self.assertRaises(HTTPException) as denied:
            main.add_owner_payment(
                main.OwnerPaymentCreate(
                    enquiry_id=enquiry["id"],
                    amount=1,
                    paid_at=date.today().isoformat(),
                ),
                other_actor,
            )
        self.assertEqual(denied.exception.status_code, 404)

        pending = main.submit_enquiry(
            main.EnquiryCreate(
                equipment_id=listing["id"],
                user_id=self.renter["id"],
                request_type="Purchase",
                customer_name="Test Farmer",
                phone="9999999999",
            ),
            authorization=self.authorization_headers["renter"],
        )
        with self.assertRaises(HTTPException) as incomplete:
            main.add_owner_payment(
                main.OwnerPaymentCreate(
                    enquiry_id=pending["id"],
                    amount=1,
                    paid_at=date.today().isoformat(),
                ),
                self.owner,
            )
        self.assertEqual(incomplete.exception.status_code, 409)

        with self.assertRaises(HTTPException) as future_date:
            main.add_owner_payment(
                main.OwnerPaymentCreate(
                    enquiry_id=enquiry["id"],
                    amount=1,
                    paid_at=(date.today() + timedelta(days=1)).isoformat(),
                ),
                self.owner,
            )
        self.assertEqual(future_date.exception.status_code, 400)

        main.delete_owner_payment(payment["id"], self.owner)
        self.assertEqual(main.get_owner_insights(self.owner)["recorded_earnings"], 0)


if __name__ == "__main__":
    unittest.main()
