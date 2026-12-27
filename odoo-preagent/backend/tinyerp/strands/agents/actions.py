"""Buttons shown under an answer (A2UI), built from the ERP rows this run actually read.

The language model never writes these. They only describe what the user may click: the frontend
calls the ERP with the user's own token, and asks for confirmation before any change.
"""

from __future__ import annotations

import json
import re
from typing import Any, Callable, Dict, List, Optional
from urllib.parse import urlencode
from uuid import UUID

MAX_ROWS = 8
MAX_SEEN_ROWS = 200
OPEN_ENQUIRY = {"NEW", "CONTACTED", "TRIAL_BOOKED", "TRIAL_DONE"}


def _uuid(value: Any) -> Optional[str]:
    try:
        return str(UUID(str(value)))
    except ValueError:
        return None


def _nav(label: str, path: str) -> Dict[str, Any]:
    return {"type": "navigate", "label": label, "path": path}


def _contact(phone: Any, enquiry_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """With an enquiry ID the WhatsApp button sends through the bridge. Without one it is a wa.me link."""
    if not phone:
        return []
    whatsapp = {"type": "whatsapp", "label": "WhatsApp", "phone": str(phone)}
    if enquiry_id:
        whatsapp["record_id"] = enquiry_id
    return [{"type": "call", "label": "Call now", "phone": str(phone)}, whatsapp]


def _learner(row: Dict[str, Any], key: str = "learnerId", tab: str = "") -> List[Dict[str, Any]]:
    learner_id = _uuid(row.get(key))
    return [_nav("View learner", f"/staff/learners/{learner_id}{tab}")] if learner_id else []


def _row(kind: str, row: Dict[str, Any], title: Any, subtitle: Any, actions: List[Dict[str, Any]], key: str = "id"):
    row_id = _uuid(row.get(key))
    if not row_id or not title or not actions:
        return None
    return {"id": f"{kind}:{row_id}", "kind": kind, "title": str(title), "subtitle": str(subtitle or ""),
            "actions": actions}


def _enquiry(row):
    enquiry_id = _uuid(row.get("id"))
    if not enquiry_id:
        return None
    actions = _contact(row.get("phone"), enquiry_id)
    if row.get("status") in OPEN_ENQUIRY:
        actions += [
            {"type": "enquiry_contacted", "label": "Mark contacted", "record_id": enquiry_id},
            {"type": "enquiry_callback", "label": "Schedule callback", "record_id": enquiry_id},
        ]
    actions.append(_nav("Open enquiry", f"/staff/enquiries/{enquiry_id}"))
    return _row("enquiry", row, row.get("fullName"), row.get("enquiryNo"), actions)


def _rto_test(row):
    case_id = _uuid(row.get("licenceCaseId"))
    actions = []
    if case_id and row.get("status") == "BOOKED":
        actions.append(_nav("Confirm car", f"/staff/licence/{case_id}"))
    actions += _learner(row) + _contact(row.get("learnerPhone"))
    details = [row.get("slotAt"), row.get("vehicleCode") or "No car"]
    return _row("rto_test", row, row.get("learnerName"), " · ".join(str(d) for d in details if d), actions)


def _licence_case(row):
    case_id = _uuid(row.get("id"))
    actions = [_nav("Open licence case", f"/staff/licence/{case_id}")] + _learner(row) + _contact(row.get("learnerPhone"))
    return _row("licence", row, row.get("learnerName"), row.get("courseName"), actions)


def _due(row):
    actions = _contact(row.get("learnerPhone")) + _learner(row, tab="?tab=billing")
    return _row("due", row, row.get("learnerName"), row.get("courseName"), actions, key="learnerId")


def _lesson(row):
    actions = _contact(row.get("learnerPhone"))
    lesson_id = _uuid(row.get("id"))
    if lesson_id and row.get("status") == "BOOKED":
        actions.append({"type": "lesson_callback", "label": "Schedule callback", "record_id": lesson_id})
    return _row("lesson", row, row.get("learnerName"), row.get("fromAt"), actions + _learner(row))


def _learner_row(row):
    return _row("learner", row, row.get("fullName"), row.get("learnerNo"),
                _learner(row, "id") + _contact(row.get("phone")))


def _person(row):
    row_id, is_enquiry = _uuid(row.get("id")), "ENQUIRY" in str(row.get("type")).upper()
    link = _nav("Open enquiry", f"/staff/enquiries/{row_id}") if is_enquiry else _nav(
        "View learner", f"/staff/learners/{row_id}")
    return _row("enquiry" if is_enquiry else "learner", row, row.get("name"), row.get("status"),
                [link] + _contact(row.get("phone")))


def _learner_ref(kind: str, tab: str = "", subtitle: str = "") -> Callable:
    """Rows that belong to a learner: open the matching learner tab, call or WhatsApp."""

    def build(row):
        actions = _learner(row, tab=f"?tab={tab}" if tab else "") + _contact(row.get("learnerPhone"))
        return _row(kind, row, row.get("learnerName"), row.get(subtitle), actions, key="learnerId")

    return build


def _invoice(row, key="id"):
    invoice_id = _uuid(row.get(key))
    if not invoice_id:
        return None
    actions = [_nav("Open invoice", f"/staff/billing?tab=invoices&invoiceId={invoice_id}")]
    actions += _learner(row, tab="?tab=billing") + _contact(row.get("learnerPhone"))
    return _row("invoice", row, row.get("learnerName"), row.get("invoiceNo"), actions, key=key)


def _payment(row):
    return _invoice(row, key="invoiceId")


def _vehicle(key: str = "vehicleId", tab: str = "") -> Callable:
    def build(row):
        vehicle_id = _uuid(row.get(key))
        if not vehicle_id:
            return None
        actions = [_nav("Open vehicle", f"/staff/vehicles/{vehicle_id}{tab}")]
        return _row("vehicle", row, row.get("vehicleCode") or row.get("code"), row.get("registrationNo"), actions, key=key)

    return build


def _call_task(row):
    actions = [] if row.get("wrongNumber") else _contact(row.get("contactPhone"))
    details = [row.get("reasonText"), row.get("nextCallAt") or row.get("dueAt")]
    actions += [_nav("Open call list", "/staff/calls")] + _learner(row)
    return _row("call_task", row, row.get("contactName"), " · ".join(str(d) for d in details if d), actions)


def _call_log(row):
    actions = _contact(row.get("phoneCalled")) + [_nav("Open call logs", "/staff/calls?tab=logs")]
    return _row("call_log", row, row.get("contactName"), row.get("calledAt"), actions, key="callTaskId")


def _instructor(row):
    link = _nav("Open instructor", "/staff/instructors?" + urlencode({"q": row.get("fullName") or ""}))
    return _row("instructor", row, row.get("fullName"), row.get("code"), [link] + _contact(row.get("phone")))


def _own_lesson(name_key: str, phone_key: str) -> Callable:
    """A lesson on the caller's own timetable: contact the other person on it."""
    return lambda row: _row("lesson", row, row.get(name_key), row.get("fromAt"), _contact(row.get(phone_key)))


def _learner_history(row):
    learner = row.get("learner")
    return _learner_row(learner) if isinstance(learner, dict) else None


_document = _learner_ref("document", "documents", "docType")

# tool -> (row builder, page label, page path, {page filter: tool argument})
# "{name}" in a path is a tool argument that must be a UUID; the link is left out when it is not.
_TOOLS: Dict[str, tuple[Optional[Callable], str, str, Dict[str, str]]] = {
    "erp_search_people": (_person, "", "", {}),
    "erp_list_enquiries": (_enquiry, "Open Enquiries page", "/staff/enquiries",
                           {"q": "query", "status": "status", "followUpDue": "follow_up_due"}),
    "erp_get_today_queue": (None, "Open Today page", "/staff/today", {}),
    "erp_list_rto_tests": (_rto_test, "Open RTO tests", "/staff/licence?tab=tests",
                           {"testQ": "query", "testStatus": "status"}),
    "erp_list_licence_cases": (_licence_case, "Open Licence page", "/staff/licence",
                               {"q": "query", "stage": "stage", "expiringInDays": "expiring_in_days"}),
    "erp_list_dues": (_due, "Open Dues page", "/staff/billing?tab=dues", {"q": "query"}),
    "erp_list_invoices": (_invoice, "Open Invoices page", "/staff/billing?tab=invoices", {"q": "query", "status": "status"}),
    "erp_list_payments": (_payment, "Open Payments page", "/staff/billing?tab=payments", {"mode": "mode"}),
    "erp_list_lessons": (_lesson, "Open Scheduling page", "/staff/scheduling?tab=lessons",
                         {"fromDate": "from_date", "toDate": "to_date", "status": "status",
                          "confirmation": "confirmation"}),
    "erp_get_timetable": (None, "Open Timetable", "/staff/scheduling", {"date": "day"}),
    "erp_find_free_slots": (None, "Open Scheduling page", "/staff/scheduling", {"date": "from_date"}),
    "erp_list_learners": (_learner_row, "Open Learners page", "/staff/learners",
                          {"q": "query", "status": "status", "licenceStage": "licence_stage"}),
    "erp_list_packages": (_learner_ref("package", "packages", "courseName"), "Open Scheduling page", "/staff/scheduling", {}),
    "erp_list_instructors": (_instructor, "Open Instructors page", "/staff/instructors", {"q": "query"}),
    "erp_get_fleet_overview": (None, "Open Vehicles page", "/staff/vehicles", {}),
    "erp_list_vehicles": (_vehicle("id"), "Open Vehicles page", "/staff/vehicles",
                          {"q": "query", "status": "status", "vehicleType": "vehicle_type"}),
    "erp_list_fleet_reminders": (_vehicle(), "Open Reminders", "/staff/vehicles?tab=reminders", {}),
    "erp_list_breakdowns": (_vehicle(), "Open Breakdowns", "/staff/vehicles?tab=breakdowns", {"bdStatus": "status"}),
    "erp_list_fines": (_vehicle(), "Open Fines", "/staff/vehicles?tab=fines",
                       {"paymentStatus": "payment_status", "traceStatus": "trace_status"}),
    "erp_get_business_dashboard": (None, "Open Dashboard", "/owner/dashboard", {}),
    "erp_get_report": (None, "Open Reports", "/owner/reports", {"type": "report"}),
    "erp_get_learner": (_learner_history, "Open learner", "/staff/learners/{learner_id}", {}),
    "erp_get_learner_progress": (None, "Open progress", "/staff/learners/{learner_id}?tab=progress", {}),
    "erp_list_courses": (None, "Open Courses page", "/staff/courses", {}),
    # Enquiries, enrolments and licences
    "erp_get_enquiry": (_enquiry, "Open enquiry", "/staff/enquiries/{enquiry_id}", {}),
    "erp_list_enrolments": (_learner_ref("enrolment", "enrolments", "courseName"), "", "", {}),
    "erp_get_enrolment": (_learner_ref("enrolment", "enrolments", "courseName"), "", "", {}),
    "erp_list_learner_documents": (_document, "Open documents", "/staff/learners/{learner_id}?tab=documents", {}),
    "erp_list_scheduling_requests": (None, "Open learner lessons", "/staff/learners/{learner_id}?tab=lessons", {}),
    "erp_get_licence_case": (_licence_case, "Open licence case", "/staff/licence/{licence_case_id}", {}),
    "erp_list_government_fees": (None, "Open licence case", "/staff/licence/{licence_case_id}", {}),
    # Schedule
    "erp_get_lesson": (_lesson, "", "", {}),
    "erp_list_lessons_needing_attention": (_lesson, "Open lessons to fix", "/staff/scheduling?tab=attention", {}),
    "erp_list_unconfirmed_lessons": (_lesson, "Open unconfirmed lessons", "/staff/calls?tab=unconfirmed", {}),
    "erp_get_package": (_learner_ref("package", "packages", "courseName"), "Book a lesson",
                        "/staff/scheduling?tab=slots", {"packageId": "package_id"}),
    "erp_list_bookable_vehicles": (_vehicle(), "Open Vehicles page", "/staff/vehicles", {}),
    "erp_get_instructor": (_instructor, "", "", {}),
    "erp_list_instructor_leave": (None, "Open Instructors page", "/staff/instructors", {}),
    "erp_list_instructor_rates": (None, "Open pay rates", "/owner/rates", {"instructorId": "instructor_id"}),
    # Training
    "erp_list_classes": (None, "Open Classes", "/staff/scheduling?tab=classes", {}),
    "erp_get_class": (None, "Open Classes", "/staff/scheduling?tab=classes", {}),
    "erp_list_class_bookings": (_learner_ref("class_booking", subtitle="status"), "Open Classes",
                                "/staff/scheduling?tab=classes", {}),
    "erp_get_lesson_note": (_learner_ref("lesson_note", "progress", "lessonNo"), "", "", {}),
    "erp_list_lesson_feedback": (_learner_ref("feedback", "progress", "lessonNo"), "Open Feedback",
                                 "/staff/training?tab=feedback", {"q": "query", "maxRating": "max_rating"}),
    "erp_list_mock_readiness": (_learner_ref("readiness", "progress", "vehicleType"), "Open Mock Readiness",
                                "/staff/training?tab=readiness", {"q": "query", "ready": "ready"}),
    "erp_list_skills": (None, "Open Skills", "/staff/training?tab=skills", {"q": "query"}),
    "erp_list_questions": (None, "Open Question Bank", "/staff/training?tab=questions", {"q": "query", "topic": "topic"}),
    # Operator calls
    "erp_list_call_tasks": (_call_task, "Open Calls page", "/staff/calls",
                            {"view": "view", "date": "day", "status": "status", "type": "task_type"}),
    "erp_get_call_summary": (None, "Open Calls page", "/staff/calls", {"date": "day"}),
    "erp_get_call_task": (_call_task, "", "", {}),
    "erp_list_call_logs": (_call_log, "Open Call Logs", "/staff/calls?tab=logs", {}),
    # Fleet
    "erp_get_vehicle": (_vehicle("id"), "Open vehicle", "/staff/vehicles/{vehicle_id}", {}),
    "erp_list_vehicle_papers": (None, "Open vehicle papers", "/staff/vehicles/{vehicle_id}?tab=papers", {}),
    "erp_list_vehicle_services": (None, "Open vehicle services", "/staff/vehicles/{vehicle_id}?tab=services", {}),
    "erp_list_vehicle_fuel": (None, "Open vehicle fuel", "/staff/vehicles/{vehicle_id}?tab=fuel", {}),
    "erp_list_vehicle_usage": (None, "Open vehicle usage", "/staff/vehicles/{vehicle_id}?tab=usage", {}),
    "erp_get_fine": (_vehicle(), "Open Fines", "/staff/vehicles?tab=fines", {}),
    "erp_get_fleet_costs": (_vehicle(), "Open running costs", "/owner/fleet", {}),
    # Finance
    "erp_get_invoice": (_invoice, "Open Invoices page", "/staff/billing?tab=invoices", {"invoiceId": "invoice_id"}),
    "erp_get_receipt": (_payment, "Open Payments page", "/staff/billing?tab=payments", {}),
    "erp_list_credit_notes": (None, "Open learner billing", "/staff/learners/{learner_id}?tab=billing", {}),
    "erp_list_expenses": (None, "Open Expenses", "/staff/billing?tab=expenses", {"category": "category"}),
    "erp_list_payroll": (None, "Open Payroll", "/owner/payroll", {}),
    "erp_list_payroll_history": (None, "Open Payroll", "/owner/payroll", {}),
    "erp_list_report_shares": (None, "Open shared reports", "/owner/reports?tab=shares", {}),
    # Notifications have no page link: they open from the bell in the header.
    "erp_list_notifications": (None, "", "", {}),
    "erp_list_settings": (None, "Open Settings", "/owner/settings", {}),
    # Own records
    "erp_my_profile": (None, "Open my profile", "/learner/profile", {}),
    "erp_my_lessons": (_own_lesson("instructorName", "instructorPhone"), "Open my lessons", "/learner/lessons", {}),
    "erp_my_packages": (None, "Open my course", "/learner/course", {}),
    "erp_my_free_slots": (None, "Open my lessons", "/learner/lessons", {}),
    "erp_my_progress": (None, "Open my progress", "/learner/progress", {}),
    "erp_my_classes": (None, "Open my lessons", "/learner/lessons", {}),
    "erp_my_mock_tests": (None, "Open my progress", "/learner/progress", {}),
    "erp_my_account": (None, "Open my account", "/learner/account", {}),
    "erp_my_documents": (None, "Open my profile", "/learner/profile", {}),
    "erp_my_timetable": (_own_lesson("learnerName", "learnerPhone"), "Open my timetable", "/instructor/timetable", {}),
    "erp_my_notes_to_write": (None, "Open notes and progress", "/instructor/progress", {}),
    "erp_my_earnings": (None, "Open my earnings", "/instructor/earnings", {}),
    "erp_my_breakdown_reports": (None, "Open fuel and breakdown", "/instructor/fleet", {}),
    "erp_my_learner_progress": (None, "Open notes and progress", "/instructor/progress", {}),
    "erp_my_children": (None, "Open my children", "/parent", {}),
    "erp_child_lessons": (None, "Open lessons", "/parent/lessons", {}),
    "erp_child_progress": (None, "Open progress", "/parent/progress", {}),
    "erp_child_account": (None, "Open account", "/parent/account", {}),
}
_TODAY_LISTS = {
    "followUpsDue": _enquiry, "testsWithoutCar": _rto_test, "upcomingTestsIn7Days": _rto_test,
    "licencesExpiringIn30Days": _licence_case, "documentsToVerify": _document,
}


def tool_payload(result: Any) -> Any:
    """The `data` of a successful ERP tool result, or None."""
    if not isinstance(result, dict) or result.get("status") == "error":
        return None
    for block in result.get("content") or []:
        text = block.get("text") if isinstance(block, dict) else None
        if isinstance(text, str) and text.startswith("{"):
            try:
                payload = json.loads(text)
            except ValueError:
                continue
            if isinstance(payload, dict) and payload.get("source") == "tinyerp":
                return payload.get("data")
    return None


def _fill_path(path: str, args: Dict[str, Any]) -> Optional[str]:
    """Put UUID arguments into a page path, or None when one is missing or not a UUID."""
    ids = {name: _uuid(args.get(name)) for name in re.findall(r"\{(\w+)\}", path)}
    return path.format(**ids) if all(ids.values()) else None


def _names(answer: str, title: str) -> Optional[int]:
    """Where the answer names this row. "CAR-1" must not match inside "CAR-12"."""
    found = re.search(re.escape(title.casefold()) + r"(?!\d)", answer)
    return found.start() if found else None


def _rows(data: Any) -> List[Any]:
    rows = data.get("items") if isinstance(data, dict) else data
    return rows if isinstance(rows, list) else []


def result_detail(result: Any) -> str:
    """Short count for a finished step, for example "31 records"."""
    data = tool_payload(result)
    if data is None:
        return ""
    total = data.get("totalItems") if isinstance(data, dict) else None
    if not isinstance(total, int):
        if not (isinstance(data, list) or isinstance(data, dict) and isinstance(data.get("items"), list)):
            return ""
        total = len(_rows(data))
    return f"{total} record{'' if total == 1 else 's'}"


class RunActions:
    """Collects rows and page links while tools run, then keeps the ones the answer is about."""

    def __init__(self, role: Optional[str] = None) -> None:
        # Learners, instructors and parents can only open their own pages.
        self.area = f"/{role}" if role in ("learner", "instructor", "parent") else "/"
        self.rows: Dict[str, Dict[str, Any]] = {}
        self.links: Dict[str, Dict[str, Any]] = {}

    def add(self, tool_name: str, args: Any, result: Any) -> None:
        data = tool_payload(result)
        if data is None or tool_name not in _TOOLS:
            return
        build, label, path, filters = _TOOLS[tool_name]
        if tool_name == "erp_get_today_queue" and isinstance(data, dict):
            found = [(make, row) for key, make in _TODAY_LISTS.items() for row in _rows(data.get(key))]
        elif isinstance(data, dict) and "items" not in data:
            found = [(build, data)] if build else []  # one record
        else:
            found = [(build, row) for row in _rows(data)] if build else []
        for make, row in found:
            item = make(row) if isinstance(row, dict) else None
            if item and len(self.rows) < MAX_SEEN_ROWS:
                self.rows.setdefault(item["id"], item)
        args = args if isinstance(args, dict) else {}
        path = _fill_path(path, args)
        if label and path and path.startswith(self.area):
            query = {name: args[arg] for name, arg in filters.items() if args.get(arg) not in (None, "")}
            query = {name: str(value).lower() if isinstance(value, bool) else value for name, value in query.items()}
            if query:
                path += ("&" if "?" in path else "?") + urlencode(query)
            self.links[label] = _nav(label, path)

    def build(self, answer: str) -> Dict[str, Any]:
        text = answer.casefold()
        named = [(_names(text, row["title"]), row) for row in self.rows.values()]
        rows = [row for _, row in sorted((n for n in named if n[0] is not None), key=lambda n: n[0])]
        links = list(self.links.values())[-3:]
        if self.links or rows:
            links.append({"type": "export_pdf", "label": "Export PDF"})
        return {"rows": rows[:MAX_ROWS], "more_rows": max(0, len(rows) - MAX_ROWS), "links": links}
