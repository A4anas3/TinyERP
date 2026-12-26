package com.odoo.auth.user.repository;

import com.odoo.auth.user.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {

    @EntityGraph(attributePaths = "roles")
    Optional<User> findByEmail(String email);

    @EntityGraph(attributePaths = "roles")
    Optional<User> findWithRolesById(UUID id);

    @Query(
            value = "SELECT u.id FROM User u",
            countQuery = "SELECT COUNT(u) FROM User u"
    )
    Page<UUID> findAllIds(Pageable pageable);

    @Query(
            value = "SELECT u.id FROM User u WHERE u.enabled = :enabled",
            countQuery = "SELECT COUNT(u) FROM User u WHERE u.enabled = :enabled"
    )
    Page<UUID> findIdsByEnabled(@Param("enabled") boolean enabled, Pageable pageable);

    @EntityGraph(attributePaths = "roles")
    List<User> findWithRolesByIdIn(Collection<UUID> ids);

    boolean existsByEmail(String email);
}
