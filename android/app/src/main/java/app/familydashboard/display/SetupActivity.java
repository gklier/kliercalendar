package app.familydashboard.display;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * Where the dashboard address goes. Remote-friendly: large text, default focus on the
 * address field, and everything reachable with the arrow keys. Voice typing on a Fire
 * remote works in the address field.
 */
public class SetupActivity extends Activity {
    private EditText address;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#0F172A"));
        scroll.setFillViewport(true);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(48);
        col.setPadding(pad, dp(32), pad, dp(32));
        scroll.addView(col, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        col.addView(text(getString(R.string.setup_title), 30, "#F8FAFC", true));
        col.addView(text(getString(R.string.setup_help), 18, "#CBD5E1", false), topMargin(12));

        address = new EditText(this);
        address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setImeOptions(EditorInfo.IME_ACTION_DONE);
        address.setHint(R.string.setup_hint);
        address.setHintTextColor(Color.parseColor("#64748B"));
        address.setTextColor(Color.WHITE);
        address.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        address.setText(Config.getUrl(this));
        col.addView(address, topMargin(20));

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        Button save = button(getString(R.string.setup_save));
        Button forget = button(getString(R.string.setup_forget));
        Button back = button(getString(R.string.setup_cancel));
        buttons.addView(save);
        buttons.addView(forget, leftMargin(16));
        buttons.addView(back, leftMargin(16));
        col.addView(buttons, topMargin(20));

        LinearLayout escape = new LinearLayout(this);
        escape.setOrientation(LinearLayout.HORIZONTAL);
        Button fireSettings = button(getString(R.string.setup_fire_settings));
        Button amazonHome = button(getString(R.string.setup_amazon_home));
        escape.addView(fireSettings);
        escape.addView(amazonHome, leftMargin(16));
        col.addView(escape, topMargin(12));

        col.addView(text(deviceInfo(), 15, "#94A3B8", false), topMargin(28));

        save.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Config.setUrl(SetupActivity.this, Config.normalize(address.getText().toString()));
                Intent open = new Intent(SetupActivity.this, MainActivity.class);
                open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                startActivity(open);
                finish();
            }
        });
        forget.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Config.setUrl(SetupActivity.this, "");
                address.setText("");
            }
        });
        back.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        });
        fireSettings.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                // Stand the home guard down so it does not pull you out of Settings.
                Config.pauseGuardFor(SetupActivity.this, 10 * 60 * 1000L);
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS));
                } catch (Exception ignored) {
                }
            }
        });
        amazonHome.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                // Stand the home guard down for a while so Amazon's home screen can be used.
                Config.pauseGuardFor(SetupActivity.this, 10 * 60 * 1000L);
                Intent home = new Intent(Intent.ACTION_MAIN);
                home.setClassName(HomeKeyService.AMAZON_LAUNCHER,
                        HomeKeyService.AMAZON_LAUNCHER + ".ui.HomeActivity_vNext");
                home.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    startActivity(home);
                } catch (Exception e) {
                    Intent fallback = getPackageManager().getLaunchIntentForPackage(HomeKeyService.AMAZON_LAUNCHER);
                    if (fallback != null) startActivity(fallback);
                }
            }
        });

        setContentView(scroll);
        address.requestFocus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Config.setupVisible = true;
    }

    @Override
    protected void onPause() {
        super.onPause();
        Config.setupVisible = false;
    }

    private String deviceInfo() {
        DisplayMetrics m = getResources().getDisplayMetrics();
        StringBuilder sb = new StringBuilder();
        sb.append("App ").append(Config.versionName(this));
        sb.append("  |  Android ").append(Build.VERSION.RELEASE).append(" (API ").append(Build.VERSION.SDK_INT).append(")");
        sb.append("  |  ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL);
        sb.append("\nScreen ").append(m.widthPixels).append('x').append(m.heightPixels)
                .append(" px, ").append(Math.round(m.widthPixels / m.density)).append('x')
                .append(Math.round(m.heightPixels / m.density)).append(" dp");
        String seen = Config.viewport(this);
        if (!seen.isEmpty()) sb.append("\nPage sees ").append(seen);
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                android.content.pm.PackageInfo pi = WebView.getCurrentWebViewPackage();
                if (pi != null) {
                    sb.append("\nWeb engine ").append(pi.packageName).append(' ').append(pi.versionName);
                }
            } catch (Exception ignored) {
            }
        }
        return sb.toString();
    }

    // --- small view helpers -----------------------------------------------

    private TextView text(String s, int sp, String color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(Color.parseColor(color));
        if (bold) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        return t;
    }

    private Button button(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setAllCaps(false);
        return b;
    }

    private LinearLayout.LayoutParams topMargin(int dp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(dp);
        return lp;
    }

    private LinearLayout.LayoutParams leftMargin(int dp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = dp(dp);
        return lp;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
