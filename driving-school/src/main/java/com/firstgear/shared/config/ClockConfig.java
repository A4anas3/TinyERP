package com.firstgear.shared.config;

import com.firstgear.shared.util.BusinessTime;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration
public class ClockConfig {

    @Bean
    public Clock businessClock() {
        return Clock.system(BusinessTime.ZONE_ID);
    }
}
