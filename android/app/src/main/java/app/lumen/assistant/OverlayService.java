package app.lumen.assistant;

import android.app.ActivityManager;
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
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.webkit.WebViewAssetLoader;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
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
    public static final String ACTION_APP = "app.lumen.assistant.OVERLAY_APP";
    private static final String CHANNEL = "lumen_overlay";
    private static boolean running = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WindowManager windowManager;
    private TextView notice;
    private View panel;
    private View scrim;
    private View closeTarget;
    private BubbleView bubbleView;
    private WindowManager.LayoutParams bubbleParams;
    private boolean appVisible = false;
    private boolean screenOn = true;
    private final Runnable visibilityWatch = new Runnable() {
        @Override
        public void run() {
            boolean visible = mainAppInForeground();
            if (visible != appVisible) {
                appVisible = visible;
                rebuildBubble();
            } else if (!visible && bubbleView == null && running) {
                rebuildBubble();
            }
            handler.postDelayed(this, 1500);
        }
    };
    private String lastResultId = "";
    private String lastParcelStamp = "";
    private String lastChallengeId = "";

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
            } else if (Intent.ACTION_SCREEN_ON.equals(intent.getAction())) {
                screenOn = true;
                clampBubble();
            } else if (Intent.ACTION_CONFIGURATION_CHANGED.equals(intent.getAction())) {
                clampBubble();
            }
        }
    };

    public static boolean isRunning() {
        return running;
    }

    @SuppressWarnings("deprecation")
    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_MULTI_PROCESS);
    }

    public static void setAppVisible(Context context, boolean visible) {
        SharedPreferences prefs = prefs(context);
        if (!prefs.getBoolean("enabled", false)) return;
        Intent intent = new Intent(context, OverlayService.class);
        intent.setAction(ACTION_APP);
        intent.putExtra("visible", visible);
        startOverlay(context, intent);
    }

    static void startOverlay(Context context, Intent intent) {
        try {
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent);
            else context.startService(intent);
        } catch (Exception first) {
            try {
                context.startService(intent);
            } catch (Exception error) {
                CrashLog.write(context, "start overlay: " + error);
            }
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;
        startOverlayForeground(notification("Floating helper is ready"));
        if (ACTION_STOP.equals(action)) {
            prefs(this).edit().putBoolean("enabled", false).apply();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_HIDE.equals(action)) {
            prefs(this).edit().putBoolean("helpersHidden", true).apply();
            rebuildBubble();
            startOverlayForeground(notification("Floating helper is hidden"));
            return START_STICKY;
        }
        if (ACTION_SHOW.equals(action)) {
            prefs(this).edit().putBoolean("helpersHidden", false).apply();
        }
        if (!Settings.canDrawOverlays(this)) {
            CrashLog.write(this, "overlay permission missing");
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_BUBBLE.equals(action) && intent != null) {
            showNotice(intent.getStringExtra("title"), intent.getStringExtra("body"));
        }
        if (ACTION_APP.equals(action) && intent != null) {
            appVisible = intent.getBooleanExtra("visible", false);
        } else {
            appVisible = mainAppInForeground();
        }
        running = true;
        prefs(this).edit().putBoolean("enabled", true).apply();
        handler.post(this::rebuildBubble);
        handler.removeCallbacks(visibilityWatch);
        handler.postDelayed(visibilityWatch, 1500);
        return START_STICKY;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        startOverlayForeground(notification("Floating helper is ready"));
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        CrashLog.install(this);
        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_CONFIGURATION_CHANGED);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(screenReceiver, filter);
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
        removeBubble();
        removePanel();
        hideCloseTarget();
        removeSafely(notice);
        notice = null;
        super.onDestroy();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (prefs(this).getBoolean("enabled", false) && Settings.canDrawOverlays(this)) {
            Intent restart = new Intent(this, OverlayService.class);
            restart.setAction(ACTION_START);
            startOverlay(this, restart);
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        clampBubble();
    }

    private void startOverlayForeground(Notification notification) {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(42, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(42, notification);
            }
        } catch (Exception error) {
            CrashLog.write(this, "foreground: " + error);
        }
    }

    private void removeSafely(View view) {
        if (view == null) return;
        try {
            windowManager.removeView(view);
        } catch (Exception first) {
            try {
                windowManager.removeViewImmediate(view);
            } catch (Exception error) {
                CrashLog.write(this, "remove view: " + error);
            }
        }
    }

    private void removeBubble() {
        removeSafely(bubbleView);
        bubbleView = null;
        bubbleParams = null;
    }

    private void rebuildBubble() {
        removeBubble();
        if (prefs(this).getBoolean("helpersHidden", false)) return;
        if (mainAppInForeground()) {
            appVisible = true;
            return;
        }
        appVisible = false;
        if (!screenOn) return;
        try {
            showNativeBubble();
        } catch (Exception error) {
            CrashLog.write(this, "bubble: " + error);
            removeBubble();
        }
    }

    private void showNativeBubble() {
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        int size = Math.round(56 * metrics.density);
        BubbleView view = new BubbleView(this);
        view.setHelper(migrateHelper(prefs(this).getString("activeHelper", "raja")));
        bubbleParams = overlayParams(size, size);
        bubbleParams.gravity = Gravity.TOP | Gravity.START;
        SharedPreferences prefs = prefs(this);
        int savedX = prefs.getInt("bubbleX", -1);
        int savedY = prefs.getInt("bubbleY", -1);
        bubbleParams.x = savedX >= 0 ? savedX : Math.max(8, metrics.widthPixels - size - Math.round(16 * metrics.density));
        bubbleParams.y = savedY >= 0 ? savedY : Math.max(80, metrics.heightPixels - size - Math.round(180 * metrics.density));
        clampParams(bubbleParams, size, metrics);
        view.setOnTouchListener(new BubbleDrag());
        windowManager.addView(view, bubbleParams);
        bubbleView = view;
        view.post(() -> {
            view.invalidate();
            view.requestLayout();
        });
        handler.postDelayed(() -> {
            if (bubbleView == view && view.getWidth() == 0) rebuildBubble();
            else if (bubbleView == view) view.invalidate();
        }, 700);
    }

    private void clampBubble() {
        if (bubbleView == null || bubbleParams == null) return;
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        clampParams(bubbleParams, bubbleParams.width, metrics);
        try {
            windowManager.updateViewLayout(bubbleView, bubbleParams);
        } catch (Exception error) {
            CrashLog.write(this, "clamp: " + error);
        }
    }

    private void clampParams(WindowManager.LayoutParams params, int size, DisplayMetrics metrics) {
        int maxX = Math.max(8, metrics.widthPixels - size - 8);
        int maxY = Math.max(8, metrics.heightPixels - size - 8);
        params.x = Math.max(8, Math.min(params.x, maxX));
        params.y = Math.max(8, Math.min(params.y, maxY));
    }

    private void snapBubble() {
        if (bubbleView == null || bubbleParams == null) return;
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        int size = bubbleParams.width;
        int mid = metrics.widthPixels / 2;
        bubbleParams.x = bubbleParams.x + size / 2 < mid ? 8 : Math.max(8, metrics.widthPixels - size - 8);
        clampParams(bubbleParams, size, metrics);
        try {
            windowManager.updateViewLayout(bubbleView, bubbleParams);
        } catch (Exception ignored) {
        }
        prefs(this).edit().putInt("bubbleX", bubbleParams.x).putInt("bubbleY", bubbleParams.y).apply();
    }

    private boolean overCloseTarget() {
        if (closeTarget == null || bubbleParams == null) return false;
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        int size = bubbleParams.width;
        int cx = bubbleParams.x + size / 2;
        int cy = bubbleParams.y + size / 2;
        int targetY = metrics.heightPixels - Math.round(60 * metrics.density);
        int targetX = metrics.widthPixels / 2;
        return Math.abs(cx - targetX) < Math.round(72 * metrics.density) && Math.abs(cy - targetY) < Math.round(72 * metrics.density);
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
        LinearLayout box = new LinearLayout(this) {
            @Override
            public boolean dispatchKeyEvent(KeyEvent event) {
                if (event.getKeyCode() == KeyEvent.KEYCODE_BACK && event.getAction() == KeyEvent.ACTION_UP) {
                    removePanel();
                    return true;
                }
                return super.dispatchKeyEvent(event);
            }
        };
        box.setOrientation(LinearLayout.VERTICAL);
        android.graphics.drawable.GradientDrawable card = new android.graphics.drawable.GradientDrawable();
        card.setColor(0xF2FFFFFF);
        card.setCornerRadius(48f);
        card.setStroke(2, 0x33C4A1FF);
        box.setBackground(card);
        box.setPadding(16, 16, 16, 16);
        box.setFocusableInTouchMode(true);
        try {
            String json = prefs(this).getString("settingsJson", "");
            JSONObject parsed = new JSONObject(json == null || json.isEmpty() ? "{}" : json);
            parsed.put("activeHelper", helperId);
            prefs(this).edit().putString("settingsJson", parsed.toString()).putString("activeHelper", helperId).apply();
        } catch (Exception ignored) {
            prefs(this).edit().putString("activeHelper", helperId).apply();
        }

        WebView web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                CrashLog.write(OverlayService.this, "panel renderer gone");
                handler.post(() -> openPanel(helperId));
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                String json = prefs(OverlayService.this).getString("settingsJson", "");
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
        Button open = styledButton("Open app", 0xFF1B1A5E, 0xFFFFFFFF);
        open.setOnClickListener(v -> {
            Intent launch = new Intent(this, MainActivity.class);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(launch);
            removePanel();
        });
        Button close = styledButton("Close", 0xFFEDE7FF, 0xFF1B1A5E);
        close.setOnClickListener(v -> removePanel());
        row.addView(open);
        row.addView(close);
        box.addView(row);
        box.setOnKeyListener((v, keyCode, event) -> {
            if (keyCode == KeyEvent.KEYCODE_BACK && event.getAction() == KeyEvent.ACTION_UP) {
                removePanel();
                return true;
            }
            return false;
        });

        DisplayMetrics metrics = getResources().getDisplayMetrics();
        WindowManager.LayoutParams params = overlayParams(Math.round(metrics.widthPixels * 0.9f), Math.round(metrics.heightPixels * 0.6f));
        params.flags = WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED;
        params.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        params.y = Math.round(24 * metrics.density);
        params.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE | WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE;
        showScrim();
        try {
            windowManager.addView(box, params);
            panel = box;
            box.requestFocus();
            web.requestFocus();
        } catch (Exception error) {
            CrashLog.write(this, "panel: " + error);
            removePanel();
        }
    }

    private void showScrim() {
        if (scrim != null) return;
        View view = new FrameLayout(this);
        view.setBackgroundColor(0x33000000);
        view.setOnClickListener(v -> removePanel());
        WindowManager.LayoutParams params = overlayParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT);
        params.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
        try {
            windowManager.addView(view, params);
            scrim = view;
        } catch (Exception error) {
            CrashLog.write(this, "scrim: " + error);
        }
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

    private void showCloseTarget() {
        if (closeTarget != null) return;
        TextView target = new TextView(this);
        target.setText("×");
        target.setTextColor(0xFFFFFFFF);
        target.setTextSize(28f);
        target.setGravity(Gravity.CENTER);
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setShape(android.graphics.drawable.GradientDrawable.OVAL);
        shape.setColor(0xE61B1A5E);
        target.setBackground(shape);
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        int size = Math.round(64 * metrics.density);
        WindowManager.LayoutParams params = overlayParams(size, size);
        params.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        params.y = Math.round(28 * metrics.density);
        try {
            windowManager.addView(target, params);
            closeTarget = target;
        } catch (Exception error) {
            CrashLog.write(this, "close target: " + error);
        }
    }

    private void hideCloseTarget() {
        removeSafely(closeTarget);
        closeTarget = null;
    }

    private void removePanel() {
        removeSafely(panel);
        panel = null;
        removeSafely(scrim);
        scrim = null;
    }

    private void showNotice(String title, String body) {
        handler.post(() -> {
            if (notice == null) {
                notice = new TextView(this);
                notice.setBackgroundColor(0xFFFFF8EA);
                notice.setTextColor(0xFF1A1408);
                notice.setPadding(18, 12, 18, 12);
                WindowManager.LayoutParams params = overlayParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT);
                params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                params.y = 80;
                try {
                    windowManager.addView(notice, params);
                } catch (Exception error) {
                    CrashLog.write(this, "notice: " + error);
                    notice = null;
                    return;
                }
            }
            String text = (title == null ? "Saathi" : title) + (body == null || body.isEmpty() ? "" : "\n" + body);
            notice.setText(text.length() > 180 ? text.substring(0, 180) : text);
            handler.postDelayed(() -> {
                removeSafely(notice);
                notice = null;
            }, 6000);
            NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            manager.notify(43, notification(title == null ? "Saathi update" : title));
        });
    }

    private WindowManager.LayoutParams overlayParams(int width, int height) {
        int type = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
        return new WindowManager.LayoutParams(
            width,
            height,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED,
            PixelFormat.TRANSLUCENT
        );
    }

    private void pollGithub() {
        SharedPreferences prefs = prefs(this);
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
                    if (!lastResultId.isEmpty()) showNotice(top.optString("title"), top.optString("body"));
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
                showNotice("Parcel " + first.optString("trackingNumber"), first.optString("statusText"));
            }
            lastParcelStamp = stamp.toString();
            String challenges = githubFile(owner, repo, branch, token, "routines/challenges.json");
            JSONArray waiting = new JSONObject(challenges).optJSONArray("challenges");
            if (waiting != null) {
                for (int i = 0; i < waiting.length(); i++) {
                    JSONObject challenge = waiting.getJSONObject(i);
                    if ("waiting".equals(challenge.optString("status")) && !challenge.optString("id").equals(lastChallengeId)) {
                        lastChallengeId = challenge.optString("id");
                        showNotice("Saathi needs you", challenge.optString("prompt"));
                        break;
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void listenNtfy() {
        while (running) {
            String topic = prefs(this).getString("ntfyTopic", "");
            if (topic == null || topic.isEmpty()) {
                sleep(30000);
                if (!running) return;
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
                        showNotice(msg.optString("title", "Saathi"), msg.optString("message"));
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
        boolean hidden = prefs(this).getBoolean("helpersHidden", false);
        Intent toggle = new Intent(this, OverlayService.class).setAction(hidden ? ACTION_SHOW : ACTION_HIDE);
        PendingIntent togglePending = PendingIntent.getService(this, 7, toggle, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(this, CHANNEL)
            : new Notification.Builder(this);
        return builder
            .setContentTitle("Saathi helpers")
            .setContentText(text)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pending)
            .addAction(0, hidden ? "Show" : "Hide", togglePending)
            .addAction(0, "Stop", PendingIntent.getService(this, 8, new Intent(this, OverlayService.class).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE))
            .setOngoing(true)
            .build();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Saathi overlay", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Keeps the floating helper over other apps");
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(channel);
        }
    }

    private boolean mainAppInForeground() {
        ActivityManager manager = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
        if (manager == null) return appVisible;
        try {
            for (ActivityManager.RunningAppProcessInfo info : manager.getRunningAppProcesses()) {
                if (getPackageName().equals(info.processName)
                    && info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
        }
    }

    private class BubbleDrag implements View.OnTouchListener {
        private int startX;
        private int startY;
        private float touchX;
        private float touchY;
        private boolean moved;

        @Override
        public boolean onTouch(View v, MotionEvent event) {
            if (bubbleParams == null) return false;
            if (event.getAction() == MotionEvent.ACTION_DOWN) {
                startX = bubbleParams.x;
                startY = bubbleParams.y;
                touchX = event.getRawX();
                touchY = event.getRawY();
                moved = false;
                return true;
            }
            if (event.getAction() == MotionEvent.ACTION_MOVE) {
                int dx = Math.round(event.getRawX() - touchX);
                int dy = Math.round(event.getRawY() - touchY);
                if (Math.abs(dx) + Math.abs(dy) > 12) {
                    moved = true;
                    showCloseTarget();
                }
                bubbleParams.x = startX + dx;
                bubbleParams.y = startY + dy;
                clampParams(bubbleParams, bubbleParams.width, getResources().getDisplayMetrics());
                try {
                    windowManager.updateViewLayout(v, bubbleParams);
                } catch (Exception ignored) {
                }
                return true;
            }
            if (event.getAction() == MotionEvent.ACTION_UP || event.getAction() == MotionEvent.ACTION_CANCEL) {
                boolean close = moved && overCloseTarget();
                hideCloseTarget();
                if (!moved) {
                    openPanel(migrateHelper(prefs(OverlayService.this).getString("activeHelper", "raja")));
                } else if (close) {
                    prefs(OverlayService.this).edit().putBoolean("helpersHidden", true).apply();
                    rebuildBubble();
                    startOverlayForeground(notification("Floating helper is hidden"));
                } else {
                    snapBubble();
                }
                return true;
            }
            return true;
        }
    }
}
