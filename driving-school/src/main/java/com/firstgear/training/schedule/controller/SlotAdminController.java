package com.firstgear.training.schedule.controller;

import com.firstgear.training.schedule.dto.response.FreeSlotResponse;
import com.firstgear.training.schedule.dto.response.TimetableResponse;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.service.BookingService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('OWNER','STAFF')")
public class SlotAdminController {

    private final BookingService bookingService;

    @GetMapping("/slots")
    public List<FreeSlotResponse> findSlots(
            @RequestParam(required = false) UUID learnerId,
            @RequestParam(required = false) TrainingVehicleType vehicleType,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) UUID instructorId,
            @RequestParam(required = false) Boolean womanOnly,
            @RequestParam(required = false) Boolean pickup) {
        return bookingService.findStaffSlots(learnerId, vehicleType, from, to, instructorId, womanOnly, pickup);
    }

    @GetMapping("/timetable")
    public TimetableResponse timetable(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return bookingService.timetable(date);
    }
}
