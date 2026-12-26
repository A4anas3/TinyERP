"""Read-only TinyERP @tools for the FirstGear driving school.

Each tool is a thin wrapper over one `driving-school` GET endpoint, called with the signed-in
user's JWT. `@requires` fails closed before the call and the ERP checks the role again.
There are deliberately no write tools.
"""

from __future__ import annotations

import functools
import json
from datetime import date
from typing import Any, Callable, Dict, Literal, Optional

from strands import tool

from tinyerp.core.auth_context import requires
from tinyerp.erp.client import ErpApiError, clean_uuid, erp_get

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
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/rto-tests", {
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
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/lessons", {
        "fromDate": _day(from_date, "from_date"), "toDate": _day(to_date, "to_date"), "status": status,
        "learnerId": _uuid(learner_id, "learner_id"), "instructorId": _uuid(instructor_id, "instructor_id"),
        "vehicleId": _uuid(vehicle_id, "vehicle_id"), **_page(page, size),
    })


@_erp_tool("Find free lesson slots between two dates (YYYY-MM-DD). Give learner_id, or vehicle_type when there is no learner.")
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
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/breakdowns", {"status": status, **_page(page, size)})


@_erp_tool("List traffic fines with amount, vehicle, driver and payment status.")
async def erp_list_fines(
    payment_status: Optional[Literal["UNPAID", "PAID", "CONTESTED"]] = None,
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/fines", {"paymentStatus": payment_status, **_page(page, size)})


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
    page: int = 0,
    size: int = 20,
) -> Any:
    return await erp_get("/api/v1/payments", {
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


ERP_TOOLS: Dict[str, Any] = {
    fn.tool_name: fn
    for fn in (
        erp_search_people, erp_list_learners, erp_get_learner, erp_get_learner_progress, erp_list_packages,
        erp_list_enquiries, erp_list_licence_cases, erp_list_rto_tests, erp_get_today_queue, erp_list_courses,
        erp_get_timetable, erp_list_lessons, erp_find_free_slots, erp_list_instructors,
        erp_get_fleet_overview, erp_list_vehicles, erp_list_fleet_reminders, erp_list_breakdowns, erp_list_fines,
        erp_list_dues, erp_list_invoices, erp_list_payments, erp_get_business_dashboard, erp_get_report,
    )
}
