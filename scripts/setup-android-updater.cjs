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

import android.content.Context;
import android.content.Intent;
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
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "InAppUpdater")
public class InAppUpdaterPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);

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
                        emitProgress(downloaded, totalBytes);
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

                emitProgress(downloaded, totalBytes > 0 ? totalBytes : downloaded);

                if (!canInstallPackages(context)) {
                    openPermissionSettings(context);
                    JSObject res = new JSObject();
                    res.put("status", "needs_permission");
                    res.put("filePath", targetFile.getAbsolutePath());
                    call.resolve(res);
                    return;
                }

                launchPackageInstaller(context, targetFile);
                JSObject res = new JSObject();
                res.put("status", "installing");
                res.put("filePath", targetFile.getAbsolutePath());
                call.resolve(res);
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

        launchPackageInstaller(context, apkFile);
        JSObject res = new JSObject();
        res.put("status", "installing");
        call.resolve(res);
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

    private void emitProgress(long downloaded, long totalBytes) {
        int percent = totalBytes > 0
                ? (int) Math.min(100, Math.round((downloaded * 100.0) / totalBytes))
                : 0;
        JSObject payload = new JSObject();
        payload.put("percent", percent);
        payload.put("bytesDownloaded", downloaded);
        payload.put("totalBytes", Math.max(0, totalBytes));
        notifyListeners("downloadProgress", payload);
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
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        }
    }

    private void launchPackageInstaller(Context context, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
    }
}
`;

fs.writeFileSync(path.join(javaDir, 'InAppUpdaterPlugin.java'), pluginJava, 'utf8');
console.log('Wrote InAppUpdaterPlugin.java');

const mainActivityPath = path.join(javaDir, 'MainActivity.java');
const mainActivityJava = `package ${appPackage};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(InAppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
console.log('Updated MainActivity.java to register InAppUpdaterPlugin');

const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n\n    <application'
    );
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Added REQUEST_INSTALL_PACKAGES permission to AndroidManifest.xml');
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
