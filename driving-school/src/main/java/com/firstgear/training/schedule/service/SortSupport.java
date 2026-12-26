package com.firstgear.training.schedule.service;

import com.firstgear.shared.exception.BadRequestException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

/**
 * Validates Pageable sort fields against an allowlist so unknown fields return 400 instead of 500.
 */
public final class SortSupport {

    private static final int MAX_PAGE_SIZE = 100;

    private SortSupport() {
    }

    public static Pageable sanitize(Pageable pageable, Set<String> allowedFields, Sort defaultSort) {
        int size = Math.min(Math.max(1, pageable.getPageSize()), MAX_PAGE_SIZE);
        int page = Math.max(0, pageable.getPageNumber());
        Sort sort = pageable.getSort();
        if (sort == null || sort.isUnsorted()) {
            return PageRequest.of(page, size, defaultSort);
        }
        for (Sort.Order order : sort) {
            if (!allowedFields.contains(order.getProperty())) {
                throw new BadRequestException("INVALID_SORT", "Unsupported sort field: " + order.getProperty());
            }
        }
        return PageRequest.of(page, size, sort);
    }
}
