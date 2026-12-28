package app.familydashboard.display;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Opens the dashboard after the TV box starts, and after the app is updated. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        // Nothing to show until an address has been set up.
        if (Config.getUrl(context).isEmpty()) return;
        HomeKeyService.ensureRunning(context);
        Intent launch = new Intent(context, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            context.startActivity(launch);
        } catch (Exception ignored) {
            // Newer Fire OS may refuse a background start. When this app is the
            // home app (see the install guide), the system opens it anyway.
        }
    }
}
