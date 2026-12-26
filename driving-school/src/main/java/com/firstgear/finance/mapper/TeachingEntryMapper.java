package com.firstgear.finance.mapper;

import com.firstgear.finance.dto.response.TeachingEntryResponse;
import com.firstgear.finance.entity.TeachingEntry;
import org.springframework.stereotype.Component;

@Component
public class TeachingEntryMapper {

    public TeachingEntryResponse toResponse(TeachingEntry entry) {
        return new TeachingEntryResponse(
                entry.getId(),
                entry.getLessonId(),
                entry.getLessonNo(),
                entry.getTaughtOn(),
                entry.getMinutes(),
                entry.getHourlyRate(),
                entry.getAmount(),
                entry.getPayrollId() != null
        );
    }
}
