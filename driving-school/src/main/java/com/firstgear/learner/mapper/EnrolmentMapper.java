package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.EnrolmentFormResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.entity.Enrolment;
import org.springframework.stereotype.Component;

@Component
public class EnrolmentMapper {

    public EnrolmentResponse toResponse(Enrolment e, String formPdfDownloadUrl) {
        return new EnrolmentResponse(
                e.getId(),
                e.getEnrolmentNo(),
                e.getLearnerId(),
                e.getLearnerName(),
                e.getLearnerPhone(),
                e.getCourseCode(),
                e.getCourseName(),
                e.getVehicleType(),
                e.getLessonsCount(),
                e.getLessonMinutes(),
                e.getSimulatorSessions(),
                e.getIncludesLicenceHelp(),
                e.getIncludesTestCar(),
                e.getLicenceServiceAmount(),
                e.getExtraLessonPrice(),
                e.getListPrice(),
                e.getDiscountAmount(),
                e.getAgreedPrice(),
                e.getFormVersion(),
                formPdfDownloadUrl,
                e.getSignedByName(),
                e.getSignedAt(),
                e.getStatus(),
                e.getActivatedAt(),
                e.getCancelledAt(),
                e.getCancelReason(),
                e.getCreatedAt(),
                e.getVersion()
        );
    }

    public EnrolmentFormResponse toFormResponse(Enrolment e, String schoolName) {
        return new EnrolmentFormResponse(
                e.getEnrolmentNo(),
                schoolName,
                e.getLearnerName(),
                e.getLearnerPhone(),
                e.getCourseName(),
                e.getVehicleType(),
                e.getLessonsCount(),
                e.getLessonMinutes(),
                e.getSimulatorSessions(),
                e.getIncludesLicenceHelp(),
                e.getIncludesTestCar(),
                e.getListPrice(),
                e.getDiscountAmount(),
                e.getAgreedPrice(),
                e.getFormVersion(),
                e.getFormTokenExpiresAt(),
                e.getSignedAt() != null
        );
    }
}
