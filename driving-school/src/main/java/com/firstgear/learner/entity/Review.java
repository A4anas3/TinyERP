package com.firstgear.learner.entity;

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
@Table(schema = "learner", name = "review")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Review extends BaseEntity {

    @Column(name = "learner_id", nullable = false)
    private UUID learnerId;

    @Column(name = "learner_name")
    private String learnerName;

    @Column(name = "course_name")
    private String courseName;

    @Column(name = "requested_at", nullable = false)
    private Instant requestedAt;

    @Column(name = "rating")
    private Integer rating;

    @Column(name = "comment")
    private String comment;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "offered_course_code")
    private String offeredCourseCode;

    @Column(name = "offered_course_name")
    private String offeredCourseName;

    @Enumerated(EnumType.STRING)
    @Column(name = "offer_status", nullable = false)
    @Builder.Default
    private ReviewOfferStatus offerStatus = ReviewOfferStatus.OFFERED;

    @Column(name = "follow_up_enquiry_id")
    private UUID followUpEnquiryId;
}
