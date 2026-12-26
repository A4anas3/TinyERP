package com.firstgear.learner.repository;

import com.firstgear.shared.util.BusinessTime;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Generates readable sequential numbers from PostgreSQL sequences in schema learner.
 */
@Repository
public class LearnerNumberGenerator {

    private final JdbcTemplate jdbcTemplate;

    public LearnerNumberGenerator(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public String nextEnquiryNo() {
        return format("ENQ", nextVal("learner.enquiry_no_seq"));
    }

    public String nextLearnerNo() {
        return format("LRN", nextVal("learner.learner_no_seq"));
    }

    public String nextEnrolmentNo() {
        return format("ENR", nextVal("learner.enrolment_no_seq"));
    }

    private long nextVal(String sequenceName) {
        Long value = jdbcTemplate.queryForObject("SELECT nextval('" + sequenceName + "')", Long.class);
        return value == null ? 1L : value;
    }

    private String format(String prefix, long value) {
        return String.format("%s-%d-%04d", prefix, BusinessTime.currentYear(), value);
    }
}
