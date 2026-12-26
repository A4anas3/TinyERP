package com.firstgear.learner.service;

import com.firstgear.learner.dto.response.DocumentResponse;
import com.firstgear.learner.dto.response.EnquirySummaryResponse;
import com.firstgear.learner.dto.response.LicenceCaseResponse;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.dto.response.StaffTodayResponse;
import com.firstgear.learner.entity.DocumentStatus;
import com.firstgear.learner.mapper.LearnerDocumentMapper;
import com.firstgear.learner.mapper.LicenceCaseMapper;
import com.firstgear.learner.mapper.RtoTestMapper;
import com.firstgear.learner.repository.EnquiryRepository;
import com.firstgear.learner.repository.LearnerDocumentRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.RtoTestRepository;
import com.firstgear.shared.service.FileStorageService;
import com.firstgear.shared.util.BusinessTime;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@Service
public class StaffTodayService {

    private static final int SECTION_LIMIT = 50;

    private final EnquiryRepository enquiryRepository;
    private final RtoTestRepository rtoTestRepository;
    private final LicenceCaseRepository licenceCaseRepository;
    private final LearnerDocumentRepository documentRepository;
    private final RtoTestMapper rtoTestMapper;
    private final LicenceCaseMapper licenceCaseMapper;
    private final LearnerDocumentMapper documentMapper;
    private final FileStorageService fileStorageService;

    public StaffTodayService(EnquiryRepository enquiryRepository,
                             RtoTestRepository rtoTestRepository,
                             LicenceCaseRepository licenceCaseRepository,
                             LearnerDocumentRepository documentRepository,
                             RtoTestMapper rtoTestMapper,
                             LicenceCaseMapper licenceCaseMapper,
                             LearnerDocumentMapper documentMapper,
                             FileStorageService fileStorageService) {
        this.enquiryRepository = enquiryRepository;
        this.rtoTestRepository = rtoTestRepository;
        this.licenceCaseRepository = licenceCaseRepository;
        this.documentRepository = documentRepository;
        this.rtoTestMapper = rtoTestMapper;
        this.licenceCaseMapper = licenceCaseMapper;
        this.documentMapper = documentMapper;
        this.fileStorageService = fileStorageService;
    }

    @Transactional(readOnly = true)
    public StaffTodayResponse getToday() {
        LocalDate today = BusinessTime.today();
        Instant startOfToday = BusinessTime.atStartOfDay(today).toInstant();
        Instant endOfToday = BusinessTime.atStartOfDay(today.plusDays(1)).toInstant().minusMillis(1);
        Instant sevenDaysAhead = BusinessTime.atStartOfDay(today.plusDays(8)).toInstant();
        LocalDate thirtyDaysAhead = today.plusDays(30);

        List<EnquirySummaryResponse> followUpsDue = enquiryRepository.findFollowUpsDue(
                endOfToday, PageRequest.of(0, SECTION_LIMIT));

        List<RtoTestResponse> upcomingTests = rtoTestRepository
                .findBookedBetween(startOfToday, sevenDaysAhead, PageRequest.of(0, SECTION_LIMIT))
                .stream()
                .map(rtoTestMapper::toResponse)
                .toList();

        List<RtoTestResponse> testsWithoutCar = rtoTestRepository
                .findDrivingTestsWithoutCar(PageRequest.of(0, SECTION_LIMIT))
                .stream()
                .map(rtoTestMapper::toResponse)
                .toList();

        List<LicenceCaseResponse> expiringLicences = licenceCaseRepository
                .search("", null, true, thirtyDaysAhead,
                        PageRequest.of(0, SECTION_LIMIT, Sort.by(Sort.Direction.ASC, "llExpiresOn")))
                .stream()
                .map(licenceCaseMapper::toResponse)
                .toList();

        long docsToVerifyCount = documentRepository.countByStatus(DocumentStatus.UPLOADED);
        List<DocumentResponse> docsToVerify = documentRepository
                .findByStatusOrderByCreatedAtAsc(DocumentStatus.UPLOADED, PageRequest.of(0, SECTION_LIMIT))
                .stream()
                .map(doc -> documentMapper.toResponse(doc, fileStorageService.createDownloadUrl(doc.getFilePath())))
                .toList();

        return new StaffTodayResponse(
                followUpsDue,
                upcomingTests,
                testsWithoutCar,
                expiringLicences,
                docsToVerifyCount,
                docsToVerify
        );
    }
}
