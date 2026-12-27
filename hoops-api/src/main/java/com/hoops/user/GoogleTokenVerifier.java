package com.hoops.user;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hoops.common.ApiException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Checks a "Sign in with Google" ID token with Google itself (its tokeninfo endpoint checks the signature and
 * expiry), then that it was issued for our Client ID, by Google, for a verified email. No client secret needed.
 */
@Component
public class GoogleTokenVerifier {
    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    private final String clientId;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public GoogleTokenVerifier(@Value("${app.google-client-id:}") String clientId, ObjectMapper json) {
        this.clientId = clientId == null ? "" : clientId.trim();
        this.json = json;
    }

    /** The public Client ID the website needs for the Google button; blank = Google sign-in is off. */
    public String clientId() {
        return clientId;
    }

    public record GoogleUser(String email, String name) {}

    public GoogleUser verify(String idToken) {
        if (clientId.isBlank()) throw new ApiException(HttpStatus.NOT_FOUND, "Google sign-in isn't set up on this server");
        if (idToken == null || idToken.isBlank() || idToken.length() > 4096) throw rejected();
        JsonNode t;
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://oauth2.googleapis.com/tokeninfo?id_token="
                    + URLEncoder.encode(idToken, StandardCharsets.UTF_8))).timeout(Duration.ofSeconds(10)).GET().build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) throw rejected();
            t = json.readTree(res.body());
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Couldn't reach Google. Try again.");
        } catch (Exception e) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Couldn't reach Google. Try again.");
        }
        boolean ours = clientId.equals(t.path("aud").asText());
        boolean fromGoogle = ISSUERS.contains(t.path("iss").asText());
        boolean verified = "true".equals(t.path("email_verified").asText());
        long exp = t.path("exp").asLong(0);
        String email = t.path("email").asText("").trim();
        if (!ours || !fromGoogle || exp < Instant.now().getEpochSecond() || email.isEmpty()) throw rejected();
        if (!verified) throw new ApiException(HttpStatus.UNAUTHORIZED, "Google hasn't verified this email address yet");
        String name = t.path("name").asText("").trim();
        if (name.isEmpty()) name = email.substring(0, Math.max(1, email.indexOf('@')));
        return new GoogleUser(email, name.length() > 80 ? name.substring(0, 80) : name);
    }

    private static ApiException rejected() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "Google sign-in failed. Please try again.");
    }
}
