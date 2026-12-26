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

    @Query(
            value = """
                    SELECT u.id FROM User u
                    WHERE (:filterEnabled = false OR u.enabled = :enabled)
                      AND (:pendingOnly = false OR NOT EXISTS (
                          SELECT 1 FROM User u2 JOIN u2.roles r
                          WHERE u2.id = u.id
                            AND r.name IN ('OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT')
                      ))
                      AND (:searchPattern = ''
                           OR LOWER(u.email) LIKE :searchPattern ESCAPE '\\'
                           OR LOWER(COALESCE(u.fullName, '')) LIKE :searchPattern ESCAPE '\\')
                    """,
            countQuery = """
                    SELECT COUNT(u) FROM User u
                    WHERE (:filterEnabled = false OR u.enabled = :enabled)
                      AND (:pendingOnly = false OR NOT EXISTS (
                          SELECT 1 FROM User u2 JOIN u2.roles r
                          WHERE u2.id = u.id
                            AND r.name IN ('OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT')
                      ))
                      AND (:searchPattern = ''
                           OR LOWER(u.email) LIKE :searchPattern ESCAPE '\\'
                           OR LOWER(COALESCE(u.fullName, '')) LIKE :searchPattern ESCAPE '\\')
                    """
    )
    Page<UUID> findFilteredIds(
            @Param("filterEnabled") boolean filterEnabled,
            @Param("enabled") boolean enabled,
            @Param("pendingOnly") boolean pendingOnly,
            @Param("searchPattern") String searchPattern,
            Pageable pageable
    );

    @EntityGraph(attributePaths = "roles")
    List<User> findWithRolesByIdIn(Collection<UUID> ids);

    boolean existsByEmail(String email);
}
