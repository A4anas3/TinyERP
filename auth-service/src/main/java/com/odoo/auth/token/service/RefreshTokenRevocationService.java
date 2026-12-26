package com.odoo.auth.token.service;

import com.odoo.auth.token.repository.RefreshTokenRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Separate Spring bean for refresh-token revocation that must commit independently of any caller
 * transaction (for example, when reuse detection subsequently fails the request with HTTP 401).
 */
@Service
public class RefreshTokenRevocationService {

    private final RefreshTokenRepository refreshTokenRepository;

    public RefreshTokenRevocationService(RefreshTokenRepository refreshTokenRepository) {
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int revokeAllForUser(UUID userId) {
        return refreshTokenRepository.revokeAllByUserId(userId);
    }
}
