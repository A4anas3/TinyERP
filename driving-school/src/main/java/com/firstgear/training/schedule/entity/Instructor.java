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

import java.time.LocalDate;

@Entity
@Table(name = "instructor", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Instructor extends BaseEntity {

    @Column(name = "code", nullable = false, unique = true)
    private String code;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    @Column(name = "phone", nullable = false)
    private String phone;

    @Column(name = "email", nullable = false)
    private String email;

    @Enumerated(EnumType.STRING)
    @Column(name = "gender", nullable = false)
    private InstructorGender gender;

    @Column(name = "can_teach_car", nullable = false)
    private boolean canTeachCar;

    @Column(name = "can_teach_scooter", nullable = false)
    private boolean canTeachScooter;

    @Column(name = "max_minutes_per_day", nullable = false)
    @Builder.Default
    private int maxMinutesPerDay = 480;

    @Column(name = "has_rate", nullable = false)
    @Builder.Default
    private boolean hasRate = false;

    @Column(name = "joined_on")
    private LocalDate joinedOn;

    @Column(name = "active", nullable = false)
    @Builder.Default
    private boolean active = true;

    public boolean canTeach(TrainingVehicleType vehicleType) {
        return vehicleType == TrainingVehicleType.CAR ? canTeachCar : canTeachScooter;
    }
}
