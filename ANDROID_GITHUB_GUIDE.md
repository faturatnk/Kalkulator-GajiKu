# Panduan Build & Update APK Android Lewat GitHub (Tanpa PC)

Proyek **Kalkulator GajiKu** sudah dilengkapi konfigurasi **Capacitor** dan workflow otomatis **GitHub Actions** untuk merakit file `.apk` langsung di server GitHub tanpa perlu komputer atau Android Studio.

## 1. Build APK Pertama Kali

1. **Simpan/Push proyek ini ke GitHub** (disarankan repositori **Private**).
2. Tunggu workflow **Build Android APK (Kalkulator GajiKu)** di tab **Actions** selesai (centang hijau).
3. Buka menu **Releases** di repositori GitHub Anda → ketuk **Kalkulator-GajiKu-v1.0.0.apk** → instal di HP Android.

## 2. Mengaktifkan Update Langsung Tanpa Uninstall (Cukup Setup 1× Saja)

Agar setiap update fitur baru bisa langsung dipasang menimpa aplikasi lama (**Update**) tanpa perlu uninstall dan tanpa kehilangan data:

1. Pastikan repositori GitHub Anda berstatus **Private** (*Settings → Danger Zone → Change visibility → Private*).
2. Buka tab **Actions** → pilih workflow **Buat Kunci Update Permanen APK (1x Saja)** → ketuk **Run workflow**.
3. Setelah selesai (~30 detik), gulir ke bawah ke **Artifacts** → unduh **`kunci-permanen-apk-RAHASIA`** → ekstrak dan buka file teks di dalamnya.
4. Buka menu **Settings → Secrets and variables → Actions** di repositori GitHub Anda → ketuk **New repository secret** dan masukkan 4 nilai dari file tersebut:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
5. Kembali ke tab **Actions → Build Android APK (Kalkulator GajiKu) → Run workflow**.
6. Setelah selesai, **backup data JSON** di APK lama (khusus transisi 1× dari versi debug ke signed release), uninstall APK lama, lalu instal APK *Signed Release* terbaru dari menu **Releases**, kemudian pulihkan JSON.
7. **Selesai!** Untuk semua update fitur berikutnya, Anda cukup unduh APK terbaru di **Releases** lalu ketuk **Update** langsung tanpa uninstall — semua data tetap aman!
