package com.firstgear.fleet.dto.response;

import java.util.UUID;

/**
 * Minimal dropdown DTO for vehicle selection (F6). Safe for INSTRUCTOR role.
 */
public record VehicleOptionResponse(
    UUID id,
    String code,
    String registrationNo
) {
}
