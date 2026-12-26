package com.firstgear.shared.repository;

import com.firstgear.shared.entity.StoredFile;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface StoredFileRepository extends JpaRepository<StoredFile, UUID> {

    Optional<StoredFile> findByFilePath(String filePath);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT sf FROM StoredFile sf WHERE sf.filePath = :filePath")
    Optional<StoredFile> findByFilePathForUpdate(@Param("filePath") String filePath);
}
