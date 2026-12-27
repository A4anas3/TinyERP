package com.firstgear.learner.repository;

import com.firstgear.learner.dto.response.LearnerSummaryResponse;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LearnerStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LearnerRepository extends JpaRepository<Learner, UUID> {

    Optional<Learner> findByEnquiryId(UUID enquiryId);

    Optional<Learner> findByEmailIgnoreCase(String email);

    @Query(value = """
            SELECT l.* FROM learner.learner l
            WHERE learner.phone_key(l.phone) = learner.phone_key(:phone)
               OR lower(l.email) = :email
            ORDER BY (lower(l.email) = :email) DESC NULLS LAST, l.created_at, l.id
            """, nativeQuery = true)
    List<Learner> findConversionMatches(@Param("phone") String phone, @Param("email") String email);

    // Serialise conversions across separate enquiries even when no matching learner exists yet.
    @Query(value = "SELECT 1 FROM pg_advisory_xact_lock(hashtext('learner.phone'), hashtext(learner.phone_key(:phone)))",
            nativeQuery = true)
    int lockConversionPhone(@Param("phone") String phone);

    @Query(value = "SELECT 1 FROM pg_advisory_xact_lock(hashtext('learner.email'), hashtext(:email))",
            nativeQuery = true)
    int lockConversionEmail(@Param("email") String email);

    List<Learner> findByParentEmailIgnoreCaseOrderByFullNameAsc(String parentEmail);

    @Query("""
            SELECT new com.firstgear.learner.dto.response.LearnerSummaryResponse(
                l.id, l.learnerNo, l.fullName, l.phone, l.email, l.status,
                l.currentCourseCode, l.currentCourseName,
                l.lessonsTotal, l.lessonsUsed, l.lessonsRemaining,
                l.feeDue, l.licenceStage, l.llExpiresOn, l.documentsComplete,
                CASE WHEN l.email IS NOT NULL AND trim(l.email) <> '' THEN true ELSE false END
            )
            FROM Learner l
            WHERE (:status IS NULL OR l.status = :status)
              AND (cast(:licenceStage as String) IS NULL OR l.licenceStage = cast(:licenceStage as String))
              AND (cast(:q as String) IS NULL
                   OR lower(l.fullName) LIKE lower(concat('%', cast(:q as String), '%')) ESCAPE '\\'
                   OR l.phone LIKE concat('%', cast(:q as String), '%') ESCAPE '\\'
                   OR lower(l.learnerNo) LIKE lower(concat('%', cast(:q as String), '%')) ESCAPE '\\')
            """)
    Page<LearnerSummaryResponse> searchSummaries(@Param("status") LearnerStatus status,
                                                 @Param("licenceStage") String licenceStage,
                                                 @Param("q") String q,
                                                 Pageable pageable);

    @Query("""
            SELECT l FROM Learner l
            WHERE lower(l.fullName) LIKE lower(concat('%', cast(:q as String), '%')) ESCAPE '\\'
               OR l.phone LIKE concat('%', cast(:q as String), '%') ESCAPE '\\'
            ORDER BY l.createdAt DESC
            """)
    List<Learner> quickSearch(@Param("q") String q, Pageable pageable);
}
