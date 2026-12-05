# 📱 101 Matik — Mobil Uygulama & Monetizasyon Altyapı Rehberi

Bu doküman, 101 Matik projesini **Android (Google Play)** ve **iOS (App Store)** mağazalarına çıkarırken kullanacağınız hazır altyapıyı ve Firebase veri şemasını özetler.

---

## 1. Hızlı Yol: Capacitor ile Android & iOS Uygulaması Derleme

Proje kökünde `package.json`, `capacitor.config.json` ve `mobile-bridge.js` dosyaları hazırdır.

```bash
# 1. Bağımlılıkları kurun
npm install

# 2. Android ve/veya iOS projelerini oluşturun
npm run mobile:init:android
npm run mobile:init:ios

# 3. Web dosyalarını native projelere senkronize edin
npm run mobile:sync

# 4. Android Studio veya Xcode'da açıp derleyin
npm run mobile:android
```

### Hazır Native Özellikler (`mobile-bridge.js`)
- **Platform Algılama:** Web, Capacitor Android/iOS ve Android/iOS WebView ortamlarını otomatik tanır.
- **Safe Area Desteği:** Çentikli ekranlar (iPhone/Android) için `env(safe-area-inset-*)` hazır.
- **Ekran Açık Tutma (Wake Lock):** Oyun masasındayken ekranın kapanmasını engeller.
- **Haptik Titreşim & Native Paylaşım:** El hesaplamada titreşim, masa davetinde sistem paylaşım menüsü açılır.
- **Android Donanım Geri Tuşu:** Açık modal → çekmece → sayfa → odadan çıkış sırasıyla çalışır.
- **Zorunlu Güncelleme (Force Update):** Admin panelden `minVersion` yükselttiğinizde eski mobil sürümlerde güncelleme ekranı çıkar.
- **AdMob Köprüsü:** Native uygulamada Web AdSense otomatik gizlenir ve Admin panelden girilen AdMob Banner / Interstitial (Geçiş) ID'leri devreye girer.

---

## 2. Alternatif: Flutter / React Native ile Native İstemci Geliştirme

Eğer ileride sıfırdan Flutter veya React Native uygulaması yazmak isterseniz aynı Firebase Realtime Database şemasını paylaşabilirsiniz:

```
/config
  /monetization
    enabled: boolean
    adsense: { enabled, publisherId, autoAds }
    admob: {
      enabled, testMode, interstitialEveryRounds,
      androidAppId, iosAppId,
      androidBannerId, iosBannerId,
      androidInterstitialId, iosInterstitialId
    }
    slots: { lobby_top, lobby_mid, game_bottom, rules_mid }
  /mobile
    latestVersion, minVersion, forceUpdate, updateMessage,
    showAppBanner, androidStoreUrl, iosStoreUrl, apkUrl, deepLinkScheme
  /site
    brandName, tagline, contactEmail,
    announcementEnabled, announcementText, announcementUrl,
    maintenanceMode, maintenanceMessage
  /adminAuth
    passwordHash (SHA-256)

/lobiler/{roomId}
  /meta: { name, code, mode, password, createdAt, createdBy }
  /state: { screen, mode, startTime, roomName, roomCode, players[4], totals[4], history[], archives[], currentRound, adisyon }
  /onlineUsers/{connId}: { name, device, time }
  /chat/{msgId}: { from, text, ts }

/roomCodes/{6CharCode}: { roomId, createdAt }
/onlineUsers/{connId}: { name, device, platform, time }
/analytics/ads/totals/{slotId}: { impressions, clicks }
```

---

## 3. Google AdSense & AdMob Yayına Alma Kontrol Listesi

1. **Yönetici Paneli İlk Kurulum:** `admin.html` sayfasını açıp yönetici şifrenizi belirleyin.
2. **AdSense Başvurusu:**
   - Sitenizde **Gizlilik Politikası**, **Kullanım Koşulları**, **Hakkımızda & İletişim** ve **101 Kuralları** sayfaları ve **Çerez Onay Çubuğu** hazır olarak eklendi.
   - AdSense hesabınız onaylandığında Admin Panel → **Reklam & AdSense** sekmesinden `ca-pub-...` Publisher ID'nizi ve slot ID'lerinizi girin.
   - Panelin ürettiği `ads.txt` satırını proje kökündeki `ads.txt` dosyasına yapıştırıp yayınlayın.
3. **AdMob (Mobil):**
   - Admin Panel → **Mobil & AdMob** sekmesinden Android/iOS App ID ve reklam birimi ID'lerini girin.
   - Yayın öncesi test ederken **Test Modu**'nu açık bırakın, mağazaya çıkmadan kapatın.
4. **Firebase Security Rules (Önerilen):**
   - Üretimde `config/adminAuth` ve `config/*` yazma yetkilerini Firebase Auth ile kısıtlamanız önerilir.
