package com.odoo.auth.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSenderImpl;

import java.util.Properties;

/**
 * Keeps SMTP auth enabled by default for Brevo, while allowing unauthenticated local relays
 * such as Mailpit (compose profile {@code dev}) when {@code BREVO_SMTP_USERNAME} is left blank.
 */
@Configuration
public class MailConfig {

    private static final Logger log = LoggerFactory.getLogger(MailConfig.class);

    @Bean
    public static BeanPostProcessor smtpAuthFallbackPostProcessor() {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) throws BeansException {
                if (bean instanceof JavaMailSenderImpl sender
                        && sender.getHost() != null
                        && !sender.getHost().isBlank()
                        && (sender.getUsername() == null || sender.getUsername().isBlank())) {
                    Properties props = sender.getJavaMailProperties();
                    if ("true".equalsIgnoreCase(props.getProperty("mail.smtp.auth"))) {
                        props.setProperty("mail.smtp.auth", "false");
                        log.warn("BREVO_SMTP_USERNAME is blank; disabling SMTP authentication (for local Mailpit dev only).");
                    }
                    sender.setUsername(null);
                    sender.setPassword(null);
                }
                return bean;
            }
        };
    }
}
