package com.firstgear.training.progress.dto.request;

import com.firstgear.training.progress.entity.ProgressVehicleType;
import jakarta.validation.constraints.NotNull;

public record StartMockTestRequest(
        @NotNull ProgressVehicleType vehicleType
) {
}
