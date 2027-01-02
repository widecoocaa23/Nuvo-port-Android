package quest.nuvo.Nuvo;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import android.content.Intent;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.SecureRandom;
import java.util.Locale;

@CapacitorPlugin(name = "NuvoRuntime")
public class NuvoRuntimePlugin extends Plugin {
    private static final Object LOCK = new Object();
    private static final String PREFERENCES = "nuvo_runtime";
    private static final String CORE_TOKEN = "core_token";
    private static String runtimeUrl;
    private static boolean coreReady;

    static {
        System.loadLibrary("nuvo_server");
    }

    private native String startCore(String dataDirectory, String token);

    @PluginMethod
    public void getRuntime(PluginCall call) {
        try {
            String url;
            synchronized (LOCK) {
                if (runtimeUrl == null) {
                    runtimeUrl = startCore(getContext().getFilesDir().getAbsolutePath(), coreToken());
                }
                if (!coreReady) {
                    awaitCore(runtimeUrl);
                    coreReady = true;
                }
                url = runtimeUrl;
            }
            JSObject result = new JSObject();
            result.put("platform", "android");
            result.put("coreBaseUrl", url);
            call.resolve(result);
        } catch (RuntimeException error) {
            call.reject("Could not start the Android music core: " + error.getMessage());
        }
    }

    @Override
    public void load() {
        PlaybackService.setActionListener((action, positionMs) -> {
            JSObject data = new JSObject();
            data.put("action", action);
            data.put("positionMs", positionMs);
            notifyListeners("mediaAction", data);
        });
    }

    @PluginMethod
    public void setPlaybackActive(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        String title = call.getString("title", "Nuvo");
        String artist = call.getString("artist", "");
        String album = call.getString("album", "");
        String artwork = call.getString("artwork", "");
        boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", true));
        long positionMs = call.getLong("positionMs", 0L);
        long durationMs = call.getLong("durationMs", 0L);
        try {
            if (active) {
                if (android.os.Build.VERSION.SDK_INT >= 33 && getActivity() != null
                    && getContext().checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    getActivity().requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 1001);
                }
                // Never restart an already-running service: Android 12+ throws
                // ForegroundServiceStartNotAllowedException when startForegroundService
                // is called from the background (e.g. on track change with screen off),
                // which crashed the whole app. Update the notification in place instead.
                if (!PlaybackService.updateIfRunning(title, artist, album, artwork, playing, positionMs, durationMs)) {
                    Intent intent = new Intent(getContext(), PlaybackService.class);
                    intent.putExtra(PlaybackService.EXTRA_TITLE, title);
                    intent.putExtra(PlaybackService.EXTRA_ARTIST, artist);
                    intent.putExtra(PlaybackService.EXTRA_ALBUM, album);
                    intent.putExtra(PlaybackService.EXTRA_ARTWORK, artwork);
                    intent.putExtra(PlaybackService.EXTRA_PLAYING, playing);
                    intent.putExtra(PlaybackService.EXTRA_POSITION, positionMs);
                    intent.putExtra(PlaybackService.EXTRA_DURATION, durationMs);
                    ContextCompat.startForegroundService(getContext(), intent);
                }
            } else {
                getContext().stopService(new Intent(getContext(), PlaybackService.class));
            }
        } catch (RuntimeException error) {
            // Background start denied: playback continues without the service
            // rather than crashing the app.
        }
        call.resolve();
    }

    private String coreToken() {
        var preferences = getContext().getSharedPreferences(PREFERENCES, 0);
        String stored = preferences.getString(CORE_TOKEN, null);
        if (stored != null && stored.matches("[0-9a-f]{64}")) return stored;

        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        StringBuilder token = new StringBuilder(64);
        for (byte value : bytes) token.append(String.format(Locale.ROOT, "%02x", value & 0xff));
        String generated = token.toString();
        if (!preferences.edit().putString(CORE_TOKEN, generated).commit()) {
            throw new IllegalStateException("could not save the local core token");
        }
        return generated;
    }

    private void awaitCore(String baseUrl) {
        long deadline = System.currentTimeMillis() + 120_000;
        IOException lastError = null;
        while (System.currentTimeMillis() < deadline) {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(baseUrl + "/health").openConnection();
                connection.setConnectTimeout(1_000);
                connection.setReadTimeout(1_000);
                if (connection.getResponseCode() == HttpURLConnection.HTTP_OK) {
                    String bodyText = new BufferedReader(new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8)).readLine();
                    JSONObject body = new JSONObject(bodyText);
                    if ("ok".equals(body.optString("status"))) return;
                }
            } catch (IOException error) {
                lastError = error;
            } catch (org.json.JSONException error) {
                throw new IllegalStateException("the Android core returned invalid health data", error);
            } finally {
                if (connection != null) connection.disconnect();
            }
            try {
                Thread.sleep(100);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("waiting for the Android core was interrupted", error);
            }
        }
        throw new IllegalStateException("the Android core did not become ready", lastError);
    }
}
