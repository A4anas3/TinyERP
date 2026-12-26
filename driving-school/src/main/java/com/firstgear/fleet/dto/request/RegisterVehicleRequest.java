package com.firstgear.fleet.dto.request;

import com.firstgear.fleet.entity.FuelType;
import com.firstgear.fleet.entity.TransmissionType;
import com.firstgear.fleet.entity.VehicleType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record RegisterVehicleRequest(
    @NotBlank(message = "Vehicle code is required")
    @Size(max = 30, message = "Vehicle code must be at most 30 characters")
    @Pattern(regexp = "^[A-Za-z0-9-]+$", message = "Vehicle code may only contain letters, numbers, and hyphens")
    String code,

    @NotBlank(message = "Registration number is required")
    @Size(max = 20, message = "Registration number must be at most 20 characters")
    String registrationNo,

    @NotNull(message = "Vehicle type is required")
    VehicleType vehicleType,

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

    @NotNull(message = "Odometer reading is required")
    @PositiveOrZero(message = "Odometer cannot be negative")
    Integer odometerKm,

    LocalDate nextServiceOn,

    @PositiveOrZero(message = "Next service km cannot be negative")
    Integer nextServiceKm,

    @Size(max = 500)
    String photoPath
) {
}
