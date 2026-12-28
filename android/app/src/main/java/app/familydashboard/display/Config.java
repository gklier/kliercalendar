package app.familydashboard.display;

import android.content.Context;
import android.content.SharedPreferences;

/** Stores the one thing this app needs to know: the address of the dashboard page. */
final class Config {
    private static final String PREFS = "familydashboard";
    private static final String KEY_URL = "url";

    private Config() {}

    static String getUrl(Context c) {
        return prefs(c).getString(KEY_URL, "");
    }

    static void setUrl(Context c, String url) {
        prefs(c).edit().putString(KEY_URL, url == null ? "" : url).apply();
    }

    private static final String KEY_VIEWPORT = "viewport";

    /** What the page itself reported about its window, e.g. "1920x1080 @1x". For the setup screen. */
    static String viewport(Context c) {
        return prefs(c).getString(KEY_VIEWPORT, "");
    }

    static void setViewport(Context c, String v) {
        prefs(c).edit().putString(KEY_VIEWPORT, v == null ? "" : v).apply();
    }

    /** True while the dashboard or the setup screen is the thing on screen. */
    static volatile boolean mainVisible = false;
    static volatile boolean setupVisible = false;

    private static final String KEY_GUARD_PAUSED_UNTIL = "guardPausedUntil";

    /** Time (ms since epoch) until which the home guard stands down. 0 means it is active. */
    static long guardPausedUntil(Context c) {
        return prefs(c).getLong(KEY_GUARD_PAUSED_UNTIL, 0L);
    }

    static void pauseGuardFor(Context c, long millis) {
        prefs(c).edit().putLong(KEY_GUARD_PAUSED_UNTIL, System.currentTimeMillis() + millis).apply();
    }

    static String versionName(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    /**
     * Turns what a person typed or pasted into a loadable address.
     * "server:8080" becomes "http://server:8080/tv". A full pairing address
     * (http://server:8080/tv#k=KEY) is kept exactly as given.
     */
    static String normalize(String input) {
        if (input == null) return "";
        String s = input.trim();
        if (s.isEmpty()) return "";
        if (!s.contains("://")) s = "http://" + s;

        String fragment = "";
        int hash = s.indexOf('#');
        if (hash >= 0) {
            fragment = s.substring(hash);
            s = s.substring(0, hash);
        }
        int schemeEnd = s.indexOf("://") + 3;
        int slash = s.indexOf('/', schemeEnd);
        if (slash < 0) {
            s = s + "/tv";
        } else if (slash == s.length() - 1) {
            s = s + "tv";
        }
        return s + fragment;
    }

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
