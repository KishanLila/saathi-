package app.lumen.assistant;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.PowerManager;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "LumenOverlay",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA })
    }
)
public class LumenOverlayPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        save(call);
        if (!Settings.canDrawOverlays(getContext())) {
            requestOverlay(call);
            return;
        }
        Intent intent = new Intent(getContext(), OverlayService.class);
        intent.setAction(OverlayService.ACTION_START);
        OverlayService.startOverlay(getContext(), intent);
        prefs().edit().putBoolean("enabled", true).apply();
        call.resolve(statusObject());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Intent intent = new Intent(getContext(), OverlayService.class);
        intent.setAction(OverlayService.ACTION_STOP);
        getContext().startService(intent);
        prefs().edit().putBoolean("enabled", false).apply();
        call.resolve(statusObject());
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void requestOverlay(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve(statusObject());
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("notifications", call, "afterNotifications");
            return;
        }
        call.resolve(statusObject());
    }

    @PermissionCallback
    private void afterNotifications(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void requestMic(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("mic", call, "afterMic");
            return;
        }
        call.resolve(statusObject());
    }

    @PermissionCallback
    private void afterMic(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void requestCamera(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("camera", call, "afterCamera");
            return;
        }
        call.resolve(statusObject());
    }

    @PermissionCallback
    private void afterCamera(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void requestExactAlarms(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31) {
            AlarmManager alarms = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            if (alarms != null && !alarms.canScheduleExactAlarms()) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
        }
        call.resolve(statusObject());
    }

    @PluginMethod
    public void requestBatteryExemption(PluginCall call) {
        PowerManager power = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        if (power != null && Build.VERSION.SDK_INT >= 23 && !power.isIgnoringBatteryOptimizations(getContext().getPackageName())) {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve(statusObject());
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve(statusObject());
    }

    @PluginMethod
    public void sync(PluginCall call) {
        save(call);
        if (prefs().getBoolean("enabled", false) && Settings.canDrawOverlays(getContext())) {
            Intent intent = new Intent(getContext(), OverlayService.class);
            intent.setAction(OverlayService.ACTION_SYNC);
            OverlayService.startOverlay(getContext(), intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleAlarm(PluginCall call) {
        String id = call.getString("id", "reminder");
        String title = call.getString("title", "Saathi");
        String body = call.getString("body", "");
        long at = call.getLong("at", System.currentTimeMillis() + 60000);
        Intent intent = new Intent(getContext(), ReminderReceiver.class);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        int req = Math.abs(id.hashCode());
        PendingIntent pending = PendingIntent.getBroadcast(getContext(), req, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager alarms = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        if (Build.VERSION.SDK_INT >= 23) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        else alarms.setExact(AlarmManager.RTC_WAKEUP, at, pending);
        call.resolve();
    }

    @PluginMethod
    public void consumeShare(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences("saathi_share", 0);
        JSObject out = new JSObject();
        out.put("text", prefs.getString("text", ""));
        out.put("imageDataUrl", prefs.getString("image", ""));
        prefs.edit().clear().apply();
        call.resolve(out);
    }

    @PluginMethod
    public void captureScreen(PluginCall call) {
        MediaProjectionManager manager = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        Intent intent = manager.createScreenCaptureIntent();
        startActivityForResult(call, intent, "afterCapture");
    }

    @ActivityCallback
    private void afterCapture(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null) {
            call.reject("Screen capture permission was not granted.");
            return;
        }
        Intent service = new Intent(getContext(), ScreenCaptureService.class);
        service.setAction(ScreenCaptureService.ACTION_START);
        service.putExtra("code", result.getResultCode());
        service.putExtra("data", result.getData());
        ContextCompat.startForegroundService(getContext(), service);
        Handler handler = new Handler(Looper.getMainLooper());
        handler.postDelayed(new Runnable() {
            int tries = 0;
            @Override
            public void run() {
                if (ScreenCaptureService.isDone() || tries > 20) {
                    JSObject out = new JSObject();
                    out.put("dataUrl", ScreenCaptureService.takeLast());
                    call.resolve(out);
                    return;
                }
                tries += 1;
                handler.postDelayed(this, 150);
            }
        }, 300);
    }

    @PluginMethod
    public void diagnostics(PluginCall call) {
        JSObject out = statusObject();
        out.put("crashLog", CrashLog.tail(getContext(), 40));
        out.put("sdk", Build.VERSION.SDK_INT);
        call.resolve(out);
    }

    @PluginMethod
    public void openDeepLink(PluginCall call) {
        String kind = call.getString("kind", "app");
        Intent intent;
        if ("overlay".equals(kind)) {
            intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
        } else if ("battery".equals(kind)) {
            intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName()));
        } else if ("notifications".equals(kind) && Build.VERSION.SDK_INT >= 26) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve(statusObject());
    }

    @PluginMethod
    public void showBubble(PluginCall call) {
        Intent intent = new Intent(getContext(), OverlayService.class);
        intent.setAction(OverlayService.ACTION_BUBBLE);
        intent.putExtra("title", call.getString("title", "Saathi"));
        intent.putExtra("body", call.getString("body", ""));
        OverlayService.startOverlay(getContext(), intent);
        call.resolve();
    }

    private void save(PluginCall call) {
        SharedPreferences.Editor edit = prefs().edit();
        edit.putInt("helperCount", call.getInt("helperCount", 5));
        edit.putString("activeHelper", call.getString("activeHelper", "raja"));
        edit.putString("githubOwner", call.getString("githubOwner", ""));
        edit.putString("githubRepo", call.getString("githubRepo", ""));
        edit.putString("githubBranch", call.getString("githubBranch", "main"));
        edit.putString("githubToken", call.getString("githubToken", ""));
        edit.putString("ntfyTopic", call.getString("ntfyTopic", ""));
        edit.putString("uiLang", call.getString("uiLang", "auto"));
        edit.putString("settingsJson", call.getString("settingsJson", ""));
        edit.apply();
    }

    @PluginMethod
    public void saveSession(PluginCall call) {
        try {
            SecureSession.save(getContext(), call.getString("value", ""));
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not save the session.");
        }
    }

    @PluginMethod
    public void loadSession(PluginCall call) {
        try {
            JSObject out = new JSObject();
            out.put("value", SecureSession.load(getContext()));
            call.resolve(out);
        } catch (Exception error) {
            call.reject("Could not read the session.");
        }
    }

    @PluginMethod
    public void clearSession(PluginCall call) {
        SecureSession.clear(getContext());
        call.resolve();
    }

    private boolean overlayRunning() {
        android.app.ActivityManager manager = (android.app.ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        if (manager != null) {
            for (android.app.ActivityManager.RunningServiceInfo info : manager.getRunningServices(40)) {
                if (OverlayService.class.getName().equals(info.service.getClassName())) return true;
            }
        }
        return false;
    }

    private SharedPreferences prefs() {
        return OverlayService.prefs(getContext());
    }

    private JSObject statusObject() {
        JSObject out = new JSObject();
        out.put("native", true);
        out.put("running", overlayRunning());
        out.put("overlayGranted", Settings.canDrawOverlays(getContext()));
        boolean notifications = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        out.put("notificationsGranted", notifications);
        out.put("micGranted", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED);
        out.put("cameraGranted", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED);
        boolean exact = true;
        if (Build.VERSION.SDK_INT >= 31) {
            AlarmManager alarms = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            exact = alarms == null || alarms.canScheduleExactAlarms();
        }
        out.put("exactAlarmsGranted", exact);
        boolean battery = true;
        if (Build.VERSION.SDK_INT >= 23) {
            PowerManager power = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            battery = power != null && power.isIgnoringBatteryOptimizations(getContext().getPackageName());
        }
        out.put("batteryExempt", battery);
        return out;
    }
}
