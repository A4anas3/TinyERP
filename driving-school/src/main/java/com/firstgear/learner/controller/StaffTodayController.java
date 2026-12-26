package com.firstgear.learner.controller;

import com.firstgear.learner.dto.response.StaffTodayResponse;
import com.firstgear.learner.service.StaffTodayService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/staff/today")
@PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
public class StaffTodayController {

    private final StaffTodayService staffTodayService;

    public StaffTodayController(StaffTodayService staffTodayService) {
        this.staffTodayService = staffTodayService;
    }

    @GetMapping
    public StaffTodayResponse getToday() {
        return staffTodayService.getToday();
    }
}
