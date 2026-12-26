package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.LearnerSkill;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LearnerSkillRepository extends JpaRepository<LearnerSkill, UUID> {

    List<LearnerSkill> findByLearnerIdAndVehicleTypeOrderBySortOrderAscSkillNameAsc(
            UUID learnerId, ProgressVehicleType vehicleType);

    List<LearnerSkill> findByLearnerIdAndVehicleTypeAndSkillCodeIn(
            UUID learnerId, ProgressVehicleType vehicleType, Collection<String> skillCodes);

    Optional<LearnerSkill> findByLearnerIdAndVehicleTypeAndSkillCode(
            UUID learnerId, ProgressVehicleType vehicleType, String skillCode);
}
