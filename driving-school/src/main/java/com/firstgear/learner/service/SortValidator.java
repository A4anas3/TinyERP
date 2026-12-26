package com.firstgear.learner.service;

import com.firstgear.shared.exception.BadRequestException;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

/**
 * Validates requested sort properties against an explicit allow-list per list endpoint
 * so unknown fields return HTTP 400 instead of leaking a 500 error from JPQL.
 */
final class SortValidator {

    private SortValidator() {
    }

    static void validate(Pageable pageable, Set<String> allowedFields) {
        if (pageable == null || pageable.getSort().isUnsorted()) {
            return;
        }
        for (Sort.Order order : pageable.getSort()) {
            if (!allowedFields.contains(order.getProperty())) {
                throw new BadRequestException("INVALID_SORT_FIELD",
                        "Sorting by '" + order.getProperty() + "' is not supported.");
            }
        }
    }
}
