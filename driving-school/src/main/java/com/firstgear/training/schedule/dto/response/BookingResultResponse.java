package com.firstgear.training.schedule.dto.response;

import java.util.List;

public record BookingResultResponse<T>(
        T lesson,
        List<String> warnings
) {
}
