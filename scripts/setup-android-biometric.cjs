const fs = require('fs');
const path = require('path');

const appPackage = 'id.kalkulatorgajiku.app';
const packagePath = appPackage.replace(/\./g, '/');
const javaDir = path.join('android', 'app', 'src', 'main', 'java', packagePath);

if (!fs.existsSync(javaDir)) {
  console.error('Android java directory not found:', javaDir);
  process.exit(1);
}

const biometricPluginJava = `package ${appPackage};

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.reflect.Method;
import java.util.concurrent.Executor;

@CapacitorPlugin(name = "BiometricAuth")
public class BiometricAuthPlugin extends Plugin {
    private CancellationSignal activeCancellation = null;

    @Override
    protected void handleOnDestroy() {
        cancelActivePrompt();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void checkAvailability(PluginCall call) {
        JSObject res = buildAvailabilityResult(getContext());
        call.resolve(res);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        Context context = getContext();
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity tidak tersedia untuk autentikasi biometrik.");
            return;
        }

        JSObject availability = buildAvailabilityResult(context);
        if (!availability.optBoolean("available", false)) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("cancelled", false);
            res.put("modality", availability.optString("modality", "biometric"));
            res.put(
                    "errorMessage",
                    availability.optString(
                            "reason",
                            "Sensor biometrik tidak tersedia atau belum diaktifkan di perangkat ini."
                    )
            );
            call.resolve(res);
            return;
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("cancelled", false);
            res.put("modality", availability.optString("modality", "fingerprint"));
            res.put("errorMessage", "Versi Android ini memerlukan PIN 6 digit untuk membuka kunci.");
            call.resolve(res);
            return;
        }

        final String detectedModality = availability.optString("modality", "biometric");
        String defaultTitle = "face".equals(detectedModality)
                ? "Buka dengan Face ID"
                : "fingerprint".equals(detectedModality)
                ? "Buka dengan Sidik Jari"
                : "Verifikasi Biometrik";
        final String title = call.getString("title", defaultTitle);
        final String subtitle = call.getString(
                "subtitle",
                "Verifikasi identitas Anda untuk membuka Kalkulator GajiKu"
        );
        final String negativeButtonText = call.getString("negativeButtonText", "Gunakan PIN");

        cancelActivePrompt();

        activity.runOnUiThread(() -> {
            try {
                Executor executor = ContextCompat.getMainExecutor(activity);
                CancellationSignal cancellationSignal = new CancellationSignal();
                activeCancellation = cancellationSignal;

                BiometricPrompt.Builder builder = new BiometricPrompt.Builder(activity)
                        .setTitle(title != null && !title.trim().isEmpty() ? title : defaultTitle)
                        .setSubtitle(subtitle != null ? subtitle : "")
                        .setNegativeButton(
                                negativeButtonText != null && !negativeButtonText.trim().isEmpty()
                                        ? negativeButtonText
                                        : "Gunakan PIN",
                                executor,
                                (dialog, which) -> {
                                    activeCancellation = null;
                                    JSObject res = new JSObject();
                                    res.put("ok", false);
                                    res.put("cancelled", true);
                                    res.put("modality", detectedModality);
                                    res.put("errorMessage", "Verifikasi biometrik dibatalkan.");
                                    call.resolve(res);
                                }
                        );

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    builder.setAllowedAuthenticators(
                            BiometricManager.Authenticators.BIOMETRIC_STRONG
                                    | BiometricManager.Authenticators.BIOMETRIC_WEAK
                    );
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    builder.setConfirmationRequired(false);
                }

                BiometricPrompt prompt = builder.build();
                prompt.authenticate(
                        cancellationSignal,
                        executor,
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(
                                    BiometricPrompt.AuthenticationResult result
                            ) {
                                activeCancellation = null;
                                JSObject res = new JSObject();
                                res.put("ok", true);
                                res.put("cancelled", false);
                                res.put("modality", detectedModality);
                                call.resolve(res);
                            }

                            @Override
                            public void onAuthenticationError(int errorCode, CharSequence errString) {
                                activeCancellation = null;
                                boolean cancelled =
                                        errorCode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED
                                                || errorCode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED
                                                || errorCode == BiometricPrompt.BIOMETRIC_ERROR_NEGATIVE_BUTTON;
                                String message;
                                if (cancelled) {
                                    message = "Verifikasi biometrik dibatalkan.";
                                } else if (errorCode == BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT
                                        || errorCode == BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT_PERMANENT) {
                                    message = "Terlalu banyak percobaan gagal. Gunakan PIN 6 digit untuk membuka kunci.";
                                } else if (errorCode == BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS) {
                                    message = "Sidik jari atau wajah belum didaftarkan di pengaturan HP Anda.";
                                } else {
                                    message = errString != null && errString.length() > 0
                                            ? errString.toString()
                                            : "Verifikasi biometrik gagal. Silakan gunakan PIN 6 digit.";
                                }
                                JSObject res = new JSObject();
                                res.put("ok", false);
                                res.put("cancelled", cancelled);
                                res.put("modality", detectedModality);
                                res.put("errorMessage", message);
                                call.resolve(res);
                            }

                            @Override
                            public void onAuthenticationFailed() {
                                // Biarkan dialog tetap terbuka agar pengguna bisa mencoba ulang
                            }
                        }
                );
            } catch (Exception ex) {
                activeCancellation = null;
                JSObject res = new JSObject();
                res.put("ok", false);
                res.put("cancelled", false);
                res.put("modality", detectedModality);
                res.put("errorMessage", "Gagal membuka dialog biometrik: " + ex.getMessage());
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelActivePrompt();
        call.resolve();
    }

    private void cancelActivePrompt() {
        if (activeCancellation != null) {
            try {
                if (!activeCancellation.isCanceled()) {
                    activeCancellation.cancel();
                }
            } catch (Exception ignored) {}
            activeCancellation = null;
        }
    }

    private JSObject buildAvailabilityResult(Context context) {
        JSObject res = new JSObject();
        PackageManager pm = context.getPackageManager();
        boolean hasFingerprint = false;
        boolean hasFace = false;
        boolean hasIris = false;
        boolean fingerprintEnrolled = false;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            hasFingerprint = pm.hasSystemFeature("android.hardware.fingerprint");
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            hasFace = pm.hasSystemFeature("android.hardware.biometrics.face");
            hasIris = pm.hasSystemFeature("android.hardware.biometrics.iris");
        }

        if (hasFingerprint && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                Object fm = context.getSystemService("fingerprint");
                if (fm != null) {
                    Class<?> fmClass = fm.getClass();
                    Method isHardware = fmClass.getMethod("isHardwareDetected");
                    Method hasEnrolled = fmClass.getMethod("hasEnrolledFingerprints");
                    if (Boolean.TRUE.equals(isHardware.invoke(fm))) {
                        fingerprintEnrolled = Boolean.TRUE.equals(hasEnrolled.invoke(fm));
                    }
                }
            } catch (Throwable ignored) {}
        }

        boolean available = false;
        String reason = "";

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager bm = context.getSystemService(BiometricManager.class);
            if (bm != null) {
                int status = bm.canAuthenticate(
                        BiometricManager.Authenticators.BIOMETRIC_STRONG
                                | BiometricManager.Authenticators.BIOMETRIC_WEAK
                );
                if (status == BiometricManager.BIOMETRIC_SUCCESS) {
                    available = true;
                } else if (status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
                    reason = "Sidik jari atau Face Unlock belum didaftarkan di pengaturan perangkat Anda.";
                } else if (status == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) {
                    reason = "Perangkat ini tidak memiliki sensor sidik jari atau pengenalan wajah.";
                } else if (status == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE) {
                    reason = "Sensor biometrik sedang tidak tersedia. Silakan coba beberapa saat lagi.";
                } else {
                    reason = "Autentikasi biometrik belum siap digunakan di perangkat ini.";
                }
            }
        } else if (Build.VERSION.SDK_INT == Build.VERSION_CODES.Q) {
            BiometricManager bm = context.getSystemService(BiometricManager.class);
            if (bm != null) {
                int status = bm.canAuthenticate();
                if (status == BiometricManager.BIOMETRIC_SUCCESS) {
                    available = true;
                } else if (status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
                    reason = "Sidik jari atau Face Unlock belum didaftarkan di pengaturan perangkat Anda.";
                } else if (status == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) {
                    reason = "Perangkat ini tidak memiliki sensor sidik jari atau pengenalan wajah.";
                } else {
                    reason = "Autentikasi biometrik belum siap digunakan di perangkat ini.";
                }
            }
        } else if (Build.VERSION.SDK_INT == Build.VERSION_CODES.P) {
            if (fingerprintEnrolled) {
                available = true;
            } else if (hasFingerprint) {
                reason = "Sidik jari belum didaftarkan di pengaturan perangkat Anda.";
            } else {
                reason = "Perangkat Android 9 ini belum mendukung biometrik yang aktif.";
            }
        } else {
            reason = "Autentikasi biometrik native memerlukan Android 9 atau lebih baru.";
        }

        String modality;
        if (hasFace && !hasFingerprint) {
            modality = "face";
        } else if (hasFingerprint && !hasFace) {
            modality = "fingerprint";
        } else if (hasFingerprint && hasFace) {
            modality = fingerprintEnrolled ? "fingerprint" : "face";
        } else if (hasIris) {
            modality = "face";
        } else {
            modality = "biometric";
        }

        res.put("available", available);
        res.put("modality", modality);
        res.put("hasFingerprint", hasFingerprint);
        res.put("hasFace", hasFace);
        res.put("hasIris", hasIris);
        res.put("fingerprintEnrolled", fingerprintEnrolled);
        if (!reason.isEmpty()) {
            res.put("reason", reason);
        }
        return res;
    }
}
`;

fs.writeFileSync(path.join(javaDir, 'BiometricAuthPlugin.java'), biometricPluginJava, 'utf8');
console.log('Wrote BiometricAuthPlugin.java');

const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  let changed = false;
  if (!manifest.includes('android.permission.USE_BIOMETRIC')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.USE_BIOMETRIC" />\n\n    <application'
    );
    changed = true;
  }
  if (!manifest.includes('android.permission.USE_FINGERPRINT')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.USE_FINGERPRINT" android:maxSdkVersion="28" />\n\n    <application'
    );
    changed = true;
  }
  if (changed) {
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Added USE_BIOMETRIC & USE_FINGERPRINT permissions to AndroidManifest.xml');
  }
}
