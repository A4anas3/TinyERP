package com.firstgear.fleet.mapper;

import com.firstgear.shared.dto.response.SignedUrlResponse;
import com.firstgear.shared.service.FileStorageService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class FleetFileUrlsTest {

    @Test
    void usesConfiguredPublicBaseUrlForRelativeSignedUrl() {
        FileStorageService storage = mock(FileStorageService.class);
        when(storage.createDownloadUrl("vehicle/rc.pdf")).thenReturn(
                new SignedUrlResponse("/api/v1/files/content/tok123", "vehicle/rc.pdf", Instant.now().plusSeconds(300), "GET")
        );

        FleetFileUrls urls = new FleetFileUrls(storage, "https://api.firstgear.in/");
        FleetFileUrls.SignedLink link = urls.sign("vehicle/rc.pdf");

        assertThat(link.url()).isEqualTo("https://api.firstgear.in/api/v1/files/content/tok123");
    }

    @Test
    void derivesAbsoluteUrlFromCurrentRequestWhenBaseUrlNotConfigured() {
        FileStorageService storage = mock(FileStorageService.class);
        when(storage.createDownloadUrl("vehicle/puc.pdf")).thenReturn(
                new SignedUrlResponse("/api/v1/files/content/tok456", "vehicle/puc.pdf", Instant.now().plusSeconds(300), "GET")
        );

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setScheme("http");
        request.setServerName("localhost");
        request.setServerPort(8082);
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        try {
            FleetFileUrls urls = new FleetFileUrls(storage, "");
            FleetFileUrls.SignedLink link = urls.sign("vehicle/puc.pdf");

            assertThat(link.url()).isEqualTo("http://localhost:8082/api/v1/files/content/tok456");
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }
}
