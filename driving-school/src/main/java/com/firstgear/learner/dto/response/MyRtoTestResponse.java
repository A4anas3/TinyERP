package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;

import java.time.Instant;
import java.util.UUID;

/**
 * RTO test as the learner sees it: no staff result note, staff email or internal lesson id.
 */
public record MyRtoTestResponse(
        UUID id,
        RtoTestType testType,
        Integer attemptNo,
        String rtoOffice,
        String bookingRef,
        Instant slotAt,
        RtoTestStatus status,
        String vehicleCode,
        Instant resultAt
) {
}
