package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.util.UUID;

public record SkillResponse(
        UUID id,
        String code,
        String name,
        ProgressVehicleType vehicleType,
        int sortOrder,
        boolean active,
        Long version
) {
}
