package app.familydashboard.display;

import android.app.Notification;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

/**
 * Keeps the dashboard on screen on Fire OS, which does not let apps replace Amazon's
 * launcher. Three jobs:
 *
 * 1. When the Home button is pressed, bring the dashboard back to the front.
 * 2. Every few seconds, check in and bring it forward if anything else took over.
 * 3. Come back by itself if the system stops it (START_STICKY).
 *
 * "Amazon home (10 min)" in the setup screen pauses all of this for a while.
 */
public class HomeKeyService extends Service {
    static final String AMAZON_LAUNCHER = "com.amazon.tv.launcher";
    private static final long HEARTBEAT_MS = 3_000L;
    private static final int NOTIFICATION_ID = 1;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean receiverRegistered = false;

    private final Runnable bringToFront = new Runnable() {
        @Override
        public void run() {
            bringDashboardForward();
        }
    };

    private final Runnable heartbeat = new Runnable() {
        @Override
        public void run() {
            bringDashboardForward();
            handler.postDelayed(this, HEARTBEAT_MS);
        }
    };

    private final BroadcastReceiver homeKey = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String reason = intent.getStringExtra("reason");
            if ("homekey".equals(reason)) {
                // Amazon's home screen starts a moment after this signal, so go twice.
                handler.postDelayed(bringToFront, 400L);
                handler.postDelayed(bringToFront, 1500L);
            }
        }
    };

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(NOTIFICATION_ID, buildNotification());
        if (!receiverRegistered) {
            registerReceiver(homeKey, new IntentFilter(Intent.ACTION_CLOSE_SYSTEM_DIALOGS));
            receiverRegistered = true;
        }
        handler.removeCallbacks(heartbeat);
        handler.postDelayed(heartbeat, HEARTBEAT_MS);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (receiverRegistered) {
            try {
                unregisterReceiver(homeKey);
            } catch (Exception ignored) {
            }
            receiverRegistered = false;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void bringDashboardForward() {
        if (Config.mainVisible || Config.setupVisible) return; // Already showing, or being set up.
        if (System.currentTimeMillis() < Config.guardPausedUntil(this)) return;
        if (Config.getUrl(this).isEmpty()) return; // Nothing to show yet; leave Amazon's home usable.
        Intent launch = new Intent(this, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        try {
            startActivity(launch);
        } catch (Exception ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private Notification buildNotification() {
        return new Notification.Builder(this)
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle(getString(R.string.app_name))
                .setContentText(getString(R.string.service_running))
                .setOngoing(true)
                .build();
    }

    /** Starts the service if it is not already running. Safe to call often. */
    static void ensureRunning(Context c) {
        try {
            c.startService(new Intent(c, HomeKeyService.class));
        } catch (Exception ignored) {
        }
    }
}
