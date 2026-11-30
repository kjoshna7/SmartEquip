"""
Verification test script for SmartEquip API
"""
import sys
import os
import sqlite3
from datetime import date, timedelta

# Force utf-8 encoding for stdout on Windows
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

import main

print("1. Initializing DB...")
main.init_db()
renter_authorization = f"Bearer {main._create_jwt(1, 'renter', 'access', 30)}"

conn = main.get_db_connection()
cursor = conn.cursor()
cursor.execute("SELECT COUNT(*) as count FROM equipment")
count = cursor.fetchone()["count"]
print(f"2. Equipment count: {count} (Expected: 8)")
assert count == 8
equipment_images = [item["image_url"] for item in main.get_equipment()]
assert all(image.startswith("/images/equipment/") for image in equipment_images)
for image in equipment_images:
    image_path = os.path.join(
        os.path.dirname(__file__),
        "..",
        "frontend",
        "public",
        image.lstrip("/\\")
    )
    assert os.path.isfile(image_path), f"Equipment image is missing: {image}"
print("2a. Seeded equipment uses existing local equipment photos.")
conn.close()

# Test root
root_res = main.read_root()
print("3. Root response:", root_res["message"])
assert "SmartEquip" in root_res["message"]

# Test health
health_res = main.check_health()
print("4. Health response:", health_res["status"])
assert health_res["status"] == "healthy"

# Test equipment filter
equip_tractors = main.get_equipment(category="Tractor")
print(f"5. Tractor query returned {len(equip_tractors)} items")
assert len(equip_tractors) >= 1

# Test equipment detail
equip_1 = main.get_equipment_detail(1)
print(f"6. Detail item 1: {equip_1['name']}")
assert equip_1["id"] == 1

# Test rental enquiry
rental_enquiry = main.EnquiryCreate(
    equipment_id=1,
    user_id=1,
    request_type="Rental",
    customer_name="Ramesh Kumar",
    phone="9876543210",
    start_date="2027-02-15",
    rental_days=4
)
res_enq = main.submit_enquiry(rental_enquiry, authorization=renter_authorization)
expected_est = equip_1["rental_price_per_day"] * 4
print(f"7. Rental Enquiry Created: ID #{res_enq['id']}, Estimated Amount: {res_enq['estimated_amount']} (Expected: {expected_est})")
assert res_enq["estimated_amount"] == expected_est

booking_reply = main.copilot_chat(main.CopilotRequest(
    message="Show my bookings",
    user_id=1
))
assert f"#{res_enq['id']}" in booking_reply["reply"]
assert equip_1["name"] in booking_reply["reply"]
assert "Pending" in booking_reply["reply"]
signed_out_booking_reply = main.copilot_chat(main.CopilotRequest(
    message="Show my bookings"
))
assert "sign in" in signed_out_booking_reply["reply"].lower()
cleanup_conn = main.get_db_connection()
cleanup_conn.execute("DELETE FROM booking_status_history WHERE enquiry_id = ?", (res_enq["id"],))
cleanup_conn.execute("DELETE FROM enquiries WHERE id = ?", (res_enq["id"],))
cleanup_conn.commit()
cleanup_conn.close()

# Test purchase enquiry
purchase_enquiry = main.EnquiryCreate(
    equipment_id=1,
    request_type="Purchase",
    customer_name="Suresh Patel",
    phone="9811122233"
)
res_purch = main.submit_enquiry(purchase_enquiry, authorization=renter_authorization)
print(f"8. Purchase Enquiry Created: ID #{res_purch['id']}, Estimated Amount: {res_purch['estimated_amount']} (Expected: {equip_1['purchase_price']})")
assert res_purch["estimated_amount"] == equip_1["purchase_price"]

# Test that Copilot replies use the question and matching inventory instead of a fixed response
original_gemini_key = os.environ.pop("GEMINI_API_KEY", None)
tractor_reply = main.copilot_chat(main.CopilotRequest(
    message="What tractor can I rent for cotton in Siruguppa?"
))
sprayer_reply = main.copilot_chat(main.CopilotRequest(
    message="What is the rental price for a chilli sprayer in Siruguppa?"
))
greeting_reply = main.copilot_chat(main.CopilotRequest(message="Hello"))
if original_gemini_key is not None:
    os.environ["GEMINI_API_KEY"] = original_gemini_key

assert "Tractor" in tractor_reply["reply"] and "₹" in tractor_reply["reply"]
assert "Sprayer" in sprayer_reply["reply"] and "₹" in sprayer_reply["reply"]
assert tractor_reply["reply"] != sprayer_reply["reply"]
assert "I'm doing well" in greeting_reply["reply"]
cotton_advice = main.copilot_chat(main.CopilotRequest(
    message="How do I manage pests in cotton?"
))
assert "For cotton" in cotton_advice["reply"]
assert "Avoid spraying until the problem is identified" in cotton_advice["reply"]
unsupported_reply = main.copilot_chat(main.CopilotRequest(
    message="What is the weather today?"
))
assert "What is the weather today?" in unsupported_reply["reply"]
assert "couldn't answer" in unsupported_reply["reply"]
print("9. Copilot answers bookings, greetings, provides offline crop guidance, and matches local inventory.")

# Test owner proposal, renter confirmation, cancellation, and status history
requested_start = (date.today() + timedelta(days=40)).isoformat()
proposed_start = (date.today() + timedelta(days=50)).isoformat()
workflow_enquiry = main.submit_enquiry(main.EnquiryCreate(
    equipment_id=1,
    user_id=1,
    request_type="Rental",
    customer_name="Workflow Test Farmer",
    phone="9876543210",
    start_date=requested_start,
    rental_days=2
), authorization=renter_authorization)
workflow_id = workflow_enquiry["id"]
proposal_result = main.update_booking_workflow(workflow_id, main.EnquiryWorkflow(
    actor_id=2,
    actor_role="lender",
    action="propose",
    proposed_start_date=proposed_start,
    proposed_rental_days=3
))
assert proposal_result["status"] == "Proposed"
workflow_rows = main.get_enquiries(user_id=1, role="renter")
workflow_row = next(row for row in workflow_rows if row["id"] == workflow_id)
assert workflow_row["proposed_start_date"] == proposed_start
assert workflow_row["proposed_rental_days"] == 3
assert len(workflow_row["status_history"]) == 2
confirmation_result = main.update_booking_workflow(workflow_id, main.EnquiryWorkflow(
    actor_id=1,
    actor_role="renter",
    action="confirm_proposal"
))
assert confirmation_result["status"] == "Accepted"
workflow_row = next(row for row in main.get_enquiries(user_id=1, role="renter") if row["id"] == workflow_id)
assert workflow_row["start_date"] == proposed_start
assert workflow_row["rental_days"] == 3
assert workflow_row["estimated_amount"] == equip_1["rental_price_per_day"] * 3
cancel_result = main.update_booking_workflow(workflow_id, main.EnquiryWorkflow(
    actor_id=1,
    actor_role="renter",
    action="cancel"
))
assert cancel_result["status"] == "Cancelled"
history_conn = main.get_db_connection()
history_conn.execute("DELETE FROM booking_status_history WHERE enquiry_id = ?", (workflow_id,))
history_conn.execute("DELETE FROM enquiries WHERE id = ?", (workflow_id,))
history_conn.commit()
history_conn.close()
print("10. Owner date proposals, renter confirmation, cancellation, and status history verified.")

owner_accept_request = main.submit_enquiry(main.EnquiryCreate(
    equipment_id=1,
    user_id=1,
    request_type="Rental",
    customer_name="Accept Workflow Test",
    phone="9876543210",
    start_date=(date.today() + timedelta(days=70)).isoformat(),
    rental_days=1
), authorization=renter_authorization)
accepted_result = main.update_booking_workflow(owner_accept_request["id"], main.EnquiryWorkflow(
    actor_id=2,
    actor_role="lender",
    action="accept"
))
assert accepted_result["status"] == "Accepted"
decline_request = main.submit_enquiry(main.EnquiryCreate(
    equipment_id=1,
    user_id=1,
    request_type="Rental",
    customer_name="Decline Workflow Test",
    phone="9876543210",
    start_date=(date.today() + timedelta(days=80)).isoformat(),
    rental_days=1
), authorization=renter_authorization)
declined_result = main.update_booking_workflow(decline_request["id"], main.EnquiryWorkflow(
    actor_id=2,
    actor_role="lender",
    action="decline"
))
assert declined_result["status"] == "Declined"
cleanup_conn = main.get_db_connection()
for enquiry_id in (owner_accept_request["id"], decline_request["id"]):
    cleanup_conn.execute("DELETE FROM booking_status_history WHERE enquiry_id = ?", (enquiry_id,))
    cleanup_conn.execute("DELETE FROM enquiries WHERE id = ?", (enquiry_id,))
cleanup_conn.commit()
cleanup_conn.close()
print("11. Owner acceptance and decline transitions verified.")

print("\n>>> ALL TEST VERIFICATIONS COMPLETED WITH 100% SUCCESS! <<<")
