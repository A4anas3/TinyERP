package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.VehicleDetailResponse;
import com.firstgear.fleet.dto.response.VehicleSummaryResponse;
import com.firstgear.fleet.entity.Vehicle;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@RequiredArgsConstructor
public class VehicleMapper {

    private final FleetFileUrls fileUrls;

    public VehicleSummaryResponse toSummary(Vehicle vehicle) {
        return toSummary(vehicle, null);
    }

    public VehicleSummaryResponse toSummary(Vehicle vehicle, String blockedReason) {
        return new VehicleSummaryResponse(
            vehicle.getId(),
            vehicle.getCode(),
            vehicle.getRegistrationNo(),
            vehicle.getVehicleType(),
            vehicle.getMake(),
            vehicle.getModel(),
            vehicle.getManufactureYear(),
            vehicle.getFuelType(),
            vehicle.getTransmission(),
            vehicle.getDualControl(),
            vehicle.getOdometerKm(),
            vehicle.getStatus(),
            vehicle.getStatusNote(),
            vehicle.getNextPaperExpiryOn(),
            vehicle.getNextServiceOn(),
            vehicle.getNextServiceKm(),
            vehicle.getBreakdownCount(),
            blockedReason,
            vehicle.getVersion()
        );
    }

    public VehicleDetailResponse toDetail(Vehicle vehicle, List<String> activeBlockReasons) {
        List<String> reasons = activeBlockReasons == null ? List.of() : List.copyOf(activeBlockReasons);
        FleetFileUrls.SignedLink photo = fileUrls.sign(vehicle.getPhotoPath());
        return new VehicleDetailResponse(
            vehicle.getId(),
            vehicle.getCode(),
            vehicle.getRegistrationNo(),
            vehicle.getVehicleType(),
            vehicle.getMake(),
            vehicle.getModel(),
            vehicle.getManufactureYear(),
            vehicle.getFuelType(),
            vehicle.getTransmission(),
            vehicle.getDualControl(),
            vehicle.getChassisNo(),
            vehicle.getEngineNo(),
            vehicle.getRegisteredOn(),
            vehicle.getOdometerKm(),
            vehicle.getStatus(),
            vehicle.getStatusNote(),
            vehicle.getInsuranceExpiresOn(),
            vehicle.getPucExpiresOn(),
            vehicle.getFitnessExpiresOn(),
            vehicle.getNextPaperExpiryOn(),
            vehicle.getNextServiceOn(),
            vehicle.getNextServiceKm(),
            vehicle.getLastServiceOn(),
            vehicle.getBreakdownCount(),
            photo.url(),
            photo.expiresAt(),
            !reasons.isEmpty(),
            reasons,
            vehicle.getCreatedAt(),
            vehicle.getUpdatedAt(),
            vehicle.getCreatedByEmail(),
            vehicle.getVersion()
        );
    }
}
