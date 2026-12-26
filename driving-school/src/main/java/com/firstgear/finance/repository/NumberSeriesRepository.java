package com.firstgear.finance.repository;

import com.firstgear.finance.entity.NumberSeries;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface NumberSeriesRepository extends JpaRepository<NumberSeries, UUID> {

    @Modifying
    @Query(value = """
            INSERT INTO finance.number_series (series_key, prefix, last_number, created_at, updated_at, version)
            VALUES (:seriesKey, :prefix, 0, now(), now(), 0)
            ON CONFLICT (series_key) DO NOTHING
            """, nativeQuery = true)
    void ensureSeries(@Param("seriesKey") String seriesKey, @Param("prefix") String prefix);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT n FROM NumberSeries n WHERE n.seriesKey = :seriesKey")
    Optional<NumberSeries> findBySeriesKeyForUpdate(@Param("seriesKey") String seriesKey);
}
