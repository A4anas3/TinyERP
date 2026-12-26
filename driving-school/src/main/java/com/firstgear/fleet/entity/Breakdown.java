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
import java.util.UUID;

@Entity
@Table(name = "breakdown", schema = "fleet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Breakdown extends BaseEntity {

    @Column(name = "breakdown_no", nullable = false, unique = true)
    private String breakdownNo;

    @Column(name = "vehicle_id", nullable = false)
    private UUID vehicleId;

    @Column(name = "vehicle_code", nullable = false)
    private String vehicleCode;

    @Column(name = "lesson_id")
    private UUID lessonId;

    @Column(name = "reported_at", nullable = false)
    private Instant reportedAt;

    @Column(name = "reported_by_name")
    private String reportedByName;

    @Column(name = "reported_by_phone")
    private String reportedByPhone;

    @Column(name = "reported_by_email")
    private String reportedByEmail;

    @Column(name = "location")
    private String location;

    @Column(name = "problem", nullable = false)
    private String problem;

    @Column(name = "photo_path")
    private String photoPath;

    @Column(name = "blocked_until", nullable = false)
    private Instant blockedUntil;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private BreakdownStatus status;

    @Column(name = "acknowledged_by_email")
    private String acknowledgedByEmail;

    @Column(name = "acknowledged_at")
    private Instant acknowledgedAt;

    @Builder.Default
    @Column(name = "lessons_affected", nullable = false)
    private Integer lessonsAffected = 0;

    @Builder.Default
    @Column(name = "lessons_moved", nullable = false)
    private Integer lessonsMoved = 0;

    @Builder.Default
    @Column(name = "lessons_pending", nullable = false)
    private Integer lessonsPending = 0;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @Column(name = "downtime_minutes")
    private Integer downtimeMinutes;

    @Column(name = "repair_cost", precision = 12, scale = 2)
    private BigDecimal repairCost;

    @Column(name = "resolve_note")
    private String resolveNote;
}
