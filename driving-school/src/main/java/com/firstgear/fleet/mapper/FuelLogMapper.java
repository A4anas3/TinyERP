package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.FuelResponse;
import com.firstgear.fleet.entity.FuelLog;
import org.springframework.stereotype.Component;

@Component
public class FuelLogMapper {

    public FuelResponse toResponse(FuelLog fuelLog) {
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
            fuelLog.getReceiptPath(),
            fuelLog.getCreatedAt(),
            fuelLog.getUpdatedAt(),
            fuelLog.getVersion()
        );
    }
}
