package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.VehicleCostResponse;
import com.firstgear.fleet.entity.VehicleMonthlyCost;
import org.springframework.stereotype.Component;

@Component
public class VehicleMonthlyCostMapper {

    public VehicleCostResponse toResponse(VehicleMonthlyCost cost) {
        return new VehicleCostResponse(
            cost.getId(),
            cost.getVehicleId(),
            cost.getVehicleCode(),
            cost.getVehicleType(),
            cost.getMonth(),
            cost.getFuelCost(),
            cost.getServiceCost(),
            cost.getPaperCost(),
            cost.getFineCost(),
            cost.getTotalCost(),
            cost.getKmRun(),
            cost.getLessonsCount(),
            cost.getBreakdownCount(),
            cost.getDowntimeMinutes()
        );
    }
}
