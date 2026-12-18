package com.hoops.stats;

import com.hoops.team.TeamMember;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Locale;

/**
 * A player's public id. Players with an email share one key everywhere ("e" + the first 20 hex of sha256(email)), so
 * their stats add up across teams and tournaments without showing the email. Players without one: "m" + roster id.
 */
public final class PlayerKey {
    private PlayerKey() {}

    public static String of(TeamMember m) {
        return m.getEmail() != null && !m.getEmail().isBlank() ? ofEmail(m.getEmail()) : "m" + m.getId().toString().replace("-", "");
    }

    public static String ofEmail(String email) {
        return "e" + hash(email);
    }

    /** First 20 hex of sha256(lowercase email): the same as the database computes in TeamMemberRepository. */
    static String hash(String email) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(email.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d).substring(0, 20);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
