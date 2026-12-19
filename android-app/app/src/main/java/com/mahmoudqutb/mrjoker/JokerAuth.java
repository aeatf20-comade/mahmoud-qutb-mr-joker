package com.mahmoudqutb.mrjoker;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Locale;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Secure auth helper for the Android client.
 *
 * - The admin token is entered by the user and stored ONLY encrypted with an
 *   Android Keystore AES-256-GCM key (never hardcoded, never plaintext prefs).
 * - It is sent ONCE in the body of POST <configured-laptop-origin>/api/joker-session
 *   to exchange for a short-lived scoped session token (jks_).
 * - Every other request uses only x-joker-session, and only to the configured
 *   laptop origin (same scheme/host/port + private/LAN host).
 */
final class JokerAuth {

    static final String PLAIN_PREFS = "mrjoker_app";
    static final String PREF_SERVER_URL = "server_url";

    private static final String LEGACY_TOKEN_KEY = "admin_token";
    private static final String SECURE_PREFS = "mrjoker_secure";
    private static final String KEY_ALIAS = "mrjoker_auth_aes_key";
    private static final String PREF_ADMIN_TOKEN_ENC = "admin_token_enc";
    private static final String PREF_SESSION_TOKEN_ENC = "session_token_enc";
    private static final String PREF_SESSION_BASE_ENC = "session_origin_enc";
    private static final String PREF_SESSION_EXP_ENC = "session_exp_enc";
    private static final long SESSION_SKEW_MS = 60_000L;
    private static final int MAX_RESPONSE_CHARS = 4 * 1024 * 1024;
    private static final Object LOCK = new Object();

    private JokerAuth() {}

    private static SharedPreferences plainPrefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PLAIN_PREFS, Context.MODE_PRIVATE);
    }

    private static SharedPreferences securePrefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(SECURE_PREFS, Context.MODE_PRIVATE);
    }

    // ---------- Android Keystore AES-256-GCM ----------

    private static SecretKey getOrCreateKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = keyStore.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return generator.generateKey();
    }

    private static String encrypt(String plain) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
        byte[] iv = cipher.getIV();
        byte[] ciphertext = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(ciphertext, Base64.NO_WRAP);
    }

    private static String decrypt(String stored) throws Exception {
        String[] parts = stored.split(":", 2);
        if (parts.length != 2) throw new IllegalArgumentException("Malformed encrypted value");
        byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
        byte[] ciphertext = Base64.decode(parts[1], Base64.NO_WRAP);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(128, iv));
        return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
    }

    private static String readEncrypted(SharedPreferences prefs, String key) {
        String stored = prefs.getString(key, "");
        if (stored == null || stored.isEmpty()) return "";
        try {
            return decrypt(stored);
        } catch (Exception ignored) {
            return "";
        }
    }

    private static boolean writeEncrypted(SharedPreferences prefs, String key, String value) {
        if (value == null || value.isEmpty()) {
            prefs.edit().remove(key).apply();
            return true;
        }
        try {
            prefs.edit().putString(key, encrypt(value)).apply();
            return true;
        } catch (Exception e) {
            // Never fall back to plaintext storage.
            prefs.edit().remove(key).apply();
            return false;
        }
    }

    private static void clearSessionLocked(SharedPreferences secure) {
        secure.edit()
                .remove(PREF_SESSION_TOKEN_ENC)
                .remove(PREF_SESSION_BASE_ENC)
                .remove(PREF_SESSION_EXP_ENC)
                .apply();
    }

    // ---------- Admin token (user-entered, encrypted) ----------

    private static void migrateLegacyTokenLocked(Context ctx) {
        SharedPreferences plain = plainPrefs(ctx);
        if (!plain.contains(LEGACY_TOKEN_KEY)) return;
        String legacy = plain.getString(LEGACY_TOKEN_KEY, "");
        if (legacy != null && !legacy.trim().isEmpty()) {
            SharedPreferences secure = securePrefs(ctx);
            if (readEncrypted(secure, PREF_ADMIN_TOKEN_ENC).isEmpty()) {
                if (writeEncrypted(secure, PREF_ADMIN_TOKEN_ENC, legacy.trim())) {
                    clearSessionLocked(secure);
                }
            }
        }
        // Remove the plaintext copy even if migration failed; user can re-enter it.
        plain.edit().remove(LEGACY_TOKEN_KEY).apply();
    }

    static boolean setAdminToken(Context ctx, String token) {
        String clean = token == null ? "" : token.trim();
        synchronized (LOCK) {
            SharedPreferences secure = securePrefs(ctx);
            boolean ok;
            if (clean.isEmpty()) {
                secure.edit().remove(PREF_ADMIN_TOKEN_ENC).apply();
                ok = true;
            } else {
                ok = writeEncrypted(secure, PREF_ADMIN_TOKEN_ENC, clean);
            }
            clearSessionLocked(secure);
            SharedPreferences plain = plainPrefs(ctx);
            if (plain.contains(LEGACY_TOKEN_KEY)) {
                plain.edit().remove(LEGACY_TOKEN_KEY).apply();
            }
            return ok;
        }
    }

    static String getAdminToken(Context ctx) {
        synchronized (LOCK) {
            migrateLegacyTokenLocked(ctx);
            return readEncrypted(securePrefs(ctx), PREF_ADMIN_TOKEN_ENC).trim();
        }
    }

    static boolean hasAdminToken(Context ctx) {
        return !getAdminToken(ctx).isEmpty();
    }

    // ---------- Origin confinement helpers ----------

    static String getConfiguredUrl(Context ctx) {
        String saved = plainPrefs(ctx).getString(PREF_SERVER_URL, "");
        return saved == null ? "" : saved.trim();
    }

    /** Normalized "scheme://host:port" (lowercase host, explicit port), or "" if invalid. */
    static String originOf(String rawUrl) {
        try {
            URL u = new URL(String(rawUrl == null ? "" : rawUrl).trim());
            String scheme = u.getProtocol().toLowerCase(Locale.US);
            if (!scheme.equals("http") && !scheme.equals("https")) return "";
            String host = u.getHost();
            if (host == null || host.isEmpty()) return "";
            host = host.toLowerCase(Locale.US);
            int port = u.getPort();
            if (port < 0) port = u.getDefaultPort();
            if (port <= 0) return "";
            return scheme + "://" + host + ":" + port;
        } catch (Exception e) {
            return "";
        }
    }

    static boolean isLaptopHost(String rawHost) {
        String host = rawHost == null ? "" : rawHost.trim().toLowerCase(Locale.US);
        if (host.startsWith("[") && host.endsWith("]")) {
            host = host.substring(1, host.length() - 1);
        }
        if (host.isEmpty()) return false;
        if (host.equals("localhost") || host.equals("127.0.0.1") || host.equals("::1")) return true;
        if (host.endsWith(".local") || host.endsWith(".lan") || host.endsWith(".home") || host.endsWith(".internal")) {
            return true;
        }
        if (host.contains(":")) {
            return host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:");
        }
        if (!host.contains(".")) {
            // Single-label LAN hostname (e.g. "laptop").
            return true;
        }
        String[] parts = host.split("\\.");
        if (parts.length != 4) return false;
        try {
            int a = Integer.parseInt(parts[0]);
            int b = Integer.parseInt(parts[1]);
            int c = Integer.parseInt(parts[2]);
            int d = Integer.parseInt(parts[3]);
            if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) return false;
            if (a == 127 || a == 10) return true;
            if (a == 192 && b == 168) return true;
            return a == 172 && b >= 16 && b <= 31;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * True only when targetUrl has the exact same origin as the user-configured
     * server URL AND that configured host is a laptop/private-LAN address.
     * Cloud/public origins never receive any admin or session token.
     */
    static boolean isConfiguredLaptopOrigin(Context ctx, String targetUrl) {
        String configuredOrigin = originOf(getConfiguredUrl(ctx));
        String targetOrigin = originOf(targetUrl);
        if (configuredOrigin.isEmpty() || targetOrigin.isEmpty() || !configuredOrigin.equals(targetOrigin)) {
            return false;
        }
        try {
            URL u = new URL(configuredOrigin);
            return isLaptopHost(u.getHost());
        } catch (Exception e) {
            return false;
        }
    }

    // ---------- LAN session exchange + cache (encrypted) ----------

    static void invalidateSession(Context ctx) {
        synchronized (LOCK) {
            clearSessionLocked(securePrefs(ctx));
        }
    }

    private static String readAll(InputStream is) throws Exception {
        if (is == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int n;
        int total = 0;
        while ((n = is.read(buffer)) != -1) {
            total += n;
            if (total > MAX_RESPONSE_CHARS) throw new IllegalStateException("Response too large");
            out.write(buffer, 0, n);
        }
        is.close();
        return out.toString("UTF-8");
    }

    private static String requestLanSessionLocked(Context ctx, String laptopOrigin, SharedPreferences secure) {
        String adminToken = readEncrypted(secure, PREF_ADMIN_TOKEN_ENC).trim();
        if (adminToken.isEmpty()) return "";
        HttpURLConnection conn = null;
        try {
            // Raw admin token goes ONLY here: exact configured laptop origin, one-time exchange.
            URL url = new URL(laptopOrigin + "/api/joker-session");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(15000);
            conn.setDoOutput(true);
            JSONObject payload = new JSONObject();
            payload.put("token", adminToken);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload.toString().getBytes(StandardCharsets.UTF_8));
            }
            int code = conn.getResponseCode();
            InputStream is = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            String response = readAll(is);
            if (code != 200) return "";
            JSONObject data = new JSONObject(response);
            String sessionToken = data.optString("token", "").trim();
            long expiresInSec = data.optLong("expiresInSec", 12 * 3600L);
            if (!sessionToken.startsWith("jks_") || expiresInSec <= 0) return "";
            long expiresAt = System.currentTimeMillis() + expiresInSec * 1000L;
            writeEncrypted(secure, PREF_SESSION_TOKEN_ENC, sessionToken);
            writeEncrypted(secure, PREF_SESSION_BASE_ENC, laptopOrigin);
            writeEncrypted(secure, PREF_SESSION_EXP_ENC, String.valueOf(expiresAt));
            return sessionToken;
        } catch (Exception e) {
            return "";
        } finally {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignored) {
                }
            }
        }
    }

    /**
     * Returns a cached or newly minted scoped session token for the configured
     * laptop origin, or "" for every other origin / missing token / failure.
     */
    static String getSessionToken(Context ctx, String targetUrl) {
        synchronized (LOCK) {
            migrateLegacyTokenLocked(ctx);
            if (!isConfiguredLaptopOrigin(ctx, targetUrl)) return "";
            String targetOrigin = originOf(targetUrl);
            SharedPreferences secure = securePrefs(ctx);
            String cachedToken = readEncrypted(secure, PREF_SESSION_TOKEN_ENC);
            String cachedBase = readEncrypted(secure, PREF_SESSION_BASE_ENC);
            String expStr = readEncrypted(secure, PREF_SESSION_EXP_ENC);
            long exp = 0L;
            try {
                exp = Long.parseLong(expStr);
            } catch (Exception ignored) {
            }
            if (cachedToken.startsWith("jks_")
                    && targetOrigin.equals(cachedBase)
                    && exp > System.currentTimeMillis() + SESSION_SKEW_MS) {
                return cachedToken;
            }
            if (!cachedToken.isEmpty() || !cachedBase.isEmpty() || !expStr.isEmpty()) {
                clearSessionLocked(secure);
            }
            return requestLanSessionLocked(ctx, targetOrigin, secure);
        }
    }

    /**
     * Adds ONLY x-joker-session (never the raw admin token) and only to the
     * configured laptop origin. Does nothing for any other destination.
     */
    static void addSessionHeader(Context ctx, HttpURLConnection conn, String targetUrl) {
        if (conn == null || !isConfiguredLaptopOrigin(ctx, targetUrl)) return;
        String sessionToken = getSessionToken(ctx, targetUrl);
        if (!sessionToken.isEmpty()) {
            conn.setRequestProperty("x-joker-session", sessionToken);
        }
    }
}
