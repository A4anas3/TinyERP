package com.firstgear.shared;

import com.firstgear.shared.entity.Notification;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.service.BridgeWhatsAppSender;
import com.firstgear.shared.service.EmailSender;
import com.firstgear.shared.service.LogOnlyWhatsAppSender;
import com.firstgear.shared.service.RoutingMessageSender;
import com.firstgear.shared.service.SmsSender;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BridgeWhatsAppSenderTest {

    private final List<String> bodies = new ArrayList<>();
    private final List<String> keys = new ArrayList<>();
    private final List<Notification> emails = new ArrayList<>();
    private int status = 200;
    private HttpServer bridge;

    @BeforeEach
    void startBridge() throws IOException {
        bridge = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        bridge.createContext("/api/send", exchange -> {
            bodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            keys.add(exchange.getRequestHeaders().getFirst("X-API-Key"));
            exchange.sendResponseHeaders(status, -1);
            exchange.close();
        });
        bridge.start();
    }

    @AfterEach
    void stopBridge() {
        bridge.stop(0);
    }

    @Test
    void sendsIndianNumberWithCountryCodeAndApiKey() {
        sender().send(notification(NotificationChannel.WHATSAPP, "098600 00008", null));

        assertThat(bodies).singleElement().asString()
                .contains("\"919860000008\"").contains("*Fee reminder*").contains("Please pay");
        assertThat(keys).containsExactly("test-key");
    }

    @Test
    void failureIsRetryableAndHidesThePhoneNumber() {
        status = 500;
        assertThatThrownBy(() -> sender().send(notification(NotificationChannel.WHATSAPP, "9860000008", null)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageNotContaining("9860000008");
    }

    @Test
    void rejectsUnusableNumberWithoutCallingTheBridge() {
        assertThatThrownBy(() -> sender().send(notification(NotificationChannel.WHATSAPP, "12345", null)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(bodies).isEmpty();
    }

    @Test
    void smsUsesWhatsAppWhenBridgeIsConfigured() {
        router(sender()).send(notification(NotificationChannel.SMS, "+91 98600 00008", "a@example.test"));

        assertThat(bodies).hasSize(1);
        assertThat(emails).isEmpty();
    }

    @Test
    void fallsBackToEmailWithoutPhoneOrBridge() {
        router(sender()).send(notification(NotificationChannel.WHATSAPP, null, "a@example.test"));
        router(new BridgeWhatsAppSender(new LogOnlyWhatsAppSender(), "", ""))
                .send(notification(NotificationChannel.SMS, "9860000008", "a@example.test"));

        assertThat(emails).hasSize(2);
        assertThat(bodies).isEmpty();
    }

    private BridgeWhatsAppSender sender() {
        String url = "http://127.0.0.1:" + bridge.getAddress().getPort() + "/";
        return new BridgeWhatsAppSender(new LogOnlyWhatsAppSender(), url, "test-key");
    }

    private RoutingMessageSender router(BridgeWhatsAppSender whatsApp) {
        EmailSender email = emails::add;
        SmsSender sms = notification -> {
            throw new AssertionError("No SMS provider is configured");
        };
        return new RoutingMessageSender(email, sms, whatsApp);
    }

    private static Notification notification(NotificationChannel channel, String phone, String email) {
        return Notification.builder()
                .channel(channel)
                .recipientPhone(phone)
                .recipientEmail(email)
                .templateCode("TEST")
                .title("Fee reminder")
                .body("Please pay your dues.")
                .build();
    }
}
