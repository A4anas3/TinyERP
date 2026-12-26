package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.FineResponse;
import com.firstgear.fleet.dto.response.NearbyTripResponse;
import com.firstgear.fleet.entity.TrafficFine;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class TrafficFineMapper {

    public FineResponse toResponse(
        TrafficFine fine,
        String suggestedPerson,
        List<NearbyTripResponse> nearbyTrips
    ) {
        List<NearbyTripResponse> trips = nearbyTrips == null ? List.of() : List.copyOf(nearbyTrips);
        return new FineResponse(
            fine.getId(),
            fine.getChallanNo(),
            fine.getVehicleId(),
            fine.getVehicleCode(),
            fine.getRegistrationNo(),
            fine.getOffence(),
            fine.getOffenceAt(),
            fine.getLocation(),
            fine.getAmount(),
            fine.getDueOn(),
            fine.getTraceStatus(),
            fine.getUsageLogId(),
            fine.getLessonNo(),
            fine.getInstructorId(),
            fine.getInstructorName(),
            fine.getLearnerId(),
            fine.getLearnerName(),
            suggestedPerson,
            fine.getDriverName(),
            fine.getConfirmedByEmail(),
            fine.getConfirmNote(),
            fine.getPaymentStatus(),
            fine.getPaidOn(),
            fine.getFilePath(),
            trips,
            fine.getCreatedAt(),
            fine.getUpdatedAt(),
            fine.getVersion()
        );
    }
}
