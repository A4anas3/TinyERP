package com.firstgear.training.progress.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "question", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class Question extends BaseEntity {

    @Column(name = "code", nullable = false, unique = true)
    private String code;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false)
    private QuestionVehicleType vehicleType = QuestionVehicleType.ANY;

    @Enumerated(EnumType.STRING)
    @Column(name = "topic", nullable = false)
    private QuestionTopic topic;

    @Column(name = "question_text", nullable = false)
    private String questionText;

    @Column(name = "picture_path")
    private String picturePath;

    @Column(name = "option_1", nullable = false)
    private String option1;

    @Column(name = "option_2", nullable = false)
    private String option2;

    @Column(name = "option_3")
    private String option3;

    @Column(name = "option_4")
    private String option4;

    @Column(name = "correct_option", nullable = false)
    private int correctOption;

    @Column(name = "explanation")
    private String explanation;

    @Column(name = "active", nullable = false)
    private boolean active = true;
}
