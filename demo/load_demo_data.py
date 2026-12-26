#!/usr/bin/env python3
"""Load realistic FirstGear Driving School (Pune) demo data through the REST API.

All records go through the real HTTP endpoints so Spring domain events fire cleanly
(EnquiryCreated, EnquiryConverted, EnrolmentActivated, GovernmentFeeAdded,
RtoTestResultRecorded, BreakdownReported, VehicleCostRecorded, etc.).

Works on current `main` (without Training module) and automatically detects/populates
Training endpoints (10 instructors, shifts, rates, lessons, payroll) once WP5 is merged.

Usage (local dev tokens, no auth-service needed):
  python3 demo/load_demo_data.py \\
      --base-url http://localhost:8090 \\
      --secret-file /tmp/fg-secret

Usage (explicit HMAC secret via env):
  AUTH_HMAC_SECRET=... python3 demo/load_demo_data.py --base-url http://localhost:8090

Standard library only (Python 3.10+).
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import hashlib
import hmac
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any

# Valid 1x1 PNG image (used for minimal uploaded photo/proof and enrolment signatures)
TINY_PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)
TINY_PNG_DATA_URL = "data:image/png;base64," + base64.b64encode(TINY_PNG_BYTES).decode("ascii")

# Minimal valid PDF bytes for document proof uploads
TINY_PDF_BYTES = (
    b"%PDF-1.4\n"
    b"1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n"
    b"2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n"
    b"3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>endobj\n"
    b"xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n"
    b"trailer<< /Size 4 /Root 1 0 R >>\nstartxref\n183\n%%EOF\n"
)

# Vehicles seeded by V3__fleet.sql (accessed by ID so we never hit X3 on empty list calls)
V3_VEHICLES = [
    ("10000000-0000-0000-0000-000000000001", "CAR-01", "MH12FG1001", "CAR", "PETROL", "LITRE", 42500),
    ("10000000-0000-0000-0000-000000000002", "CAR-02", "MH12FG1002", "CAR", "PETROL", "LITRE", 39800),
    ("10000000-0000-0000-0000-000000000003", "CAR-03", "MH12FG1003", "CAR", "PETROL", "LITRE", 36200),
    ("10000000-0000-0000-0000-000000000004", "CAR-04", "MH12FG1004", "CAR", "CNG", "KG", 48100),
    ("10000000-0000-0000-0000-000000000005", "CAR-05", "MH12FG1005", "CAR", "CNG", "KG", 55400),
    ("10000000-0000-0000-0000-000000000006", "CAR-06", "MH12FG1006", "CAR", "CNG", "KG", 52900),
    ("10000000-0000-0000-0000-000000000007", "CAR-07", "MH12FG1007", "CAR", "PETROL", "LITRE", 22400),
    ("10000000-0000-0000-0000-000000000008", "CAR-08", "MH12FG1008", "CAR", "PETROL", "LITRE", 21100),
    ("10000000-0000-0000-0000-000000000009", "CAR-09", "MH12FG1009", "CAR", "PETROL", "LITRE", 18750),
    ("10000000-0000-0000-0000-000000000010", "CAR-10", "MH12FG1010", "CAR", "PETROL", "LITRE", 16900),
    ("10000000-0000-0000-0000-000000000011", "CAR-11", "MH12FG1011", "CAR", "DIESEL", "LITRE", 31200),
    ("10000000-0000-0000-0000-000000000012", "CAR-12", "MH12FG1012", "CAR", "PETROL", "LITRE", 14300),
    ("20000000-0000-0000-0000-000000000001", "SCOOTER-01", "MH12FG2001", "SCOOTER", "PETROL", "LITRE", 18200),
    ("20000000-0000-0000-0000-000000000002", "SCOOTER-02", "MH12FG2002", "SCOOTER", "PETROL", "LITRE", 17500),
    ("20000000-0000-0000-0000-000000000003", "SCOOTER-03", "MH12FG2003", "SCOOTER", "PETROL", "LITRE", 11400),
    ("20000000-0000-0000-0000-000000000004", "SCOOTER-04", "MH12FG2004", "SCOOTER", "PETROL", "LITRE", 10900),
    ("20000000-0000-0000-0000-000000000005", "SCOOTER-05", "MH12FG2005", "SCOOTER", "ELECTRIC", "KWH", 8600),
    ("20000000-0000-0000-0000-000000000006", "SCOOTER-06", "MH12FG2006", "SCOOTER", "ELECTRIC", "KWH", 7900),
]

FIRST_NAMES_F = [
    "Aarohi", "Ananya", "Aditi", "Diya", "Isha", "Kavya", "Meera", "Neha",
    "Pooja", "Priya", "Rhea", "Saanvi", "Sakshi", "Shruti", "Sneha", "Tanvi",
    "Vaishnavi", "Nandini", "Gauri", "Mrunal",
]
FIRST_NAMES_M = [
    "Aarav", "Aditya", "Akshay", "Ameya", "Aniket", "Arjun", "Atharva", "Dev",
    "Harsh", "Karan", "Mandar", "Nikhil", "Omkar", "Pranav", "Rahul", "Rohan",
    "Rutuja", "Sahil", "Sanket", "Siddharth", "Tanmay", "Tejas", "Varun", "Yash",
]
LAST_NAMES = [
    "Kulkarni", "Deshmukh", "Joshi", "Patil", "Bhosale", "Shinde", "Chavan",
    "Gokhale", "Apte", "Kale", "Pawar", "Jadhav", "Naik", "More", "Gaikwad",
    "Kadam", "Salunkhe", "Sawant", "Thorat", "Rane",
]
PUNE_AREAS = [
    ("Kothrud", "Paud Road, Kothrud, Pune 411038"),
    ("Baner", "Baner-Pashan Link Road, Baner, Pune 411045"),
    ("Wakad", "Datta Mandir Road, Wakad, Pune 411057"),
    ("Viman Nagar", "Symbiosis Road, Viman Nagar, Pune 411014"),
    ("Hadapsar", "Magarpatta City Road, Hadapsar, Pune 411028"),
    ("Deccan", "FC Road, Deccan Gymkhana, Pune 411004"),
    ("Aundh", "ITI Road, Aundh, Pune 411007"),
    ("Koregaon Park", "North Main Road, Koregaon Park, Pune 411001"),
    ("Shivajinagar", "JM Road, Shivajinagar, Pune 411005"),
    ("Swargate", "Satara Road, Swargate, Pune 411037"),
]
SOURCES = ["CALL", "WALK_IN", "WHATSAPP", "WEBSITE", "REFERRAL"]

INSTRUCTORS = [
    ("Rajesh Kulkarni", "9822010001", "rajesh.instructor@demo.firstgear.test", "MALE", True, True, 220),
    ("Sunita Deshmukh", "9822010002", "sunita.instructor@demo.firstgear.test", "FEMALE", True, True, 240),
    ("Vikram Shinde", "9822010003", "vikram.instructor@demo.firstgear.test", "MALE", True, False, 210),
    ("Meenakshi Joshi", "9822010004", "meenakshi.instructor@demo.firstgear.test", "FEMALE", True, True, 250),
    ("Sanjay Patil", "9822010005", "sanjay.instructor@demo.firstgear.test", "MALE", True, False, 200),
    ("Deepa Gokhale", "9822010006", "deepa.instructor@demo.firstgear.test", "FEMALE", False, True, 190),
    ("Mahesh Pawar", "9822010007", "mahesh.instructor@demo.firstgear.test", "MALE", True, True, 230),
    ("Anjali Kale", "9822010008", "anjali.instructor@demo.firstgear.test", "FEMALE", True, False, 225),
    ("Prashant Naik", "9822010009", "prashant.instructor@demo.firstgear.test", "MALE", True, False, 215),
    ("Kiran Bhosale", "9822010010", "kiran.instructor@demo.firstgear.test", "MALE", False, True, 185),
]


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def make_hs256_token(secret: str, issuer: str, role: str, email: str) -> str:
    now = int(time.time())
    header = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    payload = b64url(
        json.dumps(
            {
                "iss": issuer,
                "sub": str(uuid.uuid5(uuid.NAMESPACE_DNS, f"{role}:{email}")),
                "email": email,
                "roles": [role],
                "iat": now,
                "exp": now + 28800,
            }
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = b64url(hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"


class ApiClient:
    def __init__(self, base_url: str, timeout: int = 20):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def request(
        self,
        method: str,
        path: str,
        *,
        token: str | None = None,
        body: Any = None,
        raw_bytes: bytes | None = None,
        content_type: str | None = None,
        expected: tuple[int, ...] = (200, 201, 204),
    ) -> tuple[int, Any]:
        url = path if path.startswith("http") else f"{self.base_url}{path}"
        headers: dict[str, str] = {"Accept": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"

        data: bytes | None = None
        if raw_bytes is not None:
            data = raw_bytes
            headers["Content-Type"] = content_type or "application/octet-stream"
        elif body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                raw = resp.read()
                if not raw:
                    return resp.status, None
                ctype = resp.headers.get("Content-Type", "")
                if "json" in ctype:
                    return resp.status, json.loads(raw.decode("utf-8"))
                return resp.status, raw
        except urllib.error.HTTPError as err:
            raw = err.read()
            text = raw.decode("utf-8", errors="replace")
            if err.code in expected:
                try:
                    return err.code, json.loads(text)
                except json.JSONDecodeError:
                    return err.code, text
            raise RuntimeError(f"{method} {path} -> HTTP {err.code}: {text[:500]}") from err


def upload_private_file(
    api: ApiClient,
    token: str,
    category: str,
    file_name: str,
    mime_type: str,
    content: bytes,
) -> str:
    _, upload_info = api.request(
        "POST",
        "/api/v1/files/upload-url",
        token=token,
        body={
            "category": category,
            "fileName": file_name,
            "mimeType": mime_type,
            "sizeBytes": len(content),
        },
        expected=(200,),
    )
    api.request(
        "PUT",
        upload_info["url"],
        raw_bytes=content,
        content_type=mime_type,
        expected=(200, 204),
    )
    return upload_info["filePath"]


def iso_utc(dt_obj: dt.datetime) -> str:
    return dt_obj.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def configure_settings(api: ApiClient, owner_token: str) -> None:
    print("[1/7] Configuring school settings...")
    desired = {
        "school_name": "FirstGear Driving School Pune",
        "school_address": "102, Paud Road, Kothrud, Pune, Maharashtra 411038",
        "school_gstin": "27AABCF1234K1Z5",
        "breakdown_alert_phone": "+919822009999",
        "breakdown_alert_email": "ops@demo.firstgear.test",
    }
    _, all_settings = api.request("GET", "/api/v1/settings", token=owner_token, expected=(200,))
    by_key = {row["settingKey"]: row for row in all_settings}
    for key, value in desired.items():
        current = by_key.get(key)
        if not current or current.get("settingValue") == value:
            continue
        api.request(
            "PATCH",
            f"/api/v1/settings/{key}",
            token=owner_token,
            body={"settingValue": value, "version": current["version"]},
            expected=(200,),
        )
    print(f"      Configured {len(desired)} school settings.")


def try_seed_training(api: ApiClient, owner_token: str) -> tuple[bool, list[dict[str, Any]]]:
    """Seed 10 instructors when the Training module (WP5) is merged; otherwise note gap."""
    print("[2/7] Probing Training module (/api/v1/instructors)...")
    status, _ = api.request(
        "GET",
        "/api/v1/instructors",
        token=owner_token,
        expected=(200, 404, 405, 500, 501),
    )
    if status != 200:
        print(
            f"      SKIPPED (HTTP {status}): Training module (WP5) is not merged on this backend yet. "
            "Instructors, lessons, and lesson-backed payroll will be skipped."
        )
        return False, []

    created: list[dict[str, Any]] = []
    valid_from = (dt.date.today() - dt.timedelta(days=60)).isoformat()
    today_iso = dt.date.today().isoformat()
    for idx, (name, phone, email, gender, car, scooter, rate) in enumerate(INSTRUCTORS, start=1):
        st, resp = api.request(
            "POST",
            "/api/v1/instructors",
            token=owner_token,
            body={
                "code": f"INST-{idx:02d}",
                "fullName": name,
                "phone": phone,
                "email": email,
                "gender": gender,
                "canTeachCar": car,
                "canTeachScooter": scooter,
                "joinedOn": valid_from,
            },
            expected=(200, 201, 409),
        )
        if st in (200, 201) and isinstance(resp, dict) and resp.get("id"):
            created.append(resp)
            inst_id = resp["id"]
            api.request(
                "PUT",
                f"/api/v1/instructors/{inst_id}/rate",
                token=owner_token,
                body={
                    "hourlyRate": rate,
                    "fromDate": today_iso,
                },
                expected=(200, 201, 204, 409),
            )
            shifts = [
                {
                    "dayOfWeek": d,
                    "shiftName": "MORNING",
                    "fromTime": "06:00",
                    "toTime": "14:00",
                    "validFrom": valid_from,
                }
                for d in range(1, 7)
            ]
            api.request(
                "PUT",
                f"/api/v1/instructors/{inst_id}/shifts",
                token=owner_token,
                body={"shifts": shifts},
                expected=(200, 201, 204, 400),
            )
    print(f"      Created {len(created)} instructors.")
    return True, created


def build_person(idx: int, female_bias: bool = False) -> tuple[str, str, str, str]:
    is_female = female_bias or (idx % 2 == 0)
    first = FIRST_NAMES_F[idx % len(FIRST_NAMES_F)] if is_female else FIRST_NAMES_M[idx % len(FIRST_NAMES_M)]
    last = LAST_NAMES[(idx * 7 + 3) % len(LAST_NAMES)]
    gender = "FEMALE" if is_female else "MALE"
    phone = f"98{20000000 + idx * 137 % 79999999:08d}"[:10]
    email = f"{first.lower()}.{last.lower()}.{idx}@demo.firstgear.test"
    return f"{first} {last}", gender, phone, email


def load_enquiries(
    api: ApiClient, staff_token: str, open_enquiries_count: int, run_tag: str
) -> list[dict[str, Any]]:
    print(f"[3/7] Creating {open_enquiries_count} open/follow-up/lost enquiries...")
    created: list[dict[str, Any]] = []
    now = dt.datetime.now(dt.timezone.utc)
    for i in range(open_enquiries_count):
        name, gender, phone, email = build_person(1000 + i)
        area, addr = PUNE_AREAS[i % len(PUNE_AREAS)]
        is_scooter = i % 4 == 0
        vtype = "SCOOTER" if is_scooter else "CAR"
        course = "TWO_WHEELER" if is_scooter else ("CAR_LICENCE" if i % 3 == 0 else "CAR_LEARNER")
        dob = (dt.date.today() - dt.timedelta(days=365 * (19 + i % 20))).isoformat()
        _, enq = api.request(
            "POST",
            "/api/v1/enquiries",
            token=staff_token,
            body={
                "fullName": name,
                "phone": f"9823{i:06d}",
                "email": f"enq.{run_tag}.{i}@demo.firstgear.test",
                "dateOfBirth": dob,
                "source": SOURCES[i % len(SOURCES)],
                "vehicleType": vtype,
                "courseCode": course,
                "hasLearnerLicence": (i % 5 == 0),
                "preferredDays": ["MON", "WED", "FRI"] if i % 2 == 0 else ["TUE", "THU", "SAT"],
                "preferredTimeFrom": "07:00" if i % 2 == 0 else "17:00",
                "preferredTimeTo": "09:00" if i % 2 == 0 else "19:00",
                "pickupRequired": not is_scooter,
                "pickupAddress": None if is_scooter else addr,
                "pickupArea": None if is_scooter else area,
                "wantsWomanInstructor": (gender == "FEMALE" and i % 3 == 0),
                "trialRequested": (i % 3 == 0),
                "nextFollowUpAt": iso_utc(now + dt.timedelta(days=(i % 5) + 1)),
                "assignedToEmail": "staff@demo.firstgear.test",
            },
            expected=(201,),
        )
        enq_id = enq["id"]
        if i % 2 == 0:
            api.request(
                "POST",
                f"/api/v1/enquiries/{enq_id}/follow-ups",
                token=staff_token,
                body={
                    "channel": "CALL" if i % 4 == 0 else "WHATSAPP",
                    "note": f"Discussed {course} timings and fees with prospect in {area}.",
                    "nextFollowUpAt": iso_utc(now + dt.timedelta(days=(i % 4) + 1)),
                },
                expected=(201,),
            )
        if i >= open_enquiries_count - 6:
            api.request(
                "POST",
                f"/api/v1/enquiries/{enq_id}/lost",
                token=staff_token,
                body={"lostReason": "Joined later / timing mismatch" if i % 2 == 0 else "Relocated outside Pune"},
                expected=(200,),
            )
        created.append(enq)
    print(f"      Created {len(created)} enquiries (including follow-ups and 6 lost).")
    return created


def load_learners_enrolments_billing(
    api: ApiClient,
    staff_token: str,
    learners_count: int,
    run_tag: str,
) -> dict[str, Any]:
    print(f"[4/7] Creating {learners_count} learners (enquiry -> convert -> docs -> enrol -> sign -> pay -> licence)...")
    stats = {
        "learners": [],
        "enrolments": [],
        "invoices": [],
        "payments": 0,
        "gov_fees": 0,
        "rto_tests": 0,
        "reviews_found": 0,
    }
    now = dt.datetime.now(dt.timezone.utc)
    today = dt.date.today()
    pending_rto_results: list[tuple[str, str, str, dt.datetime]] = []

    for i in range(learners_count):
        name, gender, _, _ = build_person(i)
        area, addr = PUNE_AREAS[i % len(PUNE_AREAS)]
        # Distribution across all 4 courses
        mod = i % 10
        if mod in (0, 1):
            course_code, vtype, is_refresher = "TWO_WHEELER", "SCOOTER", False
        elif mod in (2, 3, 4):
            course_code, vtype, is_refresher = "CAR_LEARNER", "CAR", False
        elif mod in (5, 6, 7, 8):
            course_code, vtype, is_refresher = "CAR_LICENCE", "CAR", False
        else:
            course_code, vtype, is_refresher = "REFRESHER", "CAR", True

        phone = f"9860{i:06d}"
        email = f"learner.{run_tag}.{i}@demo.firstgear.test"
        dob = (today - dt.timedelta(days=365 * (20 + i % 22) + (i * 11) % 300)).isoformat()
        parent_email = f"parent.{run_tag}.{i}@demo.firstgear.test" if i < 12 else None

        # 1. Create enquiry
        _, enq = api.request(
            "POST",
            "/api/v1/enquiries",
            token=staff_token,
            body={
                "fullName": name,
                "phone": phone,
                "email": email,
                "dateOfBirth": dob,
                "enquirerName": f"Parent of {name}" if parent_email else None,
                "enquirerRelation": "FATHER" if parent_email else None,
                "enquirerPhone": f"9850{i:06d}" if parent_email else None,
                "source": SOURCES[i % len(SOURCES)],
                "vehicleType": vtype,
                "courseCode": course_code,
                "hasLearnerLicence": is_refresher or (i % 6 == 0),
                "preferredDays": ["MON", "WED", "FRI"] if i % 2 == 0 else ["TUE", "THU", "SAT"],
                "preferredTimeFrom": "06:30" if i % 3 == 0 else "09:00",
                "preferredTimeTo": "08:30" if i % 3 == 0 else "11:00",
                "pickupRequired": course_code in ("CAR_LEARNER", "CAR_LICENCE"),
                "pickupAddress": addr if course_code in ("CAR_LEARNER", "CAR_LICENCE") else None,
                "pickupArea": area if course_code in ("CAR_LEARNER", "CAR_LICENCE") else None,
                "wantsWomanInstructor": (gender == "FEMALE" and i % 2 == 0),
                "trialRequested": False,
                "assignedToEmail": "staff@demo.firstgear.test",
            },
            expected=(201,),
        )

        # 2. Convert to learner
        _, learner = api.request(
            "POST",
            f"/api/v1/enquiries/{enq['id']}/convert",
            token=staff_token,
            body={
                "dateOfBirth": dob,
                "gender": gender,
                "address": addr,
                "parentName": f"Parent of {name}" if parent_email else None,
                "parentPhone": f"9850{i:06d}" if parent_email else None,
                "parentEmail": parent_email,
                "parentCanView": bool(parent_email and i % 2 == 0),
            },
            expected=(200,),
        )
        learner_id = learner["id"]
        stats["learners"].append(learner_id)

        # 3. Upload & verify docs (required for refresher DL check & licence workflow)
        if is_refresher or i < 20:
            photo_path = upload_private_file(api, staff_token, "learner-docs", "photo.png", "image/png", TINY_PNG_BYTES)
            id_path = upload_private_file(api, staff_token, "learner-docs", "id.pdf", "application/pdf", TINY_PDF_BYTES)
            docs_to_add = [
                ("PHOTO", None, photo_path, "photo.png", "image/png"),
                ("ID_PROOF", f"{1000 + i:04d}", id_path, "id.pdf", "application/pdf"),
            ]
            if is_refresher:
                dl_path = upload_private_file(api, staff_token, "learner-docs", "dl.pdf", "application/pdf", TINY_PDF_BYTES)
                docs_to_add.append(("DRIVING_LICENCE", f"{2000 + i:04d}", dl_path, "dl.pdf", "application/pdf"))
            else:
                addr_path = upload_private_file(api, staff_token, "learner-docs", "addr.pdf", "application/pdf", TINY_PDF_BYTES)
                age_path = upload_private_file(api, staff_token, "learner-docs", "age.pdf", "application/pdf", TINY_PDF_BYTES)
                docs_to_add.extend([
                    ("ADDRESS_PROOF", None, addr_path, "addr.pdf", "application/pdf"),
                    ("AGE_PROOF", None, age_path, "age.pdf", "application/pdf"),
                ])
            for doc_type, last4, fpath, fname, mime in docs_to_add:
                _, doc_resp = api.request(
                    "POST",
                    f"/api/v1/learners/{learner_id}/documents",
                    token=staff_token,
                    body={
                        "docType": doc_type,
                        "idLastFour": last4,
                        "filePath": fpath,
                        "fileName": fname,
                        "mimeType": mime,
                    },
                    expected=(201,),
                )
                api.request(
                    "POST",
                    f"/api/v1/documents/{doc_resp['id']}/verify",
                    token=staff_token,
                    expected=(200,),
                )

        # 4. Create enrolment
        enrol_body: dict[str, Any] = {
            "learnerId": learner_id,
            "courseCode": course_code,
            "vehicleType": vtype,
            "discountAmount": 500 if (not is_refresher and i % 7 == 0) else 0,
        }
        if is_refresher:
            enrol_body["lessonsCount"] = 5
        _, enr = api.request(
            "POST",
            "/api/v1/enrolments",
            token=staff_token,
            body=enrol_body,
            expected=(201,),
        )
        enrolment_id = enr["id"]
        stats["enrolments"].append(enrolment_id)

        # Leave last 3 learners unsigned (AWAITING_SIGNATURE) for live demo signing
        _, link = api.request(
            "POST",
            f"/api/v1/enrolments/{enrolment_id}/send-form",
            token=staff_token,
            expected=(200,),
        )
        if i >= learners_count - 3:
            continue

        # 5. Sign form publicly -> fires EnrolmentActivated -> Finance creates invoice
        token_part = link["formPath"].rsplit("/", 1)[-1]
        api.request(
            "POST",
            f"/api/v1/enrolment-forms/{token_part}",
            body={
                "signedByName": name,
                "signatureImageBase64": TINY_PNG_DATA_URL,
                "accepted": True,
            },
            expected=(200,),
        )

        # 6. Fetch learner's generated invoice
        _, inv_page = api.request(
            "GET",
            f"/api/v1/invoices?learnerId={learner_id}&size=10",
            token=staff_token,
            expected=(200,),
        )
        invoices = inv_page.get("items", [])
        if not invoices:
            continue
        inv_id = invoices[0]["id"]
        _, inv = api.request("GET", f"/api/v1/invoices/{inv_id}", token=staff_token, expected=(200,))
        stats["invoices"].append(inv_id)
        grand_total = float(inv["grandTotal"])

        # 7. Record payment(s): ~50% full paid, ~35% partial, ~15% unpaid
        modes = ["UPI", "CASH", "CARD"]
        mode = modes[i % len(modes)]
        ref_no = None if mode == "CASH" else f"{mode}-{run_tag.upper()}-{i:04d}"
        if i % 10 < 5:
            api.request(
                "POST",
                "/api/v1/payments",
                token=staff_token,
                body={
                    "invoiceId": inv_id,
                    "amount": round(grand_total, 2),
                    "mode": mode,
                    "referenceNo": ref_no,
                    "requestKey": f"demo-{run_tag}-pay-full-{i}",
                    "note": "Full course fee",
                },
                expected=(201,),
            )
            stats["payments"] += 1
        elif i % 10 < 8:
            first_part = round(grand_total * 0.5, 2)
            api.request(
                "POST",
                "/api/v1/payments",
                token=staff_token,
                body={
                    "invoiceId": inv_id,
                    "amount": first_part,
                    "mode": mode,
                    "referenceNo": ref_no,
                    "requestKey": f"demo-{run_tag}-pay-part-{i}",
                    "note": "Joining instalment",
                },
                expected=(201,),
            )
            stats["payments"] += 1

        # 8. Licence case progression + government fees + RTO tests (non-refresher)
        if not is_refresher and i < 18:
            # Query by stage to avoid X6 (expiringInDays filter bug)
            _, lc_page = api.request(
                "GET",
                "/api/v1/licence-cases?size=100",
                token=staff_token,
                expected=(200,),
            )
            matches = [c for c in lc_page.get("items", []) if c["learnerId"] == learner_id]
            if matches:
                lc = matches[0]
                lc_id = lc["id"]
                if i < 10:
                    # Transition DOCS_COLLECTED -> LL_APPLIED -> LL_ISSUED
                    ll_issued = today - dt.timedelta(days=35 + i)
                    if lc["stage"] == "DOCS_COLLECTED":
                        _, lc = api.request(
                            "PATCH",
                            f"/api/v1/licence-cases/{lc_id}",
                            token=staff_token,
                            body={
                                "stage": "LL_APPLIED",
                                "llApplicationNo": f"MH12-APP-{run_tag}-{i:03d}",
                                "version": lc["version"],
                            },
                            expected=(200,),
                        )
                    _, lc = api.request(
                        "PATCH",
                        f"/api/v1/licence-cases/{lc_id}",
                        token=staff_token,
                        body={
                            "llApplicationNo": f"MH12-APP-{run_tag}-{i:03d}",
                            "llNumber": f"MH12/LL/{today.year}/{1000 + i}",
                            "llIssuedOn": ll_issued.isoformat(),
                            "version": lc["version"],
                        },
                        expected=(200,),
                    )
                    if i % 2 == 0:
                        api.request(
                            "POST",
                            f"/api/v1/licence-cases/{lc_id}/government-fees",
                            token=staff_token,
                            body={
                                "description": "RTO Learner & Driving Test Fee",
                                "amount": 500.00,
                                "paidOn": ll_issued.isoformat(),
                                "requestKey": f"demo-{run_tag}-govfee-{i}",
                            },
                            expected=(201,),
                        )
                        stats["gov_fees"] += 1

                    # Book a driving test in the future (L14); defer result recording for i < 6 until slot passes (L20)
                    slot_at = (
                        dt.datetime.now(dt.timezone.utc) + dt.timedelta(seconds=3)
                        if i < 6
                        else now + dt.timedelta(days=1 + i)
                    )
                    _, rto_test = api.request(
                        "POST",
                        f"/api/v1/licence-cases/{lc_id}/tests",
                        token=staff_token,
                        body={
                            "testType": "DRIVING",
                            "slotAt": iso_utc(slot_at),
                            "rtoOffice": "Pune RTO (MH-12)",
                            "bookingRef": f"RTO-{run_tag}-{i:03d}",
                        },
                        expected=(201,),
                    )
                    stats["rto_tests"] += 1
                    if i < 6:
                        result = "FAILED" if i == 4 else "PASSED"
                        note = (
                            "Clean parallel parking and hill start"
                            if result == "PASSED"
                            else "Needs clutch control practice"
                        )
                        pending_rto_results.append((rto_test["id"], result, note, slot_at))
                elif i < 14:
                    # Transition DOCS_COLLECTED -> LL_APPLIED before booking LL test
                    if lc["stage"] == "DOCS_COLLECTED":
                        _, lc = api.request(
                            "PATCH",
                            f"/api/v1/licence-cases/{lc_id}",
                            token=staff_token,
                            body={
                                "stage": "LL_APPLIED",
                                "llApplicationNo": f"MH12-APP-{run_tag}-{i:03d}",
                                "version": lc["version"],
                            },
                            expected=(200,),
                        )
                    # LL test booked
                    api.request(
                        "POST",
                        f"/api/v1/licence-cases/{lc_id}/tests",
                        token=staff_token,
                        body={
                            "testType": "LEARNER_LICENCE",
                            "slotAt": iso_utc(now + dt.timedelta(days=3 + i)),
                            "rtoOffice": "Pune RTO (MH-12)",
                            "bookingRef": f"LL-{run_tag}-{i:03d}",
                        },
                        expected=(201,),
                    )
                    stats["rto_tests"] += 1

    # Record deferred RTO driving test results once their short-lead slots have elapsed (L14 + L20)
    for test_id, result, note, slot_at in pending_rto_results:
        wait_s = (slot_at - dt.datetime.now(dt.timezone.utc)).total_seconds() + 0.5
        if wait_s > 0:
            time.sleep(wait_s)
        api.request(
            "POST",
            f"/api/v1/rto-tests/{test_id}/result",
            token=staff_token,
            body={
                "status": result,
                "resultNote": note,
            },
            expected=(200,),
        )

    print(
        f"      Created {len(stats['learners'])} learners, {len(stats['enrolments'])} enrolments, "
        f"{len(stats['invoices'])} invoices, {stats['payments']} payments, "
        f"{stats['gov_fees']} gov fees, {stats['rto_tests']} RTO tests."
    )
    return stats


def load_fleet_data(api: ApiClient, staff_token: str, run_tag: str) -> dict[str, int]:
    print("[5/7] Loading fleet fuel logs, services, usage logs, breakdowns, and traffic fines...")
    counts = {"fuel": 0, "services": 0, "usage": 0, "breakdowns": 0, "fines": 0}
    now = dt.datetime.now(dt.timezone.utc)

    # Fuel logs across 12 vehicles (2 receipts each with rising odometer readings)
    for idx, (vid, code, reg, vtype, fuel_type, unit, odo) in enumerate(V3_VEHICLES[:12]):
        for r in range(2):
            qty = 25.0 if vtype == "CAR" and unit == "LITRE" else (10.5 if unit == "KG" else 4.0)
            amt = 2550.00 if unit == "LITRE" else (890.00 if unit == "KG" else 120.00)
            api.request(
                "POST",
                f"/api/v1/vehicles/{vid}/fuel",
                token=staff_token,
                body={
                    "filledAt": iso_utc(now - dt.timedelta(days=10 - r * 5, hours=idx % 6)),
                    "quantity": qty,
                    "quantityUnit": unit,
                    "amount": amt + (idx * 50) + (r * 100),
                    "odometerKm": odo + 120 + (r * 240),
                    "filledByName": "Fleet Supervisor",
                },
                expected=(201,),
            )
            counts["fuel"] += 1

    # Also add scooter fuel logs
    for idx, (vid, code, reg, vtype, fuel_type, unit, odo) in enumerate(V3_VEHICLES[12:16]):
        api.request(
            "POST",
            f"/api/v1/vehicles/{vid}/fuel",
            token=staff_token,
            body={
                "filledAt": iso_utc(now - dt.timedelta(days=3, hours=idx)),
                "quantity": 3.5,
                "quantityUnit": "LITRE",
                "amount": 365.00 + idx * 15,
                "odometerKm": odo + 95,
                "filledByName": "Fleet Supervisor",
            },
            expected=(201,),
        )
        counts["fuel"] += 1

    # Service records (2 DONE, 1 IN_GARAGE, 2 PLANNED)
    service_specs = [
        (0, "SCHEDULED", "DONE", 4200.00, "Oil change and dual-control pedal inspection"),
        (2, "SCHEDULED", "DONE", 3850.00, "Brake pad replacement and wheel alignment"),
        (4, "REPAIR", "IN_GARAGE", None, "Clutch cable replacement in progress"),
        (8, "SCHEDULED", "PLANNED", None, "Upcoming 20k periodic service"),
        (12, "SCHEDULED", "PLANNED", None, "Scooter belt and brake tune-up"),
    ]
    for v_idx, stype, target_status, cost, work in service_specs:
        vid, code, reg, vtype, _, _, odo = V3_VEHICLES[v_idx]
        p_from = now + dt.timedelta(days=2 if target_status == "PLANNED" else -4)
        p_to = p_from + dt.timedelta(days=1)
        _, svc = api.request(
            "POST",
            f"/api/v1/vehicles/{vid}/services",
            token=staff_token,
            body={
                "serviceType": stype,
                "garageName": "Kothrud Auto Care" if vtype == "CAR" else "Deccan Moto Works",
                "garagePhone": "9822990011",
                "plannedFrom": iso_utc(p_from),
                "plannedTo": iso_utc(p_to),
                "odometerKm": odo + 400,
            },
            expected=(201,),
        )
        if target_status == "IN_GARAGE":
            api.request(
                "PATCH",
                f"/api/v1/services/{svc['id']}",
                token=staff_token,
                body={
                    "status": "IN_GARAGE",
                    "actualInAt": iso_utc(p_from),
                    "odometerKm": odo + 405,
                    "workDone": work,
                    "version": svc["version"],
                },
                expected=(200,),
            )
        elif target_status == "DONE":
            _, svc = api.request(
                "PATCH",
                f"/api/v1/services/{svc['id']}",
                token=staff_token,
                body={
                    "status": "IN_GARAGE",
                    "actualInAt": iso_utc(p_from),
                    "odometerKm": odo + 405,
                    "version": svc["version"],
                },
                expected=(200,),
            )
            api.request(
                "PATCH",
                f"/api/v1/services/{svc['id']}",
                token=staff_token,
                body={
                    "status": "DONE",
                    "actualInAt": iso_utc(p_from),
                    "actualOutAt": iso_utc(p_to),
                    "odometerKm": odo + 410,
                    "workDone": work,
                    "cost": cost,
                    "version": svc["version"],
                },
                expected=(200,),
            )
        counts["services"] += 1

    # Manual usage logs (enables traffic fine tracing demo before Training merges)
    usage_windows = []
    for u_idx in range(4):
        vid, code, reg, _, _, _, odo = V3_VEHICLES[u_idx]
        u_from = now - dt.timedelta(days=4 + u_idx, hours=6)
        u_to = u_from + dt.timedelta(hours=2)
        api.request(
            "POST",
            f"/api/v1/vehicles/{vid}/usage",
            token=staff_token,
            body={
                "purpose": "OTHER",
                "fromAt": iso_utc(u_from),
                "toAt": iso_utc(u_to),
                "otherDriverName": INSTRUCTORS[u_idx][0],
                "startKm": odo + 420,
                "endKm": odo + 452,
            },
            expected=(201,),
        )
        usage_windows.append((vid, code, reg, u_from + dt.timedelta(minutes=45)))
        counts["usage"] += 1

    # Breakdowns: 2 resolved, 1 open (CAR-07 - matches PDF story "Car 7 won't start!")
    bd_specs = [
        (5, "Battery weak near Baner signal", "Baner Road", True, 2900.00),
        (10, "Front tyre puncture during pickup", "Viman Nagar", True, 650.00),
        (6, "Engine won't start at 7 AM pickup (starter motor issue)", "Kothrud Depot", False, None),
    ]
    for v_idx, problem, loc, should_resolve, repair_cost in bd_specs:
        vid = V3_VEHICLES[v_idx][0]
        _, bd = api.request(
            "POST",
            "/api/v1/breakdowns",
            token=staff_token,
            body={
                "vehicleId": vid,
                "problem": problem,
                "location": loc,
                "reportedByName": INSTRUCTORS[v_idx % len(INSTRUCTORS)][0],
                "reportedByPhone": INSTRUCTORS[v_idx % len(INSTRUCTORS)][1],
            },
            expected=(201,),
        )
        _, bd = api.request(
            "POST",
            f"/api/v1/breakdowns/{bd['id']}/acknowledge",
            token=staff_token,
            expected=(200,),
        )
        if should_resolve:
            _, bd = api.request(
                "POST",
                f"/api/v1/breakdowns/{bd['id']}/in-repair",
                token=staff_token,
                expected=(200,),
            )
            api.request(
                "POST",
                f"/api/v1/breakdowns/{bd['id']}/resolve",
                token=staff_token,
                body={
                    "resolvedAt": iso_utc(now),
                    "repairCost": repair_cost,
                    "note": "Repaired and road-tested",
                    "version": bd["version"],
                },
                expected=(200,),
            )
        counts["breakdowns"] += 1

    # Traffic fines (2 matched to manual usage, 2 NOT_FOUND, 1 paid)
    for f_idx in range(4):
        if f_idx < 2:
            vid, code, reg, offence_at = usage_windows[f_idx]
        else:
            vid, code, reg, _, _, _, _ = V3_VEHICLES[9 + f_idx]
            offence_at = now - dt.timedelta(days=12 + f_idx)
        _, fine = api.request(
            "POST",
            "/api/v1/fines",
            token=staff_token,
            body={
                "challanNo": f"MH12CH-{run_tag.upper()}-{f_idx:04d}",
                "registrationNo": reg,
                "offence": "Signal jump" if f_idx % 2 == 0 else "No-entry violation",
                "offenceAt": iso_utc(offence_at),
                "location": PUNE_AREAS[f_idx][0],
                "amount": 500.00 if f_idx % 2 == 0 else 1000.00,
                "dueOn": (dt.date.today() + dt.timedelta(days=15)).isoformat(),
            },
            expected=(201,),
        )
        if f_idx == 0:
            _, fine = api.request(
                "POST",
                f"/api/v1/fines/{fine['id']}/confirm-driver",
                token=staff_token,
                body={
                    "driverName": INSTRUCTORS[0][0],
                    "note": "Confirmed from trip log",
                    "version": fine["version"],
                },
                expected=(200,),
            )
            # Re-fetch because TrafficFineService.confirmDriver uses save() without flush (returns stale version)
            _, fine = api.request(
                "GET",
                f"/api/v1/fines/{fine['id']}",
                token=staff_token,
                expected=(200,),
            )
            api.request(
                "POST",
                f"/api/v1/fines/{fine['id']}/pay",
                token=staff_token,
                body={
                    "paidOn": dt.date.today().isoformat(),
                    "paymentStatus": "PAID",
                    "note": "Paid on e-challan portal",
                    "version": fine["version"],
                },
                expected=(200,),
            )
        counts["fines"] += 1

    print(
        f"      Created {counts['fuel']} fuel logs, {counts['services']} services, "
        f"{counts['usage']} usage logs, {counts['breakdowns']} breakdowns, {counts['fines']} fines."
    )
    return counts


def load_expenses(api: ApiClient, owner_token: str) -> int:
    print("[6/7] Adding non-fleet operating expenses...")
    today = dt.date.today()
    items = [
        ("RENT", 45000.00, "Kothrud office & parking yard rent", "BANK"),
        ("OTHER", 8500.00, "Electricity & internet bill", "UPI"),
        ("OTHER", 4200.00, "Printed road-signs handbook & stationery", "CASH"),
        ("OTHER", 6000.00, "Simulator maintenance check", "UPI"),
    ]
    for idx, (cat, amt, desc, mode) in enumerate(items):
        api.request(
            "POST",
            "/api/v1/expenses",
            token=owner_token,
            body={
                "expenseOn": (today - dt.timedelta(days=idx * 3)).isoformat(),
                "category": cat,
                "amount": amt,
                "description": desc,
                "mode": mode,
            },
            expected=(201,),
        )
    print(f"      Created {len(items)} operating expenses.")
    return len(items)


def main() -> int:
    parser = argparse.ArgumentParser(description="Load FirstGear demo data via REST API")
    parser.add_argument("--base-url", default=os.environ.get("BASE_URL", "http://localhost:8090"))
    parser.add_argument("--secret-file", default=None, help="Path to HMAC secret file (from README 5.2)")
    parser.add_argument("--hmac-secret", default=os.environ.get("AUTH_HMAC_SECRET"))
    parser.add_argument("--issuer", default=os.environ.get("AUTH_ISSUER", "http://firstgear.local"))
    parser.add_argument("--owner-email", default="owner@demo.firstgear.test")
    parser.add_argument("--staff-email", default="staff@demo.firstgear.test")
    parser.add_argument("--learners", type=int, default=60, help="Number of learners to create via enquiry+convert")
    parser.add_argument("--enquiries", type=int, default=40, help="Number of open/follow-up/lost enquiries")
    parser.add_argument("--run-tag", default=dt.datetime.now().strftime("%H%M%S"))
    parser.add_argument("--manifest", default="/tmp/firstgear-demo-manifest.json")
    args = parser.parse_args()

    secret = args.hmac_secret
    if not secret and args.secret_file:
        with open(args.secret_file, "r", encoding="utf-8") as fh:
            secret = fh.read().strip()
    if not secret:
        print("ERROR: Provide --hmac-secret, --secret-file, or AUTH_HMAC_SECRET env var.", file=sys.stderr)
        return 2

    api = ApiClient(args.base_url)
    owner_token = make_hs256_token(secret, args.issuer, "OWNER", args.owner_email)
    staff_token = make_hs256_token(secret, args.issuer, "STAFF", args.staff_email)

    print(f"Target: {args.base_url}  (runTag={args.run_tag})")
    _, health = api.request("GET", "/actuator/health", expected=(200,))
    print(f"Health: {health.get('status') if isinstance(health, dict) else health}")

    configure_settings(api, owner_token)
    training_ok, instructors = try_seed_training(api, owner_token)
    enquiries = load_enquiries(api, staff_token, args.enquiries, args.run_tag)
    learner_stats = load_learners_enrolments_billing(api, staff_token, args.learners, args.run_tag)
    fleet_counts = load_fleet_data(api, staff_token, args.run_tag)
    expense_count = load_expenses(api, owner_token)

    print("[7/7] Fetching dashboard snapshot...")
    _, dash = api.request("GET", "/api/v1/dashboard", token=owner_token, expected=(200,))

    manifest = {
        "runTag": args.run_tag,
        "baseUrl": args.base_url,
        "trainingModuleAvailable": training_ok,
        "instructorsCreated": len(instructors),
        "openOrLostEnquiriesCreated": len(enquiries),
        "learnersCreated": len(learner_stats["learners"]),
        "enrolmentsCreated": len(learner_stats["enrolments"]),
        "invoicesCreated": len(learner_stats["invoices"]),
        "paymentsCreated": learner_stats["payments"],
        "govFeesCreated": learner_stats["gov_fees"],
        "rtoTestsCreated": learner_stats["rto_tests"],
        "fleet": fleet_counts,
        "operatingExpensesCreated": expense_count,
        "sampleLearnerIds": learner_stats["learners"][:5],
        "sampleInvoiceIds": learner_stats["invoices"][:5],
        "dashboardTotalDue": dash.get("totalDue"),
        "dashboardMonthBilledNet": dash.get("thisMonth", {}).get("billedNet"),
    }
    with open(args.manifest, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)

    print("\n=== Demo data load complete ===")
    print(json.dumps(manifest, indent=2))
    print(f"\nManifest saved to: {args.manifest}")
    print("Next step (DEMO DB ONLY): psql \"$DB_URL\" -f demo/spread_demo_dates.sql")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
