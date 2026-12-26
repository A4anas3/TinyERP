package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.MyRtoTestResponse;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.entity.RtoTest;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

@Component
public class RtoTestMapper {

    public MyRtoTestResponse toMyResponse(RtoTest t) {
        return new MyRtoTestResponse(
                t.getId(),
                t.getTestType(),
                t.getAttemptNo(),
                t.getRtoOffice(),
                t.getBookingRef(),
                t.getSlotAt(),
                t.getStatus(),
                t.getVehicleCode(),
                t.getResultAt()
        );
    }

    public RtoTestResponse toResponse(RtoTest t) {
        return toResponse(t, null, null);
    }

    public RtoTestResponse toResponse(RtoTest t, String warning, LocalDate suggestedRetestDate) {
        return new RtoTestResponse(
                t.getId(),
                t.getLicenceCaseId(),
                t.getLearnerId(),
                t.getLearnerName(),
                t.getLearnerPhone(),
                t.getTestType(),
                t.getAttemptNo(),
                t.getRtoOffice(),
                t.getBookingRef(),
                t.getSlotAt(),
                t.getStatus(),
                t.getVehicleId(),
                t.getVehicleCode(),
                t.getTestLessonId(),
                t.getResultNote(),
                t.getResultByEmail(),
                t.getResultAt(),
                warning,
                suggestedRetestDate
        );
    }
}
