package com.firstgear.training.schedule.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "vehicle_block", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class VehicleBlock extends BaseEntity {

    @Column(name = "vehicle_id", nullable = false)
    private UUID vehicleId;

    @Column(name = "vehicle_code")
    private String vehicleCode;

    @Column(name = "source_ref", nullable = false)
    private String sourceRef;

    @Column(name = "reason")
    private String reason;

    @Column(name = "from_at", nullable = false)
    private Instant fromAt;

    @Column(name = "until_at")
    private Instant untilAt;

    @Column(name = "removed_at")
    private Instant removedAt;

    public boolean isActive() {
        return removedAt == null;
    }

    public boolean overlaps(Instant start, Instant end) {
        if (!isActive()) {
            return false;
        }
        boolean startsBeforeEnd = fromAt.isBefore(end);
        boolean endsAfterStart = untilAt == null || untilAt.isAfter(start);
        return startsBeforeEnd && endsAfterStart;
    }
}
