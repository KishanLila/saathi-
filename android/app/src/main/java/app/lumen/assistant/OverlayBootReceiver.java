package app.lumen.assistant;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;
import androidx.core.content.ContextCompat;

public class OverlayBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        boolean enabled = OverlayService.prefs(context).getBoolean("enabled", false);
        if (!enabled || !Settings.canDrawOverlays(context)) return;
        Intent service = new Intent(context, OverlayService.class);
        service.setAction(OverlayService.ACTION_START);
        OverlayService.startOverlay(context, service);
    }
}
