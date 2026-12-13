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
import android.os.Environment;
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
}
`;

fs.writeFileSync(path.join(javaDir, 'InAppUpdaterPlugin.java'), pluginJava, 'utf8');
console.log('Wrote InAppUpdaterPlugin.java');

fs.writeFileSync(path.join(javaDir, 'DeviceStoragePlugin.java'), deviceStorageJava, 'utf8');
console.log('Wrote DeviceStoragePlugin.java');

const mainActivityPath = path.join(javaDir, 'MainActivity.java');
const mainActivityJava = `package ${appPackage};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(InAppUpdaterPlugin.class);
        registerPlugin(DeviceStoragePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
console.log('Updated MainActivity.java to register InAppUpdaterPlugin & DeviceStoragePlugin');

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
  if (changed) {
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Updated permissions in AndroidManifest.xml');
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
