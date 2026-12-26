package com.firstgear.training.schedule.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.schedule.dto.response.ChildLessonResponse;
import com.firstgear.training.schedule.service.BookingService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/me/children")
@RequiredArgsConstructor
@PreAuthorize("hasRole('PARENT')")
public class ChildLessonController {

    private final BookingService bookingService;

    @GetMapping("/{learnerId}/lessons")
    public PageResponse<ChildLessonResponse> childLessons(@PathVariable UUID learnerId, Pageable pageable) {
        return bookingService.childLessons(learnerId, pageable);
    }
}
