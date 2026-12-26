package com.firstgear.shared.repository;

import com.firstgear.shared.entity.Setting;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SettingRepository extends JpaRepository<Setting, UUID> {
    Optional<Setting> findBySettingKey(String settingKey);
    List<Setting> findAllByOrderBySettingKeyAsc();
}
