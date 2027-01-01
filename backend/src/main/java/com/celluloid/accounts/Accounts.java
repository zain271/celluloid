package com.celluloid.accounts;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
final class Accounts {
    private final JdbcClient db;
    private final PasswordEncoder encoder;
    private final JavaMailSender mailer;
    private final String from;
    private final SecureRandom random = new SecureRandom();
    private final String dummyHash;

    @Value("${celluloid.registration.codes-per-ip:30}")
    private int codesPerIp = 30;

    // Single-instance development limit. Replace with a shared limiter before scaling out.
    private final Cache<String, AtomicInteger> attempts = Caffeine.newBuilder()
            .expireAfterWrite(Duration.ofMinutes(1)).maximumSize(10000).build();

    Accounts(JdbcClient db, PasswordEncoder encoder, JavaMailSender mailer,
            @Value("${celluloid.mail.from:hello@celluloid.test}") String from) {
        this.db = db;
        this.encoder = encoder;
        this.mailer = mailer;
        this.from = from;
        dummyHash = encoder.encode("timing-only");
    }

    static final class Failure extends RuntimeException {
        final int status;
        final String code;

        Failure(int status, String code, String message) {
            super(message);
            this.status = status;
            this.code = code;
        }
    }

    static final class Challenge {
        private final String email;
        private final String hash;
        private final Instant expires;
        private int tries;

        Challenge(String email, String hash, Instant expires) {
            this.email = email;
            this.hash = hash;
            this.expires = expires;
        }
    }

    private void limit(String key, int maximum) {
        if (attempts.get(key, ignored -> new AtomicInteger()).incrementAndGet() > maximum) {
            throw new Failure(429, "RATE_LIMITED", "Please wait a minute before trying again.");
        }
    }

    Challenge sendCode(String address, String source) {
        String email = address.toLowerCase(Locale.ROOT);
        limit("send-ip:" + source, codesPerIp);
        limit("send:" + email, 3);
        String code = String.format(Locale.ROOT, "%08d", random.nextInt(100_000_000));
        boolean known = db.sql("SELECT EXISTS (SELECT 1 FROM accounts WHERE email = ?)")
                .param(email).query(Boolean.class).single();
        var message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject("Your Celluloid account");
        message.setText(known ? "You already have a Celluloid account. Sign in with your existing password."
                : "Your Celluloid verification code is " + code
                + ". It expires in 10 minutes. Only enter it in the browser where you requested it.");
        try {
            mailer.send(message);
        } catch (MailException ignored) {
            throw new Failure(503, "MAIL_UNAVAILABLE", "We couldn't send that email. Please try again.");
        }
        return new Challenge(email, encoder.encode(code), Instant.now().plusSeconds(600));
    }

    void register(Challenge pending, String code, String handle, String password) {
        if (pending == null) throw invalidCode();
        synchronized (pending) {
            if (pending.tries++ >= 5 || !Instant.now().isBefore(pending.expires)
                    || !encoder.matches(code, pending.hash)) throw invalidCode();
            try {
                db.sql("INSERT INTO accounts (email, handle, password_hash) VALUES (?, ?, ?)")
                        .params(pending.email, handle.toLowerCase(Locale.ROOT), encoder.encode(password)).update();
                pending.tries = 5;
            } catch (DuplicateKeyException ignored) {
                throw new Failure(409, "ACCOUNT_CONFLICT", "That handle or email is already in use.");
            }
        }
    }

    private static Failure invalidCode() {
        return new Failure(400, "INVALID_CODE", "Check your code or request a new one in this browser.");
    }

    String authenticate(String address, String password, String source) {
        String email = address.toLowerCase(Locale.ROOT);
        limit("login-ip:" + source, 60);
        limit("login:" + email, 5);
        record Credentials(String handle, String hash) {}
        var user = db.sql("SELECT handle, password_hash FROM accounts WHERE email = ? AND verified_at IS NOT NULL")
                .param(email).query((row, n) -> new Credentials(row.getString(1), row.getString(2))).optional();
        boolean matched = encoder.matches(password, user.map(Credentials::hash).orElse(dummyHash));
        if (!matched || user.isEmpty()) {
            throw new Failure(401, "SIGN_IN_FAILED", "Unable to sign in. Check your email and password.");
        }
        attempts.invalidate("login:" + email);
        return user.get().handle();
    }

    record Preferences(boolean completed, String mood) {}

    Preferences preferences(String handle) {
        return db.sql("SELECT onboarded_at IS NOT NULL, mood FROM accounts WHERE handle = ?")
                .param(handle).query((row, n) -> new Preferences(row.getBoolean(1), row.getString(2))).single();
    }

    void save(String handle, String mood) {
        db.sql("UPDATE accounts SET mood = :mood, onboarded_at = now() WHERE handle = :handle")
                .param("mood", mood, java.sql.Types.VARCHAR).param("handle", handle).update();
    }
}
