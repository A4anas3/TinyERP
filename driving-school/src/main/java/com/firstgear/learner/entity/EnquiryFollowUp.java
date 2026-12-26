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
@Table(schema = "learner", name = "enquiry_follow_up")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EnquiryFollowUp extends BaseEntity {

    @Column(name = "enquiry_id", nullable = false)
    private UUID enquiryId;

    @Enumerated(EnumType.STRING)
    @Column(name = "channel", nullable = false)
    private FollowUpChannel channel;

    @Column(name = "note", nullable = false)
    private String note;

    @Column(name = "done_by_email", nullable = false)
    private String doneByEmail;

    @Column(name = "done_at", nullable = false)
    private Instant doneAt;

    @Column(name = "next_follow_up_at")
    private Instant nextFollowUpAt;
}
