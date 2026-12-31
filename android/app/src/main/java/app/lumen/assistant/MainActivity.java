package app.lumen.assistant;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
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
    }

    @Override
    public void onResume() {
        super.onResume();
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
