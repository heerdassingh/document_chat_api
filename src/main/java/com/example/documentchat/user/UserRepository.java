package com.example.documentchat.user;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/** JPA repository for looking up and checking registered users. */
public interface UserRepository extends JpaRepository<AppUser, Long> {

    Optional<AppUser> findByUsername(String username);

    boolean existsByUsername(String username);
}
