package com.firstgear.fleet.service;

import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;

/**
 * Runs once after application startup:
 * - F20: Publishes VehicleSaved for every vehicle so consumers know about V3 seeded vehicles.
 * - F3: Checks missing or expired insurance immediately instead of waiting for 00:05.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class FleetStartupInitializer {

    private final VehicleRepository vehicleRepository;
    private final VehicleService vehicleService;
    private final FleetScheduler fleetScheduler;
    private final TransactionTemplate transactionTemplate;

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        publishAllVehicles();
        int blocked = fleetScheduler.runInsuranceExpiryCheck(FleetTimeUtils.today());
        if (blocked > 0) {
            log.warn("Startup insurance check flagged {} vehicle(s) with missing or expired insurance", blocked);
        }
    }

    public int publishAllVehicles() {
        Integer count = transactionTemplate.execute(status -> {
            List<Vehicle> vehicles = vehicleRepository.findAll();
            for (Vehicle vehicle : vehicles) {
                vehicleService.publishVehicleSaved(vehicle);
            }
            return vehicles.size();
        });
        int published = count == null ? 0 : count;
        log.info("Published startup VehicleSaved events for {} vehicle(s)", published);
        return published;
    }
}
