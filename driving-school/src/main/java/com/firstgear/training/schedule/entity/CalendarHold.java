package com.firstgear.training.schedule.entity;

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

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "calendar_hold", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CalendarHold extends BaseEntity {

    @Enumerated(EnumType.STRING)
    @Column(name = "person_type", nullable = false)
    private HoldPersonType personType;

    @Column(name = "person_id", nullable = false)
    private UUID personId;

    @Column(name = "from_at", nullable = false)
    private Instant fromAt;

    @Column(name = "to_at", nullable = false)
    private Instant toAt;

    @Column(name = "source_ref", nullable = false)
    private String sourceRef;

    @Column(name = "reason")
    private String reason;

    public boolean overlaps(Instant start, Instant end) {
        return fromAt.isBefore(end) && toAt.isAfter(start);
    }
}
