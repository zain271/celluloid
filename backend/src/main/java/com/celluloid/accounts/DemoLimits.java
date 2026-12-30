package com.celluloid.accounts;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Profile("demo")
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
final class DemoLimits extends OncePerRequestFilter {
    private final Cache<String, AtomicInteger> counters = Caffeine.newBuilder()
            .expireAfterWrite(Duration.ofMinutes(1)).maximumSize(2048).build();

    private boolean exceeded(String key, int limit) {
        return counters.get(key, ignored -> new AtomicInteger()).incrementAndGet() > limit;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws IOException, ServletException {
        var session = req.getSession(false);
        if (session != null && session.getAttribute(DemoSessions.END) instanceof Long end
                && end <= System.currentTimeMillis()) session.invalidate();
        String path = req.getRequestURI();
        if (path.startsWith("/api/")) {
            res.setHeader("Cache-Control", "no-store");
            String id = req.getRemoteAddr();
            if (exceeded("total", 900) || exceeded("client:" + id, 300)
                    || (path.equals("/api/v1/demo") && req.getMethod().equals("POST")
                    && (exceeded("starts", 40) || exceeded("start:" + id, 12)))) {
                res.setStatus(429);
                res.setHeader("Retry-After","60");
                res.setContentType("application/json");
                res.getWriter().write("{\"message\":\"The demo is busy. Try again in a minute.\"}");
                return;
            }
        }
        chain.doFilter(req, res);
    }
}
