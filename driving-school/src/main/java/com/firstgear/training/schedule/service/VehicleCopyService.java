package com.firstgear.training.schedule.service;

import com.firstgear.shared.event.VehicleAvailableAgain;
import com.firstgear.shared.event.VehicleSaved;
import com.firstgear.shared.event.VehicleUnavailable;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.dto.response.BookableVehicleResponse;
import com.firstgear.training.schedule.entity.BookableVehicle;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonChangeAction;
import com.firstgear.training.schedule.entity.LessonChangeLog;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.entity.VehicleBlock;
import com.firstgear.training.schedule.mapper.TrainingMapper;
import com.firstgear.training.schedule.repository.BookableVehicleRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.repository.VehicleBlockRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class VehicleCopyService {

    private final BookableVehicleRepository vehicleRepository;
    private final VehicleBlockRepository blockRepository;
    private final LessonRepository lessonRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final TrainingMapper mapper;
    private final ApplicationEventPublisher eventPublisher;

    /**
     * Rule 8: updates live vehicle copy. Ignores events older than saved_at.
     * Cars without dual control and RETIRED vehicles are never bookable.
     */
    @Transactional
    public void onVehicleSaved(VehicleSaved event) {
        if (event.vehicleId() == null) {
            return;
        }
        Instant savedAt = event.savedAt() != null ? event.savedAt() : Instant.now();
        BookableVehicle v = vehicleRepository.findByVehicleId(event.vehicleId()).orElse(null);
        if (v != null && v.getSavedAt() != null && savedAt.isBefore(v.getSavedAt())) {
            log.debug("Ignoring stale VehicleSaved for vehicleId={} savedAt={}", event.vehicleId(), savedAt);
            return;
        }
        TrainingVehicleType type = "SCOOTER".equalsIgnoreCase(event.vehicleType())
                ? TrainingVehicleType.SCOOTER
                : TrainingVehicleType.CAR;
        String status = event.status() == null ? "AVAILABLE" : event.status().trim().toUpperCase(Locale.ROOT);
        boolean bookable = !"RETIRED".equals(status) && (type == TrainingVehicleType.SCOOTER || event.dualControl());

        if (v == null) {
            v = BookableVehicle.builder()
                    .vehicleId(event.vehicleId())
                    .code(event.code())
                    .registrationNo(event.registrationNo())
                    .vehicleType(type)
                    .make(event.make())
                    .model(event.model())
                    .transmission(event.transmission())
                    .dualControl(event.dualControl())
                    .status(status)
                    .bookable(bookable)
                    .savedAt(savedAt)
                    .build();
        } else {
            v.setCode(event.code());
            v.setRegistrationNo(event.registrationNo());
            v.setVehicleType(type);
            v.setMake(event.make());
            v.setModel(event.model());
            v.setTransmission(event.transmission());
            v.setDualControl(event.dualControl());
            v.setStatus(status);
            v.setBookable(bookable);
            v.setSavedAt(savedAt);
        }
        vehicleRepository.save(v);
    }

    /**
     * Rules 9 and 47: saves/updates block and marks overlapping BOOKED lessons NEEDS_REASSIGNMENT.
     * NEVER touches IN_PROGRESS lessons. Publishes internal ReassignmentRequestedEvent for AFTER_COMMIT processing.
     */
    @Transactional
    public void onVehicleUnavailable(VehicleUnavailable event) {
        if (event.vehicleId() == null || event.sourceRef() == null || event.sourceRef().isBlank()) {
            return;
        }
        // Lock the vehicle row if present (lock hierarchy level 2)
        BookableVehicle vehicle = vehicleRepository.findByVehicleIdForUpdate(event.vehicleId()).orElse(null);
        Instant fromAt = event.fromAt() != null ? event.fromAt() : Instant.now();
        Instant untilAt = event.untilAt();
        if (untilAt != null && !untilAt.isAfter(fromAt)) {
            untilAt = fromAt.plusSeconds(60);
        }
        String code = event.vehicleCode() != null ? event.vehicleCode() : (vehicle != null ? vehicle.getCode() : null);

        VehicleBlock block = blockRepository.findByVehicleIdAndSourceRef(event.vehicleId(), event.sourceRef())
                .orElseGet(() -> VehicleBlock.builder()
                        .vehicleId(event.vehicleId())
                        .vehicleCode(code)
                        .sourceRef(event.sourceRef())
                        .build());
        block.setVehicleCode(code);
        block.setReason(event.reason());
        block.setFromAt(fromAt);
        block.setUntilAt(untilAt);
        block.setRemovedAt(null);
        blockRepository.save(block);

        // Lock and detach overlapping BOOKED lessons only (TEST_DAY first per rule 66!)
        List<Lesson> affected = untilAt == null
                ? lessonRepository.findBookedForVehicleFrom(event.vehicleId(), fromAt)
                : lessonRepository.findBookedForVehicleOverlapping(event.vehicleId(), fromAt, untilAt);

        UUID breakdownId = parseBreakdownId(event.sourceRef());
        List<UUID> affectedIds = new ArrayList<>();
        Instant now = Instant.now();
        for (Lesson lesson : affected) {
            String oldVehicle = lesson.getVehicleCode();
            lesson.setStatus(LessonStatus.NEEDS_REASSIGNMENT);
            lesson.setVehicleId(null);
            lesson.setVehicleCode(null);
            lesson.setRegistrationNo(null);
            lesson.setAttentionReason(event.reason() != null ? event.reason() : (oldVehicle + " unavailable"));
            lesson.setAttentionRef(event.sourceRef());
            lessonRepository.save(lesson);

            changeLogRepository.save(LessonChangeLog.builder()
                    .lessonId(lesson.getId())
                    .lessonNo(lesson.getLessonNo())
                    .action(LessonChangeAction.NEEDS_REASSIGNMENT)
                    .oldValue(oldVehicle)
                    .newValue(null)
                    .reason(event.reason())
                    .sourceRef(event.sourceRef())
                    .doneByEmail(null)
                    .doneAt(now)
                    .build());
            affectedIds.add(lesson.getId());
        }
        lessonRepository.flush();

        // Even if affectedIds is empty, for BREAKDOWN we may still need to emit updated totals if extended (rule 24/49)
        if (!affectedIds.isEmpty() || breakdownId != null) {
            eventPublisher.publishEvent(new ReassignmentRequestedEvent(
                    affectedIds,
                    ReassignmentRequestedEvent.MODE_VEHICLE_LOST,
                    event.sourceRef(),
                    null,
                    breakdownId,
                    event.vehicleId(),
                    event.reason(),
                    null
            ));
        }
    }

    /**
     * Rule 10: removes ONLY the block with this sourceRef.
     */
    @Transactional
    public void onVehicleAvailableAgain(VehicleAvailableAgain event) {
        if (event.vehicleId() == null || event.sourceRef() == null) {
            return;
        }
        vehicleRepository.findByVehicleIdForUpdate(event.vehicleId());
        blockRepository.findByVehicleIdAndSourceRef(event.vehicleId(), event.sourceRef()).ifPresent(block -> {
            block.setRemovedAt(event.availableFromAt() != null ? event.availableFromAt() : Instant.now());
            blockRepository.save(block);
        });
    }

    @Transactional(readOnly = true)
    public List<BookableVehicleResponse> listVehicles(TrainingVehicleType type, LocalDate date) {
        List<BookableVehicle> vehicles = type == null
                ? vehicleRepository.findAllByOrderByCodeAsc()
                : vehicleRepository.findByVehicleTypeOrderByCodeAsc(type);
        if (vehicles.isEmpty()) {
            return List.of();
        }
        LocalDate target = date == null ? BusinessTime.today() : date;
        Instant dayStart = BusinessTime.toInstant(target, LocalTime.MIN);
        Instant dayEnd = BusinessTime.toInstant(target.plusDays(1), LocalTime.MIN);
        List<UUID> ids = vehicles.stream().map(BookableVehicle::getVehicleId).toList();
        List<VehicleBlock> blocks = blockRepository.findActiveOverlapping(ids, dayStart, dayEnd);
        Map<UUID, VehicleBlock> blockByVehicle = new HashMap<>();
        for (VehicleBlock b : blocks) {
            blockByVehicle.putIfAbsent(b.getVehicleId(), b);
        }
        return vehicles.stream()
                .map(v -> mapper.toBookableVehicleResponse(v, blockByVehicle.get(v.getVehicleId())))
                .toList();
    }

    public static UUID parseBreakdownId(String sourceRef) {
        if (sourceRef == null || !sourceRef.startsWith("BREAKDOWN:")) {
            return null;
        }
        try {
            return UUID.fromString(sourceRef.substring("BREAKDOWN:".length()).trim());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
