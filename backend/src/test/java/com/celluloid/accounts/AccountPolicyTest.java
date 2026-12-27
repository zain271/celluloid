package com.celluloid.accounts;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.time.Instant;
import java.util.Properties;
import org.junit.jupiter.api.Test;

class AccountPolicyTest {
    @Test
    void expiredChallengeFailsEvenWithCorrectCode() {
        var encoder = new AccountSecurity().passwordEncoder();
        var accounts = new Accounts(null, encoder, null, "hello@celluloid.test");
        var pending = new Accounts.Challenge("test@example.test", encoder.encode("08081234"),
                Instant.now().minusSeconds(1));
        var error = assertThrows(Accounts.Failure.class,
                () -> accounts.register(pending, "08081234", "tester", "synthetic-test-secret"));
        assertEquals("INVALID_CODE", error.code);
        assertEquals(400, error.status);
    }

    @Test
    void httpsDeploymentRequiresProtectedSessionCookiesAndEncryptedMail() throws IOException {
        var props = new Properties();
        for (String name : new String[]{"/application.properties", "/application-prod.properties"}) {
            try (var stream = getClass().getResourceAsStream(name)) {
                assertNotNull(stream);
                props.load(stream);
            }
        }
        assertEquals("true", props.getProperty("server.servlet.session.cookie.secure"));
        assertEquals("true", props.getProperty("server.servlet.session.cookie.http-only"));
        assertEquals("lax", props.getProperty("server.servlet.session.cookie.same-site"));
        assertEquals("/", props.getProperty("server.servlet.session.cookie.path"));
        assertEquals("true", props.getProperty("spring.mail.properties.mail.smtp.starttls.required"));
        assertEquals("true", props.getProperty("spring.mail.properties.mail.smtp.ssl.checkserveridentity"));
    }
}
