package com.hoops.seed;

import com.hoops.user.AppUser;
import com.hoops.user.Role;
import com.hoops.user.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Creates the first Admin from ADMIN_EMAIL / ADMIN_PASSWORD if there is no Admin yet. */
@Slf4j
@Component
@Order(1)
public class AdminBootstrap implements ApplicationRunner {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String email;
    private final String password;
    private final String name;

    public AdminBootstrap(UserRepository users, PasswordEncoder encoder, @Value("${app.admin.email}") String email,
                          @Value("${app.admin.password}") String password, @Value("${app.admin.name}") String name) {
        this.users = users;
        this.encoder = encoder;
        this.email = email;
        this.password = password;
        this.name = name;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.existsByRole(Role.ADMIN)) return;
        if (email.isBlank() || password.length() < 8) {
            log.warn("No Admin account yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ chars) and restart to create one.");
            return;
        }
        users.save(new AppUser(name, email, encoder.encode(password), Role.ADMIN));
        log.info("Created Admin account {}", email);
    }
}
