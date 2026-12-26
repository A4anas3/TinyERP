package com.firstgear.finance.repository;

import com.firstgear.finance.dto.response.DueResponse;
import com.firstgear.finance.entity.LearnerAccount;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LearnerAccountRepository extends JpaRepository<LearnerAccount, UUID> {

    Optional<LearnerAccount> findByLearnerId(UUID learnerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM LearnerAccount a WHERE a.learnerId = :learnerId")
    Optional<LearnerAccount> findByLearnerIdForUpdate(@Param("learnerId") UUID learnerId);

    @Query("SELECT a FROM LearnerAccount a WHERE LOWER(a.learnerEmail) = LOWER(:email)")
    Optional<LearnerAccount> findByLearnerEmailIgnoreCase(@Param("email") String email);

    @Query("SELECT a FROM LearnerAccount a WHERE a.learnerId = :learnerId AND LOWER(a.parentEmail) = LOWER(:parentEmail)")
    Optional<LearnerAccount> findByLearnerIdAndParentEmailIgnoreCase(
            @Param("learnerId") UUID learnerId,
            @Param("parentEmail") String parentEmail
    );

    @Query("""
            SELECT new com.firstgear.finance.dto.response.DueResponse(
                a.learnerId, a.learnerName, a.learnerPhone, a.courseName,
                a.totalBilled, a.totalPaid, a.totalDue, a.overdueAmount,
                a.nextDueOn, a.lastPaymentAt, a.needsSettlement
            )
            FROM LearnerAccount a
            WHERE a.totalDue > 0
              AND (LOWER(a.learnerName) LIKE :pattern
                   OR LOWER(COALESCE(a.learnerPhone, '')) LIKE :pattern)
            """)
    Page<DueResponse> findDues(@Param("pattern") String pattern, Pageable pageable);

    @Query("""
            SELECT new com.firstgear.finance.dto.response.DueResponse(
                a.learnerId, a.learnerName, a.learnerPhone, a.courseName,
                a.totalBilled, a.totalPaid, a.totalDue, a.overdueAmount,
                a.nextDueOn, a.lastPaymentAt, a.needsSettlement
            )
            FROM LearnerAccount a
            WHERE a.totalDue > 0
            ORDER BY a.overdueAmount DESC, a.totalDue DESC
            """)
    List<DueResponse> findTopDues(Pageable pageable);

    @Query("SELECT COALESCE(SUM(a.totalDue), 0) FROM LearnerAccount a WHERE a.totalDue > 0")
    BigDecimal sumTotalDue();

    @Query("SELECT COALESCE(SUM(a.overdueAmount), 0) FROM LearnerAccount a WHERE a.overdueAmount > 0")
    BigDecimal sumOverdueAmount();
}
