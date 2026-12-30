package com.celluloid.accounts;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@EnableScheduling
@Profile("demo")
@RequestMapping("/api/v1/demo")
class DemoSessions {
    static final String END = "demoEnd";
    private final JdbcTemplate db;
    private final HttpSessionSecurityContextRepository sessions;
    private final int seconds;
    private boolean pending = true;

    DemoSessions(JdbcTemplate db, HttpSessionSecurityContextRepository sessions,
                 @Value("${demo.seconds:1800}") int seconds) {
        this.db = db;
        this.sessions = sessions;
        this.seconds = seconds;
        if (seconds < 1 || seconds > 1800 || !Boolean.TRUE.equals(db.queryForObject("""
                SELECT current_database()='celluloid_demo' AND EXISTS (
                  SELECT FROM information_schema.columns WHERE table_schema='public'
                    AND table_name='accounts' AND column_name='demo_until')
                """, Boolean.class))) throw new IllegalStateException("Dedicated demo database required");
    }

    record Visit(String handle, long remainingMs) {}

    @PostMapping
    synchronized Visit start(Principal member, HttpServletRequest request, HttpServletResponse response) {
        if (member != null) {
            var end = (Long) request.getSession().getAttribute(END);
            return new Visit(member.getName(), Math.max(0, end - System.currentTimeMillis()));
        }
        if (db.queryForObject("SELECT count(*) FROM accounts", Long.class) >= 200)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        var name = "d_" + UUID.randomUUID().toString().replace("-", "").substring(0, 22);
        long end = System.currentTimeMillis() + seconds * 1000L;
        db.update("""
            INSERT INTO accounts (handle, email, password_hash, onboarded_at, demo_until)
            VALUES (?, ?, 'disabled', now(), ?)
            """, name, name + "@demo.invalid", java.sql.Timestamp.from(Instant.ofEpochMilli(end)));
        pending = true;
        request.getSession().invalidate();
        request.getSession(true).setAttribute(END, end);
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                name, null, List.of(new SimpleGrantedAuthority("ROLE_DEMO"))));
        SecurityContextHolder.setContext(context);
        sessions.saveContext(context, request, response);
        return new Visit(name, Math.max(0, end - System.currentTimeMillis()));
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void finish(Principal member, @RequestHeader("X-Expected-Handle") String expected, HttpServletRequest request) {
        if (!member.getName().equals(expected)) throw new ResponseStatusException(HttpStatus.CONFLICT);
        db.update("DELETE FROM accounts WHERE handle=? AND demo_until IS NOT NULL", member.getName());
        request.getSession().invalidate();
        SecurityContextHolder.clearContext();
    }

    // Stop querying once empty so an idle hosted database can sleep. Restart resumes orphan cleanup.
    @Scheduled(fixedDelayString = "${demo.cleanup-ms:60000}")
    synchronized void clean() {
        if (!pending) return;
        db.update("""
            DELETE FROM accounts WHERE id IN (SELECT id FROM accounts WHERE demo_until <= now()
                ORDER BY demo_until LIMIT 50)
            """);
        pending = Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT FROM accounts)", Boolean.class));
    }
}
