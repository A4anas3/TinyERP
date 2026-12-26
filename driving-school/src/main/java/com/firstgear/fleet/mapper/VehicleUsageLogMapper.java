package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.NearbyTripResponse;
import com.firstgear.fleet.dto.response.UsageResponse;
import com.firstgear.fleet.entity.VehicleUsageLog;
import org.springframework.stereotype.Component;

@Component
public class VehicleUsageLogMapper {

    public UsageResponse toResponse(VehicleUsageLog log) {
        return new UsageResponse(
            log.getId(),
            log.getVehicleId(),
            log.getVehicleCode(),
            log.getRegistrationNo(),
            log.getPurpose(),
            log.getFromAt(),
            log.getToAt(),
            log.getLessonId(),
            log.getLessonNo(),
            log.getInstructorId(),
            log.getInstructorName(),
            log.getLearnerId(),
            log.getLearnerName(),
            log.getOtherDriverName(),
            log.getStartKm(),
            log.getEndKm(),
            log.getCreatedAt(),
            log.getUpdatedAt(),
            log.getVersion()
        );
    }

    public NearbyTripResponse toNearbyTrip(VehicleUsageLog log, String relation) {
        return new NearbyTripResponse(
            log.getId(),
            log.getPurpose(),
            log.getFromAt(),
            log.getToAt(),
            log.getLessonNo(),
            log.getInstructorName(),
            log.getLearnerName(),
            log.getOtherDriverName(),
            relation
        );
    }
}
