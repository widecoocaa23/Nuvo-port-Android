package quest.nuvo.Nuvo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class PlaybackService extends Service {
    private static final String CHANNEL_ID = "nuvo_playback";
    private static final int NOTIFICATION_ID = 1001;
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_ALBUM = "album";
    public static final String EXTRA_ARTWORK = "artwork";
    public static final String EXTRA_PLAYING = "playing";
    public static final String EXTRA_POSITION = "positionMs";
    public static final String EXTRA_DURATION = "durationMs";
    public static final String ACTION_MEDIA = "quest.nuvo.Nuvo.MEDIA_ACTION";
    public static final String EXTRA_ACTION = "action";

    private PowerManager.WakeLock wakeLock;
    private MediaSession session;
    private static PlaybackService instance;
    private String title = "Nuvo";
    private String artist = "";
    private String album = "";
    private String artworkUrl = "";
    private Bitmap artwork;
    private boolean playing = true;
    private long positionMs = 0;
    private long durationMs = 0;

    public interface ActionListener { void onAction(String action, long positionMs); }
    private static ActionListener listener;
    public static void setActionListener(ActionListener l) { listener = l; }

    public static boolean updateIfRunning(String title, String artist, String album, String artwork, boolean playing, long positionMs, long durationMs) {
        PlaybackService s = instance;
        if (s == null) return false;
        s.apply(title, artist, album, artwork, playing, positionMs, durationMs);
        return true;
    }

    private void apply(String t, String ar, String al, String art, boolean play, long pos, long dur) {
        title = t != null && !t.isEmpty() ? t : "Nuvo";
        artist = ar != null ? ar : "";
        album = al != null ? al : "";
        playing = play;
        positionMs = Math.max(0, pos);
        durationMs = Math.max(0, dur);
        if (art != null && !art.equals(artworkUrl)) {
            artworkUrl = art;
            artwork = null;
            if (!art.isEmpty()) fetchArtwork(art);
        }
        if (playing) acquireWakeLock(); else releaseWakeLock();
        updateSession();
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (m != null) m.notify(NOTIFICATION_ID, buildNotification());
    }

    private void fetchArtwork(String url) {
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(5000); c.setReadTimeout(5000);
                try (InputStream in = c.getInputStream()) {
                    Bitmap b = BitmapFactory.decodeStream(in);
                    if (b != null && url.equals(artworkUrl)) {
                        artwork = b;
                        updateSession();
                        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                        if (m != null && instance == this) m.notify(NOTIFICATION_ID, buildNotification());
                    }
                }
            } catch (Exception ignored) {}
        }).start();
    }

    private void ensureSession() {
        if (session != null) return;
        session = new MediaSession(this, "Nuvo");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { emit("play", -1); }
            @Override public void onPause() { emit("pause", -1); }
            @Override public void onSkipToNext() { emit("next", -1); }
            @Override public void onSkipToPrevious() { emit("previous", -1); }
            @Override public void onStop() { emit("pause", -1); }
            @Override public void onSeekTo(long pos) { emit("seek", pos); }
        });
        session.setActive(true);
    }

    private void emit(String action, long pos) {
        // Optimistic state so lock screen reacts instantly
        if ("play".equals(action)) playing = true;
        if ("pause".equals(action)) playing = false;
        updateSession();
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (m != null) m.notify(NOTIFICATION_ID, buildNotification());
        ActionListener l = listener;
        if (l != null) l.onAction(action, pos);
    }

    private void updateSession() {
        ensureSession();
        MediaMetadata.Builder mb = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, album)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs);
        if (artwork != null) mb.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, artwork);
        session.setMetadata(mb.build());
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE |
            PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS |
            PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP;
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(actions)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                positionMs, playing ? 1f : 0f, SystemClock.elapsedRealtime())
            .build());
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        instance = this;
        if (intent != null && ACTION_MEDIA.equals(intent.getAction())) {
            String a = intent.getStringExtra(EXTRA_ACTION);
            if (a != null) emit(a, -1);
            return START_STICKY;
        }
        String t = intent != null ? intent.getStringExtra(EXTRA_TITLE) : null;
        String ar = intent != null ? intent.getStringExtra(EXTRA_ARTIST) : null;
        String al = intent != null ? intent.getStringExtra(EXTRA_ALBUM) : null;
        String art = intent != null ? intent.getStringExtra(EXTRA_ARTWORK) : null;
        boolean play = intent == null || intent.getBooleanExtra(EXTRA_PLAYING, true);
        long pos = intent != null ? intent.getLongExtra(EXTRA_POSITION, 0) : 0;
        long dur = intent != null ? intent.getLongExtra(EXTRA_DURATION, 0) : 0;
        // set fields before building notification
        title = t != null && !t.isEmpty() ? t : "Nuvo";
        artist = ar != null ? ar : ""; album = al != null ? al : "";
        playing = play; positionMs = pos; durationMs = dur;
        if (art != null && !art.equals(artworkUrl)) { artworkUrl = art; artwork = null; if (!art.isEmpty()) fetchArtwork(art); }
        updateSession();
        Notification n = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else startForeground(NOTIFICATION_ID, n);
        acquireWakeLock();
        return START_STICKY;
    }

    @Override public void onDestroy() {
        if (instance == this) instance = null;
        if (session != null) { session.setActive(false); session.release(); session = null; }
        releaseWakeLock();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    private void acquireWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm == null) return;
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Nuvo:Playback");
        wakeLock.setReferenceCounted(false); wakeLock.acquire();
    }
    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
    }

    private PendingIntent actionIntent(String action, int code) {
        Intent i = new Intent(this, PlaybackService.class);
        i.setAction(ACTION_MEDIA); i.putExtra(EXTRA_ACTION, action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildNotification() {
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (m != null && m.getNotificationChannel(CHANNEL_ID) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Reproduccion", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Controles de reproduccion");
            ch.setShowBadge(false);
            m.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        ensureSession();
        Notification.Builder b = new Notification.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(artist)
            .setSubText(album)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentIntent(pending)
            .setOngoing(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "Anterior", actionIntent("previous", 1)).build())
            .addAction(new Notification.Action.Builder(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, playing ? "Pausar" : "Reproducir", actionIntent(playing ? "pause" : "play", 2)).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "Siguiente", actionIntent("next", 3)).build())
            .setStyle(new Notification.MediaStyle()
                .setMediaSession(session.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2));
        if (artwork != null) b.setLargeIcon(artwork);
        return b.build();
    }
}
