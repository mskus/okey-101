# 🚀 101 Matik — AdSense, AdMob, Alan Adı & SEO (Google / Yandex / Bing) Rehberi

---

## 1. Web Sitesi Reklamları vs Google Play Uygulama Reklamları

**Kritik Google Politikası:**
- **Web Sitesi (`index.html`, `kurallar.html`):** **Google AdSense** kullanılır (`ads.txt`).
- **Google Play Android / iOS Uygulaması:** **Google AdMob** kullanılır (`app-ads.txt`).
- **WebView / Mobil Uygulama içinde Google AdSense göstermek KESİNLİKLE YASAKTIR** ve her iki hesabın da askıya alınmasına yol açar.

**Projemizde bu ayrım otomatik çalışır:**
- Kullanıcı siteyi tarayıcıdan açtığında `ads.js` **Google AdSense** (veya Admin panelden girdiğiniz özel sponsor banner'ı) gösterir.
- Kullanıcı Google Play'den indirdiği Android/iOS uygulamasını açtığında `ads.js` web reklamlarını otomatik gizler ve `mobile-bridge.js` üzerinden native **Google AdMob** (Banner + Geçiş + Ödüllü) reklamlarını gösterir.
- İkisini de tek yerden **`admin.html`** üzerinden yönetebilirsiniz (`Web Reklam (AdSense)` ve `Mobil & AdMob` sekmeleri).

---

## 2. GitHub Pages'teyim — Alan Adı (Domain) Almam Gerekiyor mu?

**Evet, Google AdSense onayı ve en yüksek SEO performansı için özel bir alan adı (örn. `101matik.com` veya `101matik.com.tr`) almanız gerekir.**

- **Neden?** Google AdSense, `mskus.github.io/okey-101/` gibi alt klasörlü ücretsiz GitHub Pages adreslerini **kabul etmez**; kök alan adı (`https://101matik.com`) ister.
- **Barındırma (Hosting) Ücreti Ödemezsiniz!** Sadece yıllık ~₺250–₺450 tutarında bir alan adı alıp **ücretsiz GitHub Pages**'e bağlayabilirsiniz:
  1. Alan adı sağlayıcınızdan (Cloudflare, Namecheap, Natro, Turhost vb.) DNS ayarlarına 4 adet GitHub Pages `A` kaydı ekleyin:
     - `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
     - `www` için `CNAME` → `mskus.github.io`
  2. GitHub Repo → **Settings → Pages → Custom domain** alanına alan adınızı yazın ve **Enforce HTTPS** seçeneğini açın.
  3. Admin Panel → **SEO & Alan Adı** sekmesine yeni alan adınızı girip üretilen `robots.txt`, `sitemap.xml`, `ads.txt` ve `app-ads.txt` dosyalarını güncelleyin.

---

## 3. Google, Yandex ve Bing'de Öne Çıkma Adımları

Projeye aşağıdaki teknik SEO altyapısı eksiksiz olarak eklendi:
- `robots.txt` (Google, Bing ve Yandex `Clean-param` uyumlu)
- `sitemap.xml` (Ana sayfa + `kurallar.html` + `gizlilik.html`)
- `index.html` & `kurallar.html` içinde **Schema.org JSON-LD** (`WebApplication`, `Article`, `BreadcrumbList`, `FAQPage`)
- Open Graph, Twitter Card, `canonical`, `hreflang="tr"` ve `<noscript>` tarayıcı içeriği
- Statik, indekslenebilir içerik sayfaları (`kurallar.html`, `gizlilik.html`)

### Arama Motorlarına Kayıt (Ücretsiz — 5 Dakika)
1. **Google Search Console:** https://search.google.com/search-console → Sitenizi ekleyin → Doğrulama kodunu `index.html` içine yapıştırın → **Site Haritaları** bölümünden `sitemap.xml` gönderin.
2. **Bing Webmaster Tools:** https://www.bing.com/webmasters → Google Search Console hesabınızla tek tıkla içe aktarabilirsiniz!
3. **Yandex Webmaster:** https://webmaster.yandex.com → Sitenizi ekleyip doğrulama meta etiketini ekleyin ve `sitemap.xml` gönderin.
4. **Google Analytics 4 (GA4):** Ölçüm kimliğinizi (`G-XXXXXXXXXX`) Admin Panel → **SEO & Alan Adı** sekmesine yazın; sitede otomatik aktif olur.
