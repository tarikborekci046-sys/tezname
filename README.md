# Tezname — Akademik Tez Atölyesi

**Tezname**, daha önce hiç tez yazmamış üniversite öğrencileri için hazırlanmış, Türkçe bir tez hazırlama sitesidir. Öğrenciyi "henüz konum bile yok" noktasından teslim edilecek, biçim kurallarına uygun bir teze kadar adım adım yönlendirir. Kurulum, sunucu ya da derleme gerektirmez; yalnızca HTML, CSS ve saf JavaScript ile çalışır. Tüm veriler tarayıcıda (localStorage) saklanır, hiçbir sunucuya gönderilmez.

## Yeni başlayanlar için neler var?

- **Başlangıç Sihirbazı:** Site ilk kez açıldığında kendiliğinden açılır. "Tez yazmak gözünü korkutmasın. 4 kısa soruyla sana özel yol haritanı hazırlayalım." diyerek tez düzeyini, alanı, öğrencinin şu an nerede olduğunu, adını ve teslim süresini sorar. Sonunda tez bilgilerini ayarlar, uygun bölüm listesini yükler ve öğrenciyi "Şimdi Yapman Gereken Tek Şey" kartına götürür. Sol menüdeki düğmeyle istediğin zaman yeniden açılabilir.
- **1. Neredeyim?** Sıradaki tek işi gösteren büyük kart, basit ilerleme çubuğu ve her adımı günlük dille anlatan 8 adımlık yol haritası.
- **2. Konu Bul & Netleştir:** Üç soruluk konu oluşturucu (ilgi alanı + kim/ne incelenecek + ne merak ediliyor). 4 tez başlığı önerisi ve araştırma soruları üretir; "Bunu Tez Konum Yap" düğmesi başlığı kaydeder. Ayrıca "İyi bir tez konusu nasıl anlaşılır?" için 4 maddelik kontrol listesi.
- **3. Planla & Özet Çıkar:** Her kutuda sade bir açıklama, "Hazır Başlangıç Cümlesi Ekle" düğmesi ve "Örnek Gör" seçeneği. Özet ve Abstract için 150–300 kelime göstergesi ve anahtar kelimeler.
- **4. Bölüm Bölüm Yaz:** Her bölüm için "Bu bölümde tam olarak ne yazmalısın?" rehberi ve boş sayfayla kalmamak için "Taslak Başlangıç Ekle" düğmesi. Bölüm ekleme, yeniden adlandırma, sıralama, silme ve kelime hedefi. "Word Olarak İndir" ve "Markdown Olarak İndir" düğmeleri.
- **5. Kaynakça Ekle:** APA 7 (varsayılan), IEEE, MLA 9 ve Chicago. Her kutunun altında ne yazılacağını anlatan açıklamalar, canlı metin içi atıf ve kaynakça önizlemesi, "Kaynakça neden önemli ve metin içi atıf nereye konur?" bilgi kutusu, arama, düzenleme, .txt ve BibTeX (.bib) çıktısı.
- **6. Teslim Öncesi Kontrol:** Sade dille yazılmış kontrol listesi; her maddenin altında "Nasıl yapılır?" açıklaması (çoğu Word adımlarıyla). Kategori ve genel hazırlık göstergeleri, okula özel kural ekleme.
- **7. Sıfırdan Tez Rehberi:** Aranabilir sık sorulan sorular ve mini sözlük (tez nedir, literatür taraması, intihal/Turnitin, nitel mi nicel mi, savunma jürisi vb.) ve tek tıkla kopyalanan hazır e-posta şablonları (tanışma/konu önerisi, taslak gönderme, toplantı talebi).
- **Araçlar & Yedekleme:** Pomodoro zamanlayıcısı (25/5 ve 50/10), günlük kelime hedefi, JSON yedek indirme ve geri yükleme, "Örnek Tez Yükle", başlangıç sihirbazı ve sıfırlama.
- Açık / koyu tema ve mobil uyumlu tasarım.

## Dosyalar

| Dosya | Açıklama |
| --- | --- |
| `index.html` | Sitenin ana sayfası |
| `styles.css` | Tasarım ve tema stilleri |
| `app.js` | Uygulama mantığı |
| `.nojekyll` | GitHub Pages'in dosyaları Jekyll ile işlemesini engeller |
| `README.md` | Bu dosya |

## GitHub Pages ile Yayınlama (Adım Adım)

### 1. GitHub hesabı ve depo oluşturma
1. [github.com](https://github.com) adresine git ve hesabına giriş yap (hesabın yoksa ücretsiz oluşturabilirsin).
2. Sağ üstteki **+** simgesine tıklayıp **New repository** seçeneğini seç.
3. **Repository name** alanına bir ad yaz, örneğin `tezname`.
4. Depoyu **Public** olarak işaretle. (Ücretsiz hesaplarda GitHub Pages için deponun herkese açık olması gerekir.)
5. "Add a README file" kutusunu **işaretleme**; dosyaları kendin yükleyeceksin.
6. **Create repository** düğmesine tıkla.

### 2. Dosyaları yükleme
1. `tezname-github-pages.zip` dosyasını bilgisayarında bir klasöre çıkart (sağ tık → **Tümünü ayıkla**).
2. GitHub'daki depo sayfasında **Add file → Upload files** seçeneğine tıkla. Depo boşsa "uploading an existing file" bağlantısını da kullanabilirsin.
3. Çıkarttığın klasörün **içindeki** dosyaları (`index.html`, `styles.css`, `app.js`, `README.md` ve `.nojekyll`) sürükleyip bırak. Klasörün kendisini değil, içindeki dosyaları yükle; `index.html` deponun ana dizininde olmalı.
4. `.nojekyll` gizli dosya olduğu için görünmeyebilir. Windows'ta Dosya Gezgini'nde **Görünüm → Göster → Gizli öğeler** seçeneğini aç. Bu dosya olmadan da site genellikle çalışır.
5. Sayfanın altındaki **Commit changes** düğmesine tıkla.

### 3. GitHub Pages'i açma
1. Deponun üst menüsünden **Settings** (Ayarlar) sekmesine gir.
2. Sol menüde **Pages** seçeneğine tıkla.
3. **Build and deployment** bölümünde **Source** olarak **Deploy from a branch** seçeneğini seç.
4. **Branch** kısmında `main` dalını ve klasör olarak **/ (root)** seçeneğini seçip **Save** düğmesine tıkla.
5. Birkaç dakika bekle ve sayfayı yenile. Üstte sitenin adresi görünecek:
   `https://<kullanici-adiniz>.github.io/tezname/`

### 4. Güncelleme
Dosyalarda değişiklik yaptığında aynı şekilde **Add file → Upload files** ile yükleyip **Commit changes** demen yeterli. Site birkaç dakika içinde güncellenir.

## Bilgisayarda Açma

- `index.html` dosyasına çift tıklayarak doğrudan tarayıcıda açabilirsin (`file://`).
- İstersen yerel bir sunucu da kullanabilirsin. Klasörün içindeyken:
  - Python ile: `python -m http.server 8000` → tarayıcıda `http://localhost:8000`
  - Node.js ile: `npx serve .`

## Veriler Hakkında

- Tüm veriler yalnızca kullanılan tarayıcıda saklanır. Farklı bir tarayıcı veya cihaz kullanıldığında veriler otomatik olarak taşınmaz.
- Tarayıcı verilerini temizlemeden önce **Araçlar & Yedekleme** bölümünden **Yedeği İndir (JSON)** ile yedek al. Aynı bölümdeki **Yedekten Geri Yükle (JSON)** ile yedeği geri yükleyebilirsin.
- Siteyi denemek isteyenler **Örnek Tez Yükle** düğmesiyle dolu bir örnek tez üzerinde tüm özellikleri gezebilir.

## Not

Kontrol listesi ve atıf biçimleri genel akademik kurallara göre hazırlanmıştır. Üniversitenin veya enstitünün tez yazım kılavuzundaki özel kurallar her zaman esas alınmalıdır.
