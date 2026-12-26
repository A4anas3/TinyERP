package com.firstgear.shared.util;

import com.firstgear.shared.exception.BadRequestException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

/**
 * Validates Pageable sort properties against an explicit per-endpoint allowlist (S8).
 */
public final class SortValidator {

    private SortValidator() {
    }

    public static Pageable validateAndDefault(Pageable pageable, Set<String> allowedFields, Sort defaultSort) {
        if (pageable == null || pageable.isUnpaged()) {
            return pageable;
        }
        Sort sort = pageable.getSort();
        if (sort.isUnsorted()) {
            return defaultSort == null
                    ? pageable
                    : PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), defaultSort);
        }
        for (Sort.Order order : sort) {
            if (!allowedFields.contains(order.getProperty())) {
                throw new BadRequestException("INVALID_SORT_FIELD",
                        "Sorting by '" + order.getProperty() + "' is not supported.");
            }
        }
        return pageable;
    }
}
