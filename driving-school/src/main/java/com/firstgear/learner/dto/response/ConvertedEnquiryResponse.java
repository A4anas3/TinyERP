package com.firstgear.learner.dto.response;

import java.time.Instant;
import java.util.UUID;

public record ConvertedEnquiryResponse(UUID id, String enquiryNo, String courseName, Instant convertedAt) {}
