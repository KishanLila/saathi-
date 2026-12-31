package app.lumen.assistant;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

public class BubbleView extends View {
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint glow = new Paint(Paint.ANTI_ALIAS_FLAG);
    private String helper = "raja";

    public BubbleView(Context context) {
        super(context);
        ink.setColor(0xFF1B1A5E);
        ink.setStyle(Paint.Style.STROKE);
        ink.setStrokeWidth(4f);
        setContentDescription("Saathi helper");
        setLayerType(LAYER_TYPE_SOFTWARE, null);
        setWillNotDraw(false);
    }

    public void setHelper(String helper) {
        this.helper = helper == null ? "raja" : helper;
        invalidate();
    }

    @Override
    protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
        int size = Math.round(56 * getResources().getDisplayMetrics().density);
        setMeasuredDimension(size, size);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float cx = getWidth() / 2f;
        float cy = getHeight() / 2f;
        float r = Math.min(cx, cy) - 3f;
        glow.setColor(0x66C4A1FF);
        canvas.drawCircle(cx, cy, r, glow);
        fill.setColor(0xF2FFFFFF);
        canvas.drawCircle(cx, cy, r - 3f, fill);
        canvas.drawCircle(cx, cy, r - 3f, ink);
        fill.setColor(0xFF1B1A5E);
        canvas.drawRoundRect(new RectF(cx - r * 0.55f, cy - r * 0.28f, cx + r * 0.55f, cy + r * 0.22f), 16f, 16f, fill);
        fill.setColor(0xFF7FE3F0);
        canvas.drawCircle(cx - r * 0.22f, cy - r * 0.04f, 3.2f, fill);
        canvas.drawCircle(cx + r * 0.22f, cy - r * 0.04f, 3.2f, fill);
        fill.setColor(0xFF0F5F78);
        fill.setTextAlign(Paint.Align.CENTER);
        fill.setTextSize(r * 0.42f);
        String mark = helper.isEmpty() ? "S" : helper.substring(0, 1).toUpperCase();
        canvas.drawText(mark, cx, cy + r * 0.62f, fill);
    }
}
