package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.ServiceResponse;
import com.firstgear.fleet.entity.ServiceRecord;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class ServiceRecordMapper {

    private final FleetFileUrls fileUrls;

    public ServiceResponse toResponse(ServiceRecord record) {
        FleetFileUrls.SignedLink bill = fileUrls.sign(record.getBillPath());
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
            bill.url(),
            bill.expiresAt(),
            record.getNextServiceOn(),
            record.getNextServiceKm(),
            record.getCreatedAt(),
            record.getUpdatedAt(),
            record.getVersion()
        );
    }
}
