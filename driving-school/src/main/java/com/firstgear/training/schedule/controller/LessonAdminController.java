package com.firstgear.training.schedule.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.schedule.dto.request.BookLessonRequest;
import com.firstgear.training.schedule.dto.request.BookPlanRequest;
import com.firstgear.training.schedule.dto.request.CancelLessonRequest;
import com.firstgear.training.schedule.dto.request.ConfirmLessonRequest;
import com.firstgear.training.schedule.dto.request.GiveBackLessonRequest;
import com.firstgear.training.schedule.dto.request.MoveLessonRequest;
import com.firstgear.training.schedule.dto.request.PlanLessonsRequest;
import com.firstgear.training.schedule.dto.request.ReassignLessonRequest;
import com.firstgear.training.schedule.dto.response.BookingResultResponse;
import com.firstgear.training.schedule.dto.response.LessonDetailResponse;
import com.firstgear.training.schedule.dto.response.LessonPlanResponse;
import com.firstgear.training.schedule.dto.response.LessonSummaryResponse;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.service.BookingService;
import com.firstgear.training.schedule.service.LessonPlanService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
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

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('OWNER','STAFF')")
public class LessonAdminController {

    private final BookingService bookingService;
    private final LessonPlanService lessonPlanService;

    @GetMapping("/lessons")
    public PageResponse<LessonSummaryResponse> list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) LessonStatus status,
            @RequestParam(required = false) LessonKind kind,
            @RequestParam(required = false) UUID learnerId,
            @RequestParam(required = false) UUID instructorId,
            @RequestParam(required = false) UUID vehicleId,
            @RequestParam(required = false) ConfirmationStatus confirmation,
            Pageable pageable) {
        return bookingService.list(fromDate, toDate, status, kind, learnerId, instructorId, vehicleId, confirmation, pageable);
    }

    @GetMapping("/lessons/needs-attention")
    public List<LessonSummaryResponse> needsAttention() {
        return bookingService.needsAttention();
    }

    @GetMapping("/lessons/unconfirmed")
    public List<LessonSummaryResponse> unconfirmed(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return bookingService.unconfirmed(date);
    }

    @GetMapping("/lessons/{id}")
    public LessonDetailResponse getDetail(@PathVariable UUID id) {
        return bookingService.getDetail(id);
    }

    @PostMapping("/lessons")
    @ResponseStatus(HttpStatus.CREATED)
    public BookingResultResponse<LessonSummaryResponse> book(@Valid @RequestBody BookLessonRequest req) {
        return bookingService.bookByStaff(req);
    }

    @PostMapping("/lessons/{id}/move")
    public BookingResultResponse<LessonSummaryResponse> move(@PathVariable UUID id, @Valid @RequestBody MoveLessonRequest req) {
        return bookingService.moveByStaff(id, req);
    }

    @PostMapping("/lessons/{id}/cancel")
    public LessonSummaryResponse cancel(@PathVariable UUID id, @Valid @RequestBody CancelLessonRequest req) {
        return bookingService.cancelByStaff(id, req);
    }

    @PostMapping("/lessons/{id}/reassign")
    public LessonSummaryResponse reassign(@PathVariable UUID id, @Valid @RequestBody ReassignLessonRequest req) {
        return bookingService.reassign(id, req);
    }

    @PostMapping("/lessons/{id}/give-back")
    public LessonSummaryResponse giveBack(@PathVariable UUID id, @Valid @RequestBody GiveBackLessonRequest req) {
        return bookingService.giveBack(id, req);
    }

    @PostMapping("/lessons/{id}/confirm")
    public LessonSummaryResponse confirm(@PathVariable UUID id, @Valid @RequestBody ConfirmLessonRequest req) {
        return bookingService.confirmByStaff(id, req);
    }

    @PostMapping("/lesson-plans/preview")
    public LessonPlanResponse previewPlan(@Valid @RequestBody PlanLessonsRequest req) {
        return lessonPlanService.preview(req);
    }

    @PostMapping("/lesson-plans")
    @ResponseStatus(HttpStatus.CREATED)
    public LessonPlanResponse bookPlan(@Valid @RequestBody BookPlanRequest req) {
        return lessonPlanService.bookPlan(req);
    }
}
