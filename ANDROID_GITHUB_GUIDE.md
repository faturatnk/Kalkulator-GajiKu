# Panduan Build APK Android Lewat GitHub (Tanpa PC)

Proyek **Kalkulator GajiKu** ini sudah dilengkapi konfigurasi **Capacitor** dan workflow otomatis **GitHub Actions** untuk merakit file `.apk` langsung di server GitHub tanpa perlu komputer atau Android Studio.

## Langkah Singkat dari HP Android

1. **Simpan proyek ke GitHub**
   - Gunakan fitur **Save to GitHub** / ekspor proyek ini ke repositori baru di akun GitHub Anda (boleh *Private* atau *Public*).
2. **Tunggu build otomatis berjalan (3–6 menit)**
   - Begitu kode masuk ke cabang `main` atau `master`, GitHub Actions akan otomatis mulai mem-build APK.
   - Anda juga bisa memicunya kapan saja dari browser HP lewat menu **Actions → Build Android APK (Kalkulator GajiKu) → Run workflow**.
3. **Unduh dan instal APK langsung di HP**
   - **Cara termudah (tanpa ekstrak ZIP):** Buka menu **Releases** di halaman repositori GitHub Anda → pilih **Kalkulator GajiKu APK** → ketuk file `Kalkulator-GajiKu-v1.0.0.apk` untuk mengunduh langsung.
   - **Alternatif lewat Actions:** Buka menu **Actions** → pilih run terbaru yang bercentang hijau → gulir ke bawah ke bagian **Artifacts** → unduh file ZIP, ekstrak di aplikasi File Manager HP, lalu instal `.apk`-nya.
   - Saat pertama kali menginstal APK di luar Play Store, izinkan opsi **Instal aplikasi tidak dikenal** untuk browser/File Manager Anda.

## Kelebihan Versi APK Ini

- Berjalan penuh secara **offline** tanpa browser dan tanpa address bar.
- Data gaji & arsip bulanan tersimpan terpisah dari cache browser Chrome.
- Tombol **Unduh Slip Gaji (PDF/PNG)**, **Unduh Laporan Selisih**, **Ekspor CSV**, dan **Cadangan JSON** otomatis tersimpan ke folder `Documents/KalkulatorGajiKu` di HP serta mendukung menu bagikan Android.
- Tombol **Back** Android bekerja natural (menutup pop-up / kembali ke tab Ringkasan sebelum keluar aplikasi).
