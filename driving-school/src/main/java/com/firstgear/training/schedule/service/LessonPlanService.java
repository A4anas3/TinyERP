package com.firstgear.training.schedule.service;

import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.dto.request.BookPlanRequest;
import com.firstgear.training.schedule.dto.request.PlanLessonsRequest;
import com.firstgear.training.schedule.dto.response.FreeSlotResponse;
import com.firstgear.training.schedule.dto.response.LessonPlanResponse;
import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Preview and bulk-book recurring lesson plans (step 6 of build order).
 * Each date in {@link #bookPlan} runs in its own REQUIRES_NEW transaction via BookingTx.
 */
@Service
@RequiredArgsConstructor
public class LessonPlanService {

    private final LessonPackageRepository packageRepository;
    private final SlotFinder slotFinder;
    private final BookingTx bookingTx;
    private final CurrentUserProvider currentUserProvider;

    @Transactional(readOnly = true)
    public LessonPlanResponse preview(PlanLessonsRequest req) {
        LessonPackage pkg = packageRepository.findById(req.packageId())
                .orElseThrow(() -> new ResourceNotFoundException("PACKAGE_NOT_FOUND", "Lesson package not found."));
        Set<Integer> allowedDays = new HashSet<>(req.daysOfWeek());
        List<LessonPlanResponse.PlannedDay> days = new ArrayList<>();
        LocalDate cursor = req.startOn();
        int safety = 0;

        while (days.size() < req.count() && safety < 90) {
            safety++;
            if (!allowedDays.contains(cursor.getDayOfWeek().getValue())) {
                cursor = cursor.plusDays(1);
                continue;
            }
            final Instant desired = BusinessTime.toInstant(cursor, req.preferredTime());
            List<FreeSlotResponse> slots = slotFinder.findSlots(
                    pkg, pkg.getVehicleType(), cursor, cursor, req.instructorId(), Boolean.TRUE.equals(req.womanOnly()) ? Boolean.TRUE : null,
                    null, true, false);
            FreeSlotResponse exact = slots.stream()
                    .filter(s -> s.fromAt().equals(desired))
                    .findFirst()
                    .orElse(null);
            if (exact != null && !exact.options().isEmpty()) {
                FreeSlotResponse.SlotOption opt = exact.options().get(0);
                days.add(new LessonPlanResponse.PlannedDay(
                        cursor, true, exact.fromAt(), exact.toAt(),
                        opt.instructorId(), opt.instructorName(),
                        opt.vehicleId(), opt.vehicleCode(), null, null, null
                ));
            } else {
                days.add(new LessonPlanResponse.PlannedDay(
                        cursor, false, null, null, null, null, null, null,
                        "No free slot at " + req.preferredTime(), null, null
                ));
            }
            cursor = cursor.plusDays(1);
        }
        return new LessonPlanResponse(pkg.getId(), days);
    }

    /** NO @Transactional intentionally — each slot runs in its own REQUIRES_NEW tx. */
    public LessonPlanResponse bookPlan(BookPlanRequest req) {
        String email = currentUserProvider.currentEmailOrNull();
        List<LessonPlanResponse.PlannedDay> results = new ArrayList<>();
        for (BookPlanRequest.SlotChoice choice : req.slots()) {
            LocalDate date = BusinessTime.toBusinessDate(choice.fromAt());
            try {
                BookingTx.TxBookingResult res = bookingTx.bookLesson(
                        req.packageId(), choice.fromAt(), choice.instructorId(), choice.vehicleId(),
                        req.acceptExtraCharge(), req.confirmedWithLearner(), null,
                        BookedVia.STAFF, email, true
                );
                results.add(new LessonPlanResponse.PlannedDay(
                        date, true, res.lesson().getFromAt(), res.lesson().getToAt(),
                        res.lesson().getInstructorId(), res.lesson().getInstructorName(),
                        res.lesson().getVehicleId(), res.lesson().getVehicleCode(),
                        null, res.lesson().getId(), res.lesson().getLessonNo()
                ));
            } catch (ConflictException | DataIntegrityViolationException ex) {
                results.add(new LessonPlanResponse.PlannedDay(
                        date, false, choice.fromAt(), null,
                        choice.instructorId(), null, choice.vehicleId(), null,
                        ex.getMessage(), null, null
                ));
            }
        }
        return new LessonPlanResponse(req.packageId(), results);
    }
}
