package com.example.documentchat.auth;

import com.example.documentchat.auth.AuthDtos.Credentials;
import com.example.documentchat.auth.AuthDtos.TokenResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Public authentication endpoints for creating accounts and issuing JWTs. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)
    public TokenResponse signup(@Valid @RequestBody Credentials credentials) {
        return authService.signup(credentials);
    }

    @PostMapping("/signin")
    public TokenResponse signin(@Valid @RequestBody Credentials credentials) {
        return authService.signin(credentials);
    }
}
