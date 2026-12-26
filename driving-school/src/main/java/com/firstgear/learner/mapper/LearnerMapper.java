package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.ChildSummaryResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.dto.response.LearnerDetailResponse;
import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.dto.response.MyLearnerResponse;
import com.firstgear.learner.dto.response.ReviewResponse;
import com.firstgear.learner.dto.response.MyRtoTestResponse;
import com.firstgear.learner.entity.Learner;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class LearnerMapper {

    public LearnerDetailResponse toDetailResponse(Learner l, String photoDownloadUrl) {
        return new LearnerDetailResponse(
                l.getId(),
                l.getLearnerNo(),
                l.getEnquiryId(),
                l.getFullName(),
                l.getPhone(),
                l.getEmail(),
                l.getDateOfBirth(),
                l.getGender(),
                l.getAddress(),
                l.getPickupRequired(),
                l.getPickupAddress(),
                l.getPickupArea(),
                l.getPickupLat(),
                l.getPickupLng(),
                l.getWantsWomanInstructor(),
                l.getParentName(),
                l.getParentPhone(),
                l.getParentEmail(),
                l.getParentCanView(),
                photoDownloadUrl,
                l.getStatus(),
                l.getCurrentEnrolmentId(),
                l.getCurrentCourseCode(),
                l.getCurrentCourseName(),
                l.getLessonsTotal(),
                l.getLessonsUsed(),
                l.getLessonsRemaining(),
                l.getFeeDue(),
                l.getLicenceStage(),
                l.getLlExpiresOn(),
                l.getDocumentsComplete(),
                l.getCreatedAt(),
                l.getUpdatedAt(),
                l.getVersion()
        );
    }

    public MyLearnerResponse toMyLearnerResponse(Learner l,
                                                 List<EnrolmentResponse> enrolments,
                                                 List<LicenceCaseResponse> licenceCases,
                                                 List<MyRtoTestResponse> rtoTests,
                                                 List<ReviewResponse> reviews) {
        return new MyLearnerResponse(
                l.getId(),
                l.getLearnerNo(),
                l.getFullName(),
                l.getPhone(),
                l.getEmail(),
                l.getDateOfBirth(),
                l.getAddress(),
                l.getPickupRequired(),
                l.getPickupAddress(),
                l.getStatus(),
                l.getCurrentCourseCode(),
                l.getCurrentCourseName(),
                l.getLessonsTotal(),
                l.getLessonsUsed(),
                l.getLessonsRemaining(),
                l.getFeeDue(),
                l.getLicenceStage(),
                l.getLlExpiresOn(),
                l.getDocumentsComplete(),
                enrolments,
                licenceCases,
                rtoTests,
                reviews
        );
    }

    public ChildSummaryResponse toChildSummaryResponse(Learner l) {
        return new ChildSummaryResponse(
                l.getId(),
                l.getLearnerNo(),
                l.getFullName(),
                l.getStatus(),
                l.getCurrentCourseName(),
                l.getLessonsTotal(),
                l.getLessonsUsed(),
                l.getLessonsRemaining(),
                l.getFeeDue(),
                l.getLicenceStage(),
                l.getLlExpiresOn()
        );
    }
}
