package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.EnquiryDetailResponse;
import com.firstgear.learner.dto.response.FollowUpResponse;
import com.firstgear.learner.entity.Enquiry;
import com.firstgear.learner.entity.EnquiryFollowUp;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;

@Component
public class EnquiryMapper {

    public FollowUpResponse toFollowUpResponse(EnquiryFollowUp f) {
        return new FollowUpResponse(
                f.getId(),
                f.getEnquiryId(),
                f.getChannel(),
                f.getNote(),
                f.getDoneByEmail(),
                f.getDoneAt(),
                f.getNextFollowUpAt()
        );
    }

    public EnquiryDetailResponse toDetailResponse(Enquiry e, List<EnquiryFollowUp> followUps) {
        List<String> days = e.getPreferredDays() == null ? List.of() : Arrays.asList(e.getPreferredDays());
        List<FollowUpResponse> followUpResponses = followUps.stream()
                .map(this::toFollowUpResponse)
                .toList();
        return new EnquiryDetailResponse(
                e.getId(),
                e.getEnquiryNo(),
                e.getFullName(),
                e.getPhone(),
                e.getEmail(),
                e.getDateOfBirth(),
                e.getEnquirerName(),
                e.getEnquirerRelation(),
                e.getEnquirerPhone(),
                e.getSource(),
                e.getVehicleType(),
                e.getCourseCode(),
                e.getCourseName(),
                e.getHasLearnerLicence(),
                days,
                e.getPreferredTimeFrom(),
                e.getPreferredTimeTo(),
                e.getPickupRequired(),
                e.getPickupAddress(),
                e.getPickupArea(),
                e.getPickupLat(),
                e.getPickupLng(),
                e.getWantsWomanInstructor(),
                e.getTrialRequested(),
                e.getTrialLessonId(),
                e.getTrialAt(),
                e.getTrialInstructorName(),
                e.getTrialStatus(),
                e.getTrialFeedback(),
                e.getStatus(),
                e.getLostReason(),
                e.getNextFollowUpAt(),
                e.getLastNote(),
                e.getAssignedToEmail(),
                e.getLearnerId(),
                e.getConvertedAt(),
                e.getCreatedAt(),
                e.getUpdatedAt(),
                e.getVersion(),
                followUpResponses
        );
    }
}
