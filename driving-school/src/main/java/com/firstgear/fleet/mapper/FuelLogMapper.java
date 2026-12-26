package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.FuelResponse;
import com.firstgear.fleet.entity.FuelLog;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class FuelLogMapper {

    private final FleetFileUrls fileUrls;

    public FuelResponse toResponse(FuelLog fuelLog) {
        FleetFileUrls.SignedLink receipt = fileUrls.sign(fuelLog.getReceiptPath());
        return new FuelResponse(
            fuelLog.getId(),
            fuelLog.getVehicleId(),
            fuelLog.getVehicleCode(),
            fuelLog.getFilledAt(),
            fuelLog.getQuantity(),
            fuelLog.getQuantityUnit(),
            fuelLog.getAmount(),
            fuelLog.getOdometerKm(),
            fuelLog.getKmSinceLast(),
            fuelLog.getFilledByName(),
            fuelLog.getFilledByEmail(),
            receipt.url(),
            receipt.expiresAt(),
            fuelLog.getCreatedAt(),
            fuelLog.getUpdatedAt(),
            fuelLog.getVersion()
        );
    }
}
