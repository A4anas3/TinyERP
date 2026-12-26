package com.firstgear.shared.service;

import com.firstgear.shared.dto.request.UpdateSettingRequest;
import com.firstgear.shared.dto.response.SettingResponse;
import com.firstgear.shared.entity.Setting;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.mapper.SettingMapper;
import com.firstgear.shared.repository.SettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.List;

@Service
public class SettingService {

    private final SettingRepository settingRepository;
    private final SettingMapper settingMapper;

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
        setting.setSettingValue(request.settingValue().trim());
        Setting saved = settingRepository.saveAndFlush(setting);
        return settingMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public String getString(String key, String defaultValue) {
        return settingRepository.findBySettingKey(key)
                .map(Setting::getSettingValue)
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
}
