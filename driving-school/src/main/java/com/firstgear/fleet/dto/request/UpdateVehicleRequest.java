package com.firstgear.fleet.dto.request;

import com.firstgear.fleet.entity.FuelType;
import com.firstgear.fleet.entity.TransmissionType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record UpdateVehicleRequest(
    @Size(max = 60)
    String make,

    @Size(max = 80)
    String model,

    @Min(value = 1990, message = "Manufacture year must be 1990 or later")
    @Max(value = 2100, message = "Manufacture year must be realistic")
    Integer manufactureYear,

    @NotNull(message = "Fuel type is required")
    FuelType fuelType,

    TransmissionType transmission,

    @NotNull(message = "Dual control flag is required")
    Boolean dualControl,

    @Size(max = 40)
    String chassisNo,

    @Size(max = 40)
    String engineNo,

    LocalDate registeredOn,

    LocalDate nextServiceOn,

    @PositiveOrZero(message = "Next service km cannot be negative")
    Integer nextServiceKm,

    @Size(max = 500)
    String photoPath,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
