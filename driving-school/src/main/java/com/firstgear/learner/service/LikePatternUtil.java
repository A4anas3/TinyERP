package com.firstgear.learner.service;

/**
 * Escapes SQL LIKE wildcards so user-entered %, _, and \ are matched literally (L38).
 */
public final class LikePatternUtil {

    private LikePatternUtil() {
    }

    public static String escapeLike(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }
}
