# 📱 101 Matik — Google Play Console Mağaza Metinleri & Yayın Paketi

Bu klasördeki tüm görseller Google Play Console'un zorunlu piksel boyutlarına tam uyumludur.

---

## 1. Mağaza Girişi (Store Listing — Türkçe)

- **Uygulama Adı (Maks. 30 karakter):**
  `101 Matik: Canlı 101 Yazboz`

- **Kısa Açıklama (Maks. 80 karakter):**
  `Arkadaşlarınla canlı senkronize 101 Okey yazboz, otomatik x2/x4 hesap ve adisyon`

- **Tam Açıklama:**
```text
Kağıt kalem ve hesap karmaşasına son! 101 Matik ile masadaki 4 arkadaş aynı anda kendi telefonundan bağlanıp 101 Okey skorlarını, cezaları ve masa adisyonunu canlı olarak takip edebilir.

✨ ÖNE ÇIKAN ÖZELLİKLER
• Canlı Çoklu Masa Senkronizasyonu: Masayı kurun, 6 haneli masa kodunu veya QR kodu paylaşın; herkes kendi ekranından anlık skorları görsün.
• Otomatik x2 ve x4 Çarpan Hesaplama: Normal (-101), Joker (-202), Elden (-202), Elden+Joker (-404) ve Çift giden oyuncuların çarpanları sıfır hatayla hesaplanır.
• Tekli ve Eşli Oyun Modu: 1-2 / 3-4 takım renkleri, takım toplamı, fark göstergesi ve MVP liderlik takibi.
• Entegre Masa Adisyonu: Çay, kahve, tost, su gibi siparişleri anlık tutun; birim fiyatları dilediğiniz gibi düzenleyin.
• Dahili Hesap Makinesi & Geri Al (Undo): Yanlış girilen eli tek dokunuşla geri alın veya geçmişten düzenleyin.
• 101 Okey Kuralları Rehberi: Anlaşmazlıkları anında çözen ceza ve puanlama tablosu.
• Gece & Gündüz Teması: Kafe veya ev ortamına uygun yüksek okunaklı tasarım ve ekranı açık tutma desteği.
• Ücretsiz ve Üyeliksiz: Hesap açmadan, şifreli veya herkese açık masa kurup saniyeler içinde başlayın.

Not: 101 Matik yalnızca fiziksel ortamda oynanan 101 Okey oyunları için skor ve hesap takip aracıdır. Gerçek parayla kumar veya bahis oynatılmaz.
```

---

## 2. Hazır Mağaza Görselleri (`play-store/` klasörü)

| Alan | Dosya | Boyut |
|---|---|---|
| Uygulama Simgesi | `play-store/app-icon-512x512.png` | 512 × 512 px |
| Özellik Grafiği (Feature Graphic) | `play-store/feature-graphic-1024x500.png` | 1024 × 500 px |
| Ekran Görüntüsü 1 (Lobi & Kod) | `play-store/screenshot-1-lobi.png` | 1080 × 1920 px |
| Ekran Görüntüsü 2 (Skor & Çarpan) | `play-store/screenshot-2-skor.png` | 1080 × 1920 px |
| Ekran Görüntüsü 3 (Adisyon) | `play-store/screenshot-3-adisyon.png` | 1080 × 1920 px |
| Ekran Görüntüsü 4 (Kurallar & Sohbet) | `play-store/screenshot-4-kurallar.png` | 1080 × 1920 px |

---

## 3. Google Play Console Form Cevapları

- **Kategori:** Oyunlar → Masa (veya Araçlar)
- **Gizlilik Politikası URL:** `https://mskus.github.io/okey-101/gizlilik.html`
- **Reklamlar:** "Evet, uygulamam reklam içeriyor" (Google AdMob)
- **Veri Güvenliği (Data Safety):**
  - Kullanıcı hesabı / kayıt zorunluluğu: **Hayır**
  - Toplanan veriler: Yalnızca geçici masa skor/sohbet verileri (boş kalan masalar 15 dk sonra otomatik silinir) ve reklam gösterimi için Cihaz Kimliği (`AD_ID` — Google AdMob).
  - Veriler aktarım sırasında şifreleniyor mu?: **Evet (HTTPS/TLS)**
- **İçerik Derecelendirmesi:** Gerçek parayla kumar/bahis **Hayır**; şiddet/uygunsuz içerik **Hayır**.
- **Hedef Kitle:** 13 yaş ve üzeri.

---

## 4. Yayın Öncesi Son 2 Adım (AdMob Üretim + İmzalama)

1. Google AdMob panelinden aldığınız **Android App ID**'yi `android/app/src/main/AndroidManifest.xml` içine, **Banner / Geçiş / Ödüllü Reklam Birimi ID**'lerini ise `admin.html` → **Mobil & AdMob** sekmesine girin (yayına alırken **Test Modu**'nu kapatın).
2. `SECURITY_GUIDE.md` dosyasındaki `keytool` komutuyla upload keystore'unuzu oluşturup `android/keystore.properties` dosyasına ekleyin, ardından `npm run android:aab` çalıştırıp oluşan `android/app/build/outputs/bundle/release/app-release.aab` dosyasını Google Play Console'a yükleyin.
