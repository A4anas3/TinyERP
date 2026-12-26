package com.firstgear.shared.service;

import com.firstgear.shared.entity.Notification;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.Map;

/**
 * Sends WhatsApp messages through the whatsapp-server bridge when app.whatsapp.bridge-url is set.
 * Without a URL it stays unavailable and the log-only fallback is used.
 * Never logs phone numbers, message bodies, or the API key.
 */
@Slf4j
@Component
@Primary
public class BridgeWhatsAppSender implements WhatsAppSender {

    private static final String INDIA_COUNTRY_CODE = "91";

    private final LogOnlyWhatsAppSender fallback;
    private final RestClient restClient;

    public BridgeWhatsAppSender(LogOnlyWhatsAppSender fallback,
                                @Value("${app.whatsapp.bridge-url:}") String bridgeUrl,
                                @Value("${app.whatsapp.api-key:}") String apiKey) {
        this.fallback = fallback;
        if (bridgeUrl == null || bridgeUrl.isBlank()) {
            this.restClient = null;
            return;
        }
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(20));
        RestClient.Builder builder = RestClient.builder()
                .baseUrl(bridgeUrl.trim().replaceAll("/+$", ""))
                .requestFactory(requestFactory);
        if (apiKey != null && !apiKey.isBlank()) {
            builder.defaultHeader("X-API-Key", apiKey.trim());
        }
        this.restClient = builder.build();
    }

    @Override
    public boolean isProviderAvailable() {
        return restClient != null;
    }

    @Override
    public void send(Notification notification) {
        if (restClient == null) {
            fallback.send(notification);
            return;
        }
        String recipient = toWhatsAppNumber(notification.getRecipientPhone());
        String title = notification.getTitle();
        String message = title == null || title.isBlank()
                ? notification.getBody()
                : "*" + title.trim() + "*\n" + notification.getBody();
        try {
            restClient.post()
                    .uri("/api/send")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("recipient", recipient, "message", message))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException ex) {
            // The exception text is saved as last_error. Keep the phone number and bridge response out of it.
            throw new IllegalStateException(
                    "WhatsApp bridge did not accept the message (" + ex.getClass().getSimpleName() + ")");
        }
        log.info("WHATSAPP_SENT [notificationId={}, template={}, refType={}, refId={}]",
                notification.getId(), notification.getTemplateCode(),
                notification.getRefType(), notification.getRefId());
    }

    /** WhatsApp needs digits with a country code. Bare 10-digit numbers are Indian. */
    static String toWhatsAppNumber(String phone) {
        String digits = phone == null ? "" : phone.replaceAll("\\D", "").replaceFirst("^0+", "");
        if (digits.length() == 10) {
            return INDIA_COUNTRY_CODE + digits;
        }
        if (digits.length() < 11 || digits.length() > 15) {
            throw new IllegalArgumentException("Recipient phone number is missing or not valid for WhatsApp");
        }
        return digits;
    }
}
