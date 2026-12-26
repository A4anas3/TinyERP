package com.firstgear.shared.api;

import com.firstgear.shared.exception.FeatureNotAvailableException;
import org.springframework.context.annotation.Fallback;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Fallback TrainingApi implementation used until the training module provides its own bean.
 */
@Component
@Fallback
public class StubTrainingApi implements TrainingApi {

    private static final String MSG = "Training module is not available yet.";

    @Override
    public BookedTrialResult bookTrial(BookTrialCommand command) {
        throw new FeatureNotAvailableException(MSG);
    }

    @Override
    public void cancelTrial(UUID trialLessonId, String reason) {
        throw new FeatureNotAvailableException(MSG);
    }

    @Override
    public ReservedTestCarResult reserveTestCar(ReserveTestCarCommand command) {
        return new ReservedTestCarResult(null, null, null, false, MSG);
    }

    @Override
    public void releaseTestCar(UUID testLessonId, String reason) {
        throw new FeatureNotAvailableException(MSG);
    }

    @Override
    public boolean hasFutureLessons(UUID vehicleId) {
        return false;
    }
}
