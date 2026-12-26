package com.odoo.auth.security;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.RSAKey;
import com.odoo.auth.config.JwtProperties;
import org.springframework.security.converter.RsaKeyConverters;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;

final class RsaKeyLoader {

    private RsaKeyLoader() {
    }

    static RSAKey loadSigningKey(JwtProperties properties) {
        requireNonBlank(properties.issuer(), "JWT_ISSUER (app.jwt.issuer)");
        requireNonBlank(properties.kid(), "JWT_KID (app.jwt.kid)");
        requireNonBlank(properties.privateKeyPath(), "JWT_PRIVATE_KEY_PATH (app.jwt.private-key-path)");
        requireNonBlank(properties.publicKeyPath(), "JWT_PUBLIC_KEY_PATH (app.jwt.public-key-path)");

        Path privateKeyPath = requireReadableFile(properties.privateKeyPath(), "JWT_PRIVATE_KEY_PATH");
        Path publicKeyPath = requireReadableFile(properties.publicKeyPath(), "JWT_PUBLIC_KEY_PATH");

        RSAPrivateKey privateKey = readPrivateKey(privateKeyPath);
        RSAPublicKey publicKey = readPublicKey(publicKeyPath);

        if (!privateKey.getModulus().equals(publicKey.getModulus())) {
            throw new IllegalStateException(
                    "JWT RSA private key and public key do not match (modulus mismatch).");
        }

        return new RSAKey.Builder(publicKey)
                .privateKey(privateKey)
                .keyID(properties.kid().trim())
                .algorithm(JWSAlgorithm.RS256)
                .keyUse(KeyUse.SIGNATURE)
                .build();
    }

    private static void requireNonBlank(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException("Missing required JWT configuration: " + name);
        }
    }

    private static Path requireReadableFile(String rawPath, String envName) {
        Path path = Path.of(rawPath.trim());
        if (!Files.exists(path)) {
            throw new IllegalStateException(envName + " file does not exist: " + path);
        }
        if (!Files.isRegularFile(path)) {
            throw new IllegalStateException(envName + " path is not a regular file: " + path);
        }
        if (!Files.isReadable(path)) {
            throw new IllegalStateException(envName + " file is not readable: " + path);
        }
        return path;
    }

    private static RSAPrivateKey readPrivateKey(Path path) {
        try (InputStream in = Files.newInputStream(path)) {
            RSAPrivateKey key = RsaKeyConverters.pkcs8().convert(in);
            if (key == null) {
                throw new IllegalStateException("Parsed RSA private key is null for JWT_PRIVATE_KEY_PATH: " + path);
            }
            return key;
        } catch (IOException | RuntimeException ex) {
            throw new IllegalStateException(
                    "Failed to load PKCS#8 RSA private key from JWT_PRIVATE_KEY_PATH (" + path
                            + "). Ensure it is a valid PEM-encoded PKCS#8 RSA private key.",
                    ex
            );
        }
    }

    private static RSAPublicKey readPublicKey(Path path) {
        try (InputStream in = Files.newInputStream(path)) {
            RSAPublicKey key = RsaKeyConverters.x509().convert(in);
            if (key == null) {
                throw new IllegalStateException("Parsed RSA public key is null for JWT_PUBLIC_KEY_PATH: " + path);
            }
            return key;
        } catch (IOException | RuntimeException ex) {
            throw new IllegalStateException(
                    "Failed to load X.509 RSA public key from JWT_PUBLIC_KEY_PATH (" + path
                            + "). Ensure it is a valid PEM-encoded X.509 SubjectPublicKeyInfo RSA public key.",
                    ex
            );
        }
    }
}
