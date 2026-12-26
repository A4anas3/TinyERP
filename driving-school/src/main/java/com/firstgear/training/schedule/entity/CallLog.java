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
@Table(name = "call_log", schema = "training")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CallLog extends BaseEntity {

    @Column(name = "call_task_id", nullable = false)
    private UUID callTaskId;

    @Column(name = "lesson_id", nullable = false)
    private UUID lessonId;

    @Column(name = "lesson_no", nullable = false)
    private String lessonNo;

    @Column(name = "contact_name", nullable = false)
    private String contactName;

    @Column(name = "phone_called", nullable = false)
    private String phoneCalled;

    @Column(name = "attempt_no", nullable = false)
    private int attemptNo;

    @Column(name = "called_by_email", nullable = false)
    private String calledByEmail;

    @Column(name = "called_at", nullable = false)
    private Instant calledAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "spoke_to", nullable = false)
    private CallSpokeTo spokeTo;

    @Enumerated(EnumType.STRING)
    @Column(name = "outcome", nullable = false)
    private CallOutcome outcome;

    @Column(name = "note")
    private String note;

    @Column(name = "callback_at")
    private Instant callbackAt;

    @Column(name = "old_from_at")
    private Instant oldFromAt;

    @Column(name = "new_from_at")
    private Instant newFromAt;

    @Column(name = "counted_as_used", nullable = false)
    @Builder.Default
    private boolean countedAsUsed = false;

    @Column(name = "request_key", nullable = false, unique = true)
    private String requestKey;
}
