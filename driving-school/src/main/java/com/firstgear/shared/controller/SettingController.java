package com.firstgear.shared.controller;

import com.firstgear.shared.dto.request.UpdateSettingRequest;
import com.firstgear.shared.dto.response.SettingResponse;
import com.firstgear.shared.service.SettingService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/settings")
@PreAuthorize("hasRole('OWNER')")
public class SettingController {

    private final SettingService settingService;

    public SettingController(SettingService settingService) {
        this.settingService = settingService;
    }

    @GetMapping
    public List<SettingResponse> listAll() {
        return settingService.listAll();
    }

    @GetMapping("/{key}")
    public SettingResponse getByKey(@PathVariable String key) {
        return settingService.getByKey(key);
    }

    @PatchMapping("/{key}")
    public SettingResponse update(@PathVariable String key,
                                  @Valid @RequestBody UpdateSettingRequest request) {
        return settingService.update(key, request);
    }
}
