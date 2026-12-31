package app.lumen.assistant;

import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public final class CrashLog {
    private CrashLog() {}

    public static File file(Context context) {
        return new File(context.getFilesDir(), "saathi-crash.log");
    }

    public static void install(Context context) {
        Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            write(context, "crash " + thread.getName() + ": " + error);
            if (previous != null) previous.uncaughtException(thread, error);
        });
    }

    public static void write(Context context, String line) {
        try {
            String stamp = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date());
            FileOutputStream out = new FileOutputStream(file(context), true);
            out.write((stamp + " " + line + "\n").getBytes(StandardCharsets.UTF_8));
            out.close();
        } catch (Exception ignored) {
        }
    }

    public static String tail(Context context, int lines) {
        File log = file(context);
        if (!log.exists()) return "";
        try {
            RandomAccessFile raf = new RandomAccessFile(log, "r");
            long start = Math.max(0, raf.length() - 8000);
            raf.seek(start);
            byte[] buf = new byte[(int) (raf.length() - start)];
            raf.readFully(buf);
            raf.close();
            String text = new String(buf, StandardCharsets.UTF_8);
            String[] parts = text.split("\n");
            StringBuilder out = new StringBuilder();
            for (int i = Math.max(0, parts.length - lines); i < parts.length; i++) {
                if (!parts[i].isEmpty()) out.append(parts[i]).append('\n');
            }
            return out.toString().trim();
        } catch (Exception error) {
            return "";
        }
    }
}
