"""Validated, retry-safe steering for an already authorized run."""

from typing import Annotated

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, StringConstraints

from tinyerp.core.idempotency import SubmissionId
from tinyerp.core.steering import RunSteering


class SteerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: SubmissionId
    target: SubmissionId | None = None
    conversation_id: Annotated[str, StringConstraints(min_length=1, max_length=256)]
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000, pattern=r"^[^\x00]+$")]


async def steer_owned_run(run, req: SteerRequest, control: RunSteering | None):
    if run.conversation_id != req.conversation_id:
        raise HTTPException(409, "The active conversation changed. Your message was not sent.")
    entries = control.entries if control else run.metadata.get("steering", [])
    for entry in entries:
        if entry["request_id"] == req.request_id:
            if entry["text"] != req.text or entry.get("target") != req.target:
                raise HTTPException(409, "Request ID already used for another instruction.")
            return {"run_id": run.run_id, "version": entry["version"], "status": "accepted"}

    if control is None or control.closed or run.status in {"completed", "failed", "cancelled"}:
        raise HTTPException(409, "This run can no longer be steered. Send the message as a follow-up.")
    if len(entries) >= 16 or sum(len(item["text"]) for item in entries) + len(req.text) > 12000:
        raise HTTPException(429, "This run reached its steering limit. Queue your message instead.")

    if req.target not in (None, "answer") and req.target not in control.targets:
        raise HTTPException(409, "This specialist is no longer active. Choose another recipient.")
    entry = control.accept(req.request_id, req.text, req.target)
    if hasattr(run, "metadata"):
        run.metadata["steering"] = entries
    if control.publish:
        await control.publish({"status": "received", **entry})
    return {"run_id": run.run_id, "version": entry["version"], "status": "accepted"}
