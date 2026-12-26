package com.firstgear.learner.repository;

import com.firstgear.learner.entity.Enrolment;
import com.firstgear.learner.entity.EnrolmentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EnrolmentRepository extends JpaRepository<Enrolment, UUID> {

    Optional<Enrolment> findByFormTokenHash(String formTokenHash);

    List<Enrolment> findByLearnerIdOrderByCreatedAtDesc(UUID learnerId);

    boolean existsByLearnerIdAndCourseCodeAndStatusIn(UUID learnerId,
                                                      String courseCode,
                                                      Collection<EnrolmentStatus> statuses);

    boolean existsByLearnerIdAndCourseCodeAndStatusInAndIdNot(UUID learnerId,
                                                              String courseCode,
                                                              Collection<EnrolmentStatus> statuses,
                                                              UUID excludeId);

    boolean existsByLearnerIdAndStatusIn(UUID learnerId, Collection<EnrolmentStatus> statuses);

    List<Enrolment> findByLearnerIdAndStatusOrderByActivatedAtDesc(UUID learnerId, EnrolmentStatus status);

    @Query("""
            SELECT e FROM Enrolment e
            WHERE (:status IS NULL OR e.status = :status)
              AND (:filterByLearner = false OR e.learnerId = :learnerId)
              AND (cast(:courseCode as String) IS NULL OR e.courseCode = cast(:courseCode as String))
              AND (cast(:q as String) IS NULL
                   OR lower(e.learnerName) LIKE lower(concat('%', cast(:q as String), '%')) ESCAPE '\\'
                   OR lower(e.enrolmentNo) LIKE lower(concat('%', cast(:q as String), '%')) ESCAPE '\\'
                   OR e.learnerPhone LIKE concat('%', cast(:q as String), '%') ESCAPE '\\')
            """)
    Page<Enrolment> search(@Param("status") EnrolmentStatus status,
                           @Param("filterByLearner") boolean filterByLearner,
                           @Param("learnerId") UUID learnerId,
                           @Param("courseCode") String courseCode,
                           @Param("q") String q,
                           Pageable pageable);
}
