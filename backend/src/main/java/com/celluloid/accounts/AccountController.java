package com.celluloid.accounts;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.CookieClearingLogoutHandler;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.validation.BindException;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class AccountController {
    private static final String PENDING = "pendingRegistration";
    private final Accounts accounts;
    private final org.springframework.core.env.Environment environment;
    private final HttpSessionSecurityContextRepository sessions;

    AccountController(Accounts accounts, HttpSessionSecurityContextRepository sessions,
                      org.springframework.core.env.Environment environment) {
        this.environment = environment;
        this.accounts = accounts;
        this.sessions = sessions;
    }

    record EmailRequest(@NotBlank @Email @Size(max = 254) String email) {}
    record Registration(@NotNull @Pattern(regexp = "[0-9]{8}") String code,
                        @NotNull @Pattern(regexp = "[A-Za-z0-9_]{3,24}") String handle,
                        @NotBlank @Size(min = 12, max = 128) String password) {}
    record Login(@NotBlank @Email @Size(max = 254) String email,
                 @NotNull @Size(min = 1, max = 128) String password) {}
    record Member(String handle, boolean verified) {}
    record Choice(@NotNull @Pattern(regexp = "Dreamlike|Comforting|Unsettling|Melancholic|Skip") String mood) {}

    record Access(boolean demo, String handle, long remainingMs) {}

    @GetMapping("/access")
    Access access(Principal member, HttpServletRequest request) {
        if (!environment.matchesProfiles("demo")) return new Access(false, null, 0);
        if (member == null) return new Access(true, null, 0);
        long end = (Long) request.getSession().getAttribute(DemoSessions.END);
        return new Access(true, member.getName(), Math.max(0, end - System.currentTimeMillis()));
    }

    @GetMapping("/session/csrf")
    Map<String, String> token(CsrfToken token) {
        return Map.of("token", token.getToken());
    }

    @PostMapping("/registration/code")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void send(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
        request.getSession().setAttribute(PENDING, accounts.sendCode(body.email(), request.getRemoteAddr()));
    }

    @PostMapping("/registration")
    @ResponseStatus(HttpStatus.CREATED)
    void register(@Valid @RequestBody Registration body, HttpSession session) {
        accounts.register((Accounts.Challenge) session.getAttribute(PENDING),
                body.code(), body.handle(), body.password());
        session.removeAttribute(PENDING);
    }

    @PostMapping("/session")
    Member signIn(@Valid @RequestBody Login body, HttpServletRequest request, HttpServletResponse response) {
        String handle = accounts.authenticate(body.email(), body.password(), request.getRemoteAddr());
        // Discard the anonymous session and its CSRF token before starting the verified session.
        request.getSession().invalidate();
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                handle, null, List.of(new SimpleGrantedAuthority("ROLE_MEMBER"))));
        SecurityContextHolder.setContext(context);
        sessions.saveContext(context, request, response);
        return new Member(handle, true);
    }

    @GetMapping("/session")
    Member current(Principal member) {
        return new Member(member.getName(), true);
    }

    @DeleteMapping("/session")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void signOut(HttpServletRequest request, HttpServletResponse response) {
        request.getSession().invalidate();
        SecurityContextHolder.clearContext();
        new CookieClearingLogoutHandler("JSESSIONID").logout(request, response, null);
    }

    @GetMapping("/preferences")
    Accounts.Preferences read(Principal member) {
        return accounts.preferences(member.getName());
    }

    @PutMapping("/preferences")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void preferences(@Valid @RequestBody Choice choice, Principal member) {
        accounts.save(member.getName(), choice.mood().equals("Skip") ? null : choice.mood());
    }

    @ExceptionHandler(Accounts.Failure.class)
    ResponseEntity<?> failure(Accounts.Failure failure) {
        var response = ResponseEntity.status(failure.status);
        if (failure.status == 429) response.header("Retry-After", "60");
        return response.body(Map.of("code", failure.code, "message", failure.getMessage()));
    }

    @ExceptionHandler({BindException.class, HttpMessageNotReadableException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String, Object> invalid(Exception error) {
        var fields = error instanceof BindException binding
                ? binding.getFieldErrors().stream().map(f -> Map.of("field", f.getField(),
                        "message", "Check this field.")).toList()
                : List.of(Map.of("field", "body", "message", "Check the JSON fields."));
        return Map.of("code", "INVALID_REQUEST", "message", "Check the form and try again.", "errors", fields);
    }
}
