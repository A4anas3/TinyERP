package com.firstgear.fleet.entity;

import com.firstgear.shared.entity.BaseEntity;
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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "traffic_fine", schema = "fleet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TrafficFine extends BaseEntity {

    @Column(name = "challan_no", nullable = false, unique = true)
    private String challanNo;

    @Column(name = "vehicle_id", nullable = false)
    private UUID vehicleId;

    @Column(name = "vehicle_code", nullable = false)
    private String vehicleCode;

    @Column(name = "registration_no", nullable = false)
    private String registrationNo;

    @Column(name = "offence", nullable = false)
    private String offence;

    @Column(name = "offence_at", nullable = false)
    private Instant offenceAt;

    @Column(name = "location")
    private String location;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "due_on")
    private LocalDate dueOn;

    @Enumerated(EnumType.STRING)
    @Column(name = "trace_status", nullable = false)
    private FineTraceStatus traceStatus;

    @Column(name = "usage_log_id")
    private UUID usageLogId;

    @Column(name = "lesson_no")
    private String lessonNo;

    @Column(name = "instructor_id")
    private UUID instructorId;

    @Column(name = "instructor_name")
    private String instructorName;

    @Column(name = "learner_id")
    private UUID learnerId;

    @Column(name = "learner_name")
    private String learnerName;

    @Column(name = "driver_name")
    private String driverName;

    @Column(name = "confirmed_by_email")
    private String confirmedByEmail;

    @Column(name = "confirm_note")
    private String confirmNote;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_status", nullable = false)
    private FinePaymentStatus paymentStatus;

    @Column(name = "paid_on")
    private LocalDate paidOn;

    @Column(name = "file_path")
    private String filePath;
}
