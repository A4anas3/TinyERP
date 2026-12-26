package com.firstgear.fleet;

import com.firstgear.fleet.dto.request.AddFineRequest;
import com.firstgear.fleet.dto.request.AddFuelRequest;
import com.firstgear.fleet.dto.request.AddUsageRequest;
import com.firstgear.fleet.dto.request.AddVehicleDocumentRequest;
import com.firstgear.fleet.dto.request.ReportBreakdownRequest;
import com.firstgear.fleet.dto.request.UpdateVehicleDocumentRequest;
import com.firstgear.fleet.dto.response.BreakdownResponse;
import com.firstgear.fleet.dto.response.FineResponse;
import com.firstgear.fleet.dto.response.VehicleDocumentResponse;
import com.firstgear.fleet.entity.FuelType;
import com.firstgear.fleet.entity.FuelUnit;
import com.firstgear.fleet.entity.TransmissionType;
import com.firstgear.fleet.entity.UsagePurpose;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleDocType;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.entity.VehicleType;
import com.firstgear.fleet.entity.VehicleUsageLog;
import com.firstgear.fleet.listener.TrainingEventListener;
import com.firstgear.fleet.repository.BreakdownRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.fleet.repository.VehicleUsageLogRepository;
import com.firstgear.fleet.service.BreakdownService;
import com.firstgear.fleet.service.FleetCostService;
import com.firstgear.fleet.service.FleetScheduler;
import com.firstgear.fleet.service.FleetTimeUtils;
import com.firstgear.fleet.service.FuelLogService;
import com.firstgear.fleet.service.TrafficFineService;
import com.firstgear.fleet.service.VehicleDocumentService;
import com.firstgear.fleet.service.VehicleUsageLogService;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.event.LessonStarted;
import com.firstgear.shared.event.VehicleAvailableAgain;
import com.firstgear.shared.event.VehicleUnavailable;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@RecordApplicationEvents
class FleetWaitingFixesTest extends IntegrationTestBase {

    @Autowired private VehicleRepository vehicleRepository;
    @Autowired private BreakdownRepository breakdownRepository;
    @Autowired private VehicleUsageLogRepository usageLogRepository;
    @Autowired private BreakdownService breakdownService;
    @Autowired private FuelLogService fuelLogService;
    @Autowired private FleetCostService fleetCostService;
    @Autowired private FleetScheduler fleetScheduler;
    @Autowired private VehicleDocumentService vehicleDocumentService;
    @Autowired private TrafficFineService trafficFineService;
    @Autowired private VehicleUsageLogService usageLogService;
    @Autowired private TrainingEventListener trainingEventListener;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private ApplicationEvents events;

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(String role, String email) {
        String token = TestTokens.token(role, email);
        Jwt jwt = Jwt.withTokenValue(token)
                .header("alg", "HS256")
                .subject(UUID.randomUUID().toString())
                .claim("email", email)
                .claim("roles", List.of(role))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    private Vehicle createTestVehicle(int odometerKm) {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        Vehicle vehicle = Vehicle.builder()
                .code("T-" + suffix)
                .registrationNo("MH12T" + suffix)
                .make("TestMake")
                .model("TestModel")
                .vehicleType(VehicleType.CAR)
                .fuelType(FuelType.PETROL)
                .transmission(TransmissionType.MANUAL)
                .dualControl(true)
                .status(VehicleStatus.AVAILABLE)
                .odometerKm(odometerKm)
                .breakdownCount(0)
                .build();
        vehicle.setCreatedByEmail("test@firstgear.local");
        return vehicleRepository.save(vehicle);
    }

    @Test
    void f2_upcomingServiceReminderSentOncePerDueDate() {
        Vehicle v = createTestVehicle(10000);
        LocalDate dueOn = FleetTimeUtils.today().plusDays(5);
        v.setNextServiceOn(dueOn);
        v.setNextServiceKm(20000);
        vehicleRepository.save(v);

        fleetScheduler.runDailyComplianceAndReminderCheck(FleetTimeUtils.today());
        fleetScheduler.runDailyComplianceAndReminderCheck(FleetTimeUtils.today().plusDays(1));

        Integer reminders = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM common.notification WHERE ref_id = ? AND template_code = 'FLEET_SERVICE_DUE'",
                Integer.class, v.getId());
        assertThat(reminders).isEqualTo(1);
    }

    @Test
    void f4_editingInsuranceExpiryPublishesBlockOrReleaseEvents() {
        authenticateAs("STAFF", "staff@example.test");
        Vehicle v = createTestVehicle(10000);
        LocalDate today = FleetTimeUtils.today();

        // Add valid insurance
        VehicleDocumentResponse doc = vehicleDocumentService.addDocument(v.getId(), new AddVehicleDocumentRequest(
                VehicleDocType.INSURANCE, "INS-1", "ICICI", today.minusMonths(1), today.plusMonths(6),
                BigDecimal.ZERO, null));

        // Edit expiry to yesterday -> VehicleUnavailable
        events.clear();
        VehicleDocumentResponse expired = vehicleDocumentService.updateDocument(v.getId(), doc.id(),
                new UpdateVehicleDocumentRequest("INS-1", "ICICI", today.minusMonths(13), today.minusDays(1),
                        BigDecimal.ZERO, null, doc.version()));
        assertThat(events.stream(VehicleUnavailable.class).count()).isEqualTo(1);

        // Edit expiry back to future -> VehicleAvailableAgain
        events.clear();
        vehicleDocumentService.updateDocument(v.getId(), expired.id(),
                new UpdateVehicleDocumentRequest("INS-1", "ICICI", today.minusDays(1), today.plusMonths(6),
                        BigDecimal.ZERO, null, expired.version()));
        assertThat(events.stream(VehicleAvailableAgain.class).count()).isEqualTo(1);
    }

    @Test
    void f7_concurrentBreakdownReportsReturnSameOpenBreakdown() throws Exception {
        Vehicle v = createTestVehicle(12000);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            ReportBreakdownRequest req = new ReportBreakdownRequest(
                    v.getId(), null, "Clutch cable snapped", "FC Road", null, "Driver", "9999999999", null);
            Future<BreakdownResponse> f1 = pool.submit(() -> {
                authenticateAs("STAFF", "s1@example.test");
                ready.countDown();
                go.await();
                return breakdownService.reportBreakdown(req);
            });
            Future<BreakdownResponse> f2 = pool.submit(() -> {
                authenticateAs("STAFF", "s2@example.test");
                ready.countDown();
                go.await();
                return breakdownService.reportBreakdown(req);
            });
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            go.countDown();

            BreakdownResponse r1 = f1.get(15, TimeUnit.SECONDS);
            BreakdownResponse r2 = f2.get(15, TimeUnit.SECONDS);
            assertThat(r1.id()).isEqualTo(r2.id());
            assertThat(breakdownRepository.findFiltered(v.getId(), null, PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void f11_lessonClosedUsesToAtNotClosedAt() {
        Vehicle v = createTestVehicle(5000);
        UUID lessonId = UUID.randomUUID();
        Instant fromAt = Instant.now().minus(3, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS);
        Instant toAt = fromAt.plus(45, ChronoUnit.MINUTES);
        Instant closedAt = Instant.now().truncatedTo(ChronoUnit.SECONDS);

        transactionTemplate.executeWithoutResult(status -> {
            trainingEventListener.onLessonStarted(new LessonStarted(
                    lessonId, "LES-1", "PACKAGE", v.getId(), v.getCode(), v.getRegistrationNo(),
                    UUID.randomUUID(), "Instructor A", UUID.randomUUID(), "Learner A",
                    fromAt, 5000
            ));
            trainingEventListener.onLessonClosed(new LessonClosed(
                    lessonId, "LES-1", "COMPLETED", "PACKAGE", UUID.randomUUID(),
                    v.getId(), v.getCode(), UUID.randomUUID(), "Instructor A", "inst@example.test",
                    UUID.randomUUID(), "Learner A", "9999999999", "learner@example.test",
                    "CAR_LEARNER", "Car Learner", FleetTimeUtils.toBusinessDate(toAt),
                    fromAt, toAt, 45, 5012, new BigDecimal("200.00"), BigDecimal.ZERO,
                    true, 20, 1, 19, closedAt
            ));
        });

        VehicleUsageLog logRow = usageLogRepository.findByLessonId(lessonId).orElseThrow();
        assertThat(logRow.getToAt()).isEqualTo(toAt);
        assertThat(logRow.getToAt()).isNotEqualTo(closedAt);
    }

    @Test
    void f13_f25_fineShowsSuggestedPersonAndListReadsCleanly() {
        authenticateAs("STAFF", "staff@example.test");
        Vehicle v = createTestVehicle(8000);
        Instant from = Instant.now().minus(2, ChronoUnit.HOURS);
        Instant to = Instant.now().minus(1, ChronoUnit.HOURS);

        usageLogService.addManualUsage(v.getId(), new AddUsageRequest(
                UsagePurpose.OTHER, from, to, "Ramesh Mechanic", 8000, 8010));

        FineResponse created = trafficFineService.addFine(new AddFineRequest(
                "CH-" + UUID.randomUUID().toString().substring(0, 6),
                v.getRegistrationNo(),
                "Signal jump",
                from.plus(15, ChronoUnit.MINUTES),
                "JM Road",
                new BigDecimal("500.00"),
                FleetTimeUtils.today().plusDays(15),
                null
        ));
        assertThat(created.suggestedPerson()).isEqualTo("Ramesh Mechanic");

        PageResponse<FineResponse> list = trafficFineService.listFines(v.getId(), null, null, PageRequest.of(0, 10));
        assertThat(list.totalItems()).isEqualTo(1);
    }

    @Test
    void f15_f18_concurrentFuelLogsAndBackdatedLateReceipt() throws Exception {
        Vehicle v = createTestVehicle(10000);
        Instant baseTime = Instant.now().minus(1, ChronoUnit.HOURS);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Future<?> f1 = pool.submit(() -> {
                authenticateAs("STAFF", "s1@example.test");
                ready.countDown();
                go.await();
                return fuelLogService.addFuel(v.getId(), new AddFuelRequest(
                        baseTime, new BigDecimal("10.00"), FuelUnit.LITRE,
                        new BigDecimal("1000.00"), 10200, "S1", null));
            });
            Future<?> f2 = pool.submit(() -> {
                authenticateAs("STAFF", "s2@example.test");
                ready.countDown();
                go.await();
                return fuelLogService.addFuel(v.getId(), new AddFuelRequest(
                        baseTime.plus(5, ChronoUnit.MINUTES), new BigDecimal("15.00"), FuelUnit.LITRE,
                        new BigDecimal("1500.00"), 10500, "S2", null));
            });
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            go.countDown();
            f1.get(15, TimeUnit.SECONDS);
            f2.get(15, TimeUnit.SECONDS);

            LocalDate month = FleetTimeUtils.monthStart(FleetTimeUtils.toBusinessDate(baseTime));
            BigDecimal fuelCost = jdbcTemplate.queryForObject(
                    "SELECT fuel_cost FROM fleet.vehicle_monthly_cost WHERE vehicle_id = ? AND month = ?",
                    BigDecimal.class, v.getId(), month);
            assertThat(fuelCost).isEqualByComparingTo("2500.00");

            // F18: Late receipt from earlier time with lower km is accepted because a later receipt has higher km
            authenticateAs("STAFF", "s1@example.test");
            fuelLogService.addFuel(v.getId(), new AddFuelRequest(
                    baseTime.minus(1, ChronoUnit.DAYS), new BigDecimal("5.00"), FuelUnit.LITRE,
                    new BigDecimal("500.00"), 10050, "Late Receipt", null));

            BigDecimal fuelCostAfterLate = jdbcTemplate.queryForObject(
                    "SELECT fuel_cost FROM fleet.vehicle_monthly_cost WHERE vehicle_id = ? AND month = ?",
                    BigDecimal.class, v.getId(), month);
            assertThat(fuelCostAfterLate).isEqualByComparingTo("3000.00");
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void f16_fleetCostMovesAmountBetweenMonths() {
        Vehicle v = createTestVehicle(10000);
        UUID sourceId = UUID.randomUUID();
        LocalDate nov = LocalDate.of(2026, 11, 15);
        LocalDate dec = LocalDate.of(2026, 12, 10);

        fleetCostService.recordCost(v, FleetCostService.CATEGORY_FUEL, sourceId,
                null, new FleetCostService.CostLine(nov, new BigDecimal("1200.00")), "Fuel Nov", "test@local");
        fleetCostService.recordCost(v, FleetCostService.CATEGORY_FUEL, sourceId,
                new FleetCostService.CostLine(nov, new BigDecimal("1200.00")),
                new FleetCostService.CostLine(dec, new BigDecimal("1500.00")), "Moved to Dec", "test@local");

        BigDecimal novCost = jdbcTemplate.queryForObject(
                "SELECT COALESCE((SELECT fuel_cost FROM fleet.vehicle_monthly_cost WHERE vehicle_id = ? AND month = ?), 0)",
                BigDecimal.class, v.getId(), LocalDate.of(2026, 11, 1));
        BigDecimal decCost = jdbcTemplate.queryForObject(
                "SELECT COALESCE((SELECT fuel_cost FROM fleet.vehicle_monthly_cost WHERE vehicle_id = ? AND month = ?), 0)",
                BigDecimal.class, v.getId(), LocalDate.of(2026, 12, 1));

        assertThat(novCost).isEqualByComparingTo("0.00");
        assertThat(decCost).isEqualByComparingTo("1500.00");
    }

    @Test
    void f21_seedVehicleDocumentsHaveNullCostAfterV6() {
        Integer withCost = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM fleet.vehicle_document WHERE created_by_email = 'seed@firstgear.local' AND cost IS NOT NULL",
                Integer.class);
        assertThat(withCost).isZero();
    }

    @Test
    void f25_breakdownListReturnsWithoutVehicleLookup() {
        authenticateAs("STAFF", "staff@example.test");
        Vehicle v = createTestVehicle(10000);
        breakdownService.reportBreakdown(new ReportBreakdownRequest(
                v.getId(), null, "Flat tyre", "Kothrud", null, "Driver", "9999999999", null));

        PageResponse<BreakdownResponse> page = breakdownService.listBreakdowns(
                v.getId(), null, PageRequest.of(0, 10));
        assertThat(page.totalItems()).isEqualTo(1);
        assertThat(page.items().get(0).hasRemainingBlock()).isTrue();
    }
}
