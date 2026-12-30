package app.lumen.assistant;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.app.NotificationCompat;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class OverlayService extends Service {
    public static final String PREFS = "lumen_overlay";
    public static final String ACTION_START = "app.lumen.assistant.OVERLAY_START";
    public static final String ACTION_STOP = "app.lumen.assistant.OVERLAY_STOP";
    public static final String ACTION_SYNC = "app.lumen.assistant.OVERLAY_SYNC";
    public static final String ACTION_BUBBLE = "app.lumen.assistant.OVERLAY_BUBBLE";
    public static final String ACTION_HIDE = "app.lumen.assistant.OVERLAY_HIDE";
    public static final String ACTION_SHOW = "app.lumen.assistant.OVERLAY_SHOW";
    private static final String CHANNEL = "lumen_overlay";
    private static boolean running = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final List<Walker> walkers = new ArrayList<>();
    private WindowManager windowManager;
    private TextView bubble;
    private View panel;
    private WebView characterStage;
    private WindowManager.LayoutParams stageParams;
    private boolean screenOn = true;
    private String lastResultId = "";
    private String lastParcelStamp = "";
    private String lastChallengeId = "";

    private final Runnable animator = new Runnable() {
        @Override
        public void run() {
            if (!screenOn) return;
            DisplayMetrics metrics = getResources().getDisplayMetrics();
            for (Walker walker : walkers) {
                walker.step(metrics.widthPixels);
                walker.view.tick();
                windowManager.updateViewLayout(walker.view, walker.params);
            }
            handler.postDelayed(this, 80);
        }
    };

    private final Runnable poller = new Runnable() {
        @Override
        public void run() {
            new Thread(() -> pollGithub()).start();
            handler.postDelayed(this, 8 * 60 * 1000);
        }
    };

    private final BroadcastReceiver screenReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) {
                screenOn = false;
                handler.removeCallbacks(animator);
                if (characterStage != null) characterStage.onPause();
            } else if (Intent.ACTION_SCREEN_ON.equals(intent.getAction())) {
                screenOn = true;
                handler.removeCallbacks(animator);
                handler.post(animator);
                if (characterStage != null) characterStage.onResume();
            }
        }
    };

    public static boolean isRunning() {
        return running;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;
        if (ACTION_STOP.equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_HIDE.equals(action)) {
            getSharedPreferences(PREFS, 0).edit().putBoolean("helpersHidden", true).apply();
            rebuildWalkers();
            startForeground(42, notification("Helpers are hidden"));
            return START_STICKY;
        }
        if (ACTION_SHOW.equals(action)) {
            getSharedPreferences(PREFS, 0).edit().putBoolean("helpersHidden", false).apply();
        }
        startForeground(42, notification("Helpers are walking on your screen"));
        if (!Settings.canDrawOverlays(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_BUBBLE.equals(action) && intent != null) {
            showBubble(intent.getStringExtra("title"), intent.getStringExtra("body"));
        }
        if (walkers.isEmpty() || ACTION_SYNC.equals(action) || ACTION_START.equals(action)) {
            rebuildWalkers();
        }
        running = true;
        getSharedPreferences(PREFS, 0).edit().putBoolean("enabled", true).apply();
        return START_STICKY;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        createChannel();
        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_SCREEN_ON);
        registerReceiver(screenReceiver, filter);
        handler.post(animator);
        handler.post(poller);
        new Thread(this::listenNtfy).start();
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacksAndMessages(null);
        try {
            unregisterReceiver(screenReceiver);
        } catch (Exception ignored) {
        }
        for (Walker walker : walkers) {
            try {
                windowManager.removeView(walker.view);
            } catch (Exception ignored) {
            }
        }
        walkers.clear();
        removeCharacterStage();
        removePanel();
        if (bubble != null) {
            try {
                windowManager.removeView(bubble);
            } catch (Exception ignored) {
            }
            bubble = null;
        }
        super.onDestroy();
    }

    private boolean liteCharacters() {
        String json = getSharedPreferences(PREFS, 0).getString("settingsJson", "");
        if (json == null || json.isEmpty()) return false;
        try {
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void removeCharacterStage() {
        if (characterStage == null) return;
        try {
            windowManager.removeView(characterStage);
        } catch (Exception ignored) {
        }
        characterStage.destroy();
        characterStage = null;
        stageParams = null;
    }

    private void showCharacterStage() {
        removeCharacterStage();
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        WebView web = new WebView(this);
        web.setBackgroundColor(0x00000000);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        web.addJavascriptInterface(new StageBridge(), "SaathiOverlay");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                String json = getSharedPreferences(PREFS, 0).getString("settingsJson", "");
                if (json != null && !json.isEmpty() && !url.contains("lumen=1")) {
                    view.evaluateJavascript("localStorage.setItem('lumen.settings.v1'," + JSONObject.quote(json) + ");", value ->
                        view.loadUrl("https://appassets.androidplatform.net/assets/public/index.html?lumen=1#/android-characters")
                    );
                }
            }
        });
        web.loadUrl("https://appassets.androidplatform.net/assets/public/index.html#/android-characters");
        int size = Math.round(72 * metrics.density);
        stageParams = overlayParams(size, size);
        stageParams.gravity = Gravity.TOP | Gravity.START;
        stageParams.x = Math.max(8, metrics.widthPixels - size - 16);
        stageParams.y = Math.max(80, metrics.heightPixels - size - 180);
        windowManager.addView(web, stageParams);
        characterStage = web;
    }

    private void rebuildWalkers() {
        for (Walker walker : walkers) {
            try {
                windowManager.removeView(walker.view);
            } catch (Exception ignored) {
            }
        }
        walkers.clear();
        removeCharacterStage();
        if (getSharedPreferences(PREFS, 0).getBoolean("helpersHidden", false)) return;
        try {
            showCharacterStage();
            return;
        } catch (Exception ignored) {
            removeCharacterStage();
        }
        SharedPreferences prefs = getSharedPreferences(PREFS, 0);
        int count = prefs.getBoolean("roamOthers", false) ? Math.max(1, Math.min(5, prefs.getInt("helperCount", 1))) : 1;
        String[] ids = { "raja", "gaju", "mira", "pando", "ullu" };
        int[] colors = { 0xFFE8B86D, 0xFFF0C14A, 0xFF7EB6FF, 0xFFF0A0C0, 0xFF7DDBB0 };
        int[] accents = { 0xFFFFF1D2, 0xFFFFF4CC, 0xFFE5F1FF, 0xFFFFE6F0, 0xFFE5FFF4 };
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        for (int i = 0; i < count; i++) {
            HelperView view = new HelperView(this);
            view.setPalette(colors[i], accents[i]);
            int size = Math.round(60 * metrics.density);
            WindowManager.LayoutParams params = overlayParams(size, size);
            params.gravity = Gravity.TOP | Gravity.START;
            params.x = 24 + i * 70;
            params.y = Math.max(180, metrics.heightPixels / 3 + (i % 3) * 90);
            final String helperId = ids[i];
            view.setOnTouchListener(new TapDrag(params, () -> openPanel(helperId)));
            windowManager.addView(view, params);
            walkers.add(new Walker(view, params, i % 2 == 0 ? 1 : -1));
        }
    }

    private String migrateHelper(String helperId) {
        if ("nova".equals(helperId) || "pixel".equals(helperId)) return "raja";
        if ("bolt".equals(helperId)) return "gaju";
        if ("mailo".equals(helperId)) return "mira";
        if ("tika".equals(helperId)) return "pando";
        if ("scout".equals(helperId)) return "ullu";
        if (helperId == null || helperId.isEmpty()) return "raja";
        return helperId;
    }

    private void openPanel(String rawHelperId) {
        String helperId = migrateHelper(rawHelperId);
        removePanel();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        android.graphics.drawable.GradientDrawable card = new android.graphics.drawable.GradientDrawable();
        card.setColor(0xF21C1C1C);
        card.setCornerRadius(48f);
        card.setStroke(2, 0xFF3A3A3A);
        box.setBackground(card);
        box.setPadding(16, 16, 16, 16);
        try {
            String json = getSharedPreferences(PREFS, 0).getString("settingsJson", "");
            JSONObject parsed = new JSONObject(json == null || json.isEmpty() ? "{}" : json);
            parsed.put("activeHelper", helperId);
            getSharedPreferences(PREFS, 0).edit().putString("settingsJson", parsed.toString()).putString("activeHelper", helperId).apply();
        } catch (Exception ignored) {
            getSharedPreferences(PREFS, 0).edit().putString("activeHelper", helperId).apply();
        }

        WebView web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                String json = getSharedPreferences(PREFS, 0).getString("settingsJson", "");
                if (json != null && !json.isEmpty() && !url.contains("lumen=1")) {
                    view.evaluateJavascript("localStorage.setItem('lumen.settings.v1'," + JSONObject.quote(json) + ");", value ->
                        view.loadUrl("https://appassets.androidplatform.net/assets/public/index.html?lumen=1#/overlay/" + helperId)
                    );
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.grant(request.getResources());
            }
        });
        web.loadUrl("https://appassets.androidplatform.net/assets/public/index.html#/overlay/" + helperId);
        box.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout row = new LinearLayout(this);
        Button open = styledButton("Open app", 0xFFF4F4F4, 0xFF121212);
        open.setOnClickListener(v -> {
            Intent launch = new Intent(this, MainActivity.class);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(launch);
            removePanel();
        });
        Button close = styledButton("Close", 0xFF2A2A2A, 0xFFF4F4F4);
        close.setOnClickListener(v -> removePanel());
        row.addView(open);
        row.addView(close);
        box.addView(row);

        DisplayMetrics metrics = getResources().getDisplayMetrics();
        WindowManager.LayoutParams params = overlayParams(Math.min(metrics.widthPixels - 32, 720), Math.min(metrics.heightPixels / 2, 780));
        params.flags = WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        params.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        params.y = 48;
        params.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
        windowManager.addView(box, params);
        panel = box;
        getSharedPreferences(PREFS, 0).edit().putString("activeHelper", helperId).apply();
    }

    private Button styledButton(String label, int background, int text) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextColor(text);
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setColor(background);
        shape.setCornerRadius(40f);
        button.setBackground(shape);
        return button;
    }

    private View closeTarget;

    private void showCloseTarget() {
        if (closeTarget != null) return;
        TextView target = new TextView(this);
        target.setText("×");
        target.setTextColor(0xFFFFFFFF);
        target.setTextSize(28f);
        target.setGravity(Gravity.CENTER);
        target.setBackgroundColor(0xE62A2A2A);
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        int size = Math.round(64 * metrics.density);
        WindowManager.LayoutParams params = overlayParams(size, size);
        params.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        params.y = Math.round(28 * metrics.density);
        windowManager.addView(target, params);
        closeTarget = target;
    }

    private void hideCloseTarget() {
        if (closeTarget == null) return;
        try {
            windowManager.removeView(closeTarget);
        } catch (Exception ignored) {
        }
        closeTarget = null;
    }

    private void removePanel() {
        if (panel != null) {
            try {
                windowManager.removeView(panel);
            } catch (Exception ignored) {
            }
            panel = null;
        }
    }

    private void showBubble(String title, String body) {
        handler.post(() -> {
            if (bubble == null) {
                bubble = new TextView(this);
                bubble.setBackgroundColor(0xFFFFF8EA);
                bubble.setTextColor(0xFF1A1408);
                bubble.setPadding(18, 12, 18, 12);
                WindowManager.LayoutParams params = overlayParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT);
                params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                params.y = 80;
                windowManager.addView(bubble, params);
            }
            String text = (title == null ? "Saathi" : title) + (body == null || body.isEmpty() ? "" : "\n" + body);
            bubble.setText(text.length() > 180 ? text.substring(0, 180) : text);
            handler.postDelayed(() -> {
                if (bubble != null) {
                    try {
                        windowManager.removeView(bubble);
                    } catch (Exception ignored) {
                    }
                    bubble = null;
                }
            }, 6000);
            NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            manager.notify(43, notification(title == null ? "Saathi update" : title));
        });
    }

    private WindowManager.LayoutParams overlayParams(int width, int height) {
        int type = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
            width,
            height,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        );
        return params;
    }

    private void pollGithub() {
        SharedPreferences prefs = getSharedPreferences(PREFS, 0);
        String owner = prefs.getString("githubOwner", "");
        String repo = prefs.getString("githubRepo", "");
        String branch = prefs.getString("githubBranch", "main");
        String token = prefs.getString("githubToken", "");
        if (owner.isEmpty() || repo.isEmpty()) return;
        try {
            String results = githubFile(owner, repo, branch, token, "routines/results.json");
            JSONObject json = new JSONObject(results);
            JSONArray items = json.optJSONArray("items");
            if (items != null && items.length() > 0) {
                JSONObject top = items.getJSONObject(0);
                String id = top.optString("id");
                if (!id.equals(lastResultId)) {
                    if (!lastResultId.isEmpty()) showBubble(top.optString("title"), top.optString("body"));
            notifyCharacters(top.optString("title"));
                    lastResultId = id;
                }
            }
            String parcels = githubFile(owner, repo, branch, token, "routines/parcels.json");
            JSONArray list = new JSONObject(parcels).optJSONArray("parcels");
            StringBuilder stamp = new StringBuilder();
            if (list != null) {
                for (int i = 0; i < list.length(); i++) {
                    JSONObject parcel = list.getJSONObject(i);
                    stamp.append(parcel.optString("id")).append(':').append(parcel.optString("statusText")).append('|');
                }
            }
            if (!lastParcelStamp.isEmpty() && !stamp.toString().equals(lastParcelStamp) && list != null && list.length() > 0) {
                JSONObject first = list.getJSONObject(0);
                showBubble("Parcel " + first.optString("trackingNumber"), first.optString("statusText"));
                notifyCharacters("Parcel " + first.optString("trackingNumber"));
            }
            lastParcelStamp = stamp.toString();
            String challenges = githubFile(owner, repo, branch, token, "routines/challenges.json");
            JSONArray waiting = new JSONObject(challenges).optJSONArray("challenges");
            if (waiting != null) {
                for (int i = 0; i < waiting.length(); i++) {
                    JSONObject challenge = waiting.getJSONObject(i);
                    if ("waiting".equals(challenge.optString("status")) && !challenge.optString("id").equals(lastChallengeId)) {
                        lastChallengeId = challenge.optString("id");
                        showBubble("Saathi needs you", challenge.optString("prompt"));
                        break;
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void listenNtfy() {
        while (running || walkers.isEmpty()) {
            String topic = getSharedPreferences(PREFS, 0).getString("ntfyTopic", "");
            if (topic == null || topic.isEmpty()) {
                sleep(30000);
                if (!running && walkers.isEmpty()) return;
                continue;
            }
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL("https://ntfy.sh/" + topic + "/json").openConnection();
                conn.setReadTimeout(0);
                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                String line;
                while (running && (line = reader.readLine()) != null) {
                    JSONObject msg = new JSONObject(line);
                    if ("message".equals(msg.optString("event"))) {
                        showBubble(msg.optString("title", "Saathi"), msg.optString("message"));
                    }
                }
            } catch (Exception ignored) {
                sleep(15000);
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
    }

    private String githubFile(String owner, String repo, String branch, String token, String path) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL("https://api.github.com/repos/" + owner + "/" + repo + "/contents/" + path + "?ref=" + branch).openConnection();
        conn.setRequestProperty("Accept", "application/vnd.github.raw");
        conn.setRequestProperty("User-Agent", "SaathiOverlay");
        if (token != null && !token.isEmpty()) conn.setRequestProperty("Authorization", "Bearer " + token);
        BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) out.append(line).append('\n');
        reader.close();
        return out.toString();
    }

    private Notification notification(String text) {
        Intent launch = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE);
        boolean hidden = getSharedPreferences(PREFS, 0).getBoolean("helpersHidden", false);
        Intent toggle = new Intent(this, OverlayService.class).setAction(hidden ? ACTION_SHOW : ACTION_HIDE);
        PendingIntent togglePending = PendingIntent.getService(this, 7, toggle, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setContentTitle("Saathi helpers")
            .setContentText(text)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pending)
            .addAction(0, hidden ? "Show helpers" : "Hide helpers", togglePending)
            .setOngoing(true)
            .setSilent(true)
            .build();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Saathi overlay", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Keeps helper characters walking over other apps");
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(channel);
        }
    }

    private void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
        }
    }

    private class Walker {
        final HelperView view;
        final WindowManager.LayoutParams params;
        int dir;

        Walker(HelperView view, WindowManager.LayoutParams params, int dir) {
            this.view = view;
            this.params = params;
            this.dir = dir;
        }

        void step(int width) {
            params.x += dir * 3;
            if (params.x < 8) {
                params.x = 8;
                dir = 1;
            }
            if (params.x > width - 80) {
                params.x = width - 80;
                dir = -1;
            }
            view.setScaleX(dir);
        }
    }

    private void notifyCharacters(String title) {
        if (characterStage == null || title == null) return;
        String script = "window.dispatchEvent(new CustomEvent('saathi-overlay-event',{detail:" + JSONObject.quote(title) + "}));";
        handler.post(() -> {
            if (characterStage != null) characterStage.evaluateJavascript(script, null);
        });
    }

    private class StageBridge {
        @JavascriptInterface
        public void setMenuOpen(boolean open) {
            handler.post(() -> {
                if (characterStage == null || stageParams == null) return;
                DisplayMetrics metrics = getResources().getDisplayMetrics();
                int size = Math.round((open ? 280 : 72) * metrics.density);
                stageParams.width = size;
                stageParams.height = size;
                try {
                    windowManager.updateViewLayout(characterStage, stageParams);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void place(int x, int y, int size) {
            handler.post(() -> {
                if (characterStage == null || stageParams == null) return;
                float density = getResources().getDisplayMetrics().density;
                stageParams.x = Math.round(x * density);
                stageParams.y = Math.round(y * density);
                stageParams.width = Math.round(size * density);
                stageParams.height = Math.round(size * density);
                try {
                    windowManager.updateViewLayout(characterStage, stageParams);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void setDragging(boolean dragging) {
            handler.post(() -> {
                if (dragging) showCloseTarget();
                else hideCloseTarget();
            });
        }

        @JavascriptInterface
        public void hideHelpers() {
            handler.post(() -> {
                getSharedPreferences(PREFS, 0).edit().putBoolean("helpersHidden", true).apply();
                rebuildWalkers();
            });
        }

        @JavascriptInterface
        public void openChat() {
            handler.post(() -> openPanel(migrateHelper(getSharedPreferences(PREFS, 0).getString("activeHelper", "raja"))));
        }
    }

    private class TapDrag implements View.OnTouchListener {
        private final WindowManager.LayoutParams params;
        private final Runnable onTap;
        private int startX;
        private int startY;
        private float touchX;
        private float touchY;
        private boolean moved;

        TapDrag(WindowManager.LayoutParams params, Runnable onTap) {
            this.params = params;
            this.onTap = onTap;
        }

        @Override
        public boolean onTouch(View v, MotionEvent event) {
            if (event.getAction() == MotionEvent.ACTION_DOWN) {
                startX = params.x;
                startY = params.y;
                touchX = event.getRawX();
                touchY = event.getRawY();
                moved = false;
                return true;
            }
            if (event.getAction() == MotionEvent.ACTION_MOVE) {
                int dx = Math.round(event.getRawX() - touchX);
                int dy = Math.round(event.getRawY() - touchY);
                if (Math.abs(dx) + Math.abs(dy) > 12) moved = true;
                params.x = startX + dx;
                params.y = startY + dy;
                windowManager.updateViewLayout(v, params);
                return true;
            }
            if (event.getAction() == MotionEvent.ACTION_UP && !moved) onTap.run();
            return true;
        }
    }
}
