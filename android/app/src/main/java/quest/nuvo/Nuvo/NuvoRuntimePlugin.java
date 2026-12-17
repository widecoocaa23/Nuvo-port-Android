package quest.nuvo.Nuvo;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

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
