package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.MyRtoTestResponse;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.entity.RtoTest;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;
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
        return toResponse(t, null, t.getSuggestedRetestOn());
    }

    public RtoTestResponse toResponse(RtoTest t, String warning, LocalDate suggestedRetestDate) {
        LocalDate effectiveRetestDate = suggestedRetestDate != null ? suggestedRetestDate : t.getSuggestedRetestOn();
        String extraLessonsPath = (t.getTestType() == RtoTestType.DRIVING
                && (t.getStatus() == RtoTestStatus.FAILED || t.getStatus() == RtoTestStatus.ABSENT))
                ? "/lessons/book?learnerId=" + t.getLearnerId() + "&kind=EXTRA"
                : null;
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
                effectiveRetestDate,
                extraLessonsPath
        );
    }
}
