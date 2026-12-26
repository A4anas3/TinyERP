package com.firstgear.shared;

import com.firstgear.shared.config.JwtProperties;
import com.firstgear.shared.dto.response.ErrorResponse;
import com.firstgear.shared.exception.GlobalExceptionHandler;
import com.firstgear.shared.service.SettingService;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class Wp1SecuritySettingsErrorsTest extends IntegrationTestBase {

    @Autowired
    private SettingService settingService;

    @Autowired
    private GlobalExceptionHandler globalExceptionHandler;

    @BeforeEach
    void resetSettingCache() {
        settingService.clearCache();
    }

    @Test
    void s8_invalidSortFieldReturns400AndValidSortReturns200() throws Exception {
        mockMvc.perform(get("/api/v1/notifications?sort=nonExistentField,asc")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@example.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SORT_FIELD"));

        mockMvc.perform(get("/api/v1/notifications?sort=createdAt,asc")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@example.test")))
                .andExpect(status().isOk());
    }

    @Test
    void s10_settingsRejectInvalidValuesAndAcceptValidNormalizedValues() throws Exception {
        long openVersion = settingVersion("open_time");
        mockMvc.perform(patch("/api/v1/settings/open_time")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"banana\",\"version\":" + openVersion + "}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SETTING_VALUE"));

        long gstVersion = settingVersion("gst_rate_percent");
        mockMvc.perform(patch("/api/v1/settings/gst_rate_percent")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"abc\",\"version\":" + gstVersion + "}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SETTING_VALUE"));

        mockMvc.perform(patch("/api/v1/settings/gst_rate_percent")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"150\",\"version\":" + gstVersion + "}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SETTING_VALUE"));

        long modeVersion = settingVersion("ll_check_mode");
        mockMvc.perform(patch("/api/v1/settings/ll_check_mode")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"MAYBE\",\"version\":" + modeVersion + "}"))
                .andExpect(status().isBadRequest());

        long boolVersion = settingVersion("price_includes_gst");
        mockMvc.perform(patch("/api/v1/settings/price_includes_gst")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"yes\",\"version\":" + boolVersion + "}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/v1/settings/open_time")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"21:00\",\"version\":" + openVersion + "}"))
                .andExpect(status().isBadRequest());

        long gstinVersion = settingVersion("school_gstin");
        mockMvc.perform(patch("/api/v1/settings/school_gstin")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"NOTAGSTIN\",\"version\":" + gstinVersion + "}"))
                .andExpect(status().isBadRequest());

        // Valid update normalizes value
        mockMvc.perform(patch("/api/v1/settings/ll_check_mode")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"block\",\"version\":" + modeVersion + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.settingValue").value("BLOCK"));

        // Restore default for other tests
        long updatedModeVersion = settingVersion("ll_check_mode");
        mockMvc.perform(patch("/api/v1/settings/ll_check_mode")
                        .header("Authorization", TestTokens.bearer("OWNER", "owner@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"settingValue\":\"WARN\",\"version\":" + updatedModeVersion + "}"))
                .andExpect(status().isOk());
    }

    @Test
    void s20_settingServiceCachesReadsAndEvictsOnUpdate() {
        String initial = settingService.getString("school_name", "fallback");
        assertThat(initial).isEmpty();

        // Direct DB mutation is not visible while cached
        jdbcTemplate.update("UPDATE common.setting SET setting_value = 'DirectDB' WHERE setting_key = 'school_name'");
        assertThat(settingService.getString("school_name", "fallback")).isEmpty();

        // Clearing cache reveals the new DB value
        settingService.clearCache();
        assertThat(settingService.getString("school_name", "fallback")).isEqualTo("DirectDB");

        // Updating through SettingService immediately evicts cache
        long version = settingVersion("school_name");
        settingService.update("school_name",
                new com.firstgear.shared.dto.request.UpdateSettingRequest("FirstGear Pune", version));
        assertThat(settingService.getString("school_name", "fallback")).isEqualTo("FirstGear Pune");

        // Restore blank
        long v2 = settingVersion("school_name");
        settingService.update("school_name",
                new com.firstgear.shared.dto.request.UpdateSettingRequest("", v2));
    }

    @Test
    void s17_publicEndpointRateLimitsAfterBurstAndReturns429() throws Exception {
        int tooManyCount = 0;
        for (int i = 0; i < 200; i++) {
            int status = mockMvc.perform(get("/api/v1/enrolment-forms/rate-limit-test-token")
                            .with(req -> {
                                req.setRemoteAddr("198.51.100.42");
                                return req;
                            }))
                    .andReturn().getResponse().getStatus();
            if (status == 429) {
                tooManyCount++;
            }
        }
        assertThat(tooManyCount).isGreaterThan(0);

        mockMvc.perform(get("/api/v1/enrolment-forms/rate-limit-test-token")
                        .with(req -> {
                            req.setRemoteAddr("198.51.100.42");
                            return req;
                        }))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("RATE_LIMIT_EXCEEDED"));
    }

    @Test
    void s18_apiDocsDisabledOutsideDevProfile() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/swagger-ui.html"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void s19_sampleValidationEndpointRemovedWhileHealthMeRemains() throws Exception {
        mockMvc.perform(post("/api/v1/samples/validate")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Test\",\"email\":\"t@example.test\"}"))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/health/me")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@example.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("staff@example.test"));
    }

    @Test
    void s21_illegalArgumentDoesNotLeakInternalMessage() {
        ResponseEntity<ErrorResponse> resp = globalExceptionHandler.handleIllegalArgument(
                new IllegalArgumentException("secret internal java detail /var/private/key.pem"));
        assertThat(resp.getStatusCode().value()).isEqualTo(400);
        assertThat(resp.getBody()).isNotNull();
        assertThat(resp.getBody().message()).isEqualTo("Invalid request argument.");
        assertThat(resp.getBody().message()).doesNotContain("secret");
    }

    @Test
    void d7_allowedOriginsParsesCommaSeparatedValuesAndAllowsConfiguredOrigin() throws Exception {
        JwtProperties props = new JwtProperties(
                "", "http://iss", "", "roles", "secret",
                List.of("http://localhost:3000, http://100.85.230.18:5173 , http://localhost:3000"),
                Map.of());
        assertThat(props.allowedOrigins())
                .containsExactly("http://localhost:3000", "http://100.85.230.18:5173");

        for (String origin : List.of("http://localhost:3000", "http://localhost:5173")) {
            mockMvc.perform(options("/api/v1/courses")
                            .header("Origin", origin)
                            .header("Access-Control-Request-Method", "GET"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Access-Control-Allow-Origin", origin));
        }
    }

    private long settingVersion(String key) {
        Long version = jdbcTemplate.queryForObject(
                "SELECT version FROM common.setting WHERE setting_key = ?", Long.class, key);
        return version == null ? 0L : version;
    }
}
