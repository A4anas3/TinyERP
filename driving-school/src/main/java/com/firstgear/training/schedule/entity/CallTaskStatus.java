package com.firstgear.training.schedule.entity;

public enum CallTaskStatus {
    PENDING,
    NO_ANSWER,
    CALLBACK,
    CALLED,
    CONFIRMED,
    RESCHEDULED,
    CANCELLED,
    CLOSED;

    public boolean isOpen() {
        return this == PENDING || this == NO_ANSWER || this == CALLBACK || this == CALLED;
    }
}
