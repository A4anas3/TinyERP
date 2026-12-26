package com.firstgear.shared.security;

import com.firstgear.shared.entity.AppRole;

import java.util.Set;

/**
 * Authenticated caller extracted from the verified JWT.
 * Email is always normalized to lower case.
 */
public record CurrentUser(
        String authUserId,
        String email,
        AppRole role,
        Set<AppRole> roles
) {
    public boolean hasRole(AppRole target) {
        return roles != null && roles.contains(target);
    }

    public boolean isOwner() {
        return hasRole(AppRole.OWNER);
    }

    public boolean isStaffOrOwner() {
        return hasRole(AppRole.OWNER) || hasRole(AppRole.STAFF);
    }

    public boolean isInstructor() {
        return hasRole(AppRole.INSTRUCTOR);
    }

    public boolean isLearner() {
        return hasRole(AppRole.LEARNER);
    }

    public boolean isParent() {
        return hasRole(AppRole.PARENT);
    }
}
