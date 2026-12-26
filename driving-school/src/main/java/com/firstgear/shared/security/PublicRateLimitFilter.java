package com.firstgear.shared.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.dto.response.ErrorResponse;
import com.firstgear.shared.util.TraceIdFilter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory per-IP rate limiter for unauthenticated public endpoints (S17):
 * signing forms, shared reports, and signed file links.
 * Single-server only; move to Redis before running multiple replicas.
 */
public class PublicRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_SECONDS = 60L;
    private static final int MAX_TRACKED_IPS = 10_000;
    private static final List<String> PUBLIC_PREFIXES = List.of(
            "/api/v1/enrolment-forms",
            "/api/v1/shared-reports",
            "/api/v1/files/content"
    );

    private final boolean enabled;
    private final int maxRequestsPerMinute;
    private final ObjectMapper objectMapper;
    private final ConcurrentHashMap<String, WindowCounter> counters = new ConcurrentHashMap<>();

    public PublicRateLimitFilter(boolean enabled, int maxRequestsPerMinute, ObjectMapper objectMapper) {
        this.enabled = enabled;
        this.maxRequestsPerMinute = maxRequestsPerMinute <= 0 ? 60 : maxRequestsPerMinute;
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!enabled) {
            return true;
        }
        String path = request.getRequestURI();
        for (String prefix : PUBLIC_PREFIXES) {
            if (path.equals(prefix) || path.startsWith(prefix + "/")) {
                return false;
            }
        }
        return true;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        long nowEpoch = Instant.now().getEpochSecond();
        if (counters.size() > MAX_TRACKED_IPS) {
            evictExpired(nowEpoch);
        }
        String clientIp = request.getRemoteAddr();
        String key = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp;

        WindowCounter counter = counters.computeIfAbsent(key, k -> new WindowCounter(nowEpoch));
        long retryAfterSeconds = counter.incrementAndCheck(nowEpoch, maxRequestsPerMinute);
        if (retryAfterSeconds > 0) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds));
            ErrorResponse body = new ErrorResponse(
                    "RATE_LIMIT_EXCEEDED",
                    "Too many requests. Please try again later.",
                    List.of(),
                    TraceIdFilter.currentTraceId()
            );
            objectMapper.writeValue(response.getOutputStream(), body);
            return;
        }
        filterChain.doFilter(request, response);
    }

    private void evictExpired(long nowEpoch) {
        counters.entrySet().removeIf(entry -> nowEpoch - entry.getValue().windowStartEpoch() >= WINDOW_SECONDS);
    }

    private static final class WindowCounter {
        private long windowStartEpoch;
        private int count;

        private WindowCounter(long windowStartEpoch) {
            this.windowStartEpoch = windowStartEpoch;
            this.count = 0;
        }

        synchronized long windowStartEpoch() {
            return windowStartEpoch;
        }

        synchronized long incrementAndCheck(long nowEpoch, int limit) {
            if (nowEpoch - windowStartEpoch >= WINDOW_SECONDS) {
                windowStartEpoch = nowEpoch;
                count = 0;
            }
            count++;
            if (count > limit) {
                long remaining = WINDOW_SECONDS - (nowEpoch - windowStartEpoch);
                return Math.max(1L, remaining);
            }
            return 0L;
        }
    }
}
