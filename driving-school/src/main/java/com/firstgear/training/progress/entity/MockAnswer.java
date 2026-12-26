package com.firstgear.training.progress.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

@Entity
@Table(name = "mock_answer", schema = "training")
@Getter
@Setter
@NoArgsConstructor
public class MockAnswer extends BaseEntity {

    @Column(name = "mock_test_id", nullable = false)
    private UUID mockTestId;

    @Column(name = "question_no", nullable = false)
    private int questionNo;

    @Column(name = "question_id", nullable = false)
    private UUID questionId;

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

    @Column(name = "chosen_option")
    private Integer chosenOption;

    @Column(name = "is_correct")
    private Boolean isCorrect;
}
