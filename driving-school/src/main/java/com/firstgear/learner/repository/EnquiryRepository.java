package com.firstgear.learner.repository;

import com.firstgear.learner.dto.response.ConvertedEnquiryResponse;
import com.firstgear.learner.dto.response.EnquirySummaryResponse;
import com.firstgear.learner.entity.Enquiry;
import com.firstgear.learner.entity.EnquiryStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EnquiryRepository extends JpaRepository<Enquiry, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Enquiry e where e.id = :id")
    Optional<Enquiry> findForConversion(@Param("id") UUID id);

    List<ConvertedEnquiryResponse> findByLearnerIdAndStatusOrderByConvertedAtDesc(UUID learnerId, EnquiryStatus status);

    Optional<Enquiry> findByTrialLessonId(UUID trialLessonId);

    @Query("""
            SELECT new com.firstgear.learner.dto.response.EnquirySummaryResponse(
                e.id, e.enquiryNo, e.fullName, e.phone, e.source, e.vehicleType,
                e.courseCode, e.courseName, e.status, e.nextFollowUpAt, e.lastNote,
                e.trialAt, e.trialStatus, e.assignedToEmail, e.learnerId, e.createdAt
            )
            FROM Enquiry e
            WHERE (:status IS NULL OR e.status = :status)
              AND (cast(:q as String) IS NULL
                   OR lower(e.fullName) LIKE lower(concat('%', cast(:q as String), '%')) ESCAPE '\\'
                   OR e.phone LIKE concat('%', cast(:q as String), '%') ESCAPE '\\'
                   OR lower(e.enquiryNo) LIKE lower(concat('%', cast(:q as String), '%')) ESCAPE '\\')
              AND (:filterByFollowUp = false OR (
                   e.status NOT IN (com.firstgear.learner.entity.EnquiryStatus.CONVERTED,
                                    com.firstgear.learner.entity.EnquiryStatus.LOST)
                   AND e.nextFollowUpAt IS NOT NULL
                   AND e.nextFollowUpAt <= :followUpDueBefore))
            """)
    Page<EnquirySummaryResponse> searchSummaries(@Param("status") EnquiryStatus status,
                                                 @Param("q") String q,
                                                 @Param("filterByFollowUp") boolean filterByFollowUp,
                                                 @Param("followUpDueBefore") Instant followUpDueBefore,
                                                 Pageable pageable);

    @Query("""
            SELECT e FROM Enquiry e
            WHERE lower(e.fullName) LIKE lower(concat('%', cast(:q as String), '%')) ESCAPE '\\'
               OR e.phone LIKE concat('%', cast(:q as String), '%') ESCAPE '\\'
            ORDER BY e.createdAt DESC
            """)
    List<Enquiry> quickSearch(@Param("q") String q, Pageable pageable);

    @Query("""
            SELECT new com.firstgear.learner.dto.response.EnquirySummaryResponse(
                e.id, e.enquiryNo, e.fullName, e.phone, e.source, e.vehicleType,
                e.courseCode, e.courseName, e.status, e.nextFollowUpAt, e.lastNote,
                e.trialAt, e.trialStatus, e.assignedToEmail, e.learnerId, e.createdAt
            )
            FROM Enquiry e
            WHERE e.status NOT IN (com.firstgear.learner.entity.EnquiryStatus.CONVERTED,
                                   com.firstgear.learner.entity.EnquiryStatus.LOST)
              AND e.nextFollowUpAt IS NOT NULL
              AND e.nextFollowUpAt <= :dueBefore
            ORDER BY e.nextFollowUpAt ASC
            """)
    List<EnquirySummaryResponse> findFollowUpsDue(@Param("dueBefore") Instant dueBefore, Pageable pageable);
}
