package com.firstgear.training.schedule.controller;

import com.firstgear.training.schedule.dto.request.CloseLessonRequest;
import com.firstgear.training.schedule.dto.request.NoShowRequest;
import com.firstgear.training.schedule.dto.request.StartLessonRequest;
import com.firstgear.training.schedule.dto.response.LessonSummaryResponse;
import com.firstgear.training.schedule.service.LessonDayService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/lessons")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('OWNER','STAFF','INSTRUCTOR')")
public class LessonDayController {

    private final LessonDayService lessonDayService;

    @PostMapping("/{id}/start")
    public LessonSummaryResponse start(@PathVariable UUID id, @Valid @RequestBody(required = false) StartLessonRequest req) {
        return lessonDayService.start(id, req);
    }

    @PostMapping("/{id}/close")
    public LessonSummaryResponse close(@PathVariable UUID id, @Valid @RequestBody(required = false) CloseLessonRequest req) {
        return lessonDayService.close(id, req);
    }

    @PostMapping("/{id}/no-show")
    public LessonSummaryResponse noShow(@PathVariable UUID id, @Valid @RequestBody(required = false) NoShowRequest req) {
        return lessonDayService.noShow(id, req);
    }
}
