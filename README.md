# Tezname

Üniversite öğrencileri için hazırlanmış, Türkçe bir **tez hazırlama asistanı** web sitesidir. Kurulum, sunucu ya da derleme gerektirmez; yalnızca HTML, CSS ve saf JavaScript ile çalışır. Tüm verileriniz tarayıcınızda (localStorage) saklanır, hiçbir sunucuya gönderilmez.

## Özellikler

- **Genel Bakış & Yol Haritası:** Tez bilgileri (başlık, öğrenci, danışman, üniversite/enstitü, tez düzeyi, hedef teslim tarihi), teslime kalan gün, genel ilerleme, toplam kelime ve kaynak sayısı kartları; 8 aşamalı, görev eklenebilen etkileşimli yol haritası.
- **Tez İskeleti & Yazım Atölyesi:** Sosyal Bilimler, Fen & Mühendislik ve Sağlık Bilimleri için hazır bölüm şablonları; bölüm ekleme, yeniden adlandırma, sıralama ve silme; bölüm başına kelime hedefi; biçimlendirmeli yazım editörü ve canlı kelime/karakter/sayfa sayacı; taslağı **Word (.doc)** ve **Markdown (.md)** olarak indirme.
- **Kaynakça & Atıf Oluşturucu:** APA 7, IEEE, MLA 9 ve Chicago stilleri; Kitap, Akademik Makale, YÖK Tez, Web Sayfası ve Bildiri türleri; canlı metin içi atıf ve kaynakça önizlemesi, kopyalama, arama, alfabetik sıralama, **.txt** ve **BibTeX (.bib)** dışa aktarma.
- **Araştırma Tasarımı & Özet Yardımcısı:** Problem cümlesi, amaç, önem, araştırma soruları, hipotezler, yöntem ve sınırlılıklar için yönlendirmeli kartlar; Özet ve Abstract editörleri (ideal 150–300 kelime göstergesi) ve anahtar kelime etiketleri.
- **YÖK & Enstitü Biçimsel Kontrol Listesi:** Sayfa düzeni, yazı tipi, sayfa numaralandırma, ön sayfalar, intihal raporu, etik kurul ve savunma/ciltleme kategorileri; kategori ve genel hazırlık göstergeleri; enstitüye özel kural ekleme.
- **Pomodoro & Yedekleme:** 25/5 ve 50/10 modlu yazma zamanlayıcısı, oturum sayacı, günlük kelime hedefi; JSON yedek indirme ve geri yükleme.
- Açık / koyu tema, mobil uyumlu tasarım, **Örnek Tez Yükle** ve **Sıfırla** düğmeleri.

## Dosyalar

| Dosya | Açıklama |
| --- | --- |
| `index.html` | Sitenin ana sayfası |
| `styles.css` | Tasarım ve tema stilleri |
| `app.js` | Uygulama mantığı |
| `.nojekyll` | GitHub Pages'in dosyaları Jekyll ile işlememesini sağlar |
| `README.md` | Bu dosya |

## GitHub Pages ile Yayınlama (Adım Adım)

### 1. GitHub hesabı ve depo oluşturma
1. [github.com](https://github.com) adresine gidin ve hesabınıza giriş yapın (hesabınız yoksa ücretsiz oluşturabilirsiniz).
2. Sağ üstteki **+** simgesine tıklayıp **New repository** seçeneğini seçin.
3. **Repository name** alanına bir ad yazın, örneğin `tezname`.
4. Depoyu **Public** olarak işaretleyin. (Ücretsiz hesaplarda GitHub Pages için deponun herkese açık olması gerekir.)
5. "Add a README file" kutusunu **işaretlemeyin**; dosyaları kendiniz yükleyeceksiniz.
6. **Create repository** düğmesine tıklayın.

### 2. Dosyaları yükleme
1. `tezname-github-pages.zip` dosyasını bilgisayarınızda bir klasöre çıkartın (sağ tık → **Tümünü ayıkla**).
2. GitHub'daki depo sayfasında **Add file → Upload files** seçeneğine tıklayın. Depo boşsa "uploading an existing file" bağlantısını da kullanabilirsiniz.
3. Çıkarttığınız klasörün **içindeki** dosyaları (`index.html`, `styles.css`, `app.js`, `README.md` ve `.nojekyll`) sürükleyip bırakın. Klasörün kendisini değil, içindeki dosyaları yükleyin; `index.html` deponun ana dizininde olmalıdır.
4. `.nojekyll` dosyası gizli dosya olduğu için görünmeyebilir. Windows'ta Dosya Gezgini'nde **Görünüm → Göster → Gizli öğeler** seçeneğini açın. Bu dosya olmadan da site genellikle çalışır.
5. Sayfanın altındaki **Commit changes** düğmesine tıklayın.

### 3. GitHub Pages'i açma
1. Deponun üst menüsünden **Settings** (Ayarlar) sekmesine girin.
2. Sol menüde **Code and automation** başlığı altındaki **Pages** seçeneğine tıklayın.
3. **Build and deployment** bölümünde **Source** olarak **Deploy from a branch** seçeneğini seçin.
4. **Branch** kısmında `main` dalını ve klasör olarak **/ (root)** seçeneğini seçip **Save** düğmesine tıklayın.
5. Birkaç dakika bekleyin ve sayfayı yenileyin. Üstte sitenizin adresi görünecektir:
   `https://<kullanici-adiniz>.github.io/tezname/`

### 4. Güncelleme
Dosyalarda değişiklik yaptığınızda aynı şekilde **Add file → Upload files** ile yükleyip **Commit changes** demeniz yeterlidir. Site birkaç dakika içinde güncellenir.

## Bilgisayarda Açma

- `index.html` dosyasına çift tıklayarak doğrudan tarayıcıda açabilirsiniz (`file://`).
- İsterseniz yerel bir sunucu da kullanabilirsiniz. Klasörün içindeyken:
  - Python ile: `python -m http.server 8000` → tarayıcıda `http://localhost:8000`
  - Node.js ile: `npx serve .`

## Verileriniz Hakkında

- Tüm veriler yalnızca kullandığınız tarayıcıda saklanır. Farklı bir tarayıcı veya cihaz kullandığınızda veriler otomatik olarak taşınmaz.
- Tarayıcı geçmişini/site verilerini temizlemeden önce **Pomodoro & Yedekleme** bölümünden **Yedeği İndir (JSON)** ile yedek alın. Aynı bölümdeki **Yedekten Geri Yükle (JSON)** ile yedeği geri yükleyebilirsiniz.
- Siteyi ilk kez açanlar **Örnek Tez Yükle** düğmesiyle dolu bir örnek tez üzerinde tüm özellikleri deneyebilir.

## Not

Biçimsel kontrol listesi ve atıf biçimleri genel akademik kurallara göre hazırlanmıştır. Üniversitenizin veya enstitünüzün tez yazım kılavuzundaki özel kuralları her zaman esas alın.
