package com.celluloid.accounts;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

// Separate from member sessions. Only the liveness probe is public.
@Component
@Profile("pilot")
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
final class PilotGate extends OncePerRequestFilter {
    private final byte[] expected;

    PilotGate(@Value("${PILOT_AUTH_SHA256}") String digest) {
        expected = HexFormat.of().parseHex(digest);
        if (expected.length != 32) throw new IllegalArgumentException("Invalid pilot gate configuration");
    }

    private boolean allowed(String header) {
        if (header == null) return false;
        try {
            return MessageDigest.isEqual(expected, MessageDigest.getInstance("SHA-256")
                    .digest(header.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        response.setHeader("Cache-Control", "private, no-store");
        if ("GET".equals(request.getMethod()) && "/actuator/health/liveness".equals(request.getRequestURI())) {
            chain.doFilter(request, response);
            return;
        }
        if (!allowed(request.getHeader("Authorization"))) {
            response.setHeader("WWW-Authenticate", "Basic realm=\"Celluloid pilot\"");
            response.setStatus(401);
            return;
        }
        chain.doFilter(request, response);
    }
}
