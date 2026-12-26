package com.firstgear.fleet.dto.request;

import com.firstgear.fleet.entity.VehicleDocType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record AddVehicleDocumentRequest(
    @NotNull(message = "Document type is required")
    VehicleDocType docType,

    @Size(max = 100)
    String documentNo,

    @Size(max = 150)
    String issuer,

    LocalDate issuedOn,

    LocalDate expiresOn,

    @DecimalMin(value = "0.00", message = "Cost cannot be negative")
    BigDecimal cost,

    @Size(max = 500)
    String filePath
) {
}
