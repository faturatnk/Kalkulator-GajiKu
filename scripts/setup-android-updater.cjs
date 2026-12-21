const fs = require('fs');
const path = require('path');

const appPackage = 'id.kalkulatorgajiku.app';
const packagePath = appPackage.replace(/\./g, '/');
const javaDir = path.join('android', 'app', 'src', 'main', 'java', packagePath);

if (!fs.existsSync(javaDir)) {
  console.error('Android java directory not found:', javaDir);
  process.exit(1);
}

const pluginJava = `package ${appPackage};

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "InAppUpdater")
public class InAppUpdaterPlugin extends Plugin {
    private static final String ACTION_INSTALL_RESULT = "${appPackage}.ACTION_INSTALL_RESULT";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);
    private BroadcastReceiver installReceiver = null;

    @Override
    protected void handleOnDestroy() {
        unregisterInstallReceiver();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String rawUrl = call.getString("url", "");
        String rawFileName = call.getString("fileName", "Kalkulator-GajiKu-update.apk");

        if (rawUrl == null || !rawUrl.startsWith("https://")) {
            call.reject("URL pembaruan tidak valid.");
            return;
        }

        final String safeFileName = (rawFileName == null ? "Kalkulator-GajiKu-update.apk" : rawFileName)
                .replaceAll("[^a-zA-Z0-9._-]", "-");
        cancelRequested.set(false);

        executor.execute(() -> {
            HttpURLConnection conn = null;
            InputStream input = null;
            FileOutputStream output = null;
            File partFile = null;

            try {
                Context context = getContext();
                File baseCache = context.getExternalCacheDir();
                if (baseCache == null) {
                    baseCache = context.getCacheDir();
                }
                File updatesDir = new File(baseCache, "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }

                File[] existing = updatesDir.listFiles();
                if (existing != null) {
                    for (File old : existing) {
                        old.delete();
                    }
                }

                File targetFile = new File(updatesDir, safeFileName);
                partFile = new File(updatesDir, safeFileName + ".part");

                URL currentUrl = new URL(rawUrl);
                for (int hops = 0; hops < 8; hops++) {
                    if (cancelRequested.get()) {
                        JSObject cancelled = new JSObject();
                        cancelled.put("status", "cancelled");
                        call.resolve(cancelled);
                        return;
                    }

                    conn = (HttpURLConnection) currentUrl.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "KalkulatorGajiKu-Android-Updater");
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream, */*");

                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_PERM
                            || code == HttpURLConnection.HTTP_MOVED_TEMP
                            || code == HttpURLConnection.HTTP_SEE_OTHER
                            || code == 307
                            || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (location == null || location.isEmpty()) {
                            throw new IllegalStateException("Redirect URL kosong saat mengunduh pembaruan.");
                        }
                        currentUrl = new URL(currentUrl, location);
                        continue;
                    }
                    break;
                }

                if (conn == null) {
                    throw new IllegalStateException("Terlalu banyak pengalihan saat mengunduh APK.");
                }

                int responseCode = conn.getResponseCode();
                if (responseCode < 200 || responseCode >= 300) {
                    throw new IllegalStateException("Server mengembalikan kode " + responseCode);
                }

                long totalBytes = conn.getContentLengthLong();
                input = conn.getInputStream();
                output = new FileOutputStream(partFile);

                byte[] buffer = new byte[16384];
                long downloaded = 0;
                long lastEmitMs = 0;
                int bytesRead;

                while ((bytesRead = input.read(buffer)) != -1) {
                    if (cancelRequested.get()) {
                        output.close();
                        output = null;
                        input.close();
                        input = null;
                        partFile.delete();
                        JSObject cancelled = new JSObject();
                        cancelled.put("status", "cancelled");
                        call.resolve(cancelled);
                        return;
                    }

                    output.write(buffer, 0, bytesRead);
                    downloaded += bytesRead;

                    long now = System.currentTimeMillis();
                    if (now - lastEmitMs >= 90) {
                        lastEmitMs = now;
                        emitProgress("downloadProgress", downloaded, totalBytes);
                    }
                }

                output.flush();
                output.close();
                output = null;
                input.close();
                input = null;

                if (targetFile.exists()) {
                    targetFile.delete();
                }
                if (!partFile.renameTo(targetFile)) {
                    throw new IllegalStateException("Gagal menyimpan file APK hasil unduhan.");
                }

                emitProgress("downloadProgress", downloaded, totalBytes > 0 ? totalBytes : downloaded);

                if (!canInstallPackages(context)) {
                    openPermissionSettings(context);
                    JSObject res = new JSObject();
                    res.put("status", "needs_permission");
                    res.put("filePath", targetFile.getAbsolutePath());
                    call.resolve(res);
                    return;
                }

                JSObject res = new JSObject();
                res.put("status", "installing");
                res.put("filePath", targetFile.getAbsolutePath());
                call.resolve(res);

                installApkInApp(context, targetFile);
            } catch (Exception ex) {
                if (partFile != null && partFile.exists()) {
                    partFile.delete();
                }
                call.reject("Gagal mengunduh pembaruan: " + ex.getMessage(), ex);
            } finally {
                try {
                    if (output != null) output.close();
                } catch (Exception ignored) {}
                try {
                    if (input != null) input.close();
                } catch (Exception ignored) {}
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @PluginMethod
    public void installSavedApk(PluginCall call) {
        String filePath = call.getString("filePath", "");
        if (filePath == null || filePath.isEmpty()) {
            call.reject("File APK belum tersedia.");
            return;
        }
        File apkFile = new File(filePath);
        if (!apkFile.exists()) {
            call.reject("File APK tidak ditemukan. Silakan unduh ulang.");
            return;
        }

        Context context = getContext();
        if (!canInstallPackages(context)) {
            openPermissionSettings(context);
            JSObject res = new JSObject();
            res.put("status", "needs_permission");
            call.resolve(res);
            return;
        }

        JSObject res = new JSObject();
        res.put("status", "installing");
        call.resolve(res);

        executor.execute(() -> installApkInApp(context, apkFile));
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        openPermissionSettings(getContext());
        call.resolve();
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelRequested.set(true);
        call.resolve();
    }

    private void emitProgress(String eventName, long processed, long totalBytes) {
        int percent = totalBytes > 0
                ? (int) Math.min(100, Math.round((processed * 100.0) / totalBytes))
                : 0;
        JSObject payload = new JSObject();
        payload.put("percent", percent);
        payload.put("bytesDownloaded", processed);
        payload.put("totalBytes", Math.max(0, totalBytes));
        notifyListeners(eventName, payload);
    }

    private void emitInstallStatus(String status, String message) {
        JSObject payload = new JSObject();
        payload.put("status", status);
        if (message != null) {
            payload.put("message", message);
        }
        notifyListeners("installStatus", payload);
    }

    private boolean canInstallPackages(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return context.getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private void openPermissionSettings(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
            Activity activity = getActivity();
            if (activity != null) {
                activity.startActivity(intent);
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            }
        }
    }

    private synchronized void registerInstallReceiver(Context context) {
        if (installReceiver != null) {
            return;
        }
        Context appContext = context.getApplicationContext();
        installReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                int status = intent.getIntExtra(
                        PackageInstaller.EXTRA_STATUS,
                        PackageInstaller.STATUS_FAILURE
                );
                String statusMsg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);

                if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    Intent confirmIntent;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        confirmIntent = intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
                    } else {
                        confirmIntent = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                    }
                    emitInstallStatus("pending_user_action", "Menunggu konfirmasi pemasangan");
                    if (confirmIntent != null) {
                        Activity activity = getActivity();
                        if (activity != null) {
                            activity.runOnUiThread(() -> {
                                try {
                                    activity.startActivity(confirmIntent);
                                } catch (Exception ex) {
                                    confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                    appContext.startActivity(confirmIntent);
                                }
                            });
                        } else {
                            confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            appContext.startActivity(confirmIntent);
                        }
                    }
                } else if (status == PackageInstaller.STATUS_SUCCESS) {
                    emitProgress("installProgress", 100, 100);
                    emitInstallStatus("succeeded", "Pembaruan berhasil dipasang");
                } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
                    emitInstallStatus("aborted", "Pemasangan dibatalkan");
                } else {
                    emitInstallStatus(
                            "failed",
                            statusMsg != null && !statusMsg.isEmpty()
                                    ? statusMsg
                                    : "Gagal memasang pembaruan"
                    );
                }
            }
        };

        IntentFilter filter = new IntentFilter(ACTION_INSTALL_RESULT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            appContext.registerReceiver(installReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            appContext.registerReceiver(installReceiver, filter);
        }
    }

    private synchronized void unregisterInstallReceiver() {
        if (installReceiver != null) {
            try {
                getContext().getApplicationContext().unregisterReceiver(installReceiver);
            } catch (Exception ignored) {}
            installReceiver = null;
        }
    }

    private void installApkInApp(Context context, File apkFile) {
        PackageInstaller.Session session = null;
        try {
            registerInstallReceiver(context);
            long totalSize = apkFile.length();
            emitProgress("installProgress", 0, totalSize);

            PackageInstaller packageInstaller = context.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
                    PackageInstaller.SessionParams.MODE_FULL_INSTALL
            );
            params.setAppPackageName(context.getPackageName());

            int sessionId = packageInstaller.createSession(params);
            session = packageInstaller.openSession(sessionId);

            try (InputStream in = new FileInputStream(apkFile);
                 OutputStream out = session.openWrite("base.apk", 0, totalSize)) {
                byte[] buffer = new byte[32768];
                long written = 0;
                long lastEmit = 0;
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    written += read;
                    if (totalSize > 0) {
                        session.setStagingProgress(Math.min(1f, (float) written / (float) totalSize));
                    }
                    long now = System.currentTimeMillis();
                    if (now - lastEmit >= 70) {
                        lastEmit = now;
                        emitProgress("installProgress", written, totalSize);
                    }
                }
                session.fsync(out);
            }

            emitProgress("installProgress", totalSize, totalSize);

            Intent callbackIntent = new Intent(ACTION_INSTALL_RESULT);
            callbackIntent.setPackage(context.getPackageName());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                flags |= PendingIntent.FLAG_MUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getBroadcast(
                    context.getApplicationContext(),
                    sessionId,
                    callbackIntent,
                    flags
            );
            session.commit(pendingIntent.getIntentSender());
            session.close();
            session = null;
        } catch (Exception ex) {
            if (session != null) {
                try {
                    session.abandon();
                } catch (Exception ignored) {}
            }
            launchFallbackInstallerIntent(context, apkFile);
        }
    }

    private void launchFallbackInstallerIntent(Context context, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        emitInstallStatus("pending_user_action", "Membuka konfirmasi pemasangan");
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                try {
                    activity.startActivity(intent);
                } catch (Exception ex) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(intent);
                }
            });
        } else {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        }
    }
}
`;

const deviceStorageJava = `package ${appPackage};

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "DeviceStorage")
public class DeviceStoragePlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void saveFileToInternalStorage(PluginCall call) {
        String rawFileName = call.getString("fileName", "");
        String base64Data = call.getString("base64Data", "");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String rawFolder = call.getString("folder", "KalkulatorGajiKu");
        boolean overwrite = Boolean.TRUE.equals(call.getBoolean("overwrite", false));

        if (rawFileName == null || rawFileName.trim().isEmpty()) {
            call.reject("Nama file tidak boleh kosong.");
            return;
        }
        if (base64Data == null || base64Data.isEmpty()) {
            call.reject("Data file kosong.");
            return;
        }

        final String safeFileName = rawFileName.trim().replaceAll("[^a-zA-Z0-9._-]", "-");
        final String safeFolder = (rawFolder == null || rawFolder.trim().isEmpty()
                ? "KalkulatorGajiKu"
                : rawFolder.trim().replaceAll("[^a-zA-Z0-9._-]", ""));
        final String safeMime = (mimeType == null || mimeType.trim().isEmpty())
                ? "application/octet-stream"
                : mimeType.trim();

        executor.execute(() -> {
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                Context context = getContext();
                String savedPath;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    savedPath = writeToMediaStoreDownloads(
                            context,
                            safeFileName,
                            safeFolder,
                            safeMime,
                            bytes,
                            overwrite
                    );
                } else {
                    savedPath = writeToLegacyDownloads(
                            context,
                            safeFileName,
                            safeFolder,
                            safeMime,
                            bytes
                    );
                }

                JSObject res = new JSObject();
                res.put("saved", true);
                res.put("path", savedPath);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Gagal menyimpan file ke penyimpanan internal: " + ex.getMessage(), ex);
            }
        });
    }

    private String writeToMediaStoreDownloads(
            Context context,
            String fileName,
            String folder,
            String mimeType,
            byte[] bytes,
            boolean overwrite
    ) throws Exception {
        ContentResolver resolver = context.getContentResolver();
        String relativePath = Environment.DIRECTORY_DOWNLOADS + "/" + folder;
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;

        if (overwrite) {
            Uri existingUri = findExistingMediaStoreFile(resolver, collection, fileName, relativePath);
            if (existingUri != null) {
                try (OutputStream out = resolver.openOutputStream(existingUri, "wt")) {
                    if (out != null) {
                        out.write(bytes);
                        out.flush();
                        return "Download/" + folder + "/" + fileName;
                    }
                } catch (Exception ignored) {
                    try {
                        resolver.delete(existingUri, null, null);
                    } catch (Exception ignoredDelete) {}
                }
            }
        }

        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

        Uri itemUri = resolver.insert(collection, values);
        if (itemUri == null) {
            throw new IllegalStateException("MediaStore gagal membuat file di Download.");
        }

        try (OutputStream out = resolver.openOutputStream(itemUri, "w")) {
            if (out == null) {
                throw new IllegalStateException("Tidak dapat membuka aliran tulis penyimpanan internal.");
            }
            out.write(bytes);
            out.flush();
        } catch (Exception writeErr) {
            try {
                resolver.delete(itemUri, null, null);
            } catch (Exception ignored) {}
            throw writeErr;
        }

        ContentValues doneValues = new ContentValues();
        doneValues.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(itemUri, doneValues, null, null);

        return "Download/" + folder + "/" + fileName;
    }

    private Uri findExistingMediaStoreFile(
            ContentResolver resolver,
            Uri collection,
            String fileName,
            String relativePath
    ) {
        String[] projection = new String[]{MediaStore.MediaColumns._ID};
        String selection = MediaStore.MediaColumns.DISPLAY_NAME + " = ? AND "
                + MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ?";
        String[] selectionArgs = new String[]{fileName, relativePath + "%"};

        try (Cursor cursor = resolver.query(collection, projection, selection, selectionArgs, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                long id = cursor.getLong(0);
                return ContentUris.withAppendedId(collection, id);
            }
        } catch (Exception ignored) {}
        return null;
    }

    private String writeToLegacyDownloads(
            Context context,
            String fileName,
            String folder,
            String mimeType,
            byte[] bytes
    ) throws Exception {
        File downloadsRoot = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        File targetDir = new File(downloadsRoot, folder);
        if (!targetDir.exists()) {
            targetDir.mkdirs();
        }

        File targetFile = new File(targetDir, fileName);
        try (FileOutputStream fos = new FileOutputStream(targetFile, false)) {
            fos.write(bytes);
            fos.flush();
            MediaScannerConnection.scanFile(
                    context,
                    new String[]{targetFile.getAbsolutePath()},
                    new String[]{mimeType},
                    null
            );
            return "Download/" + folder + "/" + fileName;
        } catch (Exception ignored) {
            File appDocs = context.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
            if (appDocs == null) {
                appDocs = context.getFilesDir();
            }
            File fallbackDir = new File(appDocs, folder);
            if (!fallbackDir.exists()) {
                fallbackDir.mkdirs();
            }
            File fallbackFile = new File(fallbackDir, fileName);
            try (FileOutputStream fos = new FileOutputStream(fallbackFile, false)) {
                fos.write(bytes);
                fos.flush();
            }
            return fallbackFile.getAbsolutePath();
        }
    }

    @PluginMethod
    public void printPdfBase64(PluginCall call) {
        String base64Data = call.getString("base64Data", "");
        String rawJobName = call.getString("jobName", "Slip Gaji");
        final String jobName = (rawJobName == null || rawJobName.trim().isEmpty())
                ? "Slip Gaji"
                : rawJobName.trim();

        if (base64Data == null || base64Data.isEmpty()) {
            call.reject("Data PDF kosong.");
            return;
        }

        final byte[] pdfBytes;
        try {
            pdfBytes = Base64.decode(base64Data, Base64.DEFAULT);
        } catch (Exception ex) {
            call.reject("Gagal membaca data PDF untuk dicetak.", ex);
            return;
        }

        if (getActivity() == null) {
            call.reject("Activity tidak tersedia untuk membuka dialog cetak.");
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                PrintManager printManager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    call.reject("Layanan cetak Android tidak tersedia di perangkat ini.");
                    return;
                }

                PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                    @Override
                    public void onLayout(
                            PrintAttributes oldAttributes,
                            PrintAttributes newAttributes,
                            CancellationSignal cancellationSignal,
                            LayoutResultCallback callback,
                            Bundle extras
                    ) {
                        if (cancellationSignal.isCanceled()) {
                            callback.onLayoutCancelled();
                            return;
                        }
                        PrintDocumentInfo info = new PrintDocumentInfo.Builder(jobName + ".pdf")
                                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                                .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                                .build();
                        callback.onLayoutFinished(info, true);
                    }

                    @Override
                    public void onWrite(
                            PageRange[] pages,
                            ParcelFileDescriptor destination,
                            CancellationSignal cancellationSignal,
                            WriteResultCallback callback
                    ) {
                        try (OutputStream out = new FileOutputStream(destination.getFileDescriptor())) {
                            if (cancellationSignal.isCanceled()) {
                                callback.onWriteCancelled();
                                return;
                            }
                            out.write(pdfBytes);
                            out.flush();
                            callback.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
                        } catch (Exception writeErr) {
                            callback.onWriteFailed(writeErr.getMessage());
                        }
                    }
                };

                PrintAttributes attributes = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                        .build();

                printManager.print(jobName, adapter, attributes);

                JSObject res = new JSObject();
                res.put("printed", true);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Gagal membuka dialog cetak Android: " + ex.getMessage(), ex);
            }
        });
    }
}
`;

const reminderHelperJava = `package ${appPackage};

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;

public final class ReminderNotificationHelper {
    public static final String CHANNEL_ID = "kalkulator_gajiku_reminders";
    public static final String EXTRA_ID = "reminderId";
    public static final String EXTRA_TITLE = "reminderTitle";
    public static final String EXTRA_BODY = "reminderBody";
    public static final String EXTRA_TAB = "reminderTargetTab";
    public static final String EXTRA_CATEGORY = "reminderCategory";
    public static final String EXTRA_SHIFT_SHORT = "reminderShiftShort";
    private static final String PREFS_NAME = "kalkulator_gajiku_reminders_prefs";
    private static final String KEY_SCHEDULE_JSON = "scheduled_reminders_json";
    private static final String KEY_HISTORY_JSON = "fired_notifications_history_json";

    private ReminderNotificationHelper() {}

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager == null) return;
            NotificationChannel existing = manager.getNotificationChannel(CHANNEL_ID);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        "Pengingat Gaji & Lembur",
                        NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Pengingat lembur hari libur nasional, akhir pekan, dan batas cut-off gaji.");
                channel.enableLights(true);
                channel.setLightColor(Color.parseColor("#0284C7"));
                channel.enableVibration(true);
                manager.createNotificationChannel(channel);
            }
        }
    }

    public static boolean showNotification(
            Context context,
            int notificationId,
            String title,
            String body,
            String targetTab
    ) {
        return showNotification(context, notificationId, title, body, targetTab, "test", "");
    }

    public static boolean showNotification(
            Context context,
            int notificationId,
            String title,
            String body,
            String targetTab,
            String category,
            String shiftShort
    ) {
        ensureChannel(context);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return false;
        }

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        if (targetTab != null && !targetTab.isEmpty()) {
            launchIntent.putExtra(EXTRA_TAB, targetTab);
        }

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(
                context,
                notificationId,
                launchIntent,
                piFlags
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification_reminder)
                .setColor(Color.parseColor("#0284C7"))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(contentIntent);

        try {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build());
            appendFiredHistory(context, notificationId, category, title, body, targetTab, shiftShort);
            return true;
        } catch (SecurityException ignored) {
            return false;
        }
    }

    private static synchronized void appendFiredHistory(
            Context context,
            int id,
            String category,
            String title,
            String body,
            String targetTab,
            String shiftShort
    ) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String existingRaw = prefs.getString(KEY_HISTORY_JSON, "[]");
            JSONArray array = existingRaw != null && !existingRaw.isEmpty()
                    ? new JSONArray(existingRaw)
                    : new JSONArray();

            JSONObject entry = new JSONObject();
            entry.put("id", id);
            entry.put("category", category != null && !category.isEmpty() ? category : "test");
            entry.put("title", title != null ? title : "");
            entry.put("body", body != null ? body : "");
            entry.put("targetTab", targetTab != null && !targetTab.isEmpty() ? targetTab : "ringkasan");
            if (shiftShort != null && !shiftShort.isEmpty()) {
                entry.put("shiftShort", shiftShort);
            }
            entry.put("triggeredAtMs", System.currentTimeMillis());

            JSONArray next = new JSONArray();
            next.put(entry);
            int limit = Math.min(array.length(), 79);
            for (int i = 0; i < limit; i++) {
                JSONObject prev = array.optJSONObject(i);
                if (prev != null) {
                    next.put(prev);
                }
            }
            prefs.edit().putString(KEY_HISTORY_JSON, next.toString()).apply();
        } catch (Exception ignored) {}
    }

    public static synchronized JSONArray consumeFiredHistory(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_HISTORY_JSON, "[]");
        prefs.edit().remove(KEY_HISTORY_JSON).apply();
        try {
            return raw != null && !raw.isEmpty() ? new JSONArray(raw) : new JSONArray();
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    public static int scheduleReminders(Context context, JSONArray reminders) {
        cancelAllStoredAlarms(context);

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_SCHEDULE_JSON, reminders.toString()).apply();

        return applyAlarmSchedule(context, reminders);
    }

    public static void rescheduleFromStorage(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_SCHEDULE_JSON, "");
        if (raw == null || raw.isEmpty()) return;
        try {
            JSONArray array = new JSONArray(raw);
            applyAlarmSchedule(context, array);
        } catch (Exception ignored) {}
    }

    public static void cancelAllReminders(Context context) {
        cancelAllStoredAlarms(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_SCHEDULE_JSON).apply();
    }

    private static void cancelAllStoredAlarms(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_SCHEDULE_JSON, "");
        if (raw == null || raw.isEmpty()) return;

        try {
            JSONArray prev = new JSONArray(raw);
            int flags = PendingIntent.FLAG_NO_CREATE;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            for (int i = 0; i < prev.length(); i++) {
                JSONObject obj = prev.optJSONObject(i);
                if (obj == null) continue;
                int id = obj.optInt("id", 0);
                if (id == 0) continue;
                Intent intent = new Intent(context, ReminderReceiver.class);
                PendingIntent existing = PendingIntent.getBroadcast(context, id, intent, flags);
                if (existing != null) {
                    alarmManager.cancel(existing);
                    existing.cancel();
                }
            }
        } catch (Exception ignored) {}
    }

    private static int applyAlarmSchedule(Context context, JSONArray reminders) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return 0;

        ensureChannel(context);
        long nowMs = System.currentTimeMillis();
        int scheduledCount = 0;

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }

        for (int i = 0; i < reminders.length(); i++) {
            JSONObject item = reminders.optJSONObject(i);
            if (item == null) continue;

            int id = item.optInt("id", 0);
            long triggerAtMs = item.optLong("triggerAtMs", 0L);
            String title = item.optString("title", "Kalkulator GajiKu");
            String body = item.optString("body", "");
            String targetTab = item.optString("targetTab", "ringkasan");
            String category = item.optString("category", "test");
            String shiftShort = item.optString("shiftShort", "");

            if (id == 0 || triggerAtMs <= nowMs) {
                continue;
            }

            Intent intent = new Intent(context, ReminderReceiver.class);
            intent.putExtra(EXTRA_ID, id);
            intent.putExtra(EXTRA_TITLE, title);
            intent.putExtra(EXTRA_BODY, body);
            intent.putExtra(EXTRA_TAB, targetTab);
            intent.putExtra(EXTRA_CATEGORY, category);
            intent.putExtra(EXTRA_SHIFT_SHORT, shiftShort);

            PendingIntent pendingIntent = PendingIntent.getBroadcast(context, id, intent, flags);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent);
            } else {
                alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent);
            }
            scheduledCount++;
        }

        return scheduledCount;
    }
}
`;

const reminderReceiverJava = `package ${appPackage};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        int id = intent.getIntExtra(ReminderNotificationHelper.EXTRA_ID, 1001);
        String title = intent.getStringExtra(ReminderNotificationHelper.EXTRA_TITLE);
        String body = intent.getStringExtra(ReminderNotificationHelper.EXTRA_BODY);
        String targetTab = intent.getStringExtra(ReminderNotificationHelper.EXTRA_TAB);
        String category = intent.getStringExtra(ReminderNotificationHelper.EXTRA_CATEGORY);
        String shiftShort = intent.getStringExtra(ReminderNotificationHelper.EXTRA_SHIFT_SHORT);

        if (title == null || title.isEmpty()) {
            title = "Pengingat Kalkulator GajiKu";
        }
        if (body == null) {
            body = "";
        }

        ReminderNotificationHelper.showNotification(
                context,
                id,
                title,
                body,
                targetTab,
                category,
                shiftShort
        );
    }
}
`;

const reminderBootReceiverJava = `package ${appPackage};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ReminderBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            ReminderNotificationHelper.rescheduleFromStorage(context);
        }
    }
}
`;

const reminderPluginJava = `package ${appPackage};

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;

@CapacitorPlugin(
    name = "ReminderNotifications",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class ReminderNotificationsPlugin extends Plugin {

    @Override
    public void load() {
        ReminderNotificationHelper.ensureChannel(getContext());
        super.load();
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null) return;
        String targetTab = intent.getStringExtra(ReminderNotificationHelper.EXTRA_TAB);
        if (targetTab != null && !targetTab.isEmpty()) {
            intent.removeExtra(ReminderNotificationHelper.EXTRA_TAB);
            JSObject payload = new JSObject();
            payload.put("targetTab", targetTab);
            notifyListeners("notificationOpened", payload);
        }
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        resolvePermissionStatus(call);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            resolvePermissionStatus(call);
            return;
        }
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED) {
            resolvePermissionStatus(call);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
    }

    @PermissionCallback
    public void notificationsPermsCallback(PluginCall call) {
        resolvePermissionStatus(call);
    }

    @PluginMethod
    public void scheduleReminders(PluginCall call) {
        JSArray rawArray = call.getArray("reminders", new JSArray());
        JSONArray reminders = rawArray != null ? rawArray : new JSONArray();
        int count = ReminderNotificationHelper.scheduleReminders(getContext(), reminders);
        JSObject res = new JSObject();
        res.put("scheduledCount", count);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelAllReminders(PluginCall call) {
        ReminderNotificationHelper.cancelAllReminders(getContext());
        JSObject res = new JSObject();
        res.put("cancelled", true);
        call.resolve(res);
    }

    @PluginMethod
    public void showTestNotification(PluginCall call) {
        String title = call.getString("title", "Tes Pengingat Kalkulator GajiKu");
        String body = call.getString(
                "body",
                "Notifikasi pengingat lembur dan tanggal cut-off sudah aktif di perangkat Anda."
        );
        String targetTab = call.getString("targetTab", "ringkasan");
        boolean shown = ReminderNotificationHelper.showNotification(
                getContext(),
                (int) (System.currentTimeMillis() % 100000) + 9000,
                title,
                body,
                targetTab,
                "test",
                ""
        );
        JSObject res = new JSObject();
        res.put("shown", shown);
        call.resolve(res);
    }

    @PluginMethod
    public void consumePendingNavigation(PluginCall call) {
        JSObject res = new JSObject();
        Activity activity = getActivity();
        if (activity != null && activity.getIntent() != null) {
            Intent intent = activity.getIntent();
            String targetTab = intent.getStringExtra(ReminderNotificationHelper.EXTRA_TAB);
            if (targetTab != null && !targetTab.isEmpty()) {
                res.put("targetTab", targetTab);
                intent.removeExtra(ReminderNotificationHelper.EXTRA_TAB);
            }
        }
        call.resolve(res);
    }

    @PluginMethod
    public void consumeFiredHistory(PluginCall call) {
        JSONArray items = ReminderNotificationHelper.consumeFiredHistory(getContext());
        JSObject res = new JSObject();
        try {
            res.put("items", JSArray.from(items));
        } catch (Exception ex) {
            res.put("items", new JSArray());
        }
        call.resolve(res);
    }

    private void resolvePermissionStatus(PluginCall call) {
        Context context = getContext();
        boolean systemEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
        boolean granted;
        String status;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean runtimeGranted =
                    ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                            == PackageManager.PERMISSION_GRANTED;
            granted = runtimeGranted && systemEnabled;
            if (granted) {
                status = "granted";
            } else if (!runtimeGranted && getPermissionState("notifications") == PermissionState.PROMPT) {
                status = "prompt";
            } else {
                status = "denied";
            }
        } else {
            granted = systemEnabled;
            status = granted ? "granted" : "denied";
        }

        JSObject res = new JSObject();
        res.put("granted", granted);
        res.put("status", status);
        call.resolve(res);
    }
}
`;

fs.writeFileSync(path.join(javaDir, 'InAppUpdaterPlugin.java'), pluginJava, 'utf8');
console.log('Wrote InAppUpdaterPlugin.java');

fs.writeFileSync(path.join(javaDir, 'DeviceStoragePlugin.java'), deviceStorageJava, 'utf8');
console.log('Wrote DeviceStoragePlugin.java');

fs.writeFileSync(path.join(javaDir, 'ReminderNotificationHelper.java'), reminderHelperJava, 'utf8');
fs.writeFileSync(path.join(javaDir, 'ReminderReceiver.java'), reminderReceiverJava, 'utf8');
fs.writeFileSync(path.join(javaDir, 'ReminderBootReceiver.java'), reminderBootReceiverJava, 'utf8');
fs.writeFileSync(path.join(javaDir, 'ReminderNotificationsPlugin.java'), reminderPluginJava, 'utf8');
console.log('Wrote ReminderNotificationsPlugin & receivers');

const drawableDir = path.join('android', 'app', 'src', 'main', 'res', 'drawable');
fs.mkdirSync(drawableDir, { recursive: true });
const notificationIconXml = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,22c1.1,0 2,-0.9 2,-2h-4c0,1.1 0.9,2 2,2zM18,16v-5c0,-3.07 -1.64,-5.64 -4.5,-6.32V4c0,-0.83 -0.67,-1.5 -1.5,-1.5s-1.5,0.67 -1.5,1.5v0.68C7.63,5.36 6,7.92 6,11v5l-2,2v1h16v-1l-2,-2z" />
</vector>
`;
fs.writeFileSync(path.join(drawableDir, 'ic_notification_reminder.xml'), notificationIconXml, 'utf8');
console.log('Wrote ic_notification_reminder.xml');

const mainActivityPath = path.join(javaDir, 'MainActivity.java');
const mainActivityJava = `package ${appPackage};

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(InAppUpdaterPlugin.class);
        registerPlugin(DeviceStoragePlugin.class);
        registerPlugin(ReminderNotificationsPlugin.class);
        registerPlugin(HomeWidgetPlugin.class);
        registerPlugin(BiometricAuthPlugin.class);
        super.onCreate(savedInstanceState);
        applyTransparentSystemBars();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyTransparentSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyTransparentSystemBars();
        }
    }

    private void applyTransparentSystemBars() {
        Window window = getWindow();
        if (window == null) return;

        WindowCompat.setDecorFitsSystemWindows(window, false);

        window.clearFlags(
                WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS
                        | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION
        );
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);

        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                            ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                            : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        View decorView = window.getDecorView();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(true);
            controller.setAppearanceLightNavigationBars(true);
        }
    }
}
`;
fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
console.log('Updated MainActivity.java to register InAppUpdaterPlugin, DeviceStoragePlugin, ReminderNotificationsPlugin, HomeWidgetPlugin & BiometricAuthPlugin');

const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  let changed = false;
  if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n\n    <application'
    );
    changed = true;
  }
  if (!manifest.includes('android.permission.WRITE_EXTERNAL_STORAGE')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />\n\n    <application'
    );
    changed = true;
  }
  if (!manifest.includes('android.permission.POST_NOTIFICATIONS')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n\n    <application'
    );
    changed = true;
  }
  if (!manifest.includes('android.permission.RECEIVE_BOOT_COMPLETED')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />\n\n    <application'
    );
    changed = true;
  }
  if (!manifest.includes('ReminderReceiver')) {
    manifest = manifest.replace(
      '</application>',
      `        <receiver
            android:name=".ReminderReceiver"
            android:exported="false" />
        <receiver
            android:name=".ReminderBootReceiver"
            android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>
    </application>`
    );
    changed = true;
  }
  if (changed) {
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Updated permissions and receivers in AndroidManifest.xml');
  }
}

const xmlDir = path.join('android', 'app', 'src', 'main', 'res', 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const filePathsXmlPath = path.join(xmlDir, 'file_paths.xml');
let filePathsXml = fs.existsSync(filePathsXmlPath)
  ? fs.readFileSync(filePathsXmlPath, 'utf8')
  : '<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android">\n    <external-path name="my_images" path="images" />\n    <external-path name="my_files" path="." />\n</paths>\n';

if (!filePathsXml.includes('external-cache-path')) {
  filePathsXml = filePathsXml.replace(
    '</paths>',
    '    <external-cache-path name="apk_external_cache" path="." />\n    <cache-path name="apk_internal_cache" path="." />\n</paths>'
  );
  fs.writeFileSync(filePathsXmlPath, filePathsXml, 'utf8');
  console.log('Updated file_paths.xml with cache roots for APK installer');
}

require('./setup-android-widgets.cjs');
require('./setup-android-biometric.cjs');
