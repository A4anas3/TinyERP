package com.firstgear.training.schedule.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.schedule.dto.request.BookMyLessonRequest;
import com.firstgear.training.schedule.dto.request.CancelMyLessonRequest;
import com.firstgear.training.schedule.dto.request.MoveMyLessonRequest;
import com.firstgear.training.schedule.dto.request.UpdatePreferencesRequest;
import com.firstgear.training.schedule.dto.response.BookingResultResponse;
import com.firstgear.training.schedule.dto.response.MyFreeSlotResponse;
import com.firstgear.training.schedule.dto.response.MyLessonResponse;
import com.firstgear.training.schedule.dto.response.MyPackageResponse;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.service.BookingService;
import com.firstgear.training.schedule.service.PackageService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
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
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
@PreAuthorize("hasRole('LEARNER')")
public class MyLessonController {

    private final BookingService bookingService;
    private final PackageService packageService;

    @GetMapping("/slots")
    public List<MyFreeSlotResponse> mySlots(
            @RequestParam(required = false) TrainingVehicleType vehicleType,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) UUID instructorId) {
        return bookingService.findMySlots(vehicleType, from, to, instructorId);
    }

    @GetMapping("/lessons")
    public PageResponse<MyLessonResponse> myLessons(Pageable pageable) {
        return bookingService.myLessons(pageable);
    }

    @PostMapping("/lessons")
    @ResponseStatus(HttpStatus.CREATED)
    public BookingResultResponse<MyLessonResponse> book(@Valid @RequestBody BookMyLessonRequest req) {
        return bookingService.bookByLearner(req);
    }

    @PostMapping("/lessons/{id}/move")
    public BookingResultResponse<MyLessonResponse> move(@PathVariable UUID id, @Valid @RequestBody MoveMyLessonRequest req) {
        return bookingService.moveByLearner(id, req);
    }

    @PostMapping("/lessons/{id}/cancel")
    public MyLessonResponse cancel(@PathVariable UUID id, @Valid @RequestBody CancelMyLessonRequest req) {
        return bookingService.cancelByLearner(id, req);
    }

    @PostMapping("/lessons/{id}/confirm")
    public MyLessonResponse confirm(@PathVariable UUID id) {
        return bookingService.confirmByLearner(id);
    }

    @GetMapping("/packages")
    public List<MyPackageResponse> myPackages() {
        return packageService.listMyPackages();
    }

    @PatchMapping("/packages/{id}/preferences")
    public MyPackageResponse updatePreferences(@PathVariable UUID id, @Valid @RequestBody UpdatePreferencesRequest req) {
        return packageService.updateMyPreferences(id, req);
    }
}
