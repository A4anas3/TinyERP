package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.ServiceResponse;
import com.firstgear.fleet.entity.ServiceRecord;
import org.springframework.stereotype.Component;

@Component
public class ServiceRecordMapper {

    public ServiceResponse toResponse(ServiceRecord record) {
        return new ServiceResponse(
            record.getId(),
            record.getVehicleId(),
            record.getVehicleCode(),
            record.getServiceType(),
            record.getBreakdownId(),
            record.getStatus(),
            record.getGarageName(),
            record.getGaragePhone(),
            record.getPlannedFrom(),
            record.getPlannedTo(),
            record.getActualInAt(),
            record.getActualOutAt(),
            record.getOdometerKm(),
            record.getWorkDone(),
            record.getCost(),
            record.getBillPath(),
            record.getNextServiceOn(),
            record.getNextServiceKm(),
            record.getCreatedAt(),
            record.getUpdatedAt(),
            record.getVersion()
        );
    }
}
