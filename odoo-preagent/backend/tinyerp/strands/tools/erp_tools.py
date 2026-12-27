"""Read-only TinyERP @tools for the FirstGear driving school.

Each tool is a thin wrapper over one `driving-school` GET endpoint, called with the signed-in
user's JWT. `@requires` fails closed before the call and the ERP checks the role again.
There are deliberately no write tools.
"""

from __future__ import annotations

import functools
import json
from datetime import date, datetime, time, timezone
from typing import Any, Callable, Dict, Literal, Optional

from strands import tool

from tinyerp.core.auth_context import requires
from tinyerp.erp.client import IST, ErpApiError, clean_uuid, erp_get

SCHOOL_ROLES = ("owner", "staff")
MAX_PAGE_SIZE = 50


def _erp_tool(description: str, *roles: str) -> Callable:
    """Register a read tool: role check, then JSON result or a structured error."""

    def decorate(func: Callable) -> Any:
        @functools.wraps(func)
        async def run(*args: Any, **kwargs: Any) -> str:
            try:
                data = await func(*args, **kwargs)
            except ErpApiError as exc:
                return json.dumps({"error": exc.message, "status_code": exc.status_code})
            return json.dumps({"source": "tinyerp", "data": data}, ensure_ascii=False)

        guarded = requires(*(roles or SCHOOL_ROLES))(run)
        return tool(name=func.__name__, description=description)(guarded)

    return decorate


def _day(value: Optional[str], field: str) -> Optional[str]:
    if not value:
        return None
    try:
        return date.fromisoformat(value.strip()).isoformat()
    except ValueError as exc:
        raise ErpApiError(400, f"{field} must be a date in YYYY-MM-DD format.") from exc


def _instant(value: Optional[str], field: str, *, end: bool = False) -> Optional[str]:
    """Start (or last second) of an IST day, for endpoints that filter by timestamp instead of date."""
    day = _day(value, field)
    if not day:
        return None
    local = datetime.combine(date.fromisoformat(day), time(23, 59, 59) if end else time.min, tzinfo=IST)
    return local.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _month(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    try:
        return datetime.strptime(value.strip(), "%Y-%m").strftime("%Y-%m")
    except ValueError as exc:
        raise ErpApiError(400, "month must be in YYYY-MM format.") from exc


def _uuid(value: Optional[str], field: str) -> Optional[str]:
    return clean_uuid(value, field) if value else None


def _page(page: int, size: int) -> Dict[str, int]:
    return {"page": max(0, int(page)), "size": max(1, min(int(size), MAX_PAGE_SIZE))}


# ── Learners, enquiries and licences ──────────────────────────────────────────

@_erp_tool("Search learners and enquiries by name, phone or number (2+ characters). Use first to find a person's id.")
async def erp_search_people(query: str) -> Any:
    if len(query.strip()) < 2:
        raise ErpApiError(400, "Search text needs at least 2 characters.")
    return await erp_get("/api/v1/search", {"q": query.strip()})


@_erp_tool("List learners with course, lessons used/remaining, fee due and licence stage. totalItems is the full count.")
async def erp_list_learners(
    query: Optional[str] = None,
    status: Optional[Literal["ACTIVE", "COMPLETED", "DROPPED"]] = None,
    licence_stage: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get(
        "/api/v1/learners", {"q": query, "status": status, "licenceStage": licence_stage, **_page(page, size)}
    )


@_erp_tool("Full record of one learner: details, enrolments, licence cases, stage history and RTO tests. Needs learner UUID.")
async def erp_get_learner(learner_id: str) -> Any:
    return await erp_get(f"/api/v1/learners/{clean_uuid(learner_id, 'learner_id')}/history")


@_erp_tool("Training progress of one learner: skill ratings, weak skills, recent lesson notes, classes and mock readiness.")
async def erp_get_learner_progress(
    learner_id: str, vehicle_type: Optional[Literal["CAR", "SCOOTER"]] = None
) -> Any:
    return await erp_get(
        f"/api/v1/learners/{clean_uuid(learner_id, 'learner_id')}/progress", {"vehicleType": vehicle_type}
    )


@_erp_tool("List lesson packages with lessons total/used/booked/left to book. without_booking=true finds learners with nothing booked.")
async def erp_list_packages(
    learner_id: Optional[str] = None,
    status: Optional[Literal["ACTIVE", "COMPLETED", "CANCELLED"]] = None,
    without_booking: bool = False,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/packages", {
        "learnerId": _uuid(learner_id, "learner_id"), "status": status,
        "withoutBooking": without_booking, **_page(page, size),
    })


@_erp_tool("List enquiries (leads) with status, course interest and next follow-up. follow_up_due=true shows overdue follow-ups.")
async def erp_list_enquiries(
    query: Optional[str] = None,
    status: Optional[Literal["NEW", "CONTACTED", "TRIAL_BOOKED", "TRIAL_DONE", "CONVERTED", "LOST"]] = None,
    follow_up_due: bool = False,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get(
        "/api/v1/enquiries", {"q": query, "status": status, "followUpDue": follow_up_due, **_page(page, size)}
    )


@_erp_tool("List licence cases: stage, missing documents, learner's licence expiry and driving test. Filter by days until expiry.")
async def erp_list_licence_cases(
    query: Optional[str] = None,
    stage: Optional[Literal[
        "DOCS_PENDING", "DOCS_COLLECTED", "LL_APPLIED", "LL_TEST_BOOKED", "LL_ISSUED", "DL_TEST_BOOKED",
        "PASSED", "DL_ISSUED", "RETEST_NEEDED", "LL_EXPIRED", "CLOSED",
    ]] = None,
    expiring_in_days: Optional[int] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/licence-cases", {
        "q": query, "stage": stage, "expiringInDays": expiring_in_days, **_page(page, size),
    })


@_erp_tool("List RTO licence tests by date range and status, including test car and result.")
async def erp_list_rto_tests(
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    status: Optional[Literal["BOOKED", "PASSED", "FAILED", "ABSENT", "RESCHEDULED", "CANCELLED"]] = None,
    test_type: Optional[Literal["LEARNER_LICENCE", "DRIVING"]] = None,
    licence_case_id: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/rto-tests", {
        "testType": test_type, "licenceCaseId": _uuid(licence_case_id, "licence_case_id"),
        "fromDate": _day(from_date, "from_date"), "toDate": _day(to_date, "to_date"), "status": status,
        **_page(page, size),
    })


@_erp_tool("Office to-do list for today: follow-ups due, RTO tests in 7 days, tests without a car, licences expiring, documents to verify.")
async def erp_get_today_queue() -> Any:
    return await erp_get("/api/v1/staff/today")


@_erp_tool("List courses with price, number of lessons and what is included.")
async def erp_list_courses() -> Any:
    return await erp_get("/api/v1/courses")


# ── Schedule ──────────────────────────────────────────────────────────────────

@_erp_tool("Timetable for one day (default today): every lesson, instructor leave, holds and blocked vehicles. Date is YYYY-MM-DD.")
async def erp_get_timetable(day: Optional[str] = None) -> Any:
    return await erp_get("/api/v1/timetable", {"date": _day(day, "day")})


@_erp_tool("List lessons in a date range (YYYY-MM-DD), filtered by status, learner, instructor or vehicle UUID.")
async def erp_list_lessons(
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    status: Optional[Literal[
        "BOOKED", "NEEDS_REASSIGNMENT", "IN_PROGRESS", "COMPLETED", "CANCELLED", "LATE_CANCELLED", "NO_SHOW",
    ]] = None,
    learner_id: Optional[str] = None,
    instructor_id: Optional[str] = None,
    vehicle_id: Optional[str] = None,
    kind: Optional[Literal["PACKAGE", "EXTRA", "TRIAL", "TEST_DAY"]] = None,
    confirmation: Optional[Literal["PENDING", "CONFIRMED", "NOT_REACHED"]] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/lessons", {
        "kind": kind, "confirmation": confirmation,
        "fromDate": _day(from_date, "from_date"), "toDate": _day(to_date, "to_date"), "status": status,
        "learnerId": _uuid(learner_id, "learner_id"), "instructorId": _uuid(instructor_id, "instructor_id"),
        "vehicleId": _uuid(vehicle_id, "vehicle_id"), **_page(page, size),
    })


@_erp_tool("Find free lesson slots between two dates (YYYY-MM-DD, at most 7 days). Give learner_id, or vehicle_type when there is no learner.")
async def erp_find_free_slots(
    from_date: str,
    to_date: str,
    vehicle_type: Optional[Literal["CAR", "SCOOTER"]] = None,
    learner_id: Optional[str] = None,
    instructor_id: Optional[str] = None,
    woman_instructor_only: Optional[bool] = None,
) -> Any:
    if not learner_id and not vehicle_type:
        raise ErpApiError(400, "Give a learner_id or a vehicle_type.")
    return await erp_get("/api/v1/slots", {
        "from": _day(from_date, "from_date"), "to": _day(to_date, "to_date"), "vehicleType": vehicle_type,
        "learnerId": _uuid(learner_id, "learner_id"), "instructorId": _uuid(instructor_id, "instructor_id"),
        "womanOnly": woman_instructor_only,
    })


@_erp_tool("List instructors with what they can teach and whether they are active.")
async def erp_list_instructors(query: Optional[str] = None, active: Optional[bool] = None) -> Any:
    return await erp_get("/api/v1/instructors", {"q": query, "active": active, **_page(0, MAX_PAGE_SIZE)})


# ── Fleet ─────────────────────────────────────────────────────────────────────

@_erp_tool("Fleet totals: available, in service, broken down, expired papers, services due, unpaid fines and urgent reminders.")
async def erp_get_fleet_overview() -> Any:
    return await erp_get("/api/v1/vehicles/dashboard")


@_erp_tool("List vehicles with status, odometer, next paper expiry and next service.")
async def erp_list_vehicles(
    query: Optional[str] = None,
    status: Optional[Literal["AVAILABLE", "IN_SERVICE", "BREAKDOWN", "RETIRED"]] = None,
    vehicle_type: Optional[Literal["CAR", "SCOOTER"]] = None,
) -> Any:
    return await erp_get("/api/v1/vehicles", {
        "search": query, "status": status, "vehicleType": vehicle_type, **_page(0, MAX_PAGE_SIZE),
    })


@_erp_tool("List vehicle papers and services that are due or overdue.")
async def erp_list_fleet_reminders() -> Any:
    return await erp_get("/api/v1/fleet/reminders")


@_erp_tool("List vehicle breakdowns with status, repair cost and lessons affected.")
async def erp_list_breakdowns(
    status: Optional[Literal["REPORTED", "ACKNOWLEDGED", "IN_REPAIR", "RESOLVED"]] = None,
    vehicle_id: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/breakdowns", {
        "status": status, "vehicleId": _uuid(vehicle_id, "vehicle_id"), **_page(page, size),
    })


@_erp_tool("List traffic fines with amount, vehicle, driver and payment status.")
async def erp_list_fines(
    payment_status: Optional[Literal["UNPAID", "PAID", "CONTESTED"]] = None,
    trace_status: Optional[Literal["MATCHED", "NOT_FOUND", "CONFIRMED"]] = None,
    vehicle_id: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/fines", {
        "paymentStatus": payment_status, "traceStatus": trace_status,
        "vehicleId": _uuid(vehicle_id, "vehicle_id"), **_page(page, size),
    })


# ── Finance ───────────────────────────────────────────────────────────────────

@_erp_tool("List learners who owe money, most overdue first: billed, paid, due, overdue. totalItems is how many owe.")
async def erp_list_dues(query: Optional[str] = None, page: int = 0, size: int = 20) -> Any:
    return await erp_get("/api/v1/dues", {"q": query, **_page(page, size)})


@_erp_tool("List invoices by status, learner or issue date range (YYYY-MM-DD).")
async def erp_list_invoices(
    query: Optional[str] = None,
    status: Optional[Literal["DRAFT", "ISSUED", "PART_PAID", "PAID", "CANCELLED"]] = None,
    learner_id: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/invoices", {
        "q": query, "status": status, "learnerId": _uuid(learner_id, "learner_id"),
        "from": _day(from_date, "from_date"), "to": _day(to_date, "to_date"), **_page(page, size),
    })


@_erp_tool("List payments and refunds received, newest first, by learner or date range (YYYY-MM-DD).")
async def erp_list_payments(
    learner_id: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    entry_type: Optional[Literal["RECEIPT", "REFUND"]] = None,
    mode: Optional[Literal["CASH", "CARD", "UPI"]] = None,
    invoice_id: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/payments", {
        "entryType": entry_type, "mode": mode, "invoiceId": _uuid(invoice_id, "invoice_id"),
        "learnerId": _uuid(learner_id, "learner_id"),
        "from": _day(from_date, "from_date"), "to": _day(to_date, "to_date"), **_page(page, size),
    })


@_erp_tool(
    "OWNER only. Business totals for today, this week, this month and a chosen range: billed, received, expenses, "
    "GST, dues, conversion rate, income by course, cost by vehicle. Use these totals instead of adding up lists.",
    "owner",
)
async def erp_get_business_dashboard(from_date: Optional[str] = None, to_date: Optional[str] = None) -> Any:
    return await erp_get(
        "/api/v1/dashboard", {"from": _day(from_date, "from_date"), "to": _day(to_date, "to_date")}
    )


@_erp_tool("OWNER only. One detailed report for a date range (YYYY-MM-DD).", "owner")
async def erp_get_report(
    report: Literal[
        "SUMMARY", "INCOME_BY_COURSE", "INCOME_BY_TYPE", "GST", "EXPENSES", "VEHICLE_COST", "PAYROLL", "DUES",
    ],
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
) -> Any:
    return await erp_get(f"/api/v1/reports/{report}", {
        "from": _day(from_date, "from_date"), "to": _day(to_date, "to_date"), "format": "json",
    })


# ── Enquiries, enrolments and licence detail ────────────────────────────────────

@_erp_tool(
    "Full record of one enquiry: contact, course interest, trial lesson, notes and every follow-up. "
    "Needs enquiry UUID.",
)
async def erp_get_enquiry(enquiry_id: str) -> Any:
    return await erp_get(f"/api/v1/enquiries/{clean_uuid(enquiry_id, 'enquiry_id')}")


@_erp_tool(
    "List course enrolments with agreed price, discount, signature and status. Use for unsigned forms "
    "and sign-ups.",
)
async def erp_list_enrolments(
    query: Optional[str] = None,
    status: Optional[Literal["DRAFT", "AWAITING_SIGNATURE", "ACTIVE", "COMPLETED", "CANCELLED"]] = None,
    learner_id: Optional[str] = None,
    course_code: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/enrolments", {
        "q": query, "status": status, "learnerId": _uuid(learner_id, "learner_id"), "courseCode": course_code,
        **_page(page, size),
    })


@_erp_tool(
    "One enrolment: course, lessons, licence help, price, discount, signature and cancellation. Needs "
    "enrolment UUID.",
)
async def erp_get_enrolment(enrolment_id: str) -> Any:
    return await erp_get(f"/api/v1/enrolments/{clean_uuid(enrolment_id, 'enrolment_id')}")


@_erp_tool("Documents of one learner with verification status and reject reason. Needs learner UUID.")
async def erp_list_learner_documents(learner_id: str) -> Any:
    return await erp_get(f"/api/v1/learners/{clean_uuid(learner_id, 'learner_id')}/documents")


@_erp_tool(
    "Latest 20 scheduling requests recorded for one learner, with channel and who noted them. Needs "
    "learner UUID.",
)
async def erp_list_scheduling_requests(learner_id: str) -> Any:
    return await erp_get(f"/api/v1/learners/{clean_uuid(learner_id, 'learner_id')}/scheduling-requests")


@_erp_tool(
    "One licence case: stage, missing documents, learner's licence dates, test car and attempts. Needs "
    "licence case UUID.",
)
async def erp_get_licence_case(licence_case_id: str) -> Any:
    return await erp_get(f"/api/v1/licence-cases/{clean_uuid(licence_case_id, 'licence_case_id')}")


@_erp_tool("Government (RTO) fees paid for one licence case. These are not school income. Needs licence case UUID.")
async def erp_list_government_fees(licence_case_id: str) -> Any:
    return await erp_get(f"/api/v1/licence-cases/{clean_uuid(licence_case_id, 'licence_case_id')}/government-fees")


# ── Lessons, packages and instructors ───────────────────────────────────────────

@_erp_tool(
    "One lesson in full: people, vehicle, times, confirmation, calls, start and close details. Needs "
    "lesson UUID.",
)
async def erp_get_lesson(lesson_id: str) -> Any:
    return await erp_get(f"/api/v1/lessons/{clean_uuid(lesson_id, 'lesson_id')}")


@_erp_tool("Lessons that need staff action now, such as a new instructor or vehicle, with the reason.")
async def erp_list_lessons_needing_attention() -> Any:
    return await erp_get("/api/v1/lessons/needs-attention")


@_erp_tool("Lessons the learner has not confirmed yet, for one day (YYYY-MM-DD, default tomorrow).")
async def erp_list_unconfirmed_lessons(day: Optional[str] = None) -> Any:
    return await erp_get("/api/v1/lessons/unconfirmed", {"date": _day(day, "day")})


@_erp_tool(
    "One lesson package: lessons total/used/booked/left, late cancels, no-shows and preferences. Needs "
    "package UUID.",
)
async def erp_get_package(package_id: str) -> Any:
    return await erp_get(f"/api/v1/packages/{clean_uuid(package_id, 'package_id')}")


@_erp_tool("Vehicles that can or cannot be booked on a day (YYYY-MM-DD), with the block reason.")
async def erp_list_bookable_vehicles(
    vehicle_type: Optional[Literal["CAR", "SCOOTER"]] = None,
    day: Optional[str] = None,
) -> Any:
    return await erp_get("/api/v1/bookable-vehicles", {"type": vehicle_type, "date": _day(day, "day")})


@_erp_tool("One instructor: contact, what they teach, daily limit and weekly shifts. Needs instructor UUID.")
async def erp_get_instructor(instructor_id: str) -> Any:
    return await erp_get(f"/api/v1/instructors/{clean_uuid(instructor_id, 'instructor_id')}")


@_erp_tool("Leave of one instructor and how many lessons it affects. Needs instructor UUID.")
async def erp_list_instructor_leave(instructor_id: str) -> Any:
    return await erp_get(f"/api/v1/instructors/{clean_uuid(instructor_id, 'instructor_id')}/leave")


@_erp_tool("OWNER only. Hourly pay rate history of one instructor. Needs instructor UUID.", "owner")
async def erp_list_instructor_rates(instructor_id: str) -> Any:
    return await erp_get(f"/api/v1/instructors/{clean_uuid(instructor_id, 'instructor_id')}/rates")


# ── Training ────────────────────────────────────────────────────────────────────

@_erp_tool(
    "List theory, road-sign and simulator classes with teacher, places left and status, by date range "
    "(YYYY-MM-DD).",
)
async def erp_list_classes(
    session_type: Optional[Literal["THEORY", "ROAD_SIGNS", "SIMULATOR"]] = None,
    status: Optional[Literal["SCHEDULED", "DONE", "CANCELLED"]] = None,
    vehicle_type: Optional[Literal["CAR", "SCOOTER"]] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/classes", {
        "sessionType": session_type, "status": status, "vehicleType": vehicle_type,
        "from": _instant(from_date, "from_date"), "to": _instant(to_date, "to_date", end=True),
        **_page(page, size),
    })


@_erp_tool("One theory, road-sign or simulator class: time, room, teacher, capacity and places left. Needs class UUID.")
async def erp_get_class(class_id: str) -> Any:
    return await erp_get(f"/api/v1/classes/{clean_uuid(class_id, 'class_id')}")


@_erp_tool("Learners booked in one class and their attendance. Needs class UUID.")
async def erp_list_class_bookings(class_id: str, page: int = 0, size: int = 20) -> Any:
    return await erp_get(f"/api/v1/classes/{clean_uuid(class_id, 'class_id')}/bookings", {**_page(page, size)})


@_erp_tool("Instructor note of one lesson: what was practised, skill ratings and next focus. Needs lesson UUID.")
async def erp_get_lesson_note(lesson_id: str) -> Any:
    return await erp_get(f"/api/v1/lessons/{clean_uuid(lesson_id, 'lesson_id')}/note")


@_erp_tool(
    "Learner feedback on lessons with rating, comment and whether it was handled. max_rating=2 finds "
    "unhappy learners.",
)
async def erp_list_lesson_feedback(
    max_rating: Optional[int] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/lesson-feedback", {
        "maxRating": max_rating, "from": _day(from_date, "from_date"), "to": _day(to_date, "to_date"),
        **_page(page, size),
    })


@_erp_tool(
    "Mock test readiness per learner: last score, passes in a row and tests taken. ready=false finds "
    "learners not ready.",
)
async def erp_list_mock_readiness(
    vehicle_type: Optional[Literal["CAR", "SCOOTER"]] = None,
    ready: Optional[bool] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/mock-readiness", {
        "vehicleType": vehicle_type, "ready": ready, **_page(page, size),
    })


@_erp_tool("Skills taught and rated in lessons, by vehicle type.")
async def erp_list_skills(
    vehicle_type: Optional[Literal["CAR", "SCOOTER"]] = None,
    active: Optional[bool] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/skills", {"vehicleType": vehicle_type, "active": active, **_page(page, size)})


@_erp_tool("Search the mock test question bank by topic, vehicle type or text.")
async def erp_list_questions(
    query: Optional[str] = None,
    topic: Optional[Literal["ROAD_SIGN", "TRAFFIC_RULE", "SAFETY", "LICENCE_RULE"]] = None,
    vehicle_type: Optional[Literal["ANY", "CAR", "SCOOTER"]] = None,
    active: Optional[bool] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/questions", {
        "q": query, "topic": topic, "vehicleType": vehicle_type, "active": active, **_page(page, size),
    })


# ── Operator calls ──────────────────────────────────────────────────────────────

@_erp_tool(
    "Operator call list, most urgent first: who to call, why, lesson, attempts and last outcome. "
    "view=DUE is what to call now, ALL is everything.",
)
async def erp_list_call_tasks(
    view: Literal["DUE", "ALL"] = "DUE",
    day: Optional[str] = None,
    status: Optional[Literal[
        "PENDING", "NO_ANSWER", "CALLBACK", "CALLED", "CONFIRMED", "RESCHEDULED", "CANCELLED", "CLOSED",
    ]] = None,
    task_type: Optional[Literal[
        "BOOKING_CONFIRM", "NEXT_DAY_CONFIRM", "CHANGE_NOTICE", "NEW_TIME_NEEDED", "MANUAL",
    ]] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/call-tasks", {
        "view": view, "date": _day(day, "day"), "status": status, "type": task_type, **_page(page, size),
    })


@_erp_tool("Counts of operator calls by status and how many are overdue, for one day (YYYY-MM-DD) or all days.")
async def erp_get_call_summary(day: Optional[str] = None) -> Any:
    return await erp_get("/api/v1/call-tasks/summary", {"date": _day(day, "day")})


@_erp_tool(
    "One call task: reason, lesson, licence warning, earlier calls and other free times to offer. Needs "
    "call task UUID.",
)
async def erp_get_call_task(call_task_id: str) -> Any:
    return await erp_get(f"/api/v1/call-tasks/{clean_uuid(call_task_id, 'call_task_id')}")


@_erp_tool("History of calls made, with outcome and note, by date range (YYYY-MM-DD), caller email or lesson UUID.")
async def erp_list_call_logs(
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    called_by: Optional[str] = None,
    lesson_id: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/call-logs", {
        "from": _instant(from_date, "from_date"), "to": _instant(to_date, "to_date", end=True),
        "calledBy": called_by, "lessonId": _uuid(lesson_id, "lesson_id"), **_page(page, size),
    })


# ── Vehicle detail ──────────────────────────────────────────────────────────────

@_erp_tool(
    "One vehicle: status, odometer, insurance/PUC/fitness expiry, next service and why it is blocked. "
    "Needs vehicle UUID.",
)
async def erp_get_vehicle(vehicle_id: str) -> Any:
    return await erp_get(f"/api/v1/vehicles/{clean_uuid(vehicle_id, 'vehicle_id')}")


@_erp_tool("Papers of one vehicle (insurance, PUC, fitness, permit) with issue, expiry and cost. Needs vehicle UUID.")
async def erp_list_vehicle_papers(
    vehicle_id: str,
    doc_type: Optional[Literal["RC", "INSURANCE", "PUC", "FITNESS", "PERMIT", "ROAD_TAX", "OTHER"]] = None,
    current_only: bool = False,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get(f"/api/v1/vehicles/{clean_uuid(vehicle_id, 'vehicle_id')}/documents", {
        "docType": doc_type, "currentOnly": current_only, **_page(page, size),
    })


@_erp_tool("Services and repairs of one vehicle with garage, work done and cost. Needs vehicle UUID.")
async def erp_list_vehicle_services(
    vehicle_id: str,
    status: Optional[Literal["PLANNED", "IN_GARAGE", "DONE", "CANCELLED"]] = None,
    service_type: Optional[Literal["SCHEDULED", "REPAIR"]] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get(f"/api/v1/vehicles/{clean_uuid(vehicle_id, 'vehicle_id')}/services", {
        "status": status, "serviceType": service_type, **_page(page, size),
    })


@_erp_tool(
    "Fuel fills of one vehicle with quantity, amount and km since the last fill, by date range "
    "(YYYY-MM-DD). Needs vehicle UUID.",
)
async def erp_list_vehicle_fuel(
    vehicle_id: str,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get(f"/api/v1/vehicles/{clean_uuid(vehicle_id, 'vehicle_id')}/fuel", {
        "from": _instant(from_date, "from_date"), "to": _instant(to_date, "to_date", end=True),
        **_page(page, size),
    })


@_erp_tool("Trips of one vehicle: who drove, for which lesson and km, by date range (YYYY-MM-DD). Needs vehicle UUID.")
async def erp_list_vehicle_usage(
    vehicle_id: str,
    purpose: Optional[Literal["LESSON", "TEST_DAY", "GARAGE", "OTHER"]] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get(f"/api/v1/vehicles/{clean_uuid(vehicle_id, 'vehicle_id')}/usage", {
        "purpose": purpose, "from": _instant(from_date, "from_date"),
        "to": _instant(to_date, "to_date", end=True), **_page(page, size),
    })


@_erp_tool("One traffic fine: offence, amount, due date, who was driving and nearby trips. Needs fine UUID.")
async def erp_get_fine(fine_id: str) -> Any:
    return await erp_get(f"/api/v1/fines/{clean_uuid(fine_id, 'fine_id')}")


@_erp_tool(
    "OWNER only. Cost of every vehicle for one month (YYYY-MM, default this month): fuel, service, papers, fines, km run and "
    "downtime.",
    "owner",
)
async def erp_get_fleet_costs(month: Optional[str] = None) -> Any:
    return await erp_get("/api/v1/fleet/costs", {"month": _month(month)})


# ── Billing detail, expenses and payroll ────────────────────────────────────────

@_erp_tool("One invoice: fee lines, GST, government fees, paid, due and instalment dates. Needs invoice UUID.")
async def erp_get_invoice(invoice_id: str) -> Any:
    return await erp_get(f"/api/v1/invoices/{clean_uuid(invoice_id, 'invoice_id')}")


@_erp_tool("Receipt of one payment or refund, with what is still due on the invoice. Needs payment UUID.")
async def erp_get_receipt(payment_id: str) -> Any:
    return await erp_get(f"/api/v1/payments/{clean_uuid(payment_id, 'payment_id')}/receipt", {"format": "json"})


@_erp_tool("Credit notes issued to one learner. Needs learner UUID.")
async def erp_list_credit_notes(learner_id: str) -> Any:
    return await erp_get(f"/api/v1/accounts/{clean_uuid(learner_id, 'learner_id')}/credit-notes")


@_erp_tool(
    "List school expenses by category, vehicle or date range (YYYY-MM-DD). Salary rows are shown to the "
    "owner only.",
)
async def erp_list_expenses(
    category: Optional[Literal["FUEL", "SERVICE", "VEHICLE_PAPER", "FINE", "SALARY", "RENT", "OTHER"]] = None,
    vehicle_id: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/expenses", {
        "category": category, "vehicleId": _uuid(vehicle_id, "vehicle_id"), "from": _day(from_date, "from_date"),
        "to": _day(to_date, "to_date"), **_page(page, size),
    })


@_erp_tool(
    "OWNER only. Instructor payroll for one month (YYYY-MM, default this month): lessons, minutes, gross, adjustments, net "
    "and paid status.",
    "owner",
)
async def erp_list_payroll(month: Optional[str] = None) -> Any:
    return await erp_get("/api/v1/payroll", {"month": _month(month)})


@_erp_tool("OWNER only. Report links shared outside the school: period, expiry, views and whether revoked.", "owner")
async def erp_list_report_shares(page: int = 0, size: int = 20) -> Any:
    return await erp_get("/api/v1/report-shares", {**_page(page, size)})


# ── Notifications and settings ──────────────────────────────────────────────────

@_erp_tool("The signed-in user's own notifications, newest first. unread_only=true shows what is new.")
async def erp_list_notifications(unread_only: bool = False, page: int = 0, size: int = 20) -> Any:
    return await erp_get("/api/v1/notifications", {"unreadOnly": unread_only, **_page(page, size)})


@_erp_tool(
    "OWNER only. School rules and settings: opening hours, cancellation window, GST rate, booking limits "
    "and test rules.",
    "owner",
)
async def erp_list_settings() -> Any:
    return await erp_get("/api/v1/settings")


ERP_TOOLS: Dict[str, Any] = {
    fn.tool_name: fn
    for fn in (
        erp_search_people, erp_list_learners, erp_get_learner, erp_get_learner_progress, erp_list_packages,
        erp_list_enquiries, erp_list_licence_cases, erp_list_rto_tests, erp_get_today_queue, erp_list_courses,
        erp_get_timetable, erp_list_lessons, erp_find_free_slots, erp_list_instructors,
        erp_get_fleet_overview, erp_list_vehicles, erp_list_fleet_reminders, erp_list_breakdowns, erp_list_fines,
        erp_list_dues, erp_list_invoices, erp_list_payments, erp_get_business_dashboard, erp_get_report,
        erp_get_enquiry, erp_list_enrolments, erp_get_enrolment, erp_list_learner_documents,
        erp_list_scheduling_requests, erp_get_licence_case, erp_list_government_fees, erp_get_lesson,
        erp_list_lessons_needing_attention, erp_list_unconfirmed_lessons, erp_get_package, erp_list_bookable_vehicles,
        erp_get_instructor, erp_list_instructor_leave, erp_list_instructor_rates, erp_list_classes, erp_get_class,
        erp_list_class_bookings, erp_get_lesson_note, erp_list_lesson_feedback, erp_list_mock_readiness,
        erp_list_skills, erp_list_questions, erp_list_call_tasks, erp_get_call_summary, erp_get_call_task,
        erp_list_call_logs, erp_get_vehicle, erp_list_vehicle_papers, erp_list_vehicle_services,
        erp_list_vehicle_fuel, erp_list_vehicle_usage, erp_get_fine, erp_get_fleet_costs, erp_get_invoice,
        erp_get_receipt, erp_list_credit_notes, erp_list_expenses, erp_list_payroll, erp_list_report_shares,
        erp_list_notifications, erp_list_settings,
    )
}
