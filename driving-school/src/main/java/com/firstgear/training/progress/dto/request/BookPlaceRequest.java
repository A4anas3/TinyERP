package com.firstgear.training.progress.dto.request;

import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.util.UUID;

/**
 * Staff pass learnerId (and optionally vehicleType); learners pass an empty body.
 */
public record BookPlaceRequest(
        UUID learnerId,
        ProgressVehicleType vehicleType
) {
}
