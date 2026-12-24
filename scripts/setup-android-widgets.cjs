const fs = require('fs');
const path = require('path');

const appPackage = 'id.kalkulatorgajiku.app';
const packagePath = appPackage.replace(/\./g, '/');
const javaDir = path.join('android', 'app', 'src', 'main', 'java', packagePath);
const resDir = path.join('android', 'app', 'src', 'main', 'res');
const drawableDir = path.join(resDir, 'drawable');
const drawableNodpiDir = path.join(resDir, 'drawable-nodpi');
const fontDir = path.join(resDir, 'font');
const layoutDir = path.join(resDir, 'layout');
const layoutV31Dir = path.join(resDir, 'layout-v31');
const xmlDir = path.join(resDir, 'xml');
const valuesDir = path.join(resDir, 'values');
const valuesNightDir = path.join(resDir, 'values-night');
const assetsFontsDir = path.join('android', 'app', 'src', 'main', 'assets', 'fonts');

if (!fs.existsSync(javaDir)) {
  console.error('Android java directory not found:', javaDir);
  process.exit(1);
}

for (const dir of [
  drawableDir,
  drawableNodpiDir,
  fontDir,
  layoutDir,
  layoutV31Dir,
  xmlDir,
  valuesDir,
  valuesNightDir,
  assetsFontsDir,
]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Copy generated widget backdrop & preview PNGs into res/drawable-nodpi/
const widgetAssetsSrcDir = path.join(__dirname, 'widget-assets');
const widgetPngAssets = [
  'widget_thp_hero_bg.png',
  'widget_thp_hero_bg_rounded.png',
  'widget_preview_take_home_pay.png',
  'widget_preview_overtime_cutoff.png',
  'widget_preview_shift_today.png',
  'widget_preview_payday_shortcuts.png',
];
for (const fileName of widgetPngAssets) {
  const srcPath = path.join(widgetAssetsSrcDir, fileName);
  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, path.join(drawableNodpiDir, fileName));
  } else {
    console.warn('Missing widget PNG asset:', srcPath);
  }
}

// Copy Plus Jakarta Sans TTFs into both assets/fonts/ (Canvas bitmaps) and res/font/ (XML previewLayout)
const fontSrcDir = path.join(__dirname, '..', 'src', 'assets', 'fonts');
const fontMappings = [
  ['PlusJakartaSans-Regular.ttf', 'plus_jakarta_sans_regular.ttf'],
  ['PlusJakartaSans-SemiBold.ttf', 'plus_jakarta_sans_semibold.ttf'],
  ['PlusJakartaSans-Bold.ttf', 'plus_jakarta_sans_bold.ttf'],
  ['PlusJakartaSans-ExtraBold.ttf', 'plus_jakarta_sans_extrabold.ttf'],
];
for (const [assetName, resName] of fontMappings) {
  const srcPath = path.join(fontSrcDir, assetName);
  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, path.join(assetsFontsDir, assetName));
    fs.copyFileSync(srcPath, path.join(fontDir, resName));
  } else {
    console.warn('Missing font asset:', srcPath);
  }
}

// ---------------------------------------------------------------------------
// 1. Java Helper, Plugin & 4 AppWidgetProviders
// ---------------------------------------------------------------------------

const homeWidgetHelperJava = `package ${appPackage};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Build;
import android.util.DisplayMetrics;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

public final class HomeWidgetHelper {
    public static final String PREFS_NAME = "kalkulator_gajiku_widgets_prefs";
    public static final String KEY_PAYLOAD_JSON = "widget_payload_json";
    public static final String KEY_PRIVACY_MASKED = "widget_privacy_masked";
    public static final String EXTRA_WIDGET_ACTION = "widgetTargetAction";
    public static final String ACTION_TOGGLE_PRIVACY = "${appPackage}.ACTION_WIDGET_TOGGLE_PRIVACY";

    public static final String TARGET_SUMMARY = "open_summary";
    public static final String TARGET_PAYSLIP = "open_payslip";
    public static final String TARGET_OVERTIME = "open_overtime";
    public static final String TARGET_CALENDAR = "open_calendar";

    private static Typeface sFontRegular;
    private static Typeface sFontSemiBold;
    private static Typeface sFontBold;
    private static Typeface sFontExtraBold;
    private static boolean sFontsLoaded = false;

    private static final class TextSegment {
        final String text;
        final Typeface typeface;
        final int color;
        final float sizeSp;
        final boolean tabularNums;

        TextSegment(String text, Typeface typeface, int color, float sizeSp, boolean tabularNums) {
            this.text = text == null ? "" : text;
            this.typeface = typeface;
            this.color = color;
            this.sizeSp = sizeSp;
            this.tabularNums = tabularNums;
        }
    }

    private HomeWidgetHelper() {}

    private static synchronized void ensureFontsLoaded(Context context) {
        if (sFontsLoaded) return;
        sFontsLoaded = true;
        sFontRegular = loadAssetFont(context, "fonts/PlusJakartaSans-Regular.ttf", Typeface.DEFAULT);
        sFontSemiBold = loadAssetFont(context, "fonts/PlusJakartaSans-SemiBold.ttf", Typeface.DEFAULT_BOLD);
        sFontBold = loadAssetFont(context, "fonts/PlusJakartaSans-Bold.ttf", Typeface.DEFAULT_BOLD);
        sFontExtraBold = loadAssetFont(context, "fonts/PlusJakartaSans-ExtraBold.ttf", Typeface.DEFAULT_BOLD);
    }

    private static Typeface loadAssetFont(Context context, String assetPath, Typeface fallback) {
        try {
            return Typeface.createFromAsset(context.getAssets(), assetPath);
        } catch (Throwable ignored) {
            return fallback;
        }
    }

    private static Bitmap renderTextBitmap(
            Context context,
            TextSegment[] segments,
            float maxWidthDp,
            float targetHeightDp
    ) {
        if (segments == null || segments.length == 0) return null;
        try {
            DisplayMetrics dm = context.getResources().getDisplayMetrics();
            float scale = Math.min(dm.density > 0f ? dm.density : 2.0f, 2.0f);
            float maxWidthPx = maxWidthDp > 0f ? maxWidthDp * scale : 0f;

            float fitFactor = 1.0f;
            float totalWidth = 0f;
            float maxAscent = 0f;
            float maxDescent = 0f;

            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            paint.setFilterBitmap(true);

            // First pass to measure at nominal sizes
            for (TextSegment seg : segments) {
                paint.setTypeface(seg.typeface);
                paint.setTextSize(seg.sizeSp * scale);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    paint.setFontFeatureSettings(seg.tabularNums ? "tnum" : null);
                }
                totalWidth += paint.measureText(seg.text);
                Paint.FontMetrics fm = paint.getFontMetrics();
                if (-fm.ascent > maxAscent) maxAscent = -fm.ascent;
                if (fm.descent > maxDescent) maxDescent = fm.descent;
            }

            if (totalWidth <= 0f) return null;

            if (maxWidthPx > 0f && totalWidth > maxWidthPx) {
                fitFactor = Math.max(0.68f, maxWidthPx / totalWidth);
                totalWidth = 0f;
                maxAscent = 0f;
                maxDescent = 0f;
                for (TextSegment seg : segments) {
                    paint.setTypeface(seg.typeface);
                    paint.setTextSize(seg.sizeSp * scale * fitFactor);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        paint.setFontFeatureSettings(seg.tabularNums ? "tnum" : null);
                    }
                    totalWidth += paint.measureText(seg.text);
                    Paint.FontMetrics fm = paint.getFontMetrics();
                    if (-fm.ascent > maxAscent) maxAscent = -fm.ascent;
                    if (fm.descent > maxDescent) maxDescent = fm.descent;
                }
            }

            int padX = Math.max(2, Math.round(scale * 1.0f));
            int padY = Math.max(1, Math.round(scale * 1.0f));
            int minBmpH = (int) Math.ceil(maxAscent + maxDescent) + padY * 2;
            int bmpW = Math.max(1, (int) Math.ceil(totalWidth) + padX * 2);
            int bmpH = targetHeightDp > 0f
                    ? Math.max(minBmpH, Math.round(targetHeightDp * scale))
                    : Math.max(1, minBmpH);

            Bitmap bmp = Bitmap.createBitmap(bmpW, bmpH, Bitmap.Config.ARGB_8888);
            bmp.setDensity(Math.round(scale * 160f));
            Canvas canvas = new Canvas(bmp);
            float cursorX = padX;
            float baselineY = (bmpH - (maxAscent + maxDescent)) * 0.5f + maxAscent;

            for (TextSegment seg : segments) {
                paint.setTypeface(seg.typeface);
                paint.setColor(seg.color);
                paint.setTextSize(seg.sizeSp * scale * fitFactor);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    paint.setFontFeatureSettings(seg.tabularNums ? "tnum" : null);
                }
                canvas.drawText(seg.text, cursorX, baselineY, paint);
                cursorX += paint.measureText(seg.text);
            }
            return bmp;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static void bindTextBitmap(
            RemoteViews views,
            int imageViewId,
            int fallbackTextViewId,
            Bitmap bitmap,
            CharSequence fallbackText
    ) {
        if (bitmap != null) {
            views.setImageViewBitmap(imageViewId, bitmap);
            views.setViewVisibility(imageViewId, View.VISIBLE);
            views.setViewVisibility(fallbackTextViewId, View.GONE);
        } else {
            views.setViewVisibility(imageViewId, View.GONE);
            views.setViewVisibility(fallbackTextViewId, View.VISIBLE);
            views.setTextViewText(fallbackTextViewId, fallbackText);
        }
    }

    public static void savePayload(Context context, JSONObject payload) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        editor.putString(KEY_PAYLOAD_JSON, payload.toString());
        if (payload.has("privacyMasked")) {
            editor.putBoolean(KEY_PRIVACY_MASKED, payload.optBoolean("privacyMasked", false));
        }
        editor.apply();
    }

    public static JSONObject readPayload(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_PAYLOAD_JSON, "");
        if (raw == null || raw.isEmpty()) {
            return new JSONObject();
        }
        try {
            return new JSONObject(raw);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    public static boolean isPrivacyMasked(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_PRIVACY_MASKED, false);
    }

    public static boolean togglePrivacyMasked(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean next = !prefs.getBoolean(KEY_PRIVACY_MASKED, false);
        prefs.edit().putBoolean(KEY_PRIVACY_MASKED, next).apply();
        return next;
    }

    public static void setPrivacyMasked(Context context, boolean masked) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_PRIVACY_MASKED, masked).apply();
    }

    public static PendingIntent buildLaunchIntent(Context context, int requestCode, String action) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        intent.putExtra(EXTRA_WIDGET_ACTION, action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    public static PendingIntent buildTogglePrivacyIntent(Context context) {
        Intent intent = new Intent(context, TakeHomePayWidgetProvider.class);
        intent.setAction(ACTION_TOGGLE_PRIVACY);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, 4109, intent, flags);
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;

        int[] thpIds = manager.getAppWidgetIds(
                new ComponentName(context, TakeHomePayWidgetProvider.class)
        );
        for (int id : thpIds) {
            updateTakeHomePayWidget(context, manager, id);
        }

        int[] otIds = manager.getAppWidgetIds(
                new ComponentName(context, OvertimeCutoffWidgetProvider.class)
        );
        for (int id : otIds) {
            updateOvertimeCutoffWidget(context, manager, id);
        }

        int[] shiftIds = manager.getAppWidgetIds(
                new ComponentName(context, ShiftTodayWidgetProvider.class)
        );
        for (int id : shiftIds) {
            updateShiftTodayWidget(context, manager, id);
        }

        int[] barIds = manager.getAppWidgetIds(
                new ComponentName(context, PaydayShortcutsWidgetProvider.class)
        );
        for (int id : barIds) {
            updatePaydayShortcutsWidget(context, manager, id);
        }
    }

    public static void updateTakeHomePayWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        ensureFontsLoaded(context);
        JSONObject data = readPayload(context);
        boolean masked = isPrivacyMasked(context);

        String period = optString(data, "periodLabel", "Buka Aplikasi");
        String periodText = "Buka Aplikasi".equals(period) ? period : ("Periode " + period);
        String netto = masked ? "Rp ••••••••" : optString(data, "nettoText", "Rp 0");
        String bruto = masked ? "Rp •••••" : optString(data, "brutoText", "Rp 0");
        String ded = masked ? "Rp •••••" : optString(data, "deductionsText", "Rp 0");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_take_home_pay);

        // Exact SummaryStrip.tsx colors, sizes & Plus Jakarta Sans typography with true dp bitmap density
        Bitmap headerBmp = renderTextBitmap(
                context,
                new TextSegment[] {
                        new TextSegment("Kalkulator GajiKu", sFontSemiBold, Color.WHITE, 12.5f, false),
                        new TextSegment(" · ", sFontBold, Color.parseColor("#BF7DD3FC"), 12.5f, false),
                        new TextSegment(periodText, sFontRegular, Color.parseColor("#EBE0F2FE"), 12.0f, false),
                },
                268f,
                18f
        );
        bindTextBitmap(
                views,
                R.id.widget_thp_header_img,
                R.id.widget_thp_header,
                headerBmp,
                "Kalkulator GajiKu · " + periodText
        );

        Bitmap labelBmp = renderTextBitmap(
                context,
                new TextSegment[] {
                        new TextSegment("Pendapatan Bersih (Take-Home Pay)", sFontRegular, Color.parseColor("#E0E0F2FE"), 12.0f, false),
                },
                275f,
                17f
        );
        bindTextBitmap(
                views,
                R.id.widget_thp_label_img,
                R.id.widget_thp_label,
                labelBmp,
                "Pendapatan Bersih (Take-Home Pay)"
        );

        Bitmap amountBmp = renderTextBitmap(
                context,
                new TextSegment[] {
                        new TextSegment(netto, sFontBold, Color.WHITE, 30.0f, true),
                },
                292f,
                38f
        );
        bindTextBitmap(
                views,
                R.id.widget_thp_amount_img,
                R.id.widget_thp_amount,
                amountBmp,
                netto
        );

        Bitmap brutoBmp = renderTextBitmap(
                context,
                new TextSegment[] {
                        new TextSegment("Bruto: ", sFontRegular, Color.parseColor("#F5BAE6FD"), 12.0f, false),
                        new TextSegment(bruto, sFontBold, Color.WHITE, 12.0f, true),
                },
                202f,
                17f
        );
        bindTextBitmap(
                views,
                R.id.widget_thp_bruto_img,
                R.id.widget_thp_bruto,
                brutoBmp,
                "Bruto: " + bruto
        );

        Bitmap dedBmp = renderTextBitmap(
                context,
                new TextSegment[] {
                        new TextSegment("Potongan: ", sFontRegular, Color.parseColor("#F5BAE6FD"), 12.0f, false),
                        new TextSegment(ded, sFontBold, Color.parseColor("#FFE4E6"), 12.0f, true),
                },
                202f,
                17f
        );
        bindTextBitmap(
                views,
                R.id.widget_thp_deductions_img,
                R.id.widget_thp_deductions,
                dedBmp,
                "Potongan: " + ded
        );

        Bitmap slipBmp = renderTextBitmap(
                context,
                new TextSegment[] {
                        new TextSegment("Lihat Slip", sFontSemiBold, Color.parseColor("#0C4A6E"), 12.0f, false),
                },
                96f,
                17f
        );
        bindTextBitmap(
                views,
                R.id.widget_thp_slip_text_img,
                R.id.widget_thp_slip_text,
                slipBmp,
                "Lihat Slip"
        );

        views.setImageViewResource(
                R.id.widget_thp_privacy_btn,
                masked ? R.drawable.ic_widget_eye : R.drawable.ic_widget_eye_off
        );

        views.setOnClickPendingIntent(
                R.id.widget_thp_root,
                buildLaunchIntent(context, 4101, TARGET_SUMMARY)
        );
        views.setOnClickPendingIntent(
                R.id.widget_thp_slip_btn,
                buildLaunchIntent(context, 4102, TARGET_PAYSLIP)
        );
        views.setOnClickPendingIntent(
                R.id.widget_thp_privacy_btn,
                buildTogglePrivacyIntent(context)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    public static void updateOvertimeCutoffWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        JSONObject data = readPayload(context);
        boolean masked = isPrivacyMasked(context);

        String period = optString(data, "periodLabel", "Bulan Berjalan");
        String overtimePay = masked ? "Rp •••••" : optString(data, "overtimePayText", "Rp 0");
        String overtimeDetail = optString(data, "overtimeDetailText", "0 jam durasi · 0 jam konversi");
        String cutoffBadge = optString(data, "cutoffBadgeText", "Periode aktif");
        String cutoffRange = optString(data, "cutoffRangeText", "Ketuk untuk melihat detail");
        int progress = Math.max(0, Math.min(100, data.optInt("cutoffProgressPct", 0)));

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_overtime_cutoff);
        views.setTextViewText(R.id.widget_ot_period, period);
        views.setTextViewText(R.id.widget_ot_badge, cutoffBadge);
        views.setTextViewText(R.id.widget_ot_amount, overtimePay);
        views.setTextViewText(R.id.widget_ot_detail, overtimeDetail);
        views.setTextViewText(R.id.widget_ot_range, cutoffRange);
        views.setTextViewText(R.id.widget_ot_pct, progress + "%");
        views.setProgressBar(R.id.widget_ot_progress, 100, progress, false);

        views.setOnClickPendingIntent(
                R.id.widget_ot_root,
                buildLaunchIntent(context, 4201, TARGET_OVERTIME)
        );
        views.setOnClickPendingIntent(
                R.id.widget_ot_add_btn,
                buildLaunchIntent(context, 4202, TARGET_OVERTIME)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    public static void updateShiftTodayWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        JSONObject data = readPayload(context);

        String todayLabel = optString(data, "todayLabel", "Hari Ini");
        String shiftTitle = optString(data, "todayShiftTitle", "Buka Aplikasi");
        String shiftHours = optString(data, "todayShiftHours", "Cek jadwal shift");
        String tomorrow = optString(data, "tomorrowShiftText", "Besok: -");
        String holiday = optString(data, "nextHolidayText", "Belum ada libur terdekat");
        boolean hasHoliday = data.optBoolean("hasUpcomingHoliday", false);
        String tone = optString(data, "shiftBadgeTone", "sky");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_shift_today);
        views.setTextViewText(R.id.widget_shift_date, todayLabel);
        views.setTextViewText(R.id.widget_shift_title, shiftTitle);
        views.setTextViewText(R.id.widget_shift_hours, shiftHours);
        views.setTextViewText(R.id.widget_shift_tomorrow, tomorrow);
        views.setTextViewText(R.id.widget_shift_holiday, holiday);
        views.setViewVisibility(R.id.widget_shift_holiday_dot, hasHoliday ? View.VISIBLE : View.GONE);

        int badgeBg = R.drawable.widget_bg_shift_badge_sky;
        int titleColor = context.getResources().getColor(R.color.widget_shift_sky_text);
        if ("amber".equals(tone)) {
            badgeBg = R.drawable.widget_bg_shift_badge_amber;
            titleColor = context.getResources().getColor(R.color.widget_shift_amber_text);
        } else if ("emerald".equals(tone)) {
            badgeBg = R.drawable.widget_bg_shift_badge_emerald;
            titleColor = context.getResources().getColor(R.color.widget_shift_emerald_text);
        } else if ("rose".equals(tone)) {
            badgeBg = R.drawable.widget_bg_shift_badge_rose;
            titleColor = context.getResources().getColor(R.color.widget_shift_rose_text);
        } else if ("orange".equals(tone)) {
            badgeBg = R.drawable.widget_bg_shift_badge_orange;
            titleColor = context.getResources().getColor(R.color.widget_shift_orange_text);
        } else if ("purple".equals(tone)) {
            badgeBg = R.drawable.widget_bg_shift_badge_purple;
            titleColor = context.getResources().getColor(R.color.widget_shift_purple_text);
        }
        views.setInt(R.id.widget_shift_badge_box, "setBackgroundResource", badgeBg);
        views.setTextColor(R.id.widget_shift_title, titleColor);

        views.setOnClickPendingIntent(
                R.id.widget_shift_root,
                buildLaunchIntent(context, 4301, TARGET_CALENDAR)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    public static void updatePaydayShortcutsWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        JSONObject data = readPayload(context);

        String paydayTitle = optString(data, "paydayTitle", "Kalkulator GajiKu");
        String paydaySub = optString(data, "paydayCountdownText", "Ketuk untuk membuka");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_payday_shortcuts);
        views.setTextViewText(R.id.widget_bar_title, paydayTitle);
        views.setTextViewText(R.id.widget_bar_subtitle, paydaySub);

        views.setOnClickPendingIntent(
                R.id.widget_bar_info,
                buildLaunchIntent(context, 4401, TARGET_SUMMARY)
        );
        views.setOnClickPendingIntent(
                R.id.widget_bar_btn_overtime,
                buildLaunchIntent(context, 4402, TARGET_OVERTIME)
        );
        views.setOnClickPendingIntent(
                R.id.widget_bar_btn_slip,
                buildLaunchIntent(context, 4403, TARGET_PAYSLIP)
        );
        views.setOnClickPendingIntent(
                R.id.widget_bar_btn_calendar,
                buildLaunchIntent(context, 4404, TARGET_CALENDAR)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    private static String optString(JSONObject obj, String key, String fallback) {
        String val = obj.optString(key, "");
        return (val == null || val.trim().isEmpty()) ? fallback : val;
    }
}
`;

const homeWidgetPluginJava = `package ${appPackage};

import android.app.Activity;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "HomeWidgets")
public class HomeWidgetPlugin extends Plugin {
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null) return;
        String action = intent.getStringExtra(HomeWidgetHelper.EXTRA_WIDGET_ACTION);
        if (action != null && !action.isEmpty()) {
            intent.removeExtra(HomeWidgetHelper.EXTRA_WIDGET_ACTION);
            JSObject payload = new JSObject();
            payload.put("action", action);
            notifyListeners("widgetActionOpened", payload);
        }
    }

    @PluginMethod
    public void updateWidgetData(PluginCall call) {
        JSObject payload = call.getObject("payload", new JSObject());
        if (payload == null) {
            payload = new JSObject();
        }
        HomeWidgetHelper.savePayload(getContext(), payload);
        HomeWidgetHelper.updateAllWidgets(getContext());

        JSObject res = new JSObject();
        res.put("updated", true);
        call.resolve(res);
    }

    @PluginMethod
    public void setPrivacyMasked(PluginCall call) {
        boolean masked = Boolean.TRUE.equals(call.getBoolean("masked", false));
        HomeWidgetHelper.setPrivacyMasked(getContext(), masked);
        HomeWidgetHelper.updateAllWidgets(getContext());

        JSObject res = new JSObject();
        res.put("masked", masked);
        call.resolve(res);
    }

    @PluginMethod
    public void consumePendingWidgetAction(PluginCall call) {
        JSObject res = new JSObject();
        Activity activity = getActivity();
        if (activity != null && activity.getIntent() != null) {
            Intent intent = activity.getIntent();
            String action = intent.getStringExtra(HomeWidgetHelper.EXTRA_WIDGET_ACTION);
            if (action != null && !action.isEmpty()) {
                res.put("action", action);
                intent.removeExtra(HomeWidgetHelper.EXTRA_WIDGET_ACTION);
            }
        }
        call.resolve(res);
    }
}
`;

const takeHomePayProviderJava = `package ${appPackage};

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

public class TakeHomePayWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            HomeWidgetHelper.updateTakeHomePayWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && HomeWidgetHelper.ACTION_TOGGLE_PRIVACY.equals(intent.getAction())) {
            HomeWidgetHelper.togglePrivacyMasked(context);
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            if (manager != null) {
                int[] ids = manager.getAppWidgetIds(
                        new ComponentName(context, TakeHomePayWidgetProvider.class)
                );
                for (int id : ids) {
                    HomeWidgetHelper.updateTakeHomePayWidget(context, manager, id);
                }
                int[] otIds = manager.getAppWidgetIds(
                        new ComponentName(context, OvertimeCutoffWidgetProvider.class)
                );
                for (int id : otIds) {
                    HomeWidgetHelper.updateOvertimeCutoffWidget(context, manager, id);
                }
            }
        }
    }
}
`;

const overtimeProviderJava = `package ${appPackage};

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

public class OvertimeCutoffWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            HomeWidgetHelper.updateOvertimeCutoffWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
`;

const shiftProviderJava = `package ${appPackage};

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

public class ShiftTodayWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            HomeWidgetHelper.updateShiftTodayWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
`;

const paydayProviderJava = `package ${appPackage};

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

public class PaydayShortcutsWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            HomeWidgetHelper.updatePaydayShortcutsWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
`;

fs.writeFileSync(path.join(javaDir, 'HomeWidgetHelper.java'), homeWidgetHelperJava, 'utf8');
fs.writeFileSync(path.join(javaDir, 'HomeWidgetPlugin.java'), homeWidgetPluginJava, 'utf8');
fs.writeFileSync(path.join(javaDir, 'TakeHomePayWidgetProvider.java'), takeHomePayProviderJava, 'utf8');
fs.writeFileSync(path.join(javaDir, 'OvertimeCutoffWidgetProvider.java'), overtimeProviderJava, 'utf8');
fs.writeFileSync(path.join(javaDir, 'ShiftTodayWidgetProvider.java'), shiftProviderJava, 'utf8');
fs.writeFileSync(path.join(javaDir, 'PaydayShortcutsWidgetProvider.java'), paydayProviderJava, 'utf8');

// ---------------------------------------------------------------------------
// 2. Colors (Light & Night Mode) + Strings
// ---------------------------------------------------------------------------

const widgetColorsLightXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="widget_surface">#FFFFFF</color>
    <color name="widget_surface_soft">#F0F9FF</color>
    <color name="widget_surface_alt">#F1F5F9</color>
    <color name="widget_border">#E2E8F0</color>
    <color name="widget_text_primary">#0F172A</color>
    <color name="widget_text_secondary">#475569</color>
    <color name="widget_text_muted">#64748B</color>
    <color name="widget_accent">#0284C7</color>
    <color name="widget_accent_dark">#0369A1</color>
    <color name="widget_accent_soft_bg">#E0F2FE</color>
    <color name="widget_divider">#E2E8F0</color>
    <color name="widget_progress_track">#E0F2FE</color>
    <color name="widget_shift_sky_bg">#E0F2FE</color>
    <color name="widget_shift_sky_text">#0369A1</color>
    <color name="widget_shift_amber_bg">#FEF3C7</color>
    <color name="widget_shift_amber_text">#92400E</color>
    <color name="widget_shift_emerald_bg">#D1FAE5</color>
    <color name="widget_shift_emerald_text">#065F46</color>
    <color name="widget_shift_rose_bg">#FFE4E6</color>
    <color name="widget_shift_rose_text">#BE123C</color>
    <color name="widget_shift_orange_bg">#FFEDD5</color>
    <color name="widget_shift_orange_text">#9A3412</color>
    <color name="widget_shift_purple_bg">#F3E8FF</color>
    <color name="widget_shift_purple_text">#6B21A8</color>
</resources>
`;

const widgetColorsNightXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="widget_surface">#0F172A</color>
    <color name="widget_surface_soft">#1E293B</color>
    <color name="widget_surface_alt">#1E293B</color>
    <color name="widget_border">#334155</color>
    <color name="widget_text_primary">#F8FAFC</color>
    <color name="widget_text_secondary">#CBD5E1</color>
    <color name="widget_text_muted">#94A3B8</color>
    <color name="widget_accent">#38BDF8</color>
    <color name="widget_accent_dark">#7DD3FC</color>
    <color name="widget_accent_soft_bg">#0C4A6E</color>
    <color name="widget_divider">#334155</color>
    <color name="widget_progress_track">#1E293B</color>
    <color name="widget_shift_sky_bg">#0C4A6E</color>
    <color name="widget_shift_sky_text">#BAE6FD</color>
    <color name="widget_shift_amber_bg">#451A03</color>
    <color name="widget_shift_amber_text">#FDE68A</color>
    <color name="widget_shift_emerald_bg">#064E3B</color>
    <color name="widget_shift_emerald_text">#A7F3D0</color>
    <color name="widget_shift_rose_bg">#4C0519</color>
    <color name="widget_shift_rose_text">#FECDD3</color>
    <color name="widget_shift_orange_bg">#431407</color>
    <color name="widget_shift_orange_text">#FED7AA</color>
    <color name="widget_shift_purple_bg">#3B0764</color>
    <color name="widget_shift_purple_text">#E9D5FF</color>
</resources>
`;

const widgetStringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="widget_thp_desc">Tampilkan estimasi Take-Home Pay, Bruto, Potongan, dan tombol sensor privasi.</string>
    <string name="widget_ot_desc">Pantau akumulasi upah lembur, progress cut-off, dan pintasan catat lembur.</string>
    <string name="widget_shift_desc">Lihat jadwal shift hari ini, besok, dan libur nasional terdekat.</string>
    <string name="widget_bar_desc">Hitung mundur gajian dan pintasan cepat ke Lembur, Slip PDF, serta Kalender.</string>
</resources>
`;

fs.writeFileSync(path.join(valuesDir, 'widget_colors.xml'), widgetColorsLightXml, 'utf8');
fs.writeFileSync(path.join(valuesNightDir, 'widget_colors.xml'), widgetColorsNightXml, 'utf8');
fs.writeFileSync(path.join(valuesDir, 'widget_strings.xml'), widgetStringsXml, 'utf8');

// ---------------------------------------------------------------------------
// 3. Shape & Vector Drawables
// ---------------------------------------------------------------------------

const drawables = {
  'widget_bg_hero_blue.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="24dp" />
    <gradient
        android:angle="315"
        android:startColor="#0EA5E9"
        android:centerColor="#0284C7"
        android:endColor="#075985"
        android:type="linear" />
    <stroke android:width="1dp" android:color="#33FFFFFF" />
</shape>
`,
  'widget_bg_surface_card.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="24dp" />
    <solid android:color="@color/widget_surface" />
    <stroke android:width="1dp" android:color="@color/widget_border" />
</shape>
`,
  'widget_bg_shift_card.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="24dp" />
    <gradient
        android:angle="315"
        android:startColor="@color/widget_surface"
        android:endColor="@color/widget_surface_soft"
        android:type="linear" />
    <stroke android:width="1dp" android:color="@color/widget_border" />
</shape>
`,
  'widget_bg_white_btn.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="12dp" />
    <solid android:color="#F2FFFFFF" />
</shape>
`,
  'widget_bg_translucent_btn.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="12dp" />
    <solid android:color="#26FFFFFF" />
</shape>
`,
  'widget_bg_primary_btn.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="#0284C7" />
</shape>
`,
  'widget_bg_soft_badge.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="10dp" />
    <solid android:color="@color/widget_accent_soft_bg" />
</shape>
`,
  'widget_bg_shortcut_tile.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="12dp" />
    <solid android:color="@color/widget_surface_alt" />
</shape>
`,
  'widget_bg_dot_rose.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
    <solid android:color="#E11D48" />
    <size android:width="6dp" android:height="6dp" />
</shape>
`,
  'widget_bg_top_accent.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="2dp" />
    <solid android:color="#38BDF8" />
</shape>
`,
  'widget_progress_cutoff.xml': `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <corners android:radius="6dp" />
            <solid android:color="@color/widget_progress_track" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <clip>
            <shape android:shape="rectangle">
                <corners android:radius="6dp" />
                <solid android:color="#0284C7" />
            </shape>
        </clip>
    </item>
</layer-list>
`,
  'widget_bg_shift_badge_sky.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="@color/widget_shift_sky_bg" />
</shape>
`,
  'widget_bg_shift_badge_amber.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="@color/widget_shift_amber_bg" />
</shape>
`,
  'widget_bg_shift_badge_emerald.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="@color/widget_shift_emerald_bg" />
</shape>
`,
  'widget_bg_shift_badge_rose.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="@color/widget_shift_rose_bg" />
</shape>
`,
  'widget_bg_shift_badge_orange.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="@color/widget_shift_orange_bg" />
</shape>
`,
  'widget_bg_shift_badge_purple.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="14dp" />
    <solid android:color="@color/widget_shift_purple_bg" />
</shape>
`,
  // Vector icons
  'ic_widget_eye.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#F0F9FF"
        android:pathData="M12,4.5C7,4.5 2.73,7.61 1,12c1.73,4.39 6,7.5 11,7.5s9.27,-3.11 11,-7.5c-1.73,-4.39 -6,-7.5 -11,-7.5zM12,17c-2.76,0 -5,-2.24 -5,-5s2.24,-5 5,-5 5,2.24 5,5 -2.24,5 -5,5zM12,9c-1.66,0 -3,1.34 -3,3s1.34,3 3,3 3,-1.34 3,-3 -1.34,-3 -3,-3z" />
</vector>
`,
  'ic_widget_eye_off.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#F0F9FF"
        android:pathData="M12,7c2.76,0 5,2.24 5,5 0,0.65 -0.13,1.26 -0.36,1.83l2.92,2.92c1.51,-1.26 2.7,-2.89 3.43,-4.75 -1.73,-4.39 -6,-7.5 -11,-7.5 -1.4,0 -2.74,0.25 -3.98,0.7l2.16,2.16C10.74,7.13 11.35,7 12,7zM2,4.27l2.28,2.28 0.46,0.46C3.08,8.3 1.78,10.02 1,12c1.73,4.39 6,7.5 11,7.5 1.55,0 3.03,-0.3 4.38,-0.84l0.42,0.42L19.73,22 21,20.73 3.27,3 2,4.27zM7.53,9.8l1.55,1.55c-0.05,0.21 -0.08,0.43 -0.08,0.65 0,1.66 1.34,3 3,3 0.22,0 0.44,-0.03 0.65,-0.08l1.55,1.55c-0.67,0.33 -1.41,0.53 -2.2,0.53 -2.76,0 -5,-2.24 -5,-5 0,-0.79 0.2,-1.53 0.53,-2.2z" />
</vector>
`,
  'ic_widget_slip_doc.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="15dp"
    android:height="15dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#00000000"
        android:strokeColor="#0369A1"
        android:strokeLineCap="round"
        android:strokeLineJoin="round"
        android:strokeWidth="2"
        android:pathData="M14,2H6a2,2 0 0,0 -2,2v16a2,2 0 0,0 2,2h12a2,2 0 0,0 2,-2V8zM14,2v6h6M8,13h8M8,17h6" />
</vector>
`,
  'ic_widget_clock.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="20dp"
    android:height="20dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#0284C7"
        android:pathData="M11.99,2C6.47,2 2,6.48 2,12s4.47,10 9.99,10C17.52,22 22,17.52 22,12S17.52,2 11.99,2zM12,20c-4.42,0 -8,-3.58 -8,-8s3.58,-8 8,-8 8,3.58 8,8 -3.58,8 -8,8zM12.5,7H11v6l5.25,3.15 0.75,-1.23 -4.5,-2.67z" />
</vector>
`,
  'ic_widget_calendar.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#0284C7"
        android:pathData="M19,4h-1V2h-2v2H8V2H6v2H5c-1.11,0 -1.99,0.9 -1.99,2L3,20c0,1.1 0.89,2 2,2h14c1.1,0 2,-0.9 2,-2V6c0,-1.1 -0.9,-2 -2,-2zM19,20H5V10h14v10zM19,8H5V6h14v2z" />
</vector>
`,
  'ic_widget_wallet.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="22dp"
    android:height="22dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#0369A1"
        android:pathData="M21,18v1c0,1.1 -0.9,2 -2,2H5c-1.11,0 -2,-0.9 -2,-2V5c0,-1.1 0.89,-2 2,-2h14c1.1,0 2,0.9 2,2v1h-9c-1.11,0 -2,0.9 -2,2v8c0,1.1 0.89,2 2,2h9zM12,16h10V8H12v8zM16,13.5c-0.83,0 -1.5,-0.67 -1.5,-1.5s0.67,-1.5 1.5,-1.5 1.5,0.67 1.5,1.5 -0.67,1.5 -1.5,1.5z" />
</vector>
`,
  'ic_widget_plus.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="@color/widget_text_primary"
        android:pathData="M19,13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
</vector>
`,
  'ic_widget_pdf.xml': `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="18dp"
    android:height="18dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="@color/widget_accent"
        android:pathData="M14,2H6c-1.1,0 -2,0.9 -2,2v16c0,1.1 0.89,2 1.99,2H18c1.1,0 2,-0.9 2,-2V8l-6,-6zM16,18H8v-2h8v2zM16,14H8v-2h8v2zM13,9V3.5L18.5,9H13z" />
</vector>
`,
};

for (const [name, content] of Object.entries(drawables)) {
  fs.writeFileSync(path.join(drawableDir, name), content, 'utf8');
}

// ---------------------------------------------------------------------------
// 4. Widget Layouts (RemoteViews-safe XML)
// ---------------------------------------------------------------------------

const buildTakeHomePayLayout = (isApi31) => `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_thp_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"${
      isApi31
        ? `
    android:background="@drawable/widget_bg_hero_blue"
    android:clipToOutline="true"`
        : ''
    }>

    <ImageView
        android:id="@+id/widget_thp_hero_bg"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:contentDescription="@null"
        android:importantForAccessibility="no"
        android:scaleType="${isApi31 ? 'centerCrop' : 'fitXY'}"
        android:src="${isApi31 ? '@drawable/widget_thp_hero_bg' : '@drawable/widget_thp_hero_bg_rounded'}" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:gravity="center_vertical"
        android:orientation="vertical"
        android:paddingStart="18dp"
        android:paddingTop="12dp"
        android:paddingEnd="18dp"
        android:paddingBottom="12dp">

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:gravity="top"
            android:orientation="horizontal">

            <LinearLayout
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginEnd="8dp"
                android:layout_weight="1"
                android:orientation="vertical">

                <FrameLayout
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content">

                    <ImageView
                        android:id="@+id/widget_thp_header_img"
                        android:layout_width="wrap_content"
                        android:layout_height="18dp"
                        android:layout_gravity="start|center_vertical"
                        android:adjustViewBounds="true"
                        android:contentDescription="Kalkulator GajiKu"
                        android:scaleType="fitStart"
                        android:visibility="gone" />

                    <TextView
                        android:id="@+id/widget_thp_header"
                        android:layout_width="wrap_content"
                        android:layout_height="wrap_content"
                        android:ellipsize="end"
                        android:fontFamily="@font/plus_jakarta_sans_semibold"
                        android:maxLines="1"
                        android:text="Kalkulator GajiKu · Periode Des 2026"
                        android:textColor="#EBE0F2FE"
                        android:textSize="12.5sp" />
                </FrameLayout>

                <FrameLayout
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:layout_marginTop="4dp">

                    <ImageView
                        android:id="@+id/widget_thp_label_img"
                        android:layout_width="wrap_content"
                        android:layout_height="17dp"
                        android:layout_gravity="start|center_vertical"
                        android:adjustViewBounds="true"
                        android:contentDescription="Pendapatan Bersih"
                        android:scaleType="fitStart"
                        android:visibility="gone" />

                    <TextView
                        android:id="@+id/widget_thp_label"
                        android:layout_width="wrap_content"
                        android:layout_height="wrap_content"
                        android:ellipsize="end"
                        android:fontFamily="@font/plus_jakarta_sans_regular"
                        android:maxLines="1"
                        android:text="Pendapatan Bersih (Take-Home Pay)"
                        android:textColor="#D9E0F2FE"
                        android:textSize="12sp" />
                </FrameLayout>
            </LinearLayout>

            <ImageButton
                android:id="@+id/widget_thp_privacy_btn"
                android:layout_width="34dp"
                android:layout_height="34dp"
                android:background="@drawable/widget_bg_translucent_btn"
                android:contentDescription="Sensor atau tampilkan nominal"
                android:padding="7dp"
                android:scaleType="fitCenter"
                android:src="@drawable/ic_widget_eye_off" />
        </LinearLayout>

        <FrameLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="2dp">

            <ImageView
                android:id="@+id/widget_thp_amount_img"
                android:layout_width="wrap_content"
                android:layout_height="38dp"
                android:layout_gravity="start|center_vertical"
                android:adjustViewBounds="true"
                android:contentDescription="Nominal Take-Home Pay"
                android:scaleType="fitStart"
                android:visibility="gone" />

            <TextView
                android:id="@+id/widget_thp_amount"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:fontFamily="@font/plus_jakarta_sans_bold"
                android:maxLines="1"
                android:text="Rp 8.450.000"
                android:textColor="#FFFFFF"
                android:textSize="30sp"
                android:textStyle="bold" />
        </FrameLayout>

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="1dp"
            android:layout_marginTop="7dp"
            android:layout_marginBottom="7dp"
            android:background="#26FFFFFF" />

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:gravity="center_vertical"
            android:orientation="horizontal">

            <LinearLayout
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginEnd="10dp"
                android:layout_weight="1"
                android:orientation="vertical">

                <FrameLayout
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content">

                    <ImageView
                        android:id="@+id/widget_thp_bruto_img"
                        android:layout_width="wrap_content"
                        android:layout_height="17dp"
                        android:layout_gravity="start|center_vertical"
                        android:adjustViewBounds="true"
                        android:contentDescription="Bruto"
                        android:scaleType="fitStart"
                        android:visibility="gone" />

                    <TextView
                        android:id="@+id/widget_thp_bruto"
                        android:layout_width="match_parent"
                        android:layout_height="wrap_content"
                        android:ellipsize="end"
                        android:fontFamily="@font/plus_jakarta_sans_bold"
                        android:maxLines="1"
                        android:text="Bruto: Rp 9.150.000"
                        android:textColor="#FFFFFF"
                        android:textSize="12sp" />
                </FrameLayout>

                <FrameLayout
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:layout_marginTop="2dp">

                    <ImageView
                        android:id="@+id/widget_thp_deductions_img"
                        android:layout_width="wrap_content"
                        android:layout_height="17dp"
                        android:layout_gravity="start|center_vertical"
                        android:adjustViewBounds="true"
                        android:contentDescription="Potongan"
                        android:scaleType="fitStart"
                        android:visibility="gone" />

                    <TextView
                        android:id="@+id/widget_thp_deductions"
                        android:layout_width="match_parent"
                        android:layout_height="wrap_content"
                        android:ellipsize="end"
                        android:fontFamily="@font/plus_jakarta_sans_bold"
                        android:maxLines="1"
                        android:text="Potongan: -Rp 700.000"
                        android:textColor="#FFE4E6"
                        android:textSize="12sp" />
                </FrameLayout>
            </LinearLayout>

            <LinearLayout
                android:id="@+id/widget_thp_slip_btn"
                android:layout_width="wrap_content"
                android:layout_height="35dp"
                android:background="@drawable/widget_bg_white_btn"
                android:gravity="center"
                android:orientation="horizontal"
                android:paddingStart="12dp"
                android:paddingEnd="14dp">

                <ImageView
                    android:layout_width="15dp"
                    android:layout_height="15dp"
                    android:layout_marginEnd="6dp"
                    android:contentDescription="@null"
                    android:src="@drawable/ic_widget_slip_doc" />

                <ImageView
                    android:id="@+id/widget_thp_slip_text_img"
                    android:layout_width="wrap_content"
                    android:layout_height="17dp"
                    android:adjustViewBounds="true"
                    android:contentDescription="Lihat Slip"
                    android:scaleType="fitCenter"
                    android:visibility="gone" />

                <TextView
                    android:id="@+id/widget_thp_slip_text"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:fontFamily="@font/plus_jakarta_sans_semibold"
                    android:text="Lihat Slip"
                    android:textColor="#0C4A6E"
                    android:textSize="12sp"
                    android:textStyle="bold" />
            </LinearLayout>
        </LinearLayout>
    </LinearLayout>
</FrameLayout>
`;

const layoutTakeHomePay = buildTakeHomePayLayout(false);
const layoutTakeHomePayV31 = buildTakeHomePayLayout(true);

const layoutOvertimeCutoff = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_ot_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg_surface_card"
    android:orientation="vertical"
    android:paddingStart="16dp"
    android:paddingTop="12dp"
    android:paddingEnd="16dp"
    android:paddingBottom="12dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="3dp"
        android:layout_marginBottom="10dp"
        android:background="@drawable/widget_bg_top_accent" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <ImageView
            android:layout_width="24dp"
            android:layout_height="24dp"
            android:contentDescription="Rekap lembur"
            android:src="@drawable/ic_widget_clock" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="8dp"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Rekap Lembur"
                android:textColor="@color/widget_text_primary"
                android:textSize="14sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_ot_period"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Bulan Berjalan"
                android:textColor="@color/widget_text_muted"
                android:textSize="11sp" />
        </LinearLayout>

        <TextView
            android:id="@+id/widget_ot_badge"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/widget_bg_soft_badge"
            android:paddingStart="10dp"
            android:paddingTop="4dp"
            android:paddingEnd="10dp"
            android:paddingBottom="4dp"
            android:text="Periode aktif"
            android:textColor="@color/widget_accent_dark"
            android:textSize="11sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="10dp"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1.15"
            android:orientation="vertical">

            <TextView
                android:id="@+id/widget_ot_amount"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Rp 0"
                android:textColor="@color/widget_accent"
                android:textSize="22sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_ot_detail"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="0 jam durasi · 0 jam konversi"
                android:textColor="@color/widget_text_secondary"
                android:textSize="11sp" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="12dp"
            android:layout_weight="1"
            android:orientation="vertical">

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal">

                <TextView
                    android:id="@+id/widget_ot_pct"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:text="0%"
                    android:textColor="@color/widget_accent"
                    android:textSize="11sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/widget_ot_range"
                    android:layout_width="0dp"
                    android:layout_height="wrap_content"
                    android:layout_marginStart="6dp"
                    android:layout_weight="1"
                    android:ellipsize="end"
                    android:gravity="end"
                    android:maxLines="1"
                    android:text="Periode berjalan"
                    android:textColor="@color/widget_text_muted"
                    android:textSize="10sp" />
            </LinearLayout>

            <ProgressBar
                android:id="@+id/widget_ot_progress"
                style="?android:attr/progressBarStyleHorizontal"
                android:layout_width="match_parent"
                android:layout_height="8dp"
                android:layout_marginTop="4dp"
                android:max="100"
                android:progress="0"
                android:progressDrawable="@drawable/widget_progress_cutoff" />
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="10dp"
        android:gravity="end"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/widget_ot_add_btn"
            android:layout_width="wrap_content"
            android:layout_height="32dp"
            android:background="@drawable/widget_bg_primary_btn"
            android:gravity="center"
            android:paddingStart="14dp"
            android:paddingEnd="14dp"
            android:text="+ Catat Lembur"
            android:textColor="#FFFFFF"
            android:textSize="11.5sp"
            android:textStyle="bold" />
    </LinearLayout>
</LinearLayout>
`;

const layoutShiftToday = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_shift_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg_shift_card"
    android:gravity="center_horizontal"
    android:orientation="vertical"
    android:padding="14dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <TextView
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="Shift Hari Ini"
            android:textColor="@color/widget_text_secondary"
            android:textSize="11.5sp"
            android:textStyle="bold" />

        <ImageView
            android:layout_width="16dp"
            android:layout_height="16dp"
            android:contentDescription="Kalender Shift"
            android:src="@drawable/ic_widget_calendar" />
    </LinearLayout>

    <TextView
        android:id="@+id/widget_shift_date"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:text="Hari Ini"
        android:textColor="@color/widget_text_primary"
        android:textSize="26sp"
        android:textStyle="bold" />

    <LinearLayout
        android:id="@+id/widget_shift_badge_box"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="6dp"
        android:background="@drawable/widget_bg_shift_badge_sky"
        android:gravity="center"
        android:orientation="vertical"
        android:paddingStart="10dp"
        android:paddingTop="7dp"
        android:paddingEnd="10dp"
        android:paddingBottom="7dp">

        <TextView
            android:id="@+id/widget_shift_title"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="Shift 1 · Pagi"
            android:textColor="@color/widget_shift_sky_text"
            android:textSize="13sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/widget_shift_hours"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="1dp"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="06.00 – 14.00"
            android:textColor="@color/widget_text_primary"
            android:textSize="11sp" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="1dp"
        android:layout_marginTop="10dp"
        android:layout_marginBottom="7dp"
        android:background="@color/widget_divider" />

    <TextView
        android:id="@+id/widget_shift_tomorrow"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:ellipsize="end"
        android:gravity="center"
        android:maxLines="1"
        android:text="Besok: -"
        android:textColor="@color/widget_text_secondary"
        android:textSize="10.5sp" />

    <LinearLayout
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="2dp"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <ImageView
            android:id="@+id/widget_shift_holiday_dot"
            android:layout_width="6dp"
            android:layout_height="6dp"
            android:layout_marginEnd="5dp"
            android:contentDescription="Penanda libur"
            android:src="@drawable/widget_bg_dot_rose" />

        <TextView
            android:id="@+id/widget_shift_holiday"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="Tidak ada libur terdekat"
            android:textColor="@color/widget_text_muted"
            android:textSize="10sp" />
    </LinearLayout>
</LinearLayout>
`;

const layoutPaydayShortcuts = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg_surface_card"
    android:gravity="center_vertical"
    android:orientation="horizontal"
    android:paddingStart="12dp"
    android:paddingTop="8dp"
    android:paddingEnd="12dp"
    android:paddingBottom="8dp">

    <LinearLayout
        android:id="@+id/widget_bar_info"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <LinearLayout
            android:layout_width="38dp"
            android:layout_height="38dp"
            android:background="@drawable/widget_bg_soft_badge"
            android:gravity="center">

            <ImageView
                android:layout_width="20dp"
                android:layout_height="20dp"
                android:contentDescription="Dompet gajian"
                android:src="@drawable/ic_widget_wallet" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="10dp"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/widget_bar_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Kalkulator GajiKu"
                android:textColor="@color/widget_text_primary"
                android:textSize="13.5sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_bar_subtitle"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Ketuk untuk membuka"
                android:textColor="@color/widget_text_muted"
                android:textSize="10.5sp" />
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_bar_btn_overtime"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginStart="6dp"
        android:gravity="center"
        android:orientation="vertical">

        <LinearLayout
            android:layout_width="34dp"
            android:layout_height="34dp"
            android:background="@drawable/widget_bg_shortcut_tile"
            android:gravity="center">

            <ImageView
                android:layout_width="17dp"
                android:layout_height="17dp"
                android:contentDescription="Tambah lembur"
                android:src="@drawable/ic_widget_plus" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="2dp"
            android:text="Lembur"
            android:textColor="@color/widget_text_secondary"
            android:textSize="9.5sp" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_bar_btn_slip"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginStart="8dp"
        android:gravity="center"
        android:orientation="vertical">

        <LinearLayout
            android:layout_width="34dp"
            android:layout_height="34dp"
            android:background="@drawable/widget_bg_shortcut_tile"
            android:gravity="center">

            <ImageView
                android:layout_width="17dp"
                android:layout_height="17dp"
                android:contentDescription="Buka slip PDF"
                android:src="@drawable/ic_widget_pdf" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="2dp"
            android:text="Slip PDF"
            android:textColor="@color/widget_text_secondary"
            android:textSize="9.5sp" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_bar_btn_calendar"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginStart="8dp"
        android:gravity="center"
        android:orientation="vertical">

        <LinearLayout
            android:layout_width="34dp"
            android:layout_height="34dp"
            android:background="@drawable/widget_bg_shortcut_tile"
            android:gravity="center">

            <ImageView
                android:layout_width="17dp"
                android:layout_height="17dp"
                android:contentDescription="Buka kalender shift"
                android:src="@drawable/ic_widget_calendar" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="2dp"
            android:text="Kalender"
            android:textColor="@color/widget_text_secondary"
            android:textSize="9.5sp" />
    </LinearLayout>
</LinearLayout>
`;

fs.writeFileSync(path.join(layoutDir, 'widget_take_home_pay.xml'), layoutTakeHomePay, 'utf8');
fs.writeFileSync(path.join(layoutV31Dir, 'widget_take_home_pay.xml'), layoutTakeHomePayV31, 'utf8');
fs.writeFileSync(path.join(layoutDir, 'widget_overtime_cutoff.xml'), layoutOvertimeCutoff, 'utf8');
fs.writeFileSync(path.join(layoutDir, 'widget_shift_today.xml'), layoutShiftToday, 'utf8');
fs.writeFileSync(path.join(layoutDir, 'widget_payday_shortcuts.xml'), layoutPaydayShortcuts, 'utf8');

// ---------------------------------------------------------------------------
// 5. AppWidgetProviderInfo XML Metadata
// ---------------------------------------------------------------------------

const widgetInfos = {
  'widget_take_home_pay_info.xml': `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_thp_desc"
    android:initialLayout="@layout/widget_take_home_pay"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:minResizeWidth="180dp"
    android:minResizeHeight="110dp"
    android:previewImage="@drawable/widget_preview_take_home_pay"
    android:previewLayout="@layout/widget_take_home_pay"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`,
  'widget_overtime_cutoff_info.xml': `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_ot_desc"
    android:initialLayout="@layout/widget_overtime_cutoff"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:minResizeWidth="200dp"
    android:minResizeHeight="110dp"
    android:previewImage="@drawable/widget_preview_overtime_cutoff"
    android:previewLayout="@layout/widget_overtime_cutoff"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`,
  'widget_shift_today_info.xml': `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_shift_desc"
    android:initialLayout="@layout/widget_shift_today"
    android:minWidth="110dp"
    android:minHeight="110dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="110dp"
    android:previewImage="@drawable/widget_preview_shift_today"
    android:previewLayout="@layout/widget_shift_today"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="2"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`,
  'widget_payday_shortcuts_info.xml': `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_bar_desc"
    android:initialLayout="@layout/widget_payday_shortcuts"
    android:minWidth="250dp"
    android:minHeight="56dp"
    android:minResizeWidth="220dp"
    android:minResizeHeight="56dp"
    android:previewImage="@drawable/widget_preview_payday_shortcuts"
    android:previewLayout="@layout/widget_payday_shortcuts"
    android:resizeMode="horizontal"
    android:targetCellWidth="4"
    android:targetCellHeight="1"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`,
};

for (const [name, content] of Object.entries(widgetInfos)) {
  fs.writeFileSync(path.join(xmlDir, name), content, 'utf8');
}

// ---------------------------------------------------------------------------
// 6. Register 4 Widget Receivers in AndroidManifest.xml
// ---------------------------------------------------------------------------

const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const receiverBlocks = [];

  if (!manifest.includes('TakeHomePayWidgetProvider')) {
    receiverBlocks.push(`        <receiver
            android:name=".TakeHomePayWidgetProvider"
            android:exported="true"
            android:label="Take-Home Pay">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_take_home_pay_info" />
        </receiver>`);
  }
  if (!manifest.includes('OvertimeCutoffWidgetProvider')) {
    receiverBlocks.push(`        <receiver
            android:name=".OvertimeCutoffWidgetProvider"
            android:exported="true"
            android:label="Rekap Lembur &amp; Cut-off">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_overtime_cutoff_info" />
        </receiver>`);
  }
  if (!manifest.includes('ShiftTodayWidgetProvider')) {
    receiverBlocks.push(`        <receiver
            android:name=".ShiftTodayWidgetProvider"
            android:exported="true"
            android:label="Shift Hari Ini">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_shift_today_info" />
        </receiver>`);
  }
  if (!manifest.includes('PaydayShortcutsWidgetProvider')) {
    receiverBlocks.push(`        <receiver
            android:name=".PaydayShortcutsWidgetProvider"
            android:exported="true"
            android:label="Gajian &amp; Pintasan Cepat">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_payday_shortcuts_info" />
        </receiver>`);
  }

  if (receiverBlocks.length > 0) {
    manifest = manifest.replace(
      '</application>',
      `${receiverBlocks.join('\n')}\n    </application>`
    );
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Registered 4 Home Screen Widget receivers in AndroidManifest.xml');
  }
}

console.log('Wrote HomeWidgetPlugin, HomeWidgetHelper, 4 AppWidgetProviders, layouts, drawables & colors');
