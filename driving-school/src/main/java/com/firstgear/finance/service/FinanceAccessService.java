package com.firstgear.finance.service;

import com.firstgear.finance.exception.FinanceForbiddenException;
import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Set;

/**
 * Role and ownership checks for the finance module using Foundation's CurrentUser.
 */
@Service
@RequiredArgsConstructor
public class FinanceAccessService {

    private static final Set<String> STAFF_OR_OWNER = Set.of("OWNER", "STAFF");

    private final CurrentUserProvider currentUserProvider;

    public String emailLower() {
        // Empty (not an exception) without a JWT: schedulers and the public enrolment-form flow also reach finance.
        String email = currentUserProvider.currentEmailOrNull();
        return email == null ? "" : email;
    }

    public String roleUpper() {
        return currentUserProvider.get().map(CurrentUser::role).map(AppRole::name).orElse("");
    }

    public boolean isOwner() {
        return "OWNER".equals(roleUpper());
    }

    public boolean isStaffOrOwner() {
        return STAFF_OR_OWNER.contains(roleUpper());
    }

    public boolean isInstructor() {
        return "INSTRUCTOR".equals(roleUpper());
    }

    public boolean isLearner() {
        return "LEARNER".equals(roleUpper());
    }

    public boolean isParent() {
        return "PARENT".equals(roleUpper());
    }

    public void requireOwner() {
        if (!isOwner()) {
            throw new FinanceForbiddenException("Only OWNER may perform this action");
        }
    }

    public void requireStaffOrOwner() {
        if (!isStaffOrOwner()) {
            throw new FinanceForbiddenException("Only STAFF or OWNER may access this resource");
        }
    }

    public void requireInstructor() {
        if (!isInstructor()) {
            throw new FinanceForbiddenException("Only INSTRUCTOR may access this endpoint");
        }
    }

    public void requireLearner() {
        if (!isLearner()) {
            throw new FinanceForbiddenException("Only LEARNER may access this endpoint");
        }
    }

    public void requireParent() {
        if (!isParent()) {
            throw new FinanceForbiddenException("Only PARENT may access this endpoint");
        }
    }
}
