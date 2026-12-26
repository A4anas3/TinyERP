package com.firstgear.training.schedule.listener;

import com.firstgear.shared.event.VehicleAvailableAgain;
import com.firstgear.shared.event.VehicleSaved;
import com.firstgear.shared.event.VehicleUnavailable;
import com.firstgear.training.schedule.service.VehicleCopyService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class VehicleListener {

    private final VehicleCopyService vehicleCopyService;

    @EventListener
    public void onVehicleSaved(VehicleSaved event) {
        vehicleCopyService.onVehicleSaved(event);
    }

    @EventListener
    public void onVehicleUnavailable(VehicleUnavailable event) {
        vehicleCopyService.onVehicleUnavailable(event);
    }

    @EventListener
    public void onVehicleAvailableAgain(VehicleAvailableAgain event) {
        vehicleCopyService.onVehicleAvailableAgain(event);
    }
}
