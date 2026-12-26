package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRequireAPIKey(t *testing.T) {
	ok := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	cases := []struct {
		name, key, path, header, password string
		want                              int
	}{
		{"no key configured", "", "/api/send", "", "", http.StatusOK},
		{"health is open", "secret", "/health", "", "", http.StatusOK},
		{"missing key", "secret", "/api/send", "", "", http.StatusUnauthorized},
		{"wrong key", "secret", "/api/send", "nope", "", http.StatusUnauthorized},
		{"header key", "secret", "/api/send", "secret", "", http.StatusOK},
		{"browser password", "secret", "/", "", "secret", http.StatusOK},
		{"path tricks do not bypass", "secret", "/health/../api/send", "", "", http.StatusUnauthorized},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tc.path, nil)
			if tc.header != "" {
				req.Header.Set("X-API-Key", tc.header)
			}
			if tc.password != "" {
				req.SetBasicAuth("admin", tc.password)
			}
			rec := httptest.NewRecorder()
			requireAPIKey(tc.key, ok).ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Fatalf("got %d, want %d", rec.Code, tc.want)
			}
		})
	}
}
