package com.firstgear.fleet.mapper;

import com.firstgear.shared.dto.response.SignedUrlResponse;
import com.firstgear.shared.service.FileStorageService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.time.Instant;

/**
 * Turns private storage paths into short-lived absolute signed download links (F19).
 * Raw storage paths are never returned to the browser.
 */
@Component
public class FleetFileUrls {

    private final FileStorageService fileStorageService;
    private final String publicBaseUrl;

    public FleetFileUrls(
            FileStorageService fileStorageService,
            @Value("${app.public-base-url:}") String publicBaseUrl
    ) {
        this.fileStorageService = fileStorageService;
        this.publicBaseUrl = stripTrailingSlash(publicBaseUrl);
    }

    public SignedLink sign(String filePath) {
        if (filePath == null || filePath.isBlank()) {
            return SignedLink.EMPTY;
        }
        SignedUrlResponse signed = fileStorageService.createDownloadUrl(filePath);
        return new SignedLink(toAbsoluteUrl(signed.url()), signed.expiresAt());
    }

    private String toAbsoluteUrl(String url) {
        if (url == null || url.isBlank()) {
            return url;
        }
        if (url.startsWith("http://") || url.startsWith("https://")) {
            return url;
        }
        String normalizedPath = url.startsWith("/") ? url : "/" + url;
        if (!publicBaseUrl.isEmpty()) {
            return publicBaseUrl + normalizedPath;
        }
        if (RequestContextHolder.getRequestAttributes() != null) {
            try {
                String contextBase = stripTrailingSlash(
                        ServletUriComponentsBuilder.fromCurrentContextPath().build().toUriString()
                );
                if (!contextBase.isEmpty()) {
                    return contextBase + normalizedPath;
                }
            } catch (IllegalStateException ignored) {
                // Fall back to relative path outside servlet request context.
            }
        }
        return normalizedPath;
    }

    private static String stripTrailingSlash(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
    }

    public record SignedLink(String url, Instant expiresAt) {
        public static final SignedLink EMPTY = new SignedLink(null, null);
    }
}
