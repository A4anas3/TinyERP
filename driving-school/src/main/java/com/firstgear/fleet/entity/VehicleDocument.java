package com.firstgear.fleet.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.SuperBuilder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "vehicle_document", schema = "fleet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@SuperBuilder
public class VehicleDocument extends FleetBaseEntity {

    @Column(name = "vehicle_id", nullable = false)
    private UUID vehicleId;

    @Column(name = "vehicle_code", nullable = false)
    private String vehicleCode;

    @Column(name = "registration_no")
    private String registrationNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "doc_type", nullable = false)
    private VehicleDocType docType;

    @Column(name = "document_no")
    private String documentNo;

    @Column(name = "issuer")
    private String issuer;

    @Column(name = "issued_on")
    private LocalDate issuedOn;

    @Column(name = "expires_on")
    private LocalDate expiresOn;

    @Column(name = "cost", precision = 12, scale = 2)
    private BigDecimal cost;

    @Column(name = "file_path")
    private String filePath;

    @Builder.Default
    @Column(name = "is_current", nullable = false)
    private Boolean isCurrent = Boolean.TRUE;
}
