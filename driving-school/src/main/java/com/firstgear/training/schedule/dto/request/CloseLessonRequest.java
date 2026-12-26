package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record CloseLessonRequest(
        Instant endedAt,
        @Min(0) Integer endKm,
        /** COMPLETED (default) or STOPPED (school stopped lesson mid-way, does not count against package). */
        String closeAs,
        @Size(max = 500) String stopReason,
        @Size(max = 1000) String trialFeedback,
        /** Staff-only override for paid minutes when lesson ran over planned time. */
        @Min(0) Integer paidMinutes,
        @Size(max = 300) String paidMinutesReason
) {
}
