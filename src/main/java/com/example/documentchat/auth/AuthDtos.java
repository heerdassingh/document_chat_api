package com.example.documentchat.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthDtos {
    private AuthDtos() {}

    public record Credentials(
            @NotBlank @Size(max = 80) String username,
            @NotBlank @Size(min = 8, max = 128) String password) {}

    public record TokenResponse(String token, String tokenType, long expiresInSeconds) {}
}
