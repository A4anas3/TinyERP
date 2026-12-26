package com.firstgear.learner.dto.response;

import java.util.List;

/**
 * Staff "Today" dashboard response (L17).
 */
public record StaffTodayResponse(
        List<EnquirySummaryResponse> followUpsDue,
        List<RtoTestResponse> upcomingTestsIn7Days,
        List<RtoTestResponse> testsWithoutCar,
        List<LicenceCaseResponse> licencesExpiringIn30Days,
        long documentsToVerifyCount,
        List<DocumentResponse> documentsToVerify
) {
}
