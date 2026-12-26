package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.LicenceHandledBy;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.VehicleType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record LicenceCaseResponse(
        UUID id,
        UUID learnerId,
        UUID enrolmentId,
        String learnerName,
        String learnerPhone,
        String learnerEmail,
        String courseName,
        VehicleType vehicleType,
        LicenceHandledBy handledBy,
        LicenceStage stage,
        List<String> missingDocuments,
        String llApplicationNo,
        Instant llTestAt,
        String llNumber,
        LocalDate llIssuedOn,
        LocalDate dlEligibleOn,
        LocalDate llExpiresOn,
        Boolean mockReady,
        Integer mockLastScore,
        Instant dlTestAt,
        Integer dlAttempts,
        Boolean passedFirstTry,
        UUID testVehicleId,
        String testVehicleCode,
        String dlNumber,
        LocalDate dlIssuedOn,
        Instant updatedAt,
        Long version
) {
}
