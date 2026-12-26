package com.odoo.auth.security;

import com.odoo.auth.exception.ApiErrorResponse;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * In-memory per-IP sliding-window rate limiter for credential and email-triggering endpoints.
 * Registered directly inside {@link SecurityConfig} (not as a Spring bean) so it executes once per request.
 *
 * <p>Client IP resolution uses {@link HttpServletRequest#getRemoteAddr()} by default. Set
 * {@code app.security.trust-forwarded-for=true} only when running strictly behind a trusted reverse
 * proxy that strips or overwrites client-supplied {@code X-Forwarded-For} headers.
 */
final class RateLimitFilter extends OncePerRequestFilter {

    private static final Duration WINDOW = Duration.ofMinutes(1);
    private static final int CLEANUP_INTERVAL = 256;
    private static final int CLEANUP_SIZE_THRESHOLD = 1024;

    private static final Set<String> RATE_LIMITED_PATHS = Set.of(
            "/auth/signup",
            "/auth/login",
            "/auth/forgot-password",
            "/auth/resend-verification"
    );

    private final int maxRequestsPerMinute;
    private final boolean trustForwardedFor;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    private final ConcurrentHashMap<String, Deque<Instant>> requestWindows = new ConcurrentHashMap<>();
    private final AtomicInteger checkCounter = new AtomicInteger();

    RateLimitFilter(
            int maxRequestsPerMinute,
            boolean trustForwardedFor,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        if (maxRequestsPerMinute <= 0) {
            throw new IllegalArgumentException("maxRequestsPerMinute must be positive");
        }
        this.maxRequestsPerMinute = maxRequestsPerMinute;
        this.trustForwardedFor = trustForwardedFor;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!HttpMethod.POST.matches(request.getMethod())) {
            return true;
        }
        return !RATE_LIMITED_PATHS.contains(normalizePath(request));
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        Instant now = clock.instant();
        Instant cutoff = now.minus(WINDOW);
        String clientIp = resolveClientIp(request);

        long[] retryAfterSeconds = {0L};
        boolean[] allowed = {false};

        requestWindows.compute(clientIp, (key, existing) -> {
            Deque<Instant> timestamps = existing != null ? existing : new ArrayDeque<>(maxRequestsPerMinute);
            pruneExpired(timestamps, cutoff);
            if (timestamps.size() >= maxRequestsPerMinute) {
                Instant oldest = timestamps.peekFirst();
                long waitSeconds = oldest == null
                        ? WINDOW.toSeconds()
                        : Math.max(1L, Duration.between(now, oldest.plus(WINDOW)).toSeconds() + 1L);
                retryAfterSeconds[0] = Math.min(WINDOW.toSeconds(), waitSeconds);
                allowed[0] = false;
                return timestamps;
            }
            timestamps.addLast(now);
            allowed[0] = true;
            return timestamps;
        });

        maybeCleanup(cutoff);

        if (!allowed[0]) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds[0]));
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            objectMapper.writeValue(
                    response.getOutputStream(),
                    ApiErrorResponse.of(HttpStatus.TOO_MANY_REQUESTS, "Too many requests. Please try again later.")
            );
            return;
        }

        filterChain.doFilter(request, response);
    }

    private void maybeCleanup(Instant cutoff) {
        if (requestWindows.size() < CLEANUP_SIZE_THRESHOLD) {
            return;
        }
        if ((checkCounter.incrementAndGet() % CLEANUP_INTERVAL) != 0) {
            return;
        }
        for (String key : requestWindows.keySet()) {
            requestWindows.computeIfPresent(key, (k, timestamps) -> {
                pruneExpired(timestamps, cutoff);
                return timestamps.isEmpty() ? null : timestamps;
            });
        }
    }

    private static void pruneExpired(Deque<Instant> timestamps, Instant cutoff) {
        while (!timestamps.isEmpty() && !timestamps.peekFirst().isAfter(cutoff)) {
            timestamps.removeFirst();
        }
    }

    private String resolveClientIp(HttpServletRequest request) {
        if (trustForwardedFor) {
            String forwardedFor = request.getHeader("X-Forwarded-For");
            if (forwardedFor != null && !forwardedFor.isBlank()) {
                int commaIndex = forwardedFor.indexOf(',');
                String firstHop = (commaIndex >= 0 ? forwardedFor.substring(0, commaIndex) : forwardedFor).trim();
                if (!firstHop.isEmpty()) {
                    return firstHop;
                }
            }
        }
        String remoteAddr = request.getRemoteAddr();
        return (remoteAddr == null || remoteAddr.isBlank()) ? "unknown" : remoteAddr;
    }

    private static String normalizePath(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String contextPath = request.getContextPath();
        String path = (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath))
                ? uri.substring(contextPath.length())
                : uri;
        while (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }
        return path;
    }
}
