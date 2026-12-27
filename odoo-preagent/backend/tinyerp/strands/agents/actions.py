"""Buttons shown under an answer (A2UI), built from the ERP rows this run actually read.

The language model never writes these. They only describe what the user may click: the frontend
calls the ERP with the user's own token, and asks for confirmation before any change.
"""

from __future__ import annotations

import json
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


def _contact(phone: Any) -> List[Dict[str, Any]]:
    if not phone:
        return []
    return [
        {"type": "call", "label": "Call now", "phone": str(phone)},
        {"type": "whatsapp", "label": "WhatsApp", "phone": str(phone)},
    ]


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
    actions = _contact(row.get("phone"))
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


# tool -> (row builder, page label, page path, {page filter: tool argument})
_TOOLS: Dict[str, tuple[Optional[Callable], str, str, Dict[str, str]]] = {
    "erp_search_people": (_person, "", "", {}),
    "erp_list_enquiries": (_enquiry, "Open Enquiries page", "/staff/enquiries",
                           {"q": "query", "status": "status", "followUpDue": "follow_up_due"}),
    "erp_get_today_queue": (None, "Open Today page", "/staff/today", {}),
    "erp_list_rto_tests": (_rto_test, "Open RTO tests", "/staff/licence?tab=tests", {"testStatus": "status"}),
    "erp_list_licence_cases": (_licence_case, "Open Licence page", "/staff/licence",
                               {"q": "query", "stage": "stage", "expiringInDays": "expiring_in_days"}),
    "erp_list_dues": (_due, "Open Dues page", "/staff/billing?tab=dues", {"q": "query"}),
    "erp_list_invoices": (None, "Open Invoices page", "/staff/billing?tab=invoices", {"q": "query", "status": "status"}),
    "erp_list_payments": (None, "Open Payments page", "/staff/billing?tab=payments", {}),
    "erp_list_lessons": (_lesson, "Open Scheduling page", "/staff/scheduling?tab=lessons",
                         {"fromDate": "from_date", "toDate": "to_date", "status": "status"}),
    "erp_get_timetable": (None, "Open Timetable", "/staff/scheduling", {"date": "day"}),
    "erp_find_free_slots": (None, "Open Scheduling page", "/staff/scheduling", {"date": "from_date"}),
    "erp_list_learners": (_learner_row, "Open Learners page", "/staff/learners",
                          {"q": "query", "status": "status", "licenceStage": "licence_stage"}),
    "erp_list_packages": (None, "Open Scheduling page", "/staff/scheduling", {}),
    "erp_list_instructors": (None, "Open Instructors page", "/staff/instructors", {"q": "query"}),
    "erp_get_fleet_overview": (None, "Open Vehicles page", "/staff/vehicles", {}),
    "erp_list_vehicles": (None, "Open Vehicles page", "/staff/vehicles",
                          {"q": "query", "status": "status", "vehicleType": "vehicle_type"}),
    "erp_list_fleet_reminders": (None, "Open Vehicles page", "/staff/vehicles", {}),
    "erp_list_breakdowns": (None, "Open Breakdowns", "/staff/vehicles?tab=breakdowns", {"bdStatus": "status"}),
    "erp_list_fines": (None, "Open Fines", "/staff/vehicles?tab=fines", {"paymentStatus": "payment_status"}),
    "erp_get_business_dashboard": (None, "Open Dashboard", "/owner/dashboard", {}),
    "erp_get_report": (None, "Open Reports", "/owner/reports", {}),
}
_TODAY_LISTS = {
    "followUpsDue": _enquiry, "testsWithoutCar": _rto_test, "upcomingTestsIn7Days": _rto_test,
    "licencesExpiringIn30Days": _licence_case,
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

    def __init__(self) -> None:
        self.rows: Dict[str, Dict[str, Any]] = {}
        self.links: Dict[str, Dict[str, Any]] = {}

    def add(self, tool_name: str, args: Any, result: Any) -> None:
        data = tool_payload(result)
        if data is None or tool_name not in _TOOLS:
            return
        build, label, path, filters = _TOOLS[tool_name]
        if tool_name == "erp_get_today_queue" and isinstance(data, dict):
            found = [(make, row) for key, make in _TODAY_LISTS.items() for row in _rows(data.get(key))]
        else:
            found = [(build, row) for row in _rows(data)] if build else []
        for make, row in found:
            item = make(row) if isinstance(row, dict) else None
            if item and len(self.rows) < MAX_SEEN_ROWS:
                self.rows.setdefault(item["id"], item)
        if label:
            args = args if isinstance(args, dict) else {}
            query = {name: args[arg] for name, arg in filters.items() if args.get(arg) not in (None, "", False)}
            query = {name: str(value).lower() if value is True else value for name, value in query.items()}
            if query:
                path += ("&" if "?" in path else "?") + urlencode(query)
            self.links[label] = _nav(label, path)

    def build(self, answer: str) -> Dict[str, Any]:
        text = answer.casefold()
        rows = [row for row in self.rows.values() if row["title"].casefold() in text]
        rows.sort(key=lambda row: text.index(row["title"].casefold()))
        links = list(self.links.values())[-3:]
        if self.links or rows:
            links.append({"type": "export_pdf", "label": "Export PDF"})
        return {"rows": rows[:MAX_ROWS], "more_rows": max(0, len(rows) - MAX_ROWS), "links": links}
