package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.dto.response.LicenceStageLogResponse;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceStageLog;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;

@Component
public class LicenceCaseMapper {

    public LicenceCaseResponse toResponse(LicenceCase lc) {
        List<String> missing = lc.getMissingDocuments() == null ? List.of() : Arrays.asList(lc.getMissingDocuments());
        return new LicenceCaseResponse(
                lc.getId(),
                lc.getLearnerId(),
                lc.getEnrolmentId(),
                lc.getLearnerName(),
                lc.getLearnerPhone(),
                lc.getLearnerEmail(),
                lc.getCourseName(),
                lc.getVehicleType(),
                lc.getHandledBy(),
                lc.getStage(),
                missing,
                lc.getLlApplicationNo(),
                lc.getLlTestAt(),
                lc.getLlNumber(),
                lc.getLlIssuedOn(),
                lc.getDlEligibleOn(),
                lc.getLlExpiresOn(),
                lc.getMockReady(),
                lc.getMockLastScore(),
                lc.getDlTestAt(),
                lc.getDlAttempts(),
                lc.getPassedFirstTry(),
                lc.getTestVehicleId(),
                lc.getTestVehicleCode(),
                lc.getDlNumber(),
                lc.getDlIssuedOn(),
                lc.getUpdatedAt(),
                lc.getVersion()
        );
    }

    public LicenceStageLogResponse toStageLogResponse(LicenceStageLog log) {
        return new LicenceStageLogResponse(
                log.getId(),
                log.getLicenceCaseId(),
                log.getFromStage(),
                log.getToStage(),
                log.getNote(),
                log.getChangedByEmail(),
                log.getCreatedAt()
        );
    }
}
