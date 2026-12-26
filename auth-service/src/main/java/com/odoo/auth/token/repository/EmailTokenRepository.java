package com.odoo.auth.token.repository;

import com.odoo.auth.token.entity.EmailToken;
import com.odoo.auth.token.entity.EmailTokenType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface EmailTokenRepository extends JpaRepository<EmailToken, UUID> {

    Optional<EmailToken> findByTokenHash(String tokenHash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT et FROM EmailToken et WHERE et.tokenHash = :tokenHash AND et.type = :type")
    Optional<EmailToken> findByTokenHashAndTypeForUpdate(
            @Param("tokenHash") String tokenHash,
            @Param("type") EmailTokenType type);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE EmailToken et
            SET et.usedAt = :now
            WHERE et.user.id = :userId
              AND et.type = :type
              AND et.usedAt IS NULL
            """)
    int invalidateUnusedTokensByUserIdAndType(
            @Param("userId") UUID userId,
            @Param("type") EmailTokenType type,
            @Param("now") Instant now);
}
