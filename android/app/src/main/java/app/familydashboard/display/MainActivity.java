package app.familydashboard.display;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * Full-screen dashboard. Keeps the screen on, retries until the server answers,
 * and recovers if the web view's renderer is killed on a low-memory box.
 *
 * Menu button, or Back three times quickly, opens the setup screen.
 */
public class MainActivity extends Activity {
    private static final long RETRY_MS = 10_000L;
    private static final long BACK_WINDOW_MS = 2_000L;
    private static final int BACK_PRESSES_FOR_SETUP = 3;
    private static final long ADMIN_IDLE_MS = 5 * 60_000L;

    private static boolean setupOffered = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private WebView web;
    private TextView status;
    private WifiManager.WifiLock wifiLock;

    private String currentUrl = "";
    private boolean pageFailed = false;
    private int backCount = 0;
    private long firstBackAt = 0L;
    private long lastKeyAt = System.currentTimeMillis();

    // Settings left open on the TV with nobody there: go back to the dashboard after a while.
    private final Runnable adminWatch = new Runnable() {
        @Override
        public void run() {
            String shown = web.getUrl();
            if (shown != null && shown.contains("/admin")
                    && System.currentTimeMillis() - lastKeyAt > ADMIN_IDLE_MS && !currentUrl.isEmpty()) {
                web.loadUrl(currentUrl);
            }
            handler.postDelayed(this, 30_000L);
        }
    };

    // Remember the size the page sees, so the setup screen can show it (helps when a layout looks wrong).
    private final Runnable recordViewport = new Runnable() {
        @Override
        public void run() {
            if (web == null) return;
            web.evaluateJavascript(
                    "innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio + 'x, stage ' + (document.getElementById('stage') ? document.getElementById('stage').style.transform : 'none')",
                    new ValueCallback<String>() {
                        @Override
                        public void onReceiveValue(String v) {
                            if (v != null) Config.setViewport(MainActivity.this, v.replace("\"", ""));
                        }
                    });
        }
    };

    private final Runnable retry = new Runnable() {
        @Override
        public void run() {
            if (pageFailed && !currentUrl.isEmpty()) {
                setStatus(getString(R.string.status_retrying));
                pageFailed = false;
                web.loadUrl(currentUrl);
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        applyIntentUrl(getIntent());
        buildUi();
        HomeKeyService.ensureRunning(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyIntentUrl(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        Config.mainVisible = true;
        handler.removeCallbacks(adminWatch);
        handler.postDelayed(adminWatch, 30_000L);
        hideSystemUi();
        acquireWifiLock();
        web.onResume();

        String url = Config.getUrl(this);
        if (url.isEmpty()) {
            setStatus(getString(R.string.status_no_address));
            if (!setupOffered) {
                setupOffered = true;
                openSetup();
            }
            return;
        }
        if (!url.equals(currentUrl)) {
            loadAddress(url);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        Config.mainVisible = false;
        handler.removeCallbacks(adminWatch);
        handler.removeCallbacks(retry);
        web.onPause();
        releaseWifiLock();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(retry);
        if (web != null) {
            root.removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        lastKeyAt = System.currentTimeMillis();
        return super.dispatchKeyEvent(event);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_MENU) {
            openSetup();
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            handleBack();
            return true; // A wall display should not quit on a stray Back press.
        }
        return super.onKeyDown(keyCode, event);
    }

    /**
     * Back goes to the page first (it closes an open camera or leaves camera picking). On the
     * Settings page it returns to the dashboard. Otherwise three quick presses open setup.
     */
    private void handleBack() {
        web.evaluateJavascript("(window.fdBack && window.fdBack()) === true", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if ("true".equals(handled)) return;
                String shown = web.getUrl();
                if (shown != null && shown.contains("/admin") && web.canGoBack()) {
                    web.goBack();
                    return;
                }
                long now = System.currentTimeMillis();
                if (now - firstBackAt > BACK_WINDOW_MS) {
                    firstBackAt = now;
                    backCount = 0;
                }
                backCount++;
                if (backCount >= BACK_PRESSES_FOR_SETUP) {
                    backCount = 0;
                    openSetup();
                }
            }
        });
    }

    // --- UI ----------------------------------------------------------------

    private void buildUi() {
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        status = new TextView(this);
        status.setBackgroundColor(Color.BLACK);
        status.setTextColor(Color.parseColor("#CBD5E1"));
        status.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        status.setGravity(Gravity.CENTER);
        status.setPadding(64, 64, 64, 64);

        createWebView();
        root.addView(status, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setStatus(getString(R.string.status_loading));
        setContentView(root);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " DashboardDisplay/" + Config.versionName(this));

        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (debuggable) WebView.setWebContentsDebuggingEnabled(true);

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new DashboardClient());
        root.addView(web, 0, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.requestFocus();
    }

    private void setStatus(String text) {
        status.setText(text);
        status.setVisibility(View.VISIBLE);
    }

    private void hideStatus() {
        status.setVisibility(View.GONE);
    }

    @SuppressWarnings("deprecation")
    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    // --- Behavior ----------------------------------------------------------

    private void openSetup() {
        startActivity(new Intent(this, SetupActivity.class));
    }

    /**
     * Lets an address be pushed in from a computer:
     * adb shell am start -n app.familydashboard.display/.MainActivity --es url "http://server:8080/tv#k=KEY"
     */
    private void applyIntentUrl(Intent intent) {
        if (intent == null) return;
        String u = intent.getStringExtra("url");
        if (u != null && !u.trim().isEmpty()) {
            Config.setUrl(this, Config.normalize(u));
        }
    }

    private void loadAddress(String url) {
        currentUrl = url;
        pageFailed = false;
        handler.removeCallbacks(retry);
        setStatus(getString(R.string.status_loading));
        web.loadUrl(url);
    }

    private void failPage(String reason) {
        pageFailed = true;
        setStatus(getString(R.string.status_unreachable, reason));
        handler.removeCallbacks(retry);
        handler.postDelayed(retry, RETRY_MS);
    }

    @SuppressWarnings("deprecation")
    private void acquireWifiLock() {
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
            if (wm == null) return;
            if (wifiLock == null) {
                wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "familydashboard");
                wifiLock.setReferenceCounted(false);
            }
            if (!wifiLock.isHeld()) wifiLock.acquire();
        } catch (Exception ignored) {
            // Wi-Fi lock is a nicety; the dashboard works without it.
        }
    }

    private void releaseWifiLock() {
        try {
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Exception ignored) {
        }
    }

    // --- Web view client ---------------------------------------------------

    private class DashboardClient extends WebViewClient {
        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
            pageFailed = false;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (!pageFailed) {
                handler.removeCallbacks(retry);
                hideStatus();
                handler.postDelayed(recordViewport, 1500L);
            }
        }

        // API 22 only: the older error callback.
        @Override
        @SuppressWarnings("deprecation")
        public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
            if (Build.VERSION.SDK_INT < 23 && failingUrl != null && failingUrl.equals(currentUrl)) {
                failPage(description);
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) {
                failPage(String.valueOf(error.getDescription()));
            }
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
            if (request.isForMainFrame() && errorResponse.getStatusCode() >= 400) {
                failPage("HTTP " + errorResponse.getStatusCode());
            }
        }

        // Fire OS 7 and later: if the renderer is killed, rebuild the view instead of crashing.
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            root.removeView(web);
            web.destroy();
            createWebView();
            String url = Config.getUrl(MainActivity.this);
            if (!url.isEmpty()) loadAddress(url);
            return true;
        }
    }
}
