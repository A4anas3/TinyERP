package com.firstgear.training.progress.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.progress.dto.request.BookPlaceRequest;
import com.firstgear.training.progress.dto.response.MyClassResponse;
import com.firstgear.training.progress.entity.ClassSessionType;
import com.firstgear.training.progress.service.ClassService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/me")
public class MyClassController {

    private final ClassService classService;

    public MyClassController(ClassService classService) {
        this.classService = classService;
    }

    @GetMapping("/classes")
    @PreAuthorize("hasRole('LEARNER')")
    public PageResponse<MyClassResponse> list(
            @RequestParam(required = false) ClassSessionType sessionType,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return classService.listMyClasses(sessionType, from, to, pageable);
    }

    @PostMapping("/classes/{id}/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('LEARNER')")
    public MyClassResponse book(
            @PathVariable UUID id,
            @RequestBody(required = false) BookPlaceRequest request
    ) {
        return classService.bookForMe(id, request);
    }

    @PostMapping("/class-bookings/{id}/cancel")
    @PreAuthorize("hasRole('LEARNER')")
    public MyClassResponse cancel(@PathVariable UUID id) {
        return classService.cancelMyBooking(id);
    }
}
