package com.celluloid.accounts;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

@Configuration
class AccountSecurity {
    @Bean
    PasswordEncoder passwordEncoder() {
        return Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    }

    @Bean
    HttpSessionSecurityContextRepository sessions() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, HttpSessionSecurityContextRepository sessions,
            org.springframework.core.env.Environment environment)
            throws Exception {
        return http
                .securityContext(context -> context.securityContextRepository(sessions))
                .requestCache(cache -> cache.disable())
                .logout(logout -> logout.disable())
                .csrf(csrf -> csrf.csrfTokenRepository(new HttpSessionCsrfTokenRepository()))
                .authorizeHttpRequests(auth -> {
                    if (environment.matchesProfiles("demo")) {
                        auth.requestMatchers(HttpMethod.POST, "/api/v1/demo").permitAll()
                            .requestMatchers(HttpMethod.DELETE, "/api/v1/demo").authenticated()
                            .requestMatchers("/api/v1/session", "/api/v1/preferences").denyAll()
                            .requestMatchers("/api/v1/films", "/api/v1/films/**", "/api/v1/people/**").authenticated();
                    }
                    if (environment.matchesProfiles("pilot", "demo")) {
                        auth.requestMatchers("/api/v1/registration", "/api/v1/registration/**").denyAll();
                    }
                    auth
                        .dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll()
                        // Only the SPA shell is public. Diary API calls still require a session.
                        .requestMatchers(HttpMethod.GET, "/", "/films", "/films/*", "/diary", "/my-films", "/watchlist", "/analytics", "/credits", "/profile", "/edit-profile", "/members", "/profile/*", "/people/*", "/index.html", "/assets/**").permitAll()
                        .requestMatchers("/api/v1/profiles", "/api/v1/profiles/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/people/**", "/api/v1/films", "/api/v1/films/*").permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health/**", "/api/v1/session/csrf", "/api/v1/access").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/session", "/api/v1/registration",
                                "/api/v1/registration/code").permitAll()
                        .requestMatchers("/api/v1/session", "/api/v1/preferences").authenticated()
                        .requestMatchers("/api/v1/library", "/api/v1/library/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/viewings", "/api/v1/viewings/*").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/v1/viewings").authenticated()
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/viewings/*").authenticated()
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/viewings/*").authenticated()
                        .anyRequest().denyAll();
                })
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((req, res, e) -> unauthorized(res))
                        .accessDeniedHandler((req, res, e) -> {
                            boolean personal = req.getRequestURI().startsWith("/api/v1/library") || req.getRequestURI().equals("/api/v1/preferences")
                                    || req.getMethod().equals("DELETE");
                            if ((personal && req.getSession(false) == null)
                                    || ((req.getRequestURI().equals("/api/v1/viewings")
                                    || req.getRequestURI().startsWith("/api/v1/viewings/")) && req.getUserPrincipal() == null
                                    && org.springframework.security.core.context.SecurityContextHolder.getContext()
                                        .getAuthentication() == null)) {
                                unauthorized(res);
                            } else {
                                error(res, 403, "INVALID_CSRF", "Refresh the session token and try again.");
                            }
                        }))
                .build();
    }

    private static void unauthorized(HttpServletResponse response) throws IOException {
        error(response, 401, "SIGN_IN_REQUIRED", "Sign in to continue.");
    }

    private static void error(HttpServletResponse response, int status, String code, String message)
            throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setHeader("Cache-Control", "no-store");
        response.getWriter().printf("{\"code\":\"%s\",\"message\":\"%s\"}", code, message);
    }
}
