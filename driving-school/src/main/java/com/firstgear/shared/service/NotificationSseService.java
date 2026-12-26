package com.firstgear.shared.service;

import com.firstgear.shared.dto.response.NotificationResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Manages Server-Sent Events (SSE) streams for connected staff/owner clients
 * to receive URGENT in-app notifications in real time.
 */
@Service
public class NotificationSseService {

    private static final Logger log = LoggerFactory.getLogger(NotificationSseService.class);

    private final List<SseEmitter> staffEmitters = new CopyOnWriteArrayList<>();
    private final long timeoutMs;

    public NotificationSseService(@Value("${app.notifications.sse-timeout-ms:1800000}") long timeoutMs) {
        this.timeoutMs = timeoutMs;
    }

    public SseEmitter subscribeStaff() {
        SseEmitter emitter = new SseEmitter(timeoutMs);
        staffEmitters.add(emitter);
        emitter.onCompletion(() -> staffEmitters.remove(emitter));
        emitter.onTimeout(() -> {
            emitter.complete();
            staffEmitters.remove(emitter);
        });
        emitter.onError(ex -> staffEmitters.remove(emitter));
        try {
            emitter.send(SseEmitter.event().name("connected").data("ok"));
        } catch (IOException ex) {
            staffEmitters.remove(emitter);
        }
        return emitter;
    }

    public void pushUrgent(NotificationResponse notification) {
        if (staffEmitters.isEmpty()) {
            return;
        }
        for (SseEmitter emitter : staffEmitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("urgent-notification")
                        .id(notification.id() != null ? notification.id().toString() : "")
                        .data(notification));
            } catch (IOException | IllegalStateException ex) {
                log.debug("Removing disconnected SSE emitter");
                staffEmitters.remove(emitter);
            }
        }
    }
}
