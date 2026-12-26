package com.firstgear.shared.service;

import com.firstgear.shared.dto.request.UpdateSettingRequest;
import com.firstgear.shared.dto.response.SettingResponse;
import com.firstgear.shared.entity.Setting;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.mapper.SettingMapper;
import com.firstgear.shared.repository.SettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * School settings with strict value validation (S10) and in-memory caching cleared on update (S20).
 */
@Service
public class SettingService {

    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm");
    private static final Set<String> LL_CHECK_MODES = Set.of("OFF", "WARN", "BLOCK");
    private static final Pattern GSTIN_PATTERN = Pattern.compile("^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^[+]?[0-9\\s-]{7,20}$");
    private static final BigDecimal MAX_MONEY = new BigDecimal("1000000");

    private final SettingRepository settingRepository;
    private final SettingMapper settingMapper;
    private final ConcurrentHashMap<String, String> cache = new ConcurrentHashMap<>();

    public SettingService(SettingRepository settingRepository, SettingMapper settingMapper) {
        this.settingRepository = settingRepository;
        this.settingMapper = settingMapper;
    }

    @Transactional(readOnly = true)
    public List<SettingResponse> listAll() {
        return settingRepository.findAllByOrderBySettingKeyAsc().stream()
                .map(settingMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public SettingResponse getByKey(String key) {
        Setting setting = settingRepository.findBySettingKey(key)
                .orElseThrow(() -> new ResourceNotFoundException("SETTING_NOT_FOUND", "Setting not found: " + key));
        return settingMapper.toResponse(setting);
    }

    @Transactional
    public SettingResponse update(String key, UpdateSettingRequest request) {
        Setting setting = settingRepository.findBySettingKey(key)
                .orElseThrow(() -> new ResourceNotFoundException("SETTING_NOT_FOUND", "Setting not found: " + key));
        if (!setting.getVersion().equals(request.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Setting was modified by someone else. Refresh and retry.");
        }
        String normalizedValue = validateAndNormalize(key, request.settingValue());
        validateTimeOrdering(key, normalizedValue);

        setting.setSettingValue(normalizedValue);
        Setting saved = settingRepository.saveAndFlush(setting);
        evict(key);
        return settingMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public String getString(String key, String defaultValue) {
        String cached = cache.get(key);
        if (cached != null) {
            return cached;
        }
        return settingRepository.findBySettingKey(key)
                .map(s -> {
                    cache.put(key, s.getSettingValue());
                    return s.getSettingValue();
                })
                .orElse(defaultValue);
    }

    @Transactional(readOnly = true)
    public int getInt(String key, int defaultValue) {
        String raw = getString(key, null);
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        return Integer.parseInt(raw.trim());
    }

    @Transactional(readOnly = true)
    public BigDecimal getBigDecimal(String key, BigDecimal defaultValue) {
        String raw = getString(key, null);
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        return new BigDecimal(raw.trim());
    }

    @Transactional(readOnly = true)
    public boolean getBoolean(String key, boolean defaultValue) {
        String raw = getString(key, null);
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        return Boolean.parseBoolean(raw.trim());
    }

    @Transactional(readOnly = true)
    public LocalTime getLocalTime(String key, LocalTime defaultValue) {
        String raw = getString(key, null);
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        return LocalTime.parse(raw.trim());
    }

    public void clearCache() {
        cache.clear();
    }

    private void evict(String key) {
        cache.remove(key);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    cache.remove(key);
                }

                @Override
                public void afterCompletion(int status) {
                    cache.remove(key);
                }
            });
        }
    }

    private void validateTimeOrdering(String key, String normalizedValue) {
        if ("open_time".equals(key)) {
            LocalTime newOpen = LocalTime.parse(normalizedValue, TIME_FORMAT);
            LocalTime close = getLocalTime("close_time", null);
            if (close != null && !newOpen.isBefore(close)) {
                throw new BadRequestException("INVALID_SETTING_VALUE",
                        "open_time must be earlier than close_time (" + close.format(TIME_FORMAT) + ").");
            }
        } else if ("close_time".equals(key)) {
            LocalTime newClose = LocalTime.parse(normalizedValue, TIME_FORMAT);
            LocalTime open = getLocalTime("open_time", null);
            if (open != null && !open.isBefore(newClose)) {
                throw new BadRequestException("INVALID_SETTING_VALUE",
                        "close_time must be later than open_time (" + open.format(TIME_FORMAT) + ").");
            }
        }
    }

    private static String validateAndNormalize(String key, String rawValue) {
        String value = rawValue == null ? "" : rawValue.trim();
        return switch (key) {
            case "open_time", "close_time" -> validateTime(key, value);
            case "late_cancel_hours" -> validateIntRange(key, value, 0, 72);
            case "ll_wait_days" -> validateIntRange(key, value, 0, 365);
            case "ll_valid_months" -> validateIntRange(key, value, 1, 60);
            case "slot_step_minutes" -> validateIntRange(key, value, 5, 120);
            case "pickup_buffer_before_min", "pickup_buffer_after_min" -> validateIntRange(key, value, 0, 180);
            case "retest_gap_days" -> validateIntRange(key, value, 0, 365);
            case "mock_question_count" -> validateIntRange(key, value, 1, 200);
            case "mock_ready_attempts" -> validateIntRange(key, value, 1, 20);
            case "gst_rate_percent", "mock_pass_percent", "mock_ready_percent" ->
                    validateDecimalRange(key, value, BigDecimal.ZERO, new BigDecimal("100"));
            case "extra_lesson_price", "trial_fee" ->
                    validateDecimalRange(key, value, BigDecimal.ZERO, MAX_MONEY);
            case "price_includes_gst" -> validateBoolean(key, value);
            case "ll_check_mode" -> validateEnum(key, value, LL_CHECK_MODES);
            case "school_name" -> validateMaxLength(key, value, 200);
            case "school_address" -> validateMaxLength(key, value, 500);
            case "school_gstin" -> validateGstin(key, value);
            case "breakdown_alert_phone" -> validateOptionalPattern(key, value, PHONE_PATTERN,
                    "a valid phone number (7 to 20 digits)");
            case "breakdown_alert_email" -> validateOptionalPattern(key, value, EMAIL_PATTERN,
                    "a valid email address");
            default -> validateMaxLength(key, value, 500);
        };
    }

    private static String validateTime(String key, String value) {
        if (!value.matches("^\\d{2}:\\d{2}$")) {
            throw invalid(key, "must be a valid 24-hour time in HH:mm format.");
        }
        try {
            return LocalTime.parse(value, TIME_FORMAT).format(TIME_FORMAT);
        } catch (DateTimeParseException ex) {
            throw invalid(key, "must be a valid 24-hour time in HH:mm format.");
        }
    }

    private static String validateIntRange(String key, String value, int min, int max) {
        try {
            int parsed = Integer.parseInt(value);
            if (parsed < min || parsed > max) {
                throw invalid(key, "must be an integer between " + min + " and " + max + ".");
            }
            return String.valueOf(parsed);
        } catch (NumberFormatException ex) {
            throw invalid(key, "must be an integer between " + min + " and " + max + ".");
        }
    }

    private static String validateDecimalRange(String key, String value, BigDecimal min, BigDecimal max) {
        try {
            BigDecimal parsed = new BigDecimal(value);
            if (parsed.compareTo(min) < 0 || parsed.compareTo(max) > 0) {
                throw invalid(key, "must be a number between " + min.toPlainString() + " and " + max.toPlainString() + ".");
            }
            return parsed.stripTrailingZeros().toPlainString();
        } catch (NumberFormatException ex) {
            throw invalid(key, "must be a number between " + min.toPlainString() + " and " + max.toPlainString() + ".");
        }
    }

    private static String validateBoolean(String key, String value) {
        if ("true".equalsIgnoreCase(value) || "false".equalsIgnoreCase(value)) {
            return value.toLowerCase(Locale.ROOT);
        }
        throw invalid(key, "must be 'true' or 'false'.");
    }

    private static String validateEnum(String key, String value, Set<String> allowed) {
        String upper = value.toUpperCase(Locale.ROOT);
        if (!allowed.contains(upper)) {
            throw invalid(key, "must be one of: " + String.join(", ", allowed) + ".");
        }
        return upper;
    }

    private static String validateMaxLength(String key, String value, int maxLength) {
        if (value.length() > maxLength) {
            throw invalid(key, "must be at most " + maxLength + " characters.");
        }
        return value;
    }

    private static String validateGstin(String key, String value) {
        if (value.isEmpty()) {
            return value;
        }
        String upper = value.toUpperCase(Locale.ROOT);
        if (!GSTIN_PATTERN.matcher(upper).matches()) {
            throw invalid(key, "must be blank or a valid 15-character GSTIN.");
        }
        return upper;
    }

    private static String validateOptionalPattern(String key, String value, Pattern pattern, String description) {
        if (value.isEmpty()) {
            return value;
        }
        if (!pattern.matcher(value).matches()) {
            throw invalid(key, "must be blank or " + description + ".");
        }
        return value;
    }

    private static BadRequestException invalid(String key, String requirement) {
        return new BadRequestException("INVALID_SETTING_VALUE", "Setting '" + key + "' " + requirement);
    }
}
