package com.firstgear.finance.repository;

import com.firstgear.finance.dto.response.ReportShareSummaryResponse;
import com.firstgear.finance.entity.ReportShare;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface ReportShareRepository extends JpaRepository<ReportShare, UUID> {

    Optional<ReportShare> findByTokenHash(String tokenHash);

    @Query("""
            SELECT new com.firstgear.finance.dto.response.ReportShareSummaryResponse(
                r.id, r.title, r.reportType, r.periodFrom, r.periodTo,
                r.expiresAt, r.revokedAt, r.viewCount, r.createdByEmail, r.createdAt
            )
            FROM ReportShare r
            ORDER BY r.createdAt DESC
            """)
    Page<ReportShareSummaryResponse> findAllSummaries(Pageable pageable);

    @Modifying
    @Query("UPDATE ReportShare r SET r.viewCount = r.viewCount + 1, r.updatedAt = CURRENT_TIMESTAMP WHERE r.id = :id")
    int incrementViewCount(@Param("id") UUID id);
}
