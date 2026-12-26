package com.firstgear.shared.mapper;

import com.firstgear.shared.dto.response.SettingResponse;
import com.firstgear.shared.entity.Setting;
import org.springframework.stereotype.Component;

@Component
public class SettingMapper {
    public SettingResponse toResponse(Setting setting) {
        return new SettingResponse(
                setting.getId(),
                setting.getSettingKey(),
                setting.getSettingValue(),
                setting.getDescription(),
                setting.getUpdatedAt(),
                setting.getVersion()
        );
    }
}
