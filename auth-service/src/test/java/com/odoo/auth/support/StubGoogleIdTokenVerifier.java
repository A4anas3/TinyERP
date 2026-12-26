package com.odoo.auth.support;

import com.odoo.auth.exception.InvalidCredentialsException;
import com.odoo.auth.security.GoogleIdTokenVerifier;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class StubGoogleIdTokenVerifier implements GoogleIdTokenVerifier {

    private final Map<String, GoogleUserInfo> stubbedTokens = new ConcurrentHashMap<>();

    public void stub(String idToken, GoogleUserInfo userInfo) {
        stubbedTokens.put(idToken, userInfo);
    }

    public void clear() {
        stubbedTokens.clear();
    }

    @Override
    public GoogleUserInfo verify(String idToken) {
        GoogleUserInfo userInfo = stubbedTokens.get(idToken);
        if (userInfo == null) {
            throw new InvalidCredentialsException("Invalid or expired Google ID token.");
        }
        return userInfo;
    }
}
