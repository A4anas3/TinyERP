package com.firstgear.training.schedule.service;

import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.dto.response.FreeSlotResponse;
import com.firstgear.training.schedule.dto.response.MyFreeSlotResponse;
import com.firstgear.training.schedule.entity.BookableVehicle;
import com.firstgear.training.schedule.entity.CalendarHold;
import com.firstgear.training.schedule.entity.HoldPersonType;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.InstructorGender;
import com.firstgear.training.schedule.entity.InstructorLeave;
import com.firstgear.training.schedule.entity.InstructorRate;
import com.firstgear.training.schedule.entity.InstructorShift;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.entity.VehicleBlock;
import com.firstgear.training.schedule.repository.BookableVehicleRepository;
import com.firstgear.training.schedule.repository.CalendarHoldRepository;
import com.firstgear.training.schedule.repository.InstructorLeaveRepository;
import com.firstgear.training.schedule.repository.InstructorRateRepository;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.InstructorShiftRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.repository.VehicleBlockRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * In-memory slot calculator using a constant number of DB queries regardless of day count (rules 20-29).
 */
@Service
@RequiredArgsConstructor
public class SlotFinder {

    private static final DateTimeFormatter OFFSET_FMT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private final TrainingSettings settings;
    private final SlotRanker ranker;
    private final InstructorRepository instructorRepository;
    private final InstructorRateRepository rateRepository;
    private final InstructorShiftRepository shiftRepository;
    private final InstructorLeaveRepository leaveRepository;
    private final CalendarHoldRepository holdRepository;
    private final BookableVehicleRepository vehicleRepository;
    private final VehicleBlockRepository blockRepository;
    private final LessonRepository lessonRepository;

    @Transactional(readOnly = true)
    public List<FreeSlotResponse> findSlots(LessonPackage pkg,
                                            TrainingVehicleType vehicleType,
                                            LocalDate fromDate,
                                            LocalDate toDate,
                                            UUID onlyInstructorId,
                                            Boolean womanOnlyOverride,
                                            Boolean pickupOverride,
                                            boolean staffRequest,
                                            boolean ignoreNotice) {
        if (toDate.isBefore(fromDate)) {
            throw new BadRequestException("INVALID_DATE_RANGE", "to date cannot be before from date.");
        }
        if (ChronoUnit.DAYS.between(fromDate, toDate) >= 7) {
            throw new BadRequestException("DATE_RANGE_TOO_LARGE", "Slot search supports at most 7 days at a time.");
        }

        LocalTime openTime = settings.openTime();
        LocalTime closeTime = settings.closeTime();
        int stepMin = settings.slotStepMinutes();
        int beforeBuf = settings.pickupBufferBeforeMin();
        int afterBuf = settings.pickupBufferAfterMin();
        int minNotice = ignoreNotice || staffRequest ? 0 : settings.bookingMinNoticeMinutes();
        Set<LocalDate> closedDates = settings.closedDates();
        Instant now = Instant.now();
        Instant earliestStart = now.plus(Duration.ofMinutes(minNotice));

        TrainingVehicleType type = pkg != null ? pkg.getVehicleType() : (vehicleType != null ? vehicleType : TrainingVehicleType.CAR);
        int lessonMinutes = pkg != null ? pkg.getLessonMinutes() : settings.defaultLessonMinutes(type);
        boolean pickup = pickupOverride != null ? pickupOverride : (pkg != null && pkg.isPickupRequired());
        boolean womanOnly = womanOnlyOverride != null ? womanOnlyOverride : (pkg != null && pkg.isWantsWomanInstructor());
        int bufBefore = pickup ? beforeBuf : 0;
        int bufAfter = pickup ? afterBuf : 0;

        UUID learnerId = pkg != null ? pkg.getLearnerId() : null;
        UUID usualInstructorId = pkg != null ? pkg.getUsualInstructorId() : null;
        UUID usualVehicleId = pkg != null ? pkg.getUsualVehicleId() : null;
        Set<String> preferredDays = parsePreferredDays(pkg);
        LocalTime prefFrom = pkg != null ? pkg.getPreferredTimeFrom() : null;
        LocalTime prefTo = pkg != null ? pkg.getPreferredTimeTo() : null;

        // Constant number of bulk queries (rule 29 & test 27):
        Instant rangeStart = BusinessTime.toInstant(fromDate, LocalTime.MIN);
        Instant rangeEnd = BusinessTime.toInstant(toDate.plusDays(1), LocalTime.MIN);

        List<Instructor> allInstructors = instructorRepository.findByActiveTrueOrderByCodeAsc();
        List<Instructor> candidates = allInstructors.stream()
                .filter(i -> i.canTeach(type))
                .filter(i -> !womanOnly || i.getGender() == InstructorGender.FEMALE)
                .filter(i -> onlyInstructorId == null || onlyInstructorId.equals(i.getId()))
                .toList();
        if (candidates.isEmpty()) {
            return List.of();
        }
        List<UUID> instructorIds = candidates.stream().map(Instructor::getId).toList();

        List<BookableVehicle> vehicles = vehicleRepository.findByVehicleTypeAndBookableTrueOrderByCodeAsc(type);
        if (vehicles.isEmpty()) {
            return List.of();
        }
        List<UUID> vehicleIds = vehicles.stream().map(BookableVehicle::getVehicleId).toList();

        Map<UUID, List<InstructorRate>> ratesByInstr = groupRates(
                rateRepository.findRatesForInstructorsUpTo(instructorIds, toDate));
        Map<UUID, List<InstructorShift>> shiftsByInstr = groupShifts(
                shiftRepository.findForInstructorsInDateRange(instructorIds, fromDate, toDate));
        Map<UUID, List<InstructorLeave>> leavesByInstr = groupLeaves(
                leaveRepository.findActiveOverlapping(instructorIds, rangeStart, rangeEnd));
        List<CalendarHold> allHolds = holdRepository.findOverlapping(rangeStart, rangeEnd);
        Map<UUID, List<CalendarHold>> instrHolds = new HashMap<>();
        List<CalendarHold> learnerHolds = new ArrayList<>();
        for (CalendarHold h : allHolds) {
            if (h.getPersonType() == HoldPersonType.INSTRUCTOR) {
                instrHolds.computeIfAbsent(h.getPersonId(), k -> new ArrayList<>()).add(h);
            } else if (learnerId != null && learnerId.equals(h.getPersonId())) {
                learnerHolds.add(h);
            }
        }
        Map<UUID, List<VehicleBlock>> blocksByVeh = groupBlocks(
                blockRepository.findActiveOverlapping(vehicleIds, rangeStart, rangeEnd));

        List<Lesson> occupying = lessonRepository.findOccupyingInRange(rangeStart, rangeEnd);
        Map<UUID, Map<LocalDate, List<Lesson>>> instrDayLessons = new HashMap<>();
        Map<UUID, List<Lesson>> vehLessons = new HashMap<>();
        List<Lesson> learnerLessons = new ArrayList<>();
        for (Lesson l : occupying) {
            if (l.getInstructorId() != null) {
                instrDayLessons
                        .computeIfAbsent(l.getInstructorId(), k -> new HashMap<>())
                        .computeIfAbsent(l.getLessonOn(), k -> new ArrayList<>())
                        .add(l);
            }
            if (l.getVehicleId() != null) {
                vehLessons.computeIfAbsent(l.getVehicleId(), k -> new ArrayList<>()).add(l);
            }
            if (learnerId != null && learnerId.equals(l.getLearnerId())) {
                learnerLessons.add(l);
            }
        }

        Set<UUID> taughtBefore = learnerId == null
                ? Set.of()
                : new HashSet<>(lessonRepository.findInstructorIdsWhoTaughtLearner(learnerId));

        // Precompute instructor daily busy minutes
        Map<UUID, Map<LocalDate, Integer>> instrDayMinutes = new HashMap<>();
        for (var e : instrDayLessons.entrySet()) {
            Map<LocalDate, Integer> dayMap = new HashMap<>();
            for (var d : e.getValue().entrySet()) {
                int sum = 0;
                for (Lesson l : d.getValue()) {
                    sum += (int) Duration.between(l.getBusyFromAt(), l.getBusyToAt()).toMinutes();
                }
                dayMap.put(d.getKey(), sum);
            }
            instrDayMinutes.put(e.getKey(), dayMap);
        }

        List<FreeSlotResponse> results = new ArrayList<>();
        int totalBusyMinutes = bufBefore + lessonMinutes + bufAfter;

        for (LocalDate date = fromDate; !date.isAfter(toDate); date = date.plusDays(1)) {
            if (closedDates.contains(date)) {
                continue;
            }
            LocalDate currentDate = date;
            boolean dayMatchesPref = preferredDays.isEmpty()
                    || preferredDays.contains(currentDate.getDayOfWeek().name().substring(0, 3));

            for (LocalTime startTime = openTime; !startTime.plusMinutes(lessonMinutes).isAfter(closeTime);
                 startTime = startTime.plusMinutes(stepMin)) {
                LocalTime endTime = startTime.plusMinutes(lessonMinutes);
                LocalTime busyStart = startTime.minusMinutes(bufBefore);
                LocalTime busyEnd = endTime.plusMinutes(bufAfter);
                if (busyStart.isBefore(openTime) || busyEnd.isAfter(closeTime) || busyStart.isAfter(startTime) || busyEnd.isBefore(endTime)) {
                    continue;
                }
                Instant fromAt = BusinessTime.toInstant(currentDate, startTime);
                if (fromAt.isBefore(earliestStart)) {
                    continue;
                }
                Instant toAt = BusinessTime.toInstant(currentDate, endTime);
                Instant busyFromAt = fromAt.minus(Duration.ofMinutes(bufBefore));
                Instant busyToAt = toAt.plus(Duration.ofMinutes(bufAfter));

                // Check learner clash / hold
                if (learnerBusy(learnerLessons, learnerHolds, fromAt, toAt)) {
                    continue;
                }

                // Collect free vehicles for this slot
                List<BookableVehicle> freeVehicles = new ArrayList<>();
                for (BookableVehicle v : vehicles) {
                    if (!vehicleBlocked(blocksByVeh.get(v.getVehicleId()), busyFromAt, busyToAt)
                            && !vehicleBusy(vehLessons.get(v.getVehicleId()), busyFromAt, busyToAt)) {
                        freeVehicles.add(v);
                    }
                }
                if (freeVehicles.isEmpty()) {
                    continue;
                }

                // Evaluate every candidate instructor
                List<SlotRanker.RankedCandidate> options = new ArrayList<>();
                for (Instructor instr : candidates) {
                    if (!hasRateOn(ratesByInstr.get(instr.getId()), currentDate)) {
                        continue;
                    }
                    List<InstructorShift> instrShifts = shiftsByInstr.getOrDefault(instr.getId(), List.of());
                    if (!InstructorService.fitsInShifts(instrShifts, currentDate, busyFromAt, busyToAt)) {
                        continue;
                    }
                    if (onLeave(leavesByInstr.get(instr.getId()), busyFromAt, busyToAt)) {
                        continue;
                    }
                    if (hasHold(instrHolds.get(instr.getId()), busyFromAt, busyToAt)) {
                        continue;
                    }
                    List<Lesson> dayLessons = instrDayLessons
                            .getOrDefault(instr.getId(), Map.of())
                            .getOrDefault(currentDate, List.of());
                    if (instructorBusy(dayLessons, busyFromAt, busyToAt)) {
                        continue;
                    }
                    int usedMin = instrDayMinutes.getOrDefault(instr.getId(), Map.of()).getOrDefault(currentDate, 0);
                    if (usedMin + totalBusyMinutes > instr.getMaxMinutesPerDay()) {
                        continue;
                    }
                    boolean noHole = ranker.leavesNoSmallHole(dayLessons, busyFromAt, busyToAt);
                    // Pick the best vehicle for this instructor (prefer usual car)
                    BookableVehicle bestVehicle = pickBestVehicle(freeVehicles, usualVehicleId);
                    int score = ranker.score(instr, bestVehicle, usualInstructorId, usualVehicleId, taughtBefore, noHole);
                    options.add(new SlotRanker.RankedCandidate(instr, bestVehicle, score, usedMin, noHole));
                }

                if (options.isEmpty()) {
                    continue;
                }
                options.sort(ranker.comparator());
                boolean timeMatchesPref = (prefFrom == null || !startTime.isBefore(prefFrom))
                        && (prefTo == null || !endTime.isAfter(prefTo));
                boolean matchesPref = dayMatchesPref && timeMatchesPref;
                boolean recommended = matchesPref && options.get(0).noSmallHole();

                List<FreeSlotResponse.SlotOption> slotOptions = options.stream()
                        .limit(5)
                        .map(c -> new FreeSlotResponse.SlotOption(
                                c.instructor().getId(),
                                c.instructor().getCode(),
                                c.instructor().getFullName(),
                                c.instructor().getGender() == InstructorGender.FEMALE,
                                c.vehicle().getVehicleId(),
                                c.vehicle().getCode(),
                                c.vehicle().getRegistrationNo(),
                                c.score()
                        ))
                        .toList();
                results.add(new FreeSlotResponse(
                        fromAt,
                        toAt,
                        pickup ? busyFromAt : null,
                        recommended,
                        matchesPref,
                        slotOptions
                ));
            }
        }
        return results;
    }

    @Transactional(readOnly = true)
    public List<MyFreeSlotResponse> findMySlots(LessonPackage pkg,
                                                LocalDate fromDate,
                                                LocalDate toDate,
                                                UUID instructorId) {
        LocalDate maxDate = BusinessTime.today().plusDays(settings.bookingDaysAhead());
        LocalDate clampedTo = toDate.isAfter(maxDate) ? maxDate : toDate;
        if (clampedTo.isBefore(fromDate)) {
            return List.of();
        }
        return findSlots(pkg, pkg.getVehicleType(), fromDate, clampedTo, instructorId, null, null, false, false).stream()
                .map(s -> {
                    List<MyFreeSlotResponse.InstructorOption> instructors = s.options().stream()
                            .map(o -> new MyFreeSlotResponse.InstructorOption(o.instructorId(), o.instructorName(), o.woman()))
                            .toList();
                    return new MyFreeSlotResponse(
                            s.fromAt(), s.toAt(), s.pickupAt(),
                            s.recommended(), s.matchesPreference(), instructors
                    );
                })
                .toList();
    }

    /**
     * Returns up to 5 nearest alternative free start times formatted with IST offset for SLOT_TAKEN responses.
     */
    @Transactional(readOnly = true)
    public List<String> findAlternativeStartTimes(LessonPackage pkg,
                                                  TrainingVehicleType vehicleType,
                                                  Instant desiredFromAt,
                                                  int limit) {
        LocalDate day = BusinessTime.toBusinessDate(desiredFromAt);
        LocalDate from = day.isBefore(BusinessTime.today()) ? BusinessTime.today() : day;
        LocalDate to = from.plusDays(2);
        List<FreeSlotResponse> slots = findSlots(pkg, vehicleType, from, to, null, null, null, true, true);
        return slots.stream()
                .filter(s -> !s.fromAt().equals(desiredFromAt))
                .sorted(Comparator.comparingLong(s -> Math.abs(Duration.between(desiredFromAt, s.fromAt()).toMinutes())))
                .limit(limit)
                .map(s -> OFFSET_FMT.format(s.fromAt().atZone(BusinessTime.ZONE_ID)))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<FreeSlotResponse> findAlternativeSlotDetails(LessonPackage pkg, Instant desiredFromAt, int limit) {
        LocalDate day = BusinessTime.toBusinessDate(desiredFromAt);
        LocalDate from = day.isBefore(BusinessTime.today()) ? BusinessTime.today() : day;
        LocalDate to = from.plusDays(2);
        List<FreeSlotResponse> slots = findSlots(pkg, pkg.getVehicleType(), from, to, null, null, null, true, true);
        return slots.stream()
                .filter(s -> !s.fromAt().equals(desiredFromAt))
                .sorted(Comparator.comparingLong(s -> Math.abs(Duration.between(desiredFromAt, s.fromAt()).toMinutes())))
                .limit(limit)
                .toList();
    }

    private static BookableVehicle pickBestVehicle(List<BookableVehicle> free, UUID usualVehicleId) {
        if (usualVehicleId != null) {
            for (BookableVehicle v : free) {
                if (usualVehicleId.equals(v.getVehicleId())) {
                    return v;
                }
            }
        }
        return free.get(0);
    }

    private static boolean hasRateOn(List<InstructorRate> rates, LocalDate date) {
        if (rates == null || rates.isEmpty()) {
            return false;
        }
        for (InstructorRate r : rates) {
            if (!r.getFromDate().isAfter(date)) {
                return true;
            }
        }
        return false;
    }

    private static boolean onLeave(List<InstructorLeave> leaves, Instant start, Instant end) {
        if (leaves == null) {
            return false;
        }
        for (InstructorLeave l : leaves) {
            if (l.overlaps(start, end)) {
                return true;
            }
        }
        return false;
    }

    private static boolean hasHold(List<CalendarHold> holds, Instant start, Instant end) {
        if (holds == null) {
            return false;
        }
        for (CalendarHold h : holds) {
            if (h.overlaps(start, end)) {
                return true;
            }
        }
        return false;
    }

    private static boolean vehicleBlocked(List<VehicleBlock> blocks, Instant start, Instant end) {
        if (blocks == null) {
            return false;
        }
        for (VehicleBlock b : blocks) {
            if (b.overlaps(start, end)) {
                return true;
            }
        }
        return false;
    }

    private static boolean vehicleBusy(List<Lesson> lessons, Instant start, Instant end) {
        if (lessons == null) {
            return false;
        }
        for (Lesson l : lessons) {
            if (l.getBusyFromAt().isBefore(end) && l.getBusyToAt().isAfter(start)) {
                return true;
            }
        }
        return false;
    }

    private static boolean instructorBusy(List<Lesson> lessons, Instant start, Instant end) {
        if (lessons == null) {
            return false;
        }
        for (Lesson l : lessons) {
            if (l.getBusyFromAt().isBefore(end) && l.getBusyToAt().isAfter(start)) {
                return true;
            }
        }
        return false;
    }

    private static boolean learnerBusy(List<Lesson> lessons, List<CalendarHold> holds, Instant start, Instant end) {
        for (Lesson l : lessons) {
            if (l.getFromAt().isBefore(end) && l.getToAt().isAfter(start)) {
                return true;
            }
        }
        for (CalendarHold h : holds) {
            if (h.overlaps(start, end)) {
                return true;
            }
        }
        return false;
    }

    private static Set<String> parsePreferredDays(LessonPackage pkg) {
        if (pkg == null || pkg.getPreferredDays() == null || pkg.getPreferredDays().length == 0) {
            return Set.of();
        }
        Set<String> out = new HashSet<>();
        for (String d : pkg.getPreferredDays()) {
            if (d != null && d.trim().length() >= 3) {
                out.add(d.trim().toUpperCase(Locale.ROOT).substring(0, 3));
            }
        }
        return out;
    }

    private static Map<UUID, List<InstructorRate>> groupRates(List<InstructorRate> list) {
        Map<UUID, List<InstructorRate>> map = new HashMap<>();
        for (InstructorRate r : list) {
            map.computeIfAbsent(r.getInstructorId(), k -> new ArrayList<>()).add(r);
        }
        return map;
    }

    private static Map<UUID, List<InstructorShift>> groupShifts(List<InstructorShift> list) {
        Map<UUID, List<InstructorShift>> map = new HashMap<>();
        for (InstructorShift s : list) {
            map.computeIfAbsent(s.getInstructorId(), k -> new ArrayList<>()).add(s);
        }
        return map;
    }

    private static Map<UUID, List<InstructorLeave>> groupLeaves(List<InstructorLeave> list) {
        Map<UUID, List<InstructorLeave>> map = new HashMap<>();
        for (InstructorLeave l : list) {
            map.computeIfAbsent(l.getInstructorId(), k -> new ArrayList<>()).add(l);
        }
        return map;
    }

    private static Map<UUID, List<VehicleBlock>> groupBlocks(List<VehicleBlock> list) {
        Map<UUID, List<VehicleBlock>> map = new HashMap<>();
        for (VehicleBlock b : list) {
            map.computeIfAbsent(b.getVehicleId(), k -> new ArrayList<>()).add(b);
        }
        return map;
    }
}
