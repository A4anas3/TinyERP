package com.firstgear.shared.entity;

/**
 * Application roles issued by auth-service (or configurable JWT role claim).
 * Hierarchy: OWNER > STAFF > INSTRUCTOR / LEARNER / PARENT.
 */
public enum AppRole {
    OWNER,
    STAFF,
    INSTRUCTOR,
    LEARNER,
    PARENT
}
