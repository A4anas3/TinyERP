package com.firstgear.finance.repository;

import com.firstgear.finance.entity.ReportShare;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface ReportShareRepository extends JpaRepository<ReportShare, UUID> {

    Optional<ReportShare> findByTokenHash(String tokenHash);

    @Modifying
    @Query("UPDATE ReportShare r SET r.viewCount = r.viewCount + 1, r.updatedAt = CURRENT_TIMESTAMP WHERE r.id = :id")
    int incrementViewCount(@Param("id") UUID id);
}
