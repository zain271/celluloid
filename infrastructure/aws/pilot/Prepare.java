import java.sql.DriverManager;
import org.flywaydb.core.Flyway;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;

// Runs on the runner against a dedicated pilot database. Never packaged in the image.
class Prepare {
    public static void main(String[] args) throws Exception {
        String url = System.getenv("DB_JDBC_URL");
        Flyway.configure().dataSource(url, "celluloid_migrator", System.getenv("DB_MIGRATION_PASSWORD"))
                .locations("classpath:db/migration").cleanDisabled(true).load().migrate();
        var encoder = Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
        try (var db = DriverManager.getConnection(url,"celluloid_app",System.getenv("DB_APP_PASSWORD"))) {
            db.setAutoCommit(false);
            for (String handle : new String[]{"pilot_one","pilot_two"}) {
                String email = handle + "@example.invalid";
                String password = System.getenv(handle.equals("pilot_one") ? "PILOT_ONE" : "PILOT_TWO");
                try (var insert = db.prepareStatement("""
                        INSERT INTO accounts (email,handle,password_hash) VALUES (?,?,?)
                        ON CONFLICT DO NOTHING
                        """)) {
                    insert.setString(1,email);
                    insert.setString(2,handle);
                    insert.setString(3,encoder.encode(password));
                    insert.executeUpdate();
                }
                try (var query = db.prepareStatement("SELECT password_hash FROM accounts WHERE email=? AND handle=?")) {
                    query.setString(1,email);
                    query.setString(2,handle);
                    try (var rows = query.executeQuery()) {
                        if (!rows.next() || !encoder.matches(password,rows.getString(1)))
                            throw new IllegalStateException("Existing account conflict. No passwords replaced.");
                    }
                }
            }
            db.commit();
        }
    }
}
