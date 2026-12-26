package com.firstgear.finance.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "teaching_entry", schema = "finance")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TeachingEntry extends BaseEntity {

    @Column(name = "lesson_id", nullable = false, unique = true)
    private UUID lessonId;

    @Column(name = "lesson_no", nullable = false)
    private String lessonNo;

    @Column(name = "instructor_id", nullable = false)
    private UUID instructorId;

    @Column(name = "instructor_name", nullable = false)
    private String instructorName;

    @Column(name = "instructor_email")
    private String instructorEmail;

    @Column(name = "taught_on", nullable = false)
    private LocalDate taughtOn;

    @Column(name = "minutes", nullable = false)
    private Integer minutes;

    @Column(name = "hourly_rate", nullable = false, precision = 12, scale = 2)
    private BigDecimal hourlyRate;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "payroll_id")
    private UUID payrollId;
}
