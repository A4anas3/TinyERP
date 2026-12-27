package com.firstgear.shared.api;

import java.time.Instant;
import java.util.UUID;

/**
 * Synchronous cross-module contract implemented by the training module.
 * StubTrainingApi throws FeatureNotAvailableException until training is added.
 */
public interface TrainingApi {

    BookedTrialResult bookTrial(BookTrialCommand command);

    void cancelTrial(UUID trialLessonId, String reason);

    ReservedTestCarResult reserveTestCar(ReserveTestCarCommand command);

    void releaseTestCar(UUID testLessonId, String reason);

    boolean hasFutureLessons(UUID vehicleId);

    record BookTrialCommand(
            UUID enquiryId,
            String learnerName,
            String learnerPhone,
            String vehicleType,
            Instant startsAt,
            boolean wantsWomanInstructor,
            boolean pickupRequired,
            String pickupAddress,
            UUID instructorId,
            UUID vehicleId
    ) {
        public BookTrialCommand(
                UUID enquiryId,
                String learnerName,
                String learnerPhone,
                String vehicleType,
                Instant startsAt,
                boolean wantsWomanInstructor,
                boolean pickupRequired,
                String pickupAddress
        ) {
            this(enquiryId, learnerName, learnerPhone, vehicleType, startsAt, wantsWomanInstructor, pickupRequired, pickupAddress, null, null);
        }
    }

    record BookedTrialResult(
            UUID trialLessonId,
            Instant startsAt,
            String instructorName,
            String status
    ) {
    }

    record ReserveTestCarCommand(
            UUID rtoTestId,
            UUID licenceCaseId,
            UUID learnerId,
            String learnerName,
            String vehicleType,
            Instant slotAt,
            String rtoOffice
    ) {
    }

    record ReservedTestCarResult(
            UUID vehicleId,
            String vehicleCode,
            UUID testLessonId,
            boolean held,
            String reason
    ) {
        public ReservedTestCarResult(UUID vehicleId, String vehicleCode, UUID testLessonId) {
            this(vehicleId, vehicleCode, testLessonId, true, null);
        }
    }
}
