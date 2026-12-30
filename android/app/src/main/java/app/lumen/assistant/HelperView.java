package app.lumen.assistant;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

public class HelperView extends View {
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint accent = new Paint(Paint.ANTI_ALIAS_FLAG);
    private int color = 0xFFE8B86D;
    private int accentColor = 0xFFFFF1D2;
    private boolean walking = true;
    private float step = 0f;

    public HelperView(Context context) {
        super(context);
        ink.setColor(0xFF1A1D22);
        ink.setStrokeWidth(4f);
        ink.setStyle(Paint.Style.STROKE);
        ink.setStrokeCap(Paint.Cap.ROUND);
    }

    public void setPalette(int color, int accentColor) {
        this.color = color;
        this.accentColor = accentColor;
        invalidate();
    }

    public void setWalking(boolean walking) {
        this.walking = walking;
    }

    public void tick() {
        if (walking) step = step > 0 ? -3f : 3f;
        else step = 0f;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float cx = getWidth() / 2f;
        float cy = getHeight() / 2f - 4f;
        fill.setColor(color);
        canvas.drawCircle(cx, cy, 28f, fill);
        fill.setColor(0xFF1A1D22);
        canvas.drawCircle(cx - 9f, cy - 2f, 3.4f, fill);
        canvas.drawCircle(cx + 9f, cy - 2f, 3.4f, fill);
        canvas.drawArc(cx - 12f, cy + 2f, cx + 12f, cy + 16f, 20f, 140f, false, ink);
        accent.setColor(accentColor);
        canvas.drawCircle(cx - 16f, cy + 6f, 3.5f, accent);
        canvas.drawCircle(cx + 16f, cy + 6f, 3.5f, accent);
        fill.setColor(color);
        canvas.drawRoundRect(cx - 12f, cy + 26f + step, cx - 5f, cy + 36f + step, 3f, 3f, fill);
        canvas.drawRoundRect(cx + 5f, cy + 26f - step, cx + 12f, cy + 36f - step, 3f, 3f, fill);
    }
}
