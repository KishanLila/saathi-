package app.lumen.assistant;

import android.app.KeyguardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import android.util.Base64;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LumenOverlayPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        saveShare(getIntent());
        CrashLog.install(this);
        keepWebViewAlive();
        dismissKeyguard();
    }

    private void dismissKeyguard() {
        try {
            if (Build.VERSION.SDK_INT >= 27) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            }
            KeyguardManager keyguard = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (keyguard != null && Build.VERSION.SDK_INT >= 26) {
                keyguard.requestDismissKeyguard(this, null);
            }
        } catch (Exception error) {
            CrashLog.write(this, "keyguard: " + error);
        }
    }

    private void keepWebViewAlive() {
        try {
            Bridge bridge = getBridge();
            if (bridge == null) return;
            WebView web = bridge.getWebView();
            if (web == null) return;
            final WebViewClient previous = web.getWebViewClient();
            web.setWebViewClient(new WebViewClient() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    CrashLog.write(MainActivity.this, "webview renderer gone");
                    view.post(() -> {
                        try {
                            view.reload();
                        } catch (Exception ignored) {
                        }
                    });
                    return true;
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    return previous != null && previous.shouldOverrideUrlLoading(view, request);
                }

                @Override
                public void onPageStarted(WebView view, String url, Bitmap favicon) {
                    if (previous != null) previous.onPageStarted(view, url, favicon);
                    else super.onPageStarted(view, url, favicon);
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    if (previous != null) previous.onPageFinished(view, url);
                    else super.onPageFinished(view, url);
                }
            });
        } catch (Exception error) {
            CrashLog.write(this, "webview guard: " + error);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        dismissKeyguard();
        OverlayService.setAppVisible(this, true);
    }

    @Override
    public void onPause() {
        OverlayService.setAppVisible(this, false);
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        saveShare(intent);
    }

    private void saveShare(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action)) return;
        SharedPreferences.Editor edit = getSharedPreferences("saathi_share", 0).edit();
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        edit.putString("text", text == null ? "" : text);
        Uri image = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (image != null) {
            try (InputStream in = getContentResolver().openInputStream(image)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while (in != null && (n = in.read(buf)) > 0) out.write(buf, 0, n);
                String mime = intent.getType() == null ? "image/jpeg" : intent.getType();
                edit.putString("image", "data:" + mime + ";base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            } catch (Exception ignored) {
                edit.putString("image", "");
            }
        } else {
            edit.putString("image", "");
        }
        edit.apply();
    }
}
