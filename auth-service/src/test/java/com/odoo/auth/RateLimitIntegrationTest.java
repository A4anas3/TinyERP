package com.odoo.auth;

import com.odoo.auth.support.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import java.util.Map;

import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RateLimitIntegrationTest extends AbstractIntegrationTest {

    @Test
    void sixthLoginAttemptWithinMinuteFromSameIpReturns429WhileOtherIpAllowed() throws Exception {
        String attackerIp = "198.51.100.77";
        String otherIp = "198.51.100.78";
        String body = toJson(Map.of("email", "nobody@example.com", "password", "WrongPassword123!"));

        for (int i = 1; i <= 5; i++) {
            mockMvc.perform(post("/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body)
                            .with(req -> {
                                req.setRemoteAddr(attackerIp);
                                return req;
                            }))
                    .andExpect(status().isUnauthorized());
        }

        // 6th attempt from same IP -> 429 Too Many Requests with Retry-After header and standard error body.
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body)
                        .header("X-Forwarded-For", "203.0.113.99") // Must be ignored when trust-forwarded-for=false
                        .with(req -> {
                            req.setRemoteAddr(attackerIp);
                            return req;
                        }))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.status", is(429)))
                .andExpect(jsonPath("$.error", is("Too Many Requests")))
                .andExpect(jsonPath("$.message", notNullValue()))
                .andExpect(jsonPath("$.timestamp", notNullValue()));

        // A different client IP is unaffected.
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body)
                        .with(req -> {
                            req.setRemoteAddr(otherIp);
                            return req;
                        }))
                .andExpect(status().isUnauthorized());
    }
}
