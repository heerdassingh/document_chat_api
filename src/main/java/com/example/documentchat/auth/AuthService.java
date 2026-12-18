package com.example.documentchat.auth;

import com.example.documentchat.auth.AuthDtos.Credentials;
import com.example.documentchat.auth.AuthDtos.TokenResponse;
import com.example.documentchat.user.AppUser;
import com.example.documentchat.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository users, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public TokenResponse signup(Credentials credentials) {
        String username = credentials.username().trim();
        log.info("Signup attempt for username={}", username);
        if (users.existsByUsername(username)) {
            log.warn("Signup rejected for username={}: username already exists", username);
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Username already exists");
        }

        users.save(new AppUser(username, passwordEncoder.encode(credentials.password())));
        log.info("User signed up successfully: username={}", username);
        return issueToken(username);
    }

    @Transactional(readOnly = true)
    public TokenResponse signin(Credentials credentials) {
        String username = credentials.username().trim();
        log.info("Signin attempt for username={}", username);
        AppUser user = users.findByUsername(username)
                .orElseThrow(() -> {
                    log.warn("Signin failed for username={}: user not found", username);
                    return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
                });

        if (!passwordEncoder.matches(credentials.password(), user.getPasswordHash())) {
            log.warn("Signin failed for username={}: invalid password", username);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        }
        log.info("User signed in successfully: username={}", user.getUsername());
        return issueToken(user.getUsername());
    }

    private TokenResponse issueToken(String username) {
        String token = jwtService.create(username);
        log.info("Issued Bearer token for username={}, expiresInSeconds={}", username, jwtService.expirySeconds());
        return new TokenResponse(token, "Bearer", jwtService.expirySeconds());
    }
}
