package com.firstgear.learner.dto.response;

import java.util.List;

public record LearnerHistoryResponse(
        LearnerDetailResponse learner,
        List<EnrolmentResponse> enrolments,
        List<LicenceCaseResponse> licenceCases,
        List<LicenceStageLogResponse> stageLogs,
        List<RtoTestResponse> rtoTests,
        List<ReviewResponse> reviews,
        List<ConvertedEnquiryResponse> enquiries
) {
}
