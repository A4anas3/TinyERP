package com.firstgear.fleet;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.fleet.dto.request.AddFineRequest;
import com.firstgear.fleet.dto.request.AddFuelRequest;
import com.firstgear.fleet.dto.request.AddUsageRequest;
import com.firstgear.fleet.dto.request.AddVehicleDocumentRequest;
import com.firstgear.fleet.dto.request.CompleteServiceRequest;
import com.firstgear.fleet.dto.request.PlanServiceRequest;
import com.firstgear.fleet.dto.request.ReportBreakdownRequest;
import com.firstgear.fleet.dto.request.ResolveBreakdownRequest;
import com.firstgear.fleet.dto.request.RetireVehicleRequest;
import com.firstgear.fleet.dto.request.UpdateBreakdownRepairCostRequest;
import com.firstgear.fleet.dto.request.UpdateFineRequest;
import com.firstgear.fleet.dto.request.UpdateFuelRequest;
import com.firstgear.fleet.dto.response.BreakdownResponse;
import com.firstgear.fleet.dto.response.FineResponse;
import com.firstgear.fleet.dto.response.FuelResponse;
import com.firstgear.fleet.dto.response.ServiceResponse;
import com.firstgear.fleet.dto.response.VehicleDetailResponse;
import com.firstgear.fleet.dto.response.VehicleDocumentResponse;
import com.firstgear.fleet.entity.Breakdown;
import com.firstgear.fleet.entity.FineTraceStatus;
import com.firstgear.fleet.entity.FuelType;
import com.firstgear.fleet.entity.FuelUnit;
import com.firstgear.fleet.entity.ServiceStatus;
import com.firstgear.fleet.entity.ServiceType;
import com.firstgear.fleet.entity.TransmissionType;
import com.firstgear.fleet.entity.UsagePurpose;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleDocType;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.entity.VehicleType;
import com.firstgear.fleet.entity.VehicleUsageLog;
import com.firstgear.fleet.listener.TrainingEventListener;
import com.firstgear.fleet.repository.BreakdownRepository;
import com.firstgear.fleet.repository.FuelLogRepository;
import com.firstgear.fleet.repository.VehicleDocumentRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.fleet.repository.VehicleUsageLogRepository;
import com.firstgear.fleet.service.BreakdownService;
import com.firstgear.fleet.service.FleetScheduler;
import com.firstgear.fleet.service.FleetStartupInitializer;
import com.firstgear.fleet.service.FleetTimeUtils;
import com.firstgear.fleet.service.FuelLogService;
import com.firstgear.fleet.service.ServiceRecordService;
import com.firstgear.fleet.service.TrafficFineService;
import com.firstgear.fleet.service.VehicleDocumentService;
import com.firstgear.fleet.service.VehicleService;
import com.firstgear.fleet.service.VehicleUsageLogService;
import com.firstgear.shared.api.TrainingApi;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.event.LessonStarted;
import com.firstgear.shared.event.VehicleAvailableAgain;
import com.firstgear.shared.event.VehicleCostRecorded;
import com.firstgear.shared.event.VehicleSaved;
import com.firstgear.shared.event.VehicleUnavailable;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@RecordApplicationEvents
class FleetFixesIntegrationTest extends IntegrationTestBase {

    @MockitoBean private TrainingApi trainingApi;

    @Autowired private ObjectMapper objectMapper;
    @Autowired private VehicleRepository vehicleRepository;
    @Autowired private VehicleDocumentRepository documentRepository;
    @Autowired private FuelLogRepository fuelLogRepository;
    @Autowired private BreakdownRepository breakdownRepository;
    @Autowired private VehicleUsageLogRepository usageLogRepository;
    @Autowired private VehicleService vehicleService;
    @Autowired private VehicleDocumentService documentService;
    @Autowired private ServiceRecordService serviceRecordService;
    @Autowired private FuelLogService fuelLogService;
    @Autowired private BreakdownService breakdownService;
    @Autowired private TrafficFineService trafficFineService;
    @Autowired private VehicleUsageLogService usageLogService;
    @Autowired private FleetScheduler fleetScheduler;
    @Autowired private FleetStartupInitializer startupInitializer;
    @Autowired private TrainingEventListener trainingEventListener;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private ApplicationEvents events;

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(String role, String email, String name) {
        String token = TestTokens.token(role, email);
        Jwt.Builder builder = Jwt.withTokenValue(token)
                .header("alg", "HS256")
                .subject(UUID.randomUUID().toString())
                .claim("email", email)
                .claim("roles", List.of(role))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600));
        if (name != null) {
            builder.claim("name", name);
        }
        SecurityContextHolder.getContext().setAuthentication(
                new JwtAuthenticationToken(builder.build(), List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    private Vehicle createVehicle(int odometerKm, LocalDate insuranceExpiresOn) {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        Vehicle v = Vehicle.builder()
                .code("FX-" + suffix)
                .registrationNo("MH12F" + suffix)
                .vehicleType(VehicleType.CAR)
                .make("Suzuki")
                .model("Swift")
                .fuelType(FuelType.PETROL)
                .transmission(TransmissionType.MANUAL)
                .dualControl(true)
                .status(VehicleStatus.AVAILABLE)
                .odometerKm(odometerKm)
                .insuranceExpiresOn(insuranceExpiresOn)
                .breakdownCount(0)
                .build();
        v.setCreatedByEmail("test@firstgear.local");
        return vehicleRepository.save(v);
    }

    // --- X3, X4, X5, L38, sort & size ---

    @Test
    void x3_x4_x5_l38_listEndpointsWorkWithAllFilterCombinationsAndEscapeLike() throws Exception {
        Vehicle v = createVehicle(10000, FleetTimeUtils.today().plusMonths(6));
        authenticateAs("STAFF", "staff@example.test", "Staff");
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        fuelLogService.addFuel(v.getId(), new AddFuelRequest(
                now.minus(2, ChronoUnit.HOURS), new BigDecimal("10.00"), FuelUnit.LITRE,
                new BigDecimal("1000.00"), 10050, "Staff", null));
        usageLogService.addManualUsage(v.getId(), new AddUsageRequest(
                UsagePurpose.OTHER, now.minus(3, ChronoUnit.HOURS), now.minus(2, ChronoUnit.HOURS),
                "Driver A", 10000, 10020));
        String staffBearer = TestTokens.bearer("STAFF", "staff@example.test");

        // X3: no filter, single filters, all filters
        mockMvc.perform(get("/api/v1/vehicles").header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").isNumber());
        mockMvc.perform(get("/api/v1/vehicles").param("vehicleType", "CAR").header("Authorization", staffBearer))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/vehicles").param("search", v.getCode()).header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        mockMvc.perform(get("/api/v1/vehicles")
                        .param("vehicleType", "CAR")
                        .param("status", "AVAILABLE")
                        .param("dualControl", "true")
                        .param("search", "FX-")
                        .param("size", "100000")
                        .header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(100));
        // L38: LIKE wildcards are escaped
        mockMvc.perform(get("/api/v1/vehicles").param("search", "%").header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
        mockMvc.perform(get("/api/v1/vehicles").param("search", "_").header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
        // Bad sort field returns 400
        mockMvc.perform(get("/api/v1/vehicles").param("sortBy", "nonExistent").header("Authorization", staffBearer))
                .andExpect(status().isBadRequest());

        // X4: fuel list with no filter, from only, to only, both
        mockMvc.perform(get("/api/v1/vehicles/{id}/fuel", v.getId()).header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        mockMvc.perform(get("/api/v1/vehicles/{id}/fuel", v.getId())
                        .param("from", now.minus(4, ChronoUnit.HOURS).toString())
                        .header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        mockMvc.perform(get("/api/v1/vehicles/{id}/fuel", v.getId())
                        .param("to", now.toString())
                        .header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        mockMvc.perform(get("/api/v1/vehicles/{id}/fuel", v.getId())
                        .param("from", now.minus(4, ChronoUnit.HOURS).toString())
                        .param("to", now.toString())
                        .header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));

        // X5: usage list with no filter, purpose, from, to, all
        mockMvc.perform(get("/api/v1/vehicles/{id}/usage", v.getId()).header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        mockMvc.perform(get("/api/v1/vehicles/{id}/usage", v.getId())
                        .param("purpose", "OTHER")
                        .header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        mockMvc.perform(get("/api/v1/vehicles/{id}/usage", v.getId())
                        .param("from", now.minus(4, ChronoUnit.HOURS).toString())
                        .param("to", now.toString())
                        .param("purpose", "OTHER")
                        .header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
    }

    // --- F6, F20, F1, F3 ---

    @Test
    void f6_instructorCanFetchVehicleOptionsOnly() throws Exception {
        Vehicle retired = createVehicle(1000, FleetTimeUtils.today().plusMonths(6));
        retired.setStatus(VehicleStatus.RETIRED);
        vehicleRepository.save(retired);

        String instBearer = TestTokens.bearer("INSTRUCTOR", "inst@example.test");
        String learnerBearer = TestTokens.bearer("LEARNER", "learner@example.test");

        mockMvc.perform(get("/api/v1/vehicles/options").header("Authorization", instBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(18)))
                .andExpect(jsonPath("$[0].id").exists())
                .andExpect(jsonPath("$[0].code").exists())
                .andExpect(jsonPath("$[0].registrationNo").exists())
                .andExpect(jsonPath("$[0].chassisNo").doesNotExist());

        mockMvc.perform(get("/api/v1/vehicles/options").header("Authorization", learnerBearer))
                .andExpect(status().isForbidden());
    }

    @Test
    void f20_startupPublishesVehicleSavedForAllSeededVehicles() {
        events.clear();
        int count = startupInitializer.publishAllVehicles();
        assertThat(count).isEqualTo(18);
        assertThat(events.stream(VehicleSaved.class).count()).isEqualTo(18);
    }

    @Test
    void f1_retireBlockedWhenTrainingApiReportsFutureLessons() {
        authenticateAs("OWNER", "owner@example.test", "Owner");
        Vehicle v = createVehicle(5000, FleetTimeUtils.today().plusMonths(6));
        when(trainingApi.hasFutureLessons(v.getId())).thenReturn(true);

        assertThatThrownBy(() -> vehicleService.retireVehicle(v.getId(),
                new RetireVehicleRequest("Sold", v.getVersion())))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("future lessons");
    }

    @Test
    void f3_missingInsuranceIsTreatedAsExpired() {
        Vehicle noInsurance = createVehicle(5000, null);
        events.clear();
        int flagged = fleetScheduler.runInsuranceExpiryCheck(FleetTimeUtils.today());
        assertThat(flagged).isGreaterThanOrEqualTo(1);
        assertThat(events.stream(VehicleUnavailable.class)
                .anyMatch(e -> e.sourceRef().equals("INSURANCE:" + noInsurance.getId()) && e.untilAt() == null))
                .isTrue();

        List<String> reasons = vehicleService.computeActiveBlockReasons(noInsurance);
        assertThat(reasons).contains("INSURANCE_EXPIRED");
        assertThat(vehicleService.getDashboard().insuranceExpiredCount()).isGreaterThanOrEqualTo(1);
    }

    // --- F22, F23, F24 ---

    @Test
    void f22_f23_f24_serviceStatusRulesPlannedDatesAndBlockedReasonInList() throws Exception {
        authenticateAs("STAFF", "staff@example.test", "Staff");
        Vehicle v = createVehicle(10000, FleetTimeUtils.today().plusMonths(6));
        Vehicle expiredV = createVehicle(10000, FleetTimeUtils.today().minusDays(2));
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);

        ServiceResponse planned = serviceRecordService.planService(v.getId(), new PlanServiceRequest(
                ServiceType.SCHEDULED, null, "ABC Garage", "9999999999",
                now.minus(1, ChronoUnit.HOURS), now.plus(3, ChronoUnit.HOURS), 10000));

        // F24: active planned service & expired insurance appear in list blockedReason
        String staffBearer = TestTokens.bearer("STAFF", "staff@example.test");
        mockMvc.perform(get("/api/v1/vehicles").param("search", v.getCode()).header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].blockedReason", containsString("PLANNED_SERVICE")));
        mockMvc.perform(get("/api/v1/vehicles").param("search", expiredV.getCode()).header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].status").value("AVAILABLE"))
                .andExpect(jsonPath("$.items[0].blockedReason", containsString("INSURANCE_EXPIRED")));

        // F22: omitting status while editing cost keeps PLANNED
        ServiceResponse costEdited = serviceRecordService.updateService(planned.id(), new CompleteServiceRequest(
                null, null, null, null, null, null, null, new BigDecimal("1200.00"), null, null, null, planned.version()));
        assertThat(costEdited.status()).isEqualTo(ServiceStatus.PLANNED);

        // F23: skipping straight from PLANNED to DONE is refused
        assertThatThrownBy(() -> serviceRecordService.updateService(costEdited.id(), new CompleteServiceRequest(
                ServiceStatus.DONE, null, null, null, null, null, null, null, null, null, null, costEdited.version())))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Cannot move service from PLANNED to DONE");

        // F23: moving planned dates re-publishes VehicleUnavailable with same SERVICE:{id}
        events.clear();
        ServiceResponse rescheduled = serviceRecordService.updateService(costEdited.id(), new CompleteServiceRequest(
                null, now.plus(1, ChronoUnit.DAYS), now.plus(2, ChronoUnit.DAYS),
                null, null, null, null, null, null, null, null, costEdited.version()));
        assertThat(events.stream(VehicleUnavailable.class)
                .anyMatch(e -> e.sourceRef().equals("SERVICE:" + planned.id()))).isTrue();

        // Transition PLANNED -> IN_GARAGE -> DONE; reopening DONE is refused
        ServiceResponse inGarage = serviceRecordService.updateService(rescheduled.id(), new CompleteServiceRequest(
                ServiceStatus.IN_GARAGE, null, null, null, null, null, null, null, null, null, null, rescheduled.version()));
        ServiceResponse done = serviceRecordService.updateService(inGarage.id(), new CompleteServiceRequest(
                ServiceStatus.DONE, null, null, null, null, null, "Oil change", null, null, null, null, inGarage.version()));
        assertThatThrownBy(() -> serviceRecordService.updateService(done.id(), new CompleteServiceRequest(
                ServiceStatus.IN_GARAGE, null, null, null, null, null, null, null, null, null, null, done.version())))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Cannot move service from DONE to IN_GARAGE");

        // F17: deleting a service publishes VehicleCostRecorded with 0/deleted=true
        events.clear();
        mockMvc.perform(delete("/api/v1/services/{id}", done.id()).header("Authorization", staffBearer))
                .andExpect(status().isNoContent());
        assertThat(events.stream(VehicleCostRecorded.class)
                .anyMatch(e -> e.deleted() && e.newAmount().compareTo(BigDecimal.ZERO) == 0)).isTrue();
    }

    // --- F8, F9, F10, F30, 02-5, 02-7 ---

    @Test
    void f8_f9_f10_f30_breakdownIdentityEveningBlockResolveNoteAndLessonCheck() {
        Vehicle v1 = createVehicle(10000, FleetTimeUtils.today().minusDays(1));
        Vehicle v2 = createVehicle(10000, FleetTimeUtils.today().plusMonths(6));

        // F9: breakdown at 19:30 IST immediately blocks until next day close
        ZonedDateTime evening = ZonedDateTime.of(2026, 12, 26, 19, 30, 0, 0, ZoneId.of("Asia/Kolkata"));
        Instant expected = ZonedDateTime.of(2026, 12, 27, 20, 0, 0, 0, ZoneId.of("Asia/Kolkata")).toInstant();
        assertThat(BreakdownService.defaultBlockedUntil(evening.toInstant(), LocalTime.of(20, 0))).isEqualTo(expected);

        // F30: lesson belonging to another vehicle is rejected; unknown lessonId is ignored
        VehicleUsageLog otherLesson = usageLogRepository.save(VehicleUsageLog.builder()
                .vehicleId(v2.getId()).vehicleCode(v2.getCode()).registrationNo(v2.getRegistrationNo())
                .purpose(UsagePurpose.LESSON).fromAt(Instant.now().minus(1, ChronoUnit.HOURS))
                .lessonId(UUID.randomUUID()).lessonNo("L-OTHER").build());

        authenticateAs("INSTRUCTOR", "ravi@example.test", "Ravi Instructor");
        assertThatThrownBy(() -> breakdownService.reportBreakdown(new ReportBreakdownRequest(
                v1.getId(), otherLesson.getLessonId(), "Smoke", "Swargate", null, "Fake Name", "1111111111", null)))
                .isInstanceOf(BadRequestException.class);

        // F8: instructor's typed name/phone ignored; login identity used
        BreakdownResponse reported = breakdownService.reportBreakdown(new ReportBreakdownRequest(
                v1.getId(), UUID.randomUUID(), "Battery dead", "Kothrud", null, "Spoofed", "1111111111", null));
        assertThat(reported.reportedByName()).isEqualTo("Ravi Instructor");
        assertThat(reported.reportedByEmail()).isEqualTo("ravi@example.test");
        assertThat(reported.reportedByPhone()).isNull();
        assertThat(reported.lessonId()).isNull(); // unknown lessonId ignored

        // 02-5: evening extension job run twice extends once only
        LocalDate tomorrow = FleetTimeUtils.today().plusDays(1);
        int first = fleetScheduler.extendUnresolvedBreakdowns(tomorrow);
        int second = fleetScheduler.extendUnresolvedBreakdowns(tomorrow);
        assertThat(first).isEqualTo(1);
        assertThat(second).isZero();

        // F10 + 02-7: resolving saves resolveNote and keeps expired-insurance block
        authenticateAs("STAFF", "staff@example.test", "Staff");
        Long versionAfterExtend = breakdownRepository.findById(reported.id()).orElseThrow().getVersion();
        BreakdownResponse resolved = breakdownService.resolveBreakdown(reported.id(),
                new ResolveBreakdownRequest(Instant.now(), new BigDecimal("800.00"), "Replaced battery", versionAfterExtend));
        assertThat(resolved.resolveNote()).isEqualTo("Replaced battery");
        assertThat(resolved.hasRemainingBlock()).isTrue();
        assertThat(resolved.remainingBlockReason()).contains("INSURANCE_EXPIRED");
        Breakdown persisted = breakdownRepository.findById(reported.id()).orElseThrow();
        assertThat(persisted.getResolveNote()).isEqualTo("Replaced battery");

        // F17: correcting breakdown repair cost publishes delta
        events.clear();
        BreakdownResponse adjusted = breakdownService.updateRepairCost(resolved.id(),
                new UpdateBreakdownRepairCostRequest(new BigDecimal("600.00"), "Discounted", resolved.version()));
        assertThat(adjusted.repairCost()).isEqualByComparingTo("600.00");
        assertThat(events.stream(VehicleCostRecorded.class)
                .anyMatch(e -> e.amountDelta().compareTo(new BigDecimal("-200.00")) == 0)).isTrue();
    }

    // --- F14, F26, F17 (fines), 02-1, 02-2, 02-3 ---

    @Test
    void f14_f26_02_1_02_2_02_3_fineTracingAmbiguityRetraceOverlapAndSnapshot() throws Exception {
        authenticateAs("STAFF", "staff@example.test", "Staff");
        Vehicle v = createVehicle(10000, FleetTimeUtils.today().plusMonths(6));
        Instant base = Instant.now().minus(5, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS);
        UUID learnerId = UUID.randomUUID();

        // 02-1: lesson event creates usage log; fine matches instructor & learner
        transactionTemplate.executeWithoutResult(s -> {
            UUID lessonId = UUID.randomUUID();
            trainingEventListener.onLessonStarted(new LessonStarted(
                    lessonId, "LES-100", "PACKAGE", v.getId(), v.getCode(), v.getRegistrationNo(),
                    UUID.randomUUID(), "Amit Sir", learnerId, "Priya OldName", base, 10000));
            trainingEventListener.onLessonClosed(new LessonClosed(
                    lessonId, "LES-100", "COMPLETED", "PACKAGE", UUID.randomUUID(),
                    v.getId(), v.getCode(), UUID.randomUUID(), "Amit Sir", "amit@example.test",
                    learnerId, "Priya OldName", "9999999999", "priya@example.test",
                    "CAR_LEARNER", "Car Learner", FleetTimeUtils.toBusinessDate(base),
                    base, base.plus(45, ChronoUnit.MINUTES), 45, 10015,
                    new BigDecimal("200.00"), BigDecimal.ZERO, true, 20, 1, 19, base.plus(50, ChronoUnit.MINUTES)));
        });

        FineResponse matched = trafficFineService.addFine(new AddFineRequest(
                "CH-MATCH-1", v.getRegistrationNo(), "Speeding",
                base.plus(20, ChronoUnit.MINUTES), "Highway", new BigDecimal("1000.00"),
                FleetTimeUtils.today().plusDays(15), null));
        assertThat(matched.traceStatus()).isEqualTo(FineTraceStatus.MATCHED);
        assertThat(matched.instructorName()).isEqualTo("Amit Sir");
        assertThat(matched.learnerName()).isEqualTo("Priya OldName");

        // 02-3: later lesson with updated learner name does not change existing fine snapshot
        transactionTemplate.executeWithoutResult(s -> {
            UUID lessonId2 = UUID.randomUUID();
            trainingEventListener.onLessonStarted(new LessonStarted(
                    lessonId2, "LES-101", "PACKAGE", v.getId(), v.getCode(), v.getRegistrationNo(),
                    UUID.randomUUID(), "Amit Sir", learnerId, "Priya NewName",
                    base.plus(2, ChronoUnit.HOURS), 10015));
        });
        assertThat(trafficFineService.getFine(matched.id()).learnerName()).isEqualTo("Priya OldName");

        // 02-2: fine with no matching trip gives NOT_FOUND + nearby trips
        FineResponse missed = trafficFineService.addFine(new AddFineRequest(
                "CH-MISS-1", v.getRegistrationNo(), "No parking",
                base.minus(1, ChronoUnit.HOURS), "Deccan", new BigDecimal("500.00"),
                FleetTimeUtils.today().plusDays(15), null));
        assertThat(missed.traceStatus()).isEqualTo(FineTraceStatus.NOT_FOUND);
        assertThat(missed.nearbyTrips()).isNotEmpty();

        // F14: adding a manual trip covering missed fine auto-retraces it
        usageLogService.addManualUsage(v.getId(), new AddUsageRequest(
                UsagePurpose.OTHER, base.minus(2, ChronoUnit.HOURS), base.minus(30, ChronoUnit.MINUTES),
                "Helper", 9990, 10000));
        assertThat(trafficFineService.getFine(missed.id()).traceStatus()).isEqualTo(FineTraceStatus.MATCHED);

        // F26: overlapping manual trip is refused; back-to-back manual trip succeeds
        assertThatThrownBy(() -> usageLogService.addManualUsage(v.getId(), new AddUsageRequest(
                UsagePurpose.OTHER, base.minus(90, ChronoUnit.MINUTES), base.minus(15, ChronoUnit.MINUTES),
                "Other", 9995, 10000)))
                .isInstanceOf(ConflictException.class);
        usageLogService.addManualUsage(v.getId(), new AddUsageRequest(
                UsagePurpose.OTHER, base.minus(3, ChronoUnit.HOURS), base.minus(2, ChronoUnit.HOURS),
                "Earlier", 9980, 9990));

        // F26: two overlapping trips matching a fine -> NOT_FOUND with both candidates ("MATCH")
        usageLogRepository.save(VehicleUsageLog.builder()
                .vehicleId(v.getId()).vehicleCode(v.getCode()).registrationNo(v.getRegistrationNo())
                .purpose(UsagePurpose.LESSON).fromAt(base.plus(10, ChronoUnit.MINUTES))
                .toAt(base.plus(40, ChronoUnit.MINUTES)).lessonId(UUID.randomUUID()).lessonNo("LES-DUP").build());
        FineResponse ambiguous = trafficFineService.addFine(new AddFineRequest(
                "CH-AMB-1", v.getRegistrationNo(), "Signal jump",
                base.plus(20, ChronoUnit.MINUTES), "MG Road", new BigDecimal("700.00"),
                FleetTimeUtils.today().plusDays(15), null));
        assertThat(ambiguous.traceStatus()).isEqualTo(FineTraceStatus.NOT_FOUND);
        assertThat(ambiguous.instructorName()).isNull();
        assertThat(ambiguous.nearbyTrips()).hasSize(2);
        assertThat(ambiguous.nearbyTrips()).allMatch(t -> "MATCH".equals(t.relation()));

        // F17: update and delete fine publish VehicleCostRecorded
        events.clear();
        FineResponse updatedFine = trafficFineService.updateFine(ambiguous.id(), new UpdateFineRequest(
                "Signal jump updated", ambiguous.offenceAt(), "MG Road", new BigDecimal("600.00"),
                ambiguous.dueOn(), null, ambiguous.version()));
        assertThat(updatedFine.amount()).isEqualByComparingTo("600.00");
        assertThat(events.stream(VehicleCostRecorded.class)
                .anyMatch(e -> e.amountDelta().compareTo(new BigDecimal("-100.00")) == 0)).isTrue();

        events.clear();
        String staffBearer = TestTokens.bearer("STAFF", "staff@example.test");
        mockMvc.perform(delete("/api/v1/fines/{id}", updatedFine.id()).header("Authorization", staffBearer))
                .andExpect(status().isNoContent());
        assertThat(events.stream(VehicleCostRecorded.class)
                .anyMatch(e -> e.deleted() && e.newAmount().compareTo(BigDecimal.ZERO) == 0)).isTrue();
    }

    // --- F17 (paper delete), F19 (signed links), F27, F28, F29, 02-6, 02-8 ---

    @Test
    void f19_signedUrlsReturnedInsteadOfRawPaths() throws Exception {
        authenticateAs("STAFF", "staff@example.test", "Staff");
        Vehicle v = createVehicle(10000, FleetTimeUtils.today().plusMonths(6));
        v.setPhotoPath("vehicles/photo-secret.jpg");
        vehicleRepository.save(v);

        String staffBearer = TestTokens.bearer("STAFF", "staff@example.test");
        mockMvc.perform(get("/api/v1/vehicles/{id}", v.getId()).header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photoPath").doesNotExist())
                .andExpect(jsonPath("$.photoUrl", containsString("/api/v1/files/content/")))
                .andExpect(jsonPath("$.photoUrl", not(containsString("photo-secret.jpg"))))
                .andExpect(jsonPath("$.photoUrlExpiresAt").exists());
    }

    @Test
    void f27_02_8_fuelCorrectionRecalculatesNextReceiptAndMonthlyTotal() {
        authenticateAs("STAFF", "staff@example.test", "Staff");
        Vehicle v = createVehicle(10000, FleetTimeUtils.today().plusMonths(6));
        Instant t1 = Instant.now().minus(3, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        Instant t2 = t1.plus(1, ChronoUnit.DAYS);
        Instant t3 = t2.plus(1, ChronoUnit.DAYS);

        FuelResponse f1 = fuelLogService.addFuel(v.getId(), new AddFuelRequest(
                t1, new BigDecimal("10.00"), FuelUnit.LITRE, new BigDecimal("1000.00"), 10000, "S", null));
        FuelResponse f2 = fuelLogService.addFuel(v.getId(), new AddFuelRequest(
                t2, new BigDecimal("20.00"), FuelUnit.LITRE, new BigDecimal("2000.00"), 10200, "S", null));
        FuelResponse f3 = fuelLogService.addFuel(v.getId(), new AddFuelRequest(
                t3, new BigDecimal("10.00"), FuelUnit.LITRE, new BigDecimal("1000.00"), 10500, "S", null));
        assertThat(f3.kmSinceLast()).isEqualTo(300);

        // 02-8 + F27: change f2 amount 2000 -> 1500 and odometer 10200 -> 10250 -> f3.kmSinceLast becomes 250
        events.clear();
        fuelLogService.updateFuel(v.getId(), f2.id(), new UpdateFuelRequest(
                t2, new BigDecimal("15.00"), FuelUnit.LITRE, new BigDecimal("1500.00"), 10250, "S", null, f2.version()));
        assertThat(fuelLogRepository.findById(f3.id()).orElseThrow().getKmSinceLast()).isEqualTo(250);
        assertThat(events.stream(VehicleCostRecorded.class)
                .anyMatch(e -> e.amountDelta().compareTo(new BigDecimal("-500.00")) == 0)).isTrue();

        LocalDate month = FleetTimeUtils.monthStart(FleetTimeUtils.toBusinessDate(t2));
        BigDecimal fuelCost = jdbcTemplate.queryForObject(
                "SELECT fuel_cost FROM fleet.vehicle_monthly_cost WHERE vehicle_id = ? AND month = ?",
                BigDecimal.class, v.getId(), month);
        assertThat(fuelCost).isEqualByComparingTo("3500.00");

        // Deleting f2 recalculates f3.kmSinceLast against f1 (10500 - 10000 = 500)
        fuelLogService.deleteFuel(v.getId(), f2.id());
        assertThat(fuelLogRepository.findById(f3.id()).orElseThrow().getKmSinceLast()).isEqualTo(500);
        assertThat(fuelLogRepository.findById(f1.id())).isPresent();
    }

    @Test
    void f28_f29_02_6_paperRenewalDistinctOtherRemindersAndCatchUpSteps() {
        authenticateAs("STAFF", "staff@example.test", "Staff");
        Vehicle v = createVehicle(10000, FleetTimeUtils.today().minusDays(2));
        LocalDate today = FleetTimeUtils.today();

        // 02-6: renewing insurance keeps old history and publishes VehicleAvailableAgain
        VehicleDocumentResponse oldIns = documentService.addDocument(v.getId(), new AddVehicleDocumentRequest(
                VehicleDocType.INSURANCE, "OLD-1", "ICICI", today.minusYears(1), today.minusDays(2),
                BigDecimal.ZERO, null));
        events.clear();
        VehicleDocumentResponse newIns = documentService.addDocument(v.getId(), new AddVehicleDocumentRequest(
                VehicleDocType.INSURANCE, "NEW-1", "ICICI", today, today.plusYears(1),
                new BigDecimal("12000.00"), null));
        assertThat(documentRepository.findById(oldIns.id()).orElseThrow().getIsCurrent()).isFalse();
        assertThat(events.stream(VehicleAvailableAgain.class)
                .anyMatch(e -> e.sourceRef().equals("INSURANCE:" + v.getId()))).isTrue();

        // F28: two OTHER papers on the same vehicle create two distinct notifications
        documentService.addDocument(v.getId(), new AddVehicleDocumentRequest(
                VehicleDocType.OTHER, "OTH-1", "RTO", today.minusMonths(1), today.plusDays(12),
                BigDecimal.ZERO, null));
        documentService.addDocument(v.getId(), new AddVehicleDocumentRequest(
                VehicleDocType.OTHER, "OTH-2", "RTO", today.minusMonths(1), today.plusDays(12),
                BigDecimal.ZERO, null));

        // F29: running at 12 days remaining (missed day 15) sends STEP_15 once; day 11 does not repeat
        fleetScheduler.runDailyComplianceAndReminderCheck(today);
        Integer firstCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE ref_id = ? AND template_code = 'FLEET_PAPER_DUE'",
                Integer.class, v.getId());
        assertThat(firstCount).isEqualTo(2);

        fleetScheduler.runDailyComplianceAndReminderCheck(today.plusDays(1));
        Integer secondCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE ref_id = ? AND template_code = 'FLEET_PAPER_DUE'",
                Integer.class, v.getId());
        assertThat(secondCount).isEqualTo(2);

        // F17: deleting current insurance promotes old expired paper and publishes VehicleUnavailable + cost 0
        events.clear();
        documentService.deleteDocument(v.getId(), newIns.id());
        assertThat(documentRepository.findById(oldIns.id()).orElseThrow().getIsCurrent()).isTrue();
        assertThat(events.stream(VehicleUnavailable.class)
                .anyMatch(e -> e.sourceRef().equals("INSURANCE:" + v.getId()))).isTrue();
        assertThat(events.stream(VehicleCostRecorded.class)
                .anyMatch(e -> e.deleted() && e.newAmount().compareTo(BigDecimal.ZERO) == 0)).isTrue();
    }
}
