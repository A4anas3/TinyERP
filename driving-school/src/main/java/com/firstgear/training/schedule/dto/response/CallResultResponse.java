package com.firstgear.training.schedule.dto.response;

import java.util.List;

public record CallResultResponse(
        CallTaskSummaryResponse task,
        LessonSummaryResponse lesson,
        CallLogResponse callLog,
        List<CallTaskSummaryResponse> otherOpenTasksForPhone
) {
}
