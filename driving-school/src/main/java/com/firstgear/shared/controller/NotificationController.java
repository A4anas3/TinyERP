package com.firstgear.shared.controller;

import com.firstgear.shared.dto.response.NotificationResponse;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.NotificationSseService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final NotificationSseService sseService;

    public NotificationController(NotificationService notificationService,
                                  NotificationSseService sseService) {
        this.notificationService = notificationService;
        this.sseService = sseService;
    }

    @GetMapping
    public PageResponse<NotificationResponse> listMine(
            @RequestParam(defaultValue = "false") boolean unreadOnly,
            @PageableDefault(size = 20) Pageable pageable) {
        return notificationService.listMine(unreadOnly, pageable);
    }

    @PostMapping("/{id}/read")
    public NotificationResponse markRead(@PathVariable UUID id) {
        return notificationService.markRead(id);
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public SseEmitter streamUrgentAlerts() {
        return sseService.subscribeStaff();
    }
}
