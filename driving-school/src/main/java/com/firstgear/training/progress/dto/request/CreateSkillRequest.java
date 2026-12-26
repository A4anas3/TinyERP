package com.firstgear.training.progress.dto.request;

import com.firstgear.training.progress.entity.ProgressVehicleType;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateSkillRequest(
        @NotBlank @Size(max = 50) @Pattern(regexp = "^[A-Z0-9_]+$", message = "Code must use uppercase letters, digits, or underscores.")
        String code,
        @NotBlank @Size(max = 100) String name,
        @NotNull ProgressVehicleType vehicleType,
        @NotNull @Min(0) Integer sortOrder
) {
}
