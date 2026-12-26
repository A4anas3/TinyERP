package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.CallOutcome;
import com.firstgear.training.schedule.entity.CallSpokeTo;

import java.time.Instant;
import java.util.UUID;

public record CallLogResponse(
        UUID id,
        UUID callTaskId,
        UUID lessonId,
        String lessonNo,
        String contactName,
        String phoneCalled,
        int attemptNo,
        String calledByEmail,
        Instant calledAt,
        CallSpokeTo spokeTo,
        CallOutcome outcome,
        String note,
        Instant callbackAt,
        Instant oldFromAt,
        Instant newFromAt,
        boolean countedAsUsed
) {
}
