package com.firstgear.fleet.mapper;

import com.firstgear.shared.dto.response.SignedUrlResponse;
import com.firstgear.shared.service.FileStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Instant;

/**
 * Turns private storage paths into short-lived signed download links (F19).
 * Raw storage paths are never returned to the browser.
 */
@Component
@RequiredArgsConstructor
public class FleetFileUrls {

    private final FileStorageService fileStorageService;

    public SignedLink sign(String filePath) {
        if (filePath == null || filePath.isBlank()) {
            return SignedLink.EMPTY;
        }
        SignedUrlResponse signed = fileStorageService.createDownloadUrl(filePath);
        return new SignedLink(signed.url(), signed.expiresAt());
    }

    public record SignedLink(String url, Instant expiresAt) {
        public static final SignedLink EMPTY = new SignedLink(null, null);
    }
}
