# 🔒 101 Matik — Güvenlik & Google Play Yayın Rehberi

## 1. Uygulanan Güvenlik Önlemleri

### Web & İstemci Güvenliği
- **Şifreli Masa Koruması:** Masa şifreleri artık düz metin olarak değil, oda ID'sine bağlı **SHA-256 hash** (`passwordHash`) olarak saklanır.
- **XSS & Kod Enjeksiyonu Koruması:**
  - Tüm kullanıcı girdileri (oyuncu adları, masa adları, sohbet mesajları, duyurular) `escapeHtml()` ile temizlenir.
  - Hesap makinesindeki `eval()` tamamen kaldırılıp güvenli aritmetik ayrıştırıcıya geçirildi.
  - Dış bağlantılar (`announcementUrl`, mağaza/sponsor URL'leri) `isSafeUrl()` ile doğrulanır (`javascript:` protokolü engellenir).
  - Özel HTML reklam alanları ana DOM yerine izole edilmiş `sandbox` `<iframe>` içinde çalıştırılır.
- **Hız Sınırlama (Rate Limiting) & Brute-Force Koruması:**
  - Masa kurma (10 sn), sohbet mesajı (1.5 sn) hız sınırlamaları aktif.
  - Admin panelinde 5 hatalı giriş sonrası 60 saniyelik kilit devreye girer.
- **Yönetici İzolasyonu:** `admin.html` kamuya açık alt menüden kaldırıldı, `noindex, nofollow` ve `no-referrer` başlıkları eklendi, mobil uygulama paketine (`www/`) kesinlikle dahil edilmez.

### Android & Google Play Güvenliği
- **Target SDK 35 (Android 15):** Google Play 2025/2026 zorunlu hedef sürümü.
- **HTTPS Zorunluluğu:** `network_security_config.xml` ile `cleartextTrafficPermitted="false"`, `allowMixedContent: false`, `webContentsDebuggingEnabled: false`.
- **Kod Küçültme & Karartma (R8/ProGuard):** Release derlemelerinde `minifyEnabled true` ve `shrinkResources true` aktif.
- **Minimum İzin Prensibi:** Yalnızca `INTERNET`, `ACCESS_NETWORK_STATE` ve AdMob için Google Play'in gerektirdiği `com.google.android.gms.permission.AD_ID` izni tanımlı.
- **İmzalama Güvenliği:** Keystore bilgileri `.gitignore` içindeki `android/keystore.properties` dosyasından okunur; hiçbir gizli anahtar Git deposuna girmez.

---

## 2. Üretim Öncesi Zorunlu 3 Dakikalık Firebase Adımı

> **Önemli:** İstemci tarafı güvenlik önlemleri tek başına yeterli değildir; veritabanı yazma yetkilerinin **Firebase sunucu tarafında** kilitlenmesi gerekir.

1. **Firebase Console → Authentication → Sign-in method** menüsünden **Email/Password** seçeneğini aktif edin ve kendinize bir yönetici hesabı oluşturun.
2. Oluşturduğunuz kullanıcının **UID** değerini kopyalayın.
3. **Firebase Console → Realtime Database → Data** sekmesinde `/admins/<SIZIN_UID>: true` kaydını ekleyin.
4. **Realtime Database → Rules** sekmesine proje kökündeki `database.rules.json` içeriğini yapıştırıp **Publish** butonuna basın.
5. Artık `/admin.html` adresinden **Firebase Auth** sekmesiyle tam sunucu doğrulamalı giriş yapabilirsiniz.

---

## 3. Google Play Store Yayın Kontrol Listesi

1. **Upload Keystore Oluşturma (Tek Seferlik):**
   ```bash
   keytool -genkey -v -keystore 101matik-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias 101matik
   ```
2. **`android/keystore.properties` Dosyasını Oluşturun (Git'e eklemeyin!):**
   ```properties
   storeFile=../101matik-upload.jks
   storePassword=KEYSTORE_SIFRENIZ
   keyAlias=101matik
   keyPassword=ANAHTAR_SIFRENIZ
   ```
3. **AdMob Üretim App ID'sini Girin:**
   - `android/app/src/main/AndroidManifest.xml` içindeki `com.google.android.gms.ads.APPLICATION_ID` değerini kendi AdMob Android App ID'niz (`ca-app-pub-XXXX~YYYY`) ile değiştirin.
4. **Google Play App Bundle (`.aab`) Derleyin:**
   ```bash
   npm run android:aab
   ```
   Çıktı dosyası: `android/app/build/outputs/bundle/release/app-release.aab`
5. **Google Play Console Formları:**
   - **Gizlilik Politikası URL:** `https://mskus.github.io/okey-101/?page=privacy`
   - **Reklam Beyanı:** "Evet, uygulamam reklam içeriyor" (AdMob).
   - **Veri Güvenliği (Data Safety):** Uygulama hesapsız çalışır; yalnızca seçilen takma ad, masa skorları/sohbeti (geçici, 12 saat sonra silinir) ve AdMob reklam kimliği (`AD_ID`) kullanılır.
   - **İçerik Derecelendirmesi:** Gerçek parayla kumar/bahis yoktur; yalnızca fiziksel 101 Okey oyunu için skor/yazboz yardımcı aracıdır.
