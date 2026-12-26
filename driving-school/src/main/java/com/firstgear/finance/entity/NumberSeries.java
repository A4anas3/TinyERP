package com.firstgear.finance.entity;

import com.firstgear.shared.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "number_series", schema = "finance")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NumberSeries extends BaseEntity {

    @Column(name = "series_key", nullable = false, unique = true)
    private String seriesKey;

    @Column(name = "prefix", nullable = false)
    private String prefix;

    @Builder.Default
    @Column(name = "last_number", nullable = false)
    private Integer lastNumber = 0;
}
