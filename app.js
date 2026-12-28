/* =========================================================
   Tezname — Uygulama Mantığı
   Tüm veriler tarayıcının localStorage alanında saklanır.
   ========================================================= */
(function () {
  'use strict';

  var STORAGE_KEY = 'tezname.veri.v1';
  var LEGACY_STORAGE_KEY = 'tezYardimcisi.veri.v1';
  var THEME_KEY = 'tezname.tema';
  var LEGACY_THEME_KEY = 'tezYardimcisi.tema';
  var WORDS_PER_PAGE = 300;

  /* ---------------- Yardımcılar ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmt(n) {
    try { return Number(n || 0).toLocaleString('tr-TR'); } catch (e) { return String(n || 0); }
  }

  function todayKey() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function debounce(fn, wait) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, wait);
    };
  }

  /* HTML temizleme: yalnızca güvenli biçimlendirme etiketlerine izin verilir */
  var ALLOWED_TAGS = { P: 1, BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, H2: 1, H3: 1, H4: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, DIV: 1, SPAN: 1, SUP: 1, SUB: 1 };
  var DROP_TAGS = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, NOSCRIPT: 1, TEMPLATE: 1, SVG: 1, MATH: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1 };

  function sanitizeHTML(html) {
    var doc = new DOMParser().parseFromString('<!DOCTYPE html><body>' + String(html || ''), 'text/html');
    (function walk(node) {
      var children = Array.prototype.slice.call(node.childNodes);
      children.forEach(function (child) {
        if (child.nodeType === 1) {
          var tag = child.tagName.toUpperCase();
          if (DROP_TAGS[tag]) { child.remove(); return; }
          walk(child);
          if (!ALLOWED_TAGS[tag]) {
            while (child.firstChild) node.insertBefore(child.firstChild, child);
            child.remove();
          } else {
            Array.prototype.slice.call(child.attributes).forEach(function (a) { child.removeAttribute(a.name); });
          }
        } else if (child.nodeType === 8) {
          child.remove();
        }
      });
    })(doc.body);
    return doc.body.innerHTML;
  }

  function htmlToText(html) {
    var doc = new DOMParser().parseFromString('<!DOCTYPE html><body>' + String(html || ''), 'text/html');
    $$('br', doc.body).forEach(function (br) { br.replaceWith(doc.createTextNode('\n')); });
    $$('p, div, h2, h3, h4, li, blockquote', doc.body).forEach(function (el) { el.appendChild(doc.createTextNode('\n')); });
    return (doc.body.textContent || '').replace(/\u00a0/g, ' ');
  }

  function countWords(text) {
    var t = String(text || '').trim();
    if (!t) return 0;
    return t.split(/\s+/).filter(function (w) { return /[\p{L}\p{N}]/u.test(w); }).length;
  }

  function chapterWords(ch) { return countWords(htmlToText(ch.content)); }

  /* ---------------- Varsayılan veriler ---------------- */
  var ROADMAP_DEF = [
    { title: 'Konu Seçimi', tasks: ['İlgi alanına uygun konu alternatiflerini listele', 'Konunun araştırılabilirliğini ve özgünlüğünü değerlendir', 'Danışmanla konuyu görüş ve kesinleştir'] },
    { title: 'Literatür Taraması', tasks: ['Anahtar kelimeleri belirle', 'Veri tabanlarında (YÖK Tez, TR Dizin, Google Scholar vb.) tarama yap', 'Kaynakları oku ve notlar çıkar', 'Literatür özet tablosunu hazırla'] },
    { title: 'Tez Önerisi', tasks: ['Problem cümlesini ve araştırma sorularını yaz', 'Amaç, önem ve sınırlılıkları belirle', 'Öneri formunu hazırlayıp enstitüye sun'] },
    { title: 'Yöntem / Metodoloji', tasks: ['Araştırma modelini / desenini belirle', 'Evren ve örneklemi tanımla', 'Veri toplama araçlarını hazırla', 'Etik kurul iznini al'] },
    { title: 'Veri Toplama & Analiz', tasks: ['Verileri topla', 'Verileri düzenle ve analize hazırla', 'İstatistiksel / nitel analizi yap', 'Bulguları tablo ve şekillerle sun'] },
    { title: 'Yazım Süreci', tasks: ['Giriş bölümünü yaz', 'Literatür / kuramsal çerçeve bölümünü yaz', 'Yöntem bölümünü yaz', 'Bulgular ve tartışma bölümlerini yaz', 'Sonuç ve önerileri yaz', 'Özet ve Abstract\'ı hazırla'] },
    { title: 'Biçimsel Kontrol', tasks: ['Enstitü tez yazım kılavuzunu incele', 'Sayfa düzeni, yazı tipi ve kaynakçayı kontrol et', 'İntihal raporunu al', 'Danışman geri bildirimlerine göre düzelt'] },
    { title: 'Savunma Hazırlığı', tasks: ['Savunma sunumunu hazırla', 'Olası jüri sorularına hazırlan', 'Prova yap', 'Ciltleme ve teslim işlemlerini tamamla'] }
  ];

  var CHECKLIST_DEF = [
    { title: 'Sayfa Düzeni & Kenar Boşlukları', items: [
      'Sayfa boyutu A4 olarak ayarlandı',
      'Sol kenar boşluğu cilt payı için yeterli (genellikle 3,5–4 cm)',
      'Sağ, üst ve alt kenar boşlukları kılavuza uygun (genellikle 2,5 cm)',
      'Paragraf girintileri ve hizalama (iki yana yaslı) kılavuza uygun',
      'Tablo ve şekiller sayfa sınırları içinde ve ortalanmış'
    ] },
    { title: 'Yazı Tipi & Satır Aralığı', items: [
      'Ana metin yazı tipi ve punto kılavuza uygun (örn. Times New Roman 12 pt)',
      'Satır aralığı kılavuza uygun (genellikle 1,5)',
      'Başlıkların düzeyi, punto ve kalınlıkları tutarlı',
      'Dipnotlar ve tablo/şekil açıklamaları daha küçük punto ile yazıldı',
      'Doğrudan alıntılar kılavuzdaki biçimde gösterildi'
    ] },
    { title: 'Sayfa Numaralandırma', items: [
      'Ön sayfalar küçük Roma rakamlarıyla numaralandırıldı (i, ii, iii…)',
      'Ana metin 1\'den başlayarak Arap rakamlarıyla numaralandırıldı',
      'Sayfa numaralarının konumu (alt orta / sağ üst) kılavuza uygun',
      'Dış kapakta sayfa numarası bulunmuyor'
    ] },
    { title: 'Ön Sayfalar', items: [
      'Dış kapak ve iç kapak sayfası kılavuza uygun hazırlandı',
      'Onay sayfası jüri üyeleri için imza alanlarıyla eklendi',
      'Etik beyan / yemin metni eklendi',
      'Özet ve Abstract sayfaları ile anahtar kelimeler eklendi',
      'İçindekiler listesi güncel sayfa numaralarıyla oluşturuldu',
      'Tablo listesi, şekil listesi ve kısaltmalar listesi (gerekiyorsa) eklendi',
      'Teşekkür ve ithaf sayfaları (isteğe bağlı) düzenlendi'
    ] },
    { title: 'İntihal Raporu', items: [
      'Turnitin / iThenticate benzerlik raporu alındı',
      'Benzerlik oranı enstitünün belirlediği sınırın altında',
      'Rapordaki eşleşmeler incelendi ve gerekli düzeltmeler yapıldı',
      'Tüm doğrudan ve dolaylı alıntılar kaynak gösterilerek belirtildi'
    ] },
    { title: 'Etik Kurul & İzinler', items: [
      'Etik kurul onay belgesi alındı ve teze ek olarak eklendi',
      'Ölçek / anket kullanım izinleri alındı',
      'Kurum uygulama izinleri (okul, hastane vb.) alındı',
      'Katılımcı onam formları toplandı ve kişisel veriler korundu'
    ] },
    { title: 'Savunma & Ciltleme', items: [
      'Danışman onayı ve tez teslim formu tamamlandı',
      'Jüri üyelerine tez, belirlenen süre içinde ulaştırıldı',
      'Savunma tarihi ve salonu enstitüden teyit edildi',
      'Savunma sunumu hazırlandı',
      'Cilt rengi, kapak yazısı ve sırt bilgileri kılavuza uygun',
      'Basılı nüshalar ve elektronik kopya (CD/USB veya sistem yüklemesi) hazırlandı'
    ] }
  ];

  var TEMPLATES = {
    sosyal: { name: 'Sosyal Bilimler', chapters: [
      ['Giriş', 1500], ['Kuramsal Çerçeve ve İlgili Araştırmalar', 5000], ['Yöntem', 2500],
      ['Bulgular', 5000], ['Tartışma', 3000], ['Sonuç ve Öneriler', 1500], ['Kaynakça', 0], ['Ekler', 0]
    ] },
    fen: { name: 'Fen & Mühendislik', chapters: [
      ['Giriş', 1500], ['Literatür Taraması', 4000], ['Materyal ve Yöntem', 3000],
      ['Bulgular ve Tartışma', 6000], ['Sonuçlar ve Öneriler', 1500], ['Kaynaklar', 0], ['Ekler', 0]
    ] },
    genel: { name: 'Genel Şablon', chapters: [
      ['Giriş', 1200], ['Literatür Taraması', 4000], ['Yöntem', 2500],
      ['Bulgular', 4000], ['Tartışma, Sonuç ve Öneriler', 2500], ['Kaynakça', 0], ['Ekler', 0]
    ] },
    saglik: { name: 'Sağlık Bilimleri', chapters: [
      ['Giriş', 1200], ['Genel Bilgiler', 5000], ['Gereç ve Yöntem', 2500],
      ['Bulgular', 4000], ['Tartışma', 3500], ['Sonuç ve Öneriler', 1200], ['Kaynaklar', 0], ['Ekler', 0]
    ] }
  };

  var DESIGN_FIELDS = [
    { key: 'problem', title: 'Problem Cümlesi', guide: 'Araştırmanızın çözmeye çalıştığı temel sorun nedir? Problemi tek ve açık bir cümleyle ifade edin.', ph: 'Örn. Uzaktan eğitim sürecinde üniversite öğrencilerinin akademik başarılarını etkileyen etmenler nelerdir?' },
    { key: 'purpose', title: 'Araştırmanın Amacı', guide: 'Genel amacı ve varsa alt amaçları yazın. “Belirlemek”, “incelemek”, “karşılaştırmak” gibi ölçülebilir fiiller kullanın.', ph: 'Bu araştırmanın genel amacı…' },
    { key: 'importance', title: 'Araştırmanın Önemi', guide: 'Çalışmanız alana, uygulamaya veya politikaya ne katacak? Literatürdeki hangi boşluğu dolduruyor?', ph: 'Bu araştırma, … açısından önemlidir.' },
    { key: 'questions', title: 'Araştırma Soruları', guide: 'Her satıra bir araştırma sorusu yazın. Sorular açık, ölçülebilir ve amacınızla tutarlı olmalı.', ph: '1. …\n2. …' },
    { key: 'hypotheses', title: 'Hipotezler (H0 / H1)', guide: 'Nicel araştırmalarda sıfır hipotezini (H0) ve alternatif hipotezi (H1) birlikte yazın. Nitel araştırmalarda bu alanı boş bırakabilirsin.', ph: 'H0: …\nH1: …' },
    { key: 'method', title: 'Yöntem & Örneklem', guide: 'Araştırma modeli (nicel, nitel, karma), desen, evren ve örneklem, veri toplama araçları ve analiz yöntemini özetleyin.', ph: 'Araştırma, ilişkisel tarama modelinde…' },
    { key: 'limitations', title: 'Sınırlılıklar', guide: 'Çalışmanızın kapsamını sınırlayan zaman, örneklem, ölçme aracı veya yöntem kısıtlarını belirtin.', ph: 'Bu araştırma, … ile sınırlıdır.' }
  ];

  function defaultRoadmap() {
    return ROADMAP_DEF.map(function (s) {
      return { id: uid(), title: s.title, tasks: s.tasks.map(function (t) { return { id: uid(), text: t, done: false }; }) };
    });
  }

  function defaultChecklist() {
    return CHECKLIST_DEF.map(function (c) {
      return { id: uid(), title: c.title, items: c.items.map(function (t) { return { id: uid(), text: t, done: false, custom: false }; }) };
    });
  }

  function defaultState() {
    return {
      version: 1,
      meta: { title: '', student: '', advisor: '', university: '', level: 'Yüksek Lisans', deadline: '' },
      roadmap: defaultRoadmap(),
      chapters: [],
      activeChapterId: null,
      sources: [],
      citationStyle: 'apa',
      design: { problem: '', purpose: '', importance: '', questions: '', hypotheses: '', method: '', limitations: '', ozet: '', abstract: '', keywordsTr: [], keywordsEn: [] },
      checklist: defaultChecklist(),
      pomodoro: { mode: 25, sessionsTotal: 0, sessionsToday: 0, focusMinutes: 0, today: todayKey() },
      daily: { goal: 500, date: todayKey(), baseline: 0 },
      updatedAt: null,
      onboarding: { done: false, dismissed: false, stage: '', field: '' },
      topic: { field: '', who: '', curious: '', ideas: [] }
    };
  }

  /* ---------------- Örnek veri ---------------- */
  function para(t) { return '<p>' + esc(t) + '</p>'; }

  function sampleState() {
    var s = defaultState();
    var d = new Date(); d.setDate(d.getDate() + 74);
    var dl = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    s.meta = {
      title: 'Uzaktan Eğitimin Üniversite Öğrencilerinin Akademik Öz-Yeterlik Algılarına Etkisi',
      student: 'Elif Demir',
      advisor: 'Prof. Dr. Ayşe Yılmaz',
      university: 'Ankara Üniversitesi, Eğitim Bilimleri Enstitüsü',
      level: 'Yüksek Lisans',
      deadline: dl
    };
    var doneCounts = [3, 4, 3, 3, 2, 1, 0, 0];
    s.roadmap.forEach(function (st, i) {
      st.tasks.forEach(function (t, j) { t.done = j < doneCounts[i]; });
    });
    s.roadmap[4].tasks.push({ id: uid(), text: 'Eksik anketleri kontrol et ve hatırlatma gönder', done: true });

    var chapters = [
      ['Giriş', 1500, '<h2>Problem Durumu</h2>' +
        para('Bilgi ve iletişim teknolojilerindeki hızlı gelişim, yükseköğretimde öğrenme-öğretme süreçlerini köklü biçimde dönüştürmüştür. Özellikle son yıllarda yaygınlaşan uzaktan eğitim uygulamaları, öğrencilerin derslere erişim biçimini, öğrenme sorumluluklarını ve akademik beklentilerini yeniden şekillendirmiştir.') +
        para('Akademik öz-yeterlik, bireyin akademik bir görevi başarıyla yerine getirebileceğine ilişkin inancı olarak tanımlanmaktadır. Öz-yeterlik algısı yüksek olan öğrencilerin daha fazla çaba gösterdiği, karşılaştıkları güçlükler karşısında daha ısrarcı olduğu ve akademik başarılarının daha yüksek olduğu birçok araştırmada ortaya konmuştur.') +
        '<h2>Araştırmanın Amacı</h2>' +
        para('Bu araştırmanın amacı, uzaktan eğitim deneyiminin üniversite öğrencilerinin akademik öz-yeterlik algıları üzerindeki etkisini incelemek ve bu etkinin cinsiyet, sınıf düzeyi ve bölüm gibi değişkenlere göre farklılaşıp farklılaşmadığını belirlemektir.') +
        '<h2>Araştırmanın Önemi</h2>' +
        para('Uzaktan eğitimin akademik başarı üzerindeki etkileri sıklıkla incelenmiş olsa da, öğrencilerin kendi öğrenme süreçlerine ilişkin inançlarını nasıl etkilediğine dair bulgular sınırlıdır. Bu çalışma, yükseköğretim kurumlarının uzaktan eğitim süreçlerini öğrenci merkezli biçimde tasarlamasına katkı sağlamayı hedeflemektedir.')],
      ['Kuramsal Çerçeve ve İlgili Araştırmalar', 5000, '<h2>Uzaktan Eğitim</h2>' +
        para('Uzaktan eğitim, öğreten ile öğrenenin zaman ve mekân bakımından birbirinden ayrı olduğu, öğrenmenin teknolojik araçlar aracılığıyla gerçekleştiği planlı bir eğitim biçimidir. Eş zamanlı ve eş zamansız uygulamalar, uzaktan eğitimin iki temel sunum biçimini oluşturur.') +
        para('Uzaktan eğitimin esneklik, erişilebilirlik ve bireysel öğrenme hızına uyum gibi avantajlarının yanı sıra; etkileşim eksikliği, teknik sorunlar ve motivasyon kaybı gibi sınırlılıkları da bulunmaktadır.') +
        '<h2>Öz-Yeterlik Kuramı</h2>' +
        para('Bandura\'nın sosyal bilişsel kuramına göre öz-yeterlik inancı; doğrudan yaşantılar, dolaylı yaşantılar, sözel ikna ve fizyolojik-duygusal durumlar olmak üzere dört temel kaynaktan beslenir. Akademik bağlamda bu kaynaklar, öğrencinin ders başarısı, akran gözlemi ve öğretim elemanı geri bildirimleriyle ilişkilidir.') +
        '<h2>İlgili Araştırmalar</h2>' +
        para('Alanyazında uzaktan eğitim sürecinde öğrencilerin öz-yeterlik algılarını inceleyen çalışmalar, teknik yeterlik, öz-düzenleme becerileri ve sosyal destek gibi değişkenlerin belirleyici olduğunu göstermektedir. Bununla birlikte, Türkiye\'deki üniversite öğrencilerine yönelik karşılaştırmalı çalışmaların sayısı sınırlıdır.')],
      ['Yöntem', 2500, '<h2>Araştırma Modeli</h2>' +
        para('Bu araştırma, nicel araştırma yaklaşımlarından ilişkisel tarama modelinde desenlenmiştir. İlişkisel tarama modeli, iki ya da daha fazla değişken arasındaki ilişkinin varlığını ve derecesini belirlemeyi amaçlar.') +
        '<h2>Evren ve Örneklem</h2>' +
        para('Araştırmanın evrenini, 2025-2026 eğitim-öğretim yılında bir devlet üniversitesinde öğrenim gören lisans öğrencileri oluşturmaktadır. Örneklem, uygun örnekleme yöntemiyle belirlenen 412 öğrenciden oluşmaktadır.') +
        '<h2>Veri Toplama Araçları</h2>' +
        para('Veriler, araştırmacı tarafından hazırlanan Kişisel Bilgi Formu ve Akademik Öz-Yeterlik Ölçeği ile çevrim içi olarak toplanmıştır.')],
      ['Bulgular', 5000, '<h2>Betimsel Bulgular</h2>' +
        para('Katılımcıların akademik öz-yeterlik puanlarının ortalaması incelenmiş ve puanların genel olarak orta düzeyin üzerinde olduğu görülmüştür.') +
        '<h2>Değişkenlere Göre Karşılaştırmalar</h2>' +
        para('Öğrencilerin akademik öz-yeterlik algılarının cinsiyete göre anlamlı biçimde farklılaşıp farklılaşmadığını belirlemek amacıyla bağımsız örneklemler t-testi uygulanmıştır.')],
      ['Tartışma', 3000, para('Elde edilen bulgular, uzaktan eğitim sürecinde düzenli geri bildirim alan öğrencilerin akademik öz-yeterlik algılarının daha yüksek olduğunu göstermektedir. Bu sonuç, alanyazındaki benzer çalışmalarla büyük ölçüde örtüşmektedir.')],
      ['Sonuç ve Öneriler', 1500, ''],
      ['Kaynakça', 0, ''],
      ['Ekler', 0, '']
    ];
    s.chapters = chapters.map(function (c) { return { id: uid(), title: c[0], target: c[1], content: c[2] }; });
    s.activeChapterId = s.chapters[0].id;

    s.sources = [
      { id: uid(), type: 'book', authors: 'Albert Bandura', year: '1997', title: 'Self-efficacy: The exercise of control', publisher: 'W. H. Freeman', city: 'New York', edition: '' },
      { id: uid(), type: 'article', authors: 'Ayşe Yılmaz; Mehmet Kaya', year: '2022', title: 'Uzaktan eğitim sürecinde üniversite öğrencilerinin akademik öz-yeterlik algıları', journal: 'Eğitim ve Bilim', volume: '47', issue: '210', pages: '85-104', doi: '10.15390/EB.2022.11025' },
      { id: uid(), type: 'article', authors: 'Zeynep Arslan; Can Demirtaş; Selin Aydın', year: '2021', title: 'Çevrim içi öğrenme ortamlarında öz-düzenleme ve motivasyon', journal: 'Yükseköğretim Dergisi', volume: '11', issue: '2', pages: '321-336', doi: '' },
      { id: uid(), type: 'thesis', authors: 'Burak Şahin', year: '2020', title: 'Uzaktan eğitim alan üniversite öğrencilerinin akademik motivasyonlarının incelenmesi', thesisType: 'Yüksek Lisans Tezi', thesisUni: 'Gazi Üniversitesi, Eğitim Bilimleri Enstitüsü', thesisNo: '645123', url: 'https://tez.yok.gov.tr' },
      { id: uid(), type: 'web', authors: 'kurum: Yükseköğretim Kurulu', year: '2023', title: 'Yükseköğretimde dijital dönüşüm projesi', site: 'YÖK', url: 'https://www.yok.gov.tr', access: '15 Ekim 2025', doi: '' },
      { id: uid(), type: 'conference', authors: 'Merve Çelik', year: '2023', title: 'Uzaktan eğitimde öğrenci etkileşimi ve akademik başarı', conference: '12. Uluslararası Eğitimde Araştırmalar Kongresi', confPlace: 'Antalya', confPages: '145-158' },
      { id: uid(), type: 'book', authors: 'Şener Büyüköztürk; Ebru Kılıç Çakmak; Özcan Erkan Akgün', year: '2020', title: 'Eğitimde bilimsel araştırma yöntemleri', publisher: 'Pegem Akademi', city: 'Ankara', edition: '28' }
    ];

    s.design = {
      problem: 'Uzaktan eğitim sürecinde üniversite öğrencilerinin akademik öz-yeterlik algıları hangi düzeydedir ve bu algılar çeşitli değişkenlere göre farklılaşmakta mıdır?',
      purpose: 'Bu araştırmanın genel amacı, uzaktan eğitim deneyiminin üniversite öğrencilerinin akademik öz-yeterlik algıları üzerindeki etkisini incelemektir.\nAlt amaçlar:\n1. Öğrencilerin akademik öz-yeterlik düzeylerini belirlemek.\n2. Öz-yeterlik algılarının cinsiyet, sınıf düzeyi ve bölüme göre farklılaşıp farklılaşmadığını incelemek.',
      importance: 'Araştırma, uzaktan eğitim süreçlerinin öğrencilerin öğrenmeye ilişkin inançları üzerindeki etkisini ortaya koyarak yükseköğretim kurumlarına öğrenci destek hizmetlerinin tasarımında yol gösterici olacaktır.',
      questions: '1. Üniversite öğrencilerinin akademik öz-yeterlik algıları hangi düzeydedir?\n2. Öğrencilerin akademik öz-yeterlik algıları cinsiyete göre anlamlı farklılık göstermekte midir?\n3. Öğrencilerin akademik öz-yeterlik algıları sınıf düzeyine göre anlamlı farklılık göstermekte midir?',
      hypotheses: 'H0: Öğrencilerin akademik öz-yeterlik algıları cinsiyete göre anlamlı farklılık göstermez.\nH1: Öğrencilerin akademik öz-yeterlik algıları cinsiyete göre anlamlı farklılık gösterir.',
      method: 'Araştırma, nicel araştırma yaklaşımlarından ilişkisel tarama modelinde yürütülmüştür. Örneklem, uygun örnekleme yöntemiyle seçilen 412 lisans öğrencisinden oluşmaktadır. Veriler Akademik Öz-Yeterlik Ölçeği ile toplanmış; betimsel istatistikler, t-testi ve ANOVA ile analiz edilmiştir.',
      limitations: 'Araştırma, 2025-2026 eğitim-öğretim yılında tek bir devlet üniversitesinde öğrenim gören lisans öğrencileri ve kullanılan ölçme aracının ölçtüğü özelliklerle sınırlıdır.',
      ozet: 'Bu araştırmanın amacı, uzaktan eğitim deneyiminin üniversite öğrencilerinin akademik öz-yeterlik algıları üzerindeki etkisini incelemektir. Araştırma, nicel araştırma yaklaşımlarından ilişkisel tarama modelinde desenlenmiştir. Araştırmanın örneklemini, 2025-2026 eğitim-öğretim yılında bir devlet üniversitesinde öğrenim gören ve uygun örnekleme yöntemiyle belirlenen 412 lisans öğrencisi oluşturmaktadır. Veriler, Kişisel Bilgi Formu ve Akademik Öz-Yeterlik Ölçeği aracılığıyla çevrim içi olarak toplanmıştır. Verilerin analizinde betimsel istatistikler, bağımsız örneklemler t-testi ve tek yönlü varyans analizi kullanılmıştır. Bulgular, öğrencilerin akademik öz-yeterlik algılarının genel olarak orta düzeyin üzerinde olduğunu; düzenli öğretim elemanı geri bildirimi alan öğrencilerin öz-yeterlik puanlarının daha yüksek olduğunu göstermiştir. Akademik öz-yeterlik algılarının cinsiyete göre anlamlı biçimde farklılaşmadığı, ancak sınıf düzeyine göre farklılaştığı belirlenmiştir. Sonuçlar doğrultusunda, uzaktan eğitim süreçlerinde öğrencilere düzenli ve yapıcı geri bildirim verilmesinin ve öz-düzenleme becerilerini destekleyen etkinliklerin artırılmasının yararlı olacağı önerilmektedir. Ayrıca uzaktan eğitim platformlarında etkileşimli tartışma alanlarının oluşturulması ve öğrencilerin teknik destek hizmetlerine kolay erişiminin sağlanması önerilir. Son olarak, öğretim elemanlarına yönelik çevrim içi ölçme ve geri bildirim eğitimlerinin yaygınlaştırılması önerilmektedir.',
      abstract: 'The aim of this study is to examine the effect of distance education experience on the academic self-efficacy perceptions of university students. The study was designed in the relational survey model, one of the quantitative research approaches. The sample consisted of 412 undergraduate students studying at a state university in the 2025-2026 academic year, selected through convenience sampling. Data were collected online using a Personal Information Form and the Academic Self-Efficacy Scale. Descriptive statistics, independent samples t-test and one-way analysis of variance were used in the analysis. The findings showed that the academic self-efficacy perceptions of the students were generally above the moderate level, and that students who received regular feedback from instructors had higher self-efficacy scores. Academic self-efficacy perceptions did not differ significantly by gender, but differed by grade level. Based on the results, it is recommended that regular and constructive feedback be provided to students in distance education processes and that activities supporting self-regulation skills be increased.',
      keywordsTr: ['uzaktan eğitim', 'akademik öz-yeterlik', 'üniversite öğrencileri', 'yükseköğretim'],
      keywordsEn: ['distance education', 'academic self-efficacy', 'university students', 'higher education']
    };

    var checkDone = [4, 3, 2, 3, 0, 3, 0];
    s.checklist.forEach(function (c, i) { c.items.forEach(function (it, j) { it.done = j < checkDone[i]; }); });
    s.checklist[0].items.push({ id: uid(), text: 'Bölüm başlıkları yeni sayfadan başlıyor', done: true, custom: true });

    s.litMatrix = [
      { id: uid(), author: 'Kaya (2020)', aim: 'Uzaktan eğitimde üniversite öğrencilerinin öz-yeterlik algılarını incelemek', method: 'Tarama modeli; 410 üniversite öğrencisi, ölçek', finding: 'Çevrim içi etkileşim arttıkça akademik öz-yeterlik artmaktadır.', contribution: 'Öz-yeterlik ölçeği seçimi için yol gösterici.', example: false },
      { id: uid(), author: 'Demir ve Şahin (2022)', aim: 'Uzaktan eğitim deneyimlerini öğrenci görüşleriyle anlamak', method: 'Nitel; 14 öğrenciyle yarı yapılandırılmış görüşme', finding: 'Teknik sorunlar ve iletişim eksikliği motivasyonu düşürmektedir.', contribution: 'Tartışma bölümünde nicel bulguları açıklamak için kullanılacak.', example: false }
    ];
    s.pomodoro = { mode: 25, sessionsTotal: 14, sessionsToday: 3, focusMinutes: 350, today: todayKey() };
    s.daily = { goal: 600, date: todayKey(), baseline: 0 };
    var total = s.chapters.reduce(function (a, c) { return a + chapterWords(c); }, 0);
    s.daily.baseline = Math.max(0, total - 185);
    return s;
  }

  /* ---------------- Durum yükleme / kaydetme ---------------- */
  var storageOK = true;
  function storageAvailable() {
    try { var k = '__tez_test__'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; }
  }

  function normalize(raw) {
    var d = defaultState();
    if (!raw || typeof raw !== 'object') return d;
    var s = d;
    if (raw.meta && typeof raw.meta === 'object') {
      ['title', 'student', 'advisor', 'university', 'level', 'deadline'].forEach(function (k) {
        if (typeof raw.meta[k] === 'string') s.meta[k] = raw.meta[k];
      });
    }
    if (Array.isArray(raw.roadmap) && raw.roadmap.length) {
      s.roadmap = raw.roadmap.filter(function (st) { return st && typeof st === 'object'; }).map(function (st) {
        return {
          id: st.id || uid(),
          title: String(st.title || 'Aşama'),
          tasks: Array.isArray(st.tasks) ? st.tasks.filter(function (t) { return t && typeof t === 'object'; }).map(function (t) {
            return { id: t.id || uid(), text: String(t.text || ''), done: !!t.done };
          }) : []
        };
      });
    }
    if (Array.isArray(raw.chapters)) {
      s.chapters = raw.chapters.filter(function (c) { return c && typeof c === 'object'; }).map(function (c) {
        return { id: c.id || uid(), title: String(c.title || 'Adsız Bölüm'), target: Math.max(0, parseInt(c.target, 10) || 0), content: sanitizeHTML(c.content || '') };
      });
    }
    s.activeChapterId = raw.activeChapterId || (s.chapters[0] && s.chapters[0].id) || null;
    if (!s.chapters.some(function (c) { return c.id === s.activeChapterId; })) s.activeChapterId = (s.chapters[0] && s.chapters[0].id) || null;
    if (Array.isArray(raw.sources)) {
      s.sources = raw.sources.filter(function (x) { return x && typeof x === 'object'; }).map(function (x) {
        var o = { id: x.id || uid() };
        ['type', 'authors', 'year', 'title', 'publisher', 'city', 'edition', 'journal', 'volume', 'issue', 'pages', 'doi', 'thesisType', 'thesisUni', 'thesisNo', 'url', 'site', 'access', 'conference', 'confPlace', 'confPages'].forEach(function (k) {
          o[k] = typeof x[k] === 'string' ? x[k] : (typeof x[k] === 'number' ? String(x[k]) : '');
        });
        if (['book', 'article', 'thesis', 'web', 'conference'].indexOf(o.type) < 0) o.type = 'book';
        return o;
      });
    }
    if (['apa', 'ieee', 'mla', 'chicago'].indexOf(raw.citationStyle) >= 0) s.citationStyle = raw.citationStyle;
    if (raw.design && typeof raw.design === 'object') {
      ['problem', 'purpose', 'importance', 'questions', 'hypotheses', 'method', 'limitations', 'ozet', 'abstract'].forEach(function (k) {
        if (typeof raw.design[k] === 'string') s.design[k] = raw.design[k];
      });
      ['keywordsTr', 'keywordsEn'].forEach(function (k) {
        if (Array.isArray(raw.design[k])) s.design[k] = raw.design[k].map(String).filter(Boolean);
      });
    }
    if (Array.isArray(raw.checklist) && raw.checklist.length) {
      s.checklist = raw.checklist.filter(function (c) { return c && typeof c === 'object'; }).map(function (c) {
        return {
          id: c.id || uid(), title: String(c.title || 'Kategori'),
          items: Array.isArray(c.items) ? c.items.filter(function (it) { return it && typeof it === 'object'; }).map(function (it) {
            return { id: it.id || uid(), text: String(it.text || ''), done: !!it.done, custom: !!it.custom };
          }) : []
        };
      });
    }
    if (raw.pomodoro && typeof raw.pomodoro === 'object') {
      var p = raw.pomodoro;
      s.pomodoro.mode = p.mode === 50 ? 50 : 25;
      s.pomodoro.sessionsTotal = Math.max(0, parseInt(p.sessionsTotal, 10) || 0);
      s.pomodoro.sessionsToday = Math.max(0, parseInt(p.sessionsToday, 10) || 0);
      s.pomodoro.focusMinutes = Math.max(0, parseInt(p.focusMinutes, 10) || 0);
      if (typeof p.today === 'string') s.pomodoro.today = p.today;
    }
    if (raw.daily && typeof raw.daily === 'object') {
      s.daily.goal = Math.max(0, parseInt(raw.daily.goal, 10) || 0);
      if (typeof raw.daily.date === 'string') s.daily.date = raw.daily.date;
      s.daily.baseline = parseInt(raw.daily.baseline, 10) || 0;
    }
    s.updatedAt = raw.updatedAt || null;
    if (raw.onboarding && typeof raw.onboarding === 'object') {
      s.onboarding = { done: !!raw.onboarding.done, dismissed: !!raw.onboarding.dismissed, stage: String(raw.onboarding.stage || ''), field: String(raw.onboarding.field || '') };
    }
    if (raw.topic && typeof raw.topic === 'object') {
      s.topic = {
        field: String(raw.topic.field || ''), who: String(raw.topic.who || ''), curious: String(raw.topic.curious || ''),
        ideas: Array.isArray(raw.topic.ideas) ? raw.topic.ideas.filter(function (x) { return x && typeof x.title === 'string'; }).map(function (x) {
          return { title: x.title, why: String(x.why || ''), questions: Array.isArray(x.questions) ? x.questions.map(String) : [] };
        }) : []
      };
    }
    normalizeUpgrade(raw, s);
    return s;
  }

  function normalizeUpgrade(raw, s) {
    s.plan = null;
    if (raw && raw.plan && typeof raw.plan === 'object' && typeof raw.plan.topic === 'string' && Array.isArray(raw.plan.stages)) {
      s.plan = raw.plan;
      s.plan.keywords = Array.isArray(s.plan.keywords) ? s.plan.keywords.map(String) : [];
      s.plan.stages = s.plan.stages.filter(function (st) { return st && typeof st === 'object'; }).map(function (st) {
        return { title: String(st.title || ''), goal: String(st.goal || ''), tip: String(st.tip || ''), deliverable: String(st.deliverable || ''), tasks: Array.isArray(st.tasks) ? st.tasks.map(String) : [] };
      });
      ['problem', 'purpose', 'hypotheses', 'method', 'design', 'query', 'field', 'approach'].forEach(function (k) { s.plan[k] = String(s.plan[k] || ''); });
      s.plan.questions = Array.isArray(s.plan.questions) ? s.plan.questions.map(String) : [];
      s.plan.chapterTips = s.plan.chapterTips && typeof s.plan.chapterTips === 'object' ? s.plan.chapterTips : {};
      s.plan.applied = !!s.plan.applied;
    }
    s.litMatrix = null;
    if (raw && Array.isArray(raw.litMatrix)) {
      s.litMatrix = raw.litMatrix.filter(function (r) { return r && typeof r === 'object'; }).map(function (r) {
        var o = { id: r.id || uid(), example: !!r.example };
        ['author', 'aim', 'method', 'finding', 'contribution'].forEach(function (k) { o[k] = typeof r[k] === 'string' ? r[k] : ''; });
        return o;
      });
    }
    s.cxTab = raw && typeof raw.cxTab === 'string' ? raw.cxTab : 'method';
  }

  function loadState() {
    if (!storageOK) return defaultState();
    try {
      var raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return defaultState();
      return normalize(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  var state = null;

  function saveState() {
    state.updatedAt = new Date().toISOString();
    if (typeof renderNextAction === 'function' && $('#nextCard')) { try { renderNextAction(); } catch (e) {} }
    if (storageOK) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
      catch (e) { storageOK = false; toast('Veriler kaydedilemedi. Tarayıcı depolama alanı dolu veya kapalı olabilir.', 'error'); }
    }
    var ind = $('#savedIndicator');
    if (ind) {
      var t = new Date();
      ind.textContent = storageOK ? ('Kaydedildi · ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0')) : 'Otomatik kayıt kullanılamıyor';
    }
  }
  var saveSoon = debounce(saveState, 250);

  /* ---------------- Bildirimler ---------------- */
  function toast(msg, type) {
    var stack = $('#toastStack');
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.setAttribute('role', 'status');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 240);
    }, 3200);
    while (stack.children.length > 4) stack.firstChild.remove();
  }

  /* ---------------- Onay penceresi ---------------- */
  var modalResolve = null;
  var lastFocus = null;
  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      modalResolve = resolve;
      lastFocus = document.activeElement;
      $('#modalTitle').textContent = opts.title || 'Onay';
      $('#modalMessage').textContent = opts.message || '';
      var ok = $('#modalConfirm');
      ok.textContent = opts.confirmText || 'Onayla';
      ok.className = 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary');
      $('#modalCancel').textContent = opts.cancelText || 'Vazgeç';
      $('#modalBackdrop').hidden = false;
      setTimeout(function () { ok.focus(); }, 30);
    });
  }
  function closeModal(result) {
    if (!modalResolve) return;
    $('#modalBackdrop').hidden = true;
    var r = modalResolve; modalResolve = null;
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    r(result);
  }

  /* ---------------- Kopyalama ---------------- */
  function copyText(text) {
    text = String(text || '');
    function fallback() {
      return new Promise(function (resolve, reject) {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
        ok ? resolve() : reject(new Error('copy failed'));
      });
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }
  function copyWithToast(text, label) {
    if (!String(text || '').trim()) { toast('Kopyalanacak içerik yok.', 'error'); return; }
    copyText(text).then(function () { toast((label || 'İçerik') + ' panoya kopyalandı.', 'success'); })
      .catch(function () { toast('Kopyalama başarısız oldu. Metni elle seçip kopyalayabilirsin.', 'error'); });
  }

  /* ---------------- İndirme ---------------- */
  function downloadFile(filename, content, mime) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }

  function slugify(s) {
    var map = { 'ç': 'c', 'Ç': 'c', 'ğ': 'g', 'Ğ': 'g', 'ı': 'i', 'İ': 'i', 'ö': 'o', 'Ö': 'o', 'ş': 's', 'Ş': 's', 'ü': 'u', 'Ü': 'u' };
    return String(s || '').replace(/[çÇğĞıİöÖşŞüÜ]/g, function (c) { return map[c]; })
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'tez';
  }

  /* ---------------- Tema ---------------- */
  function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    var dark = theme === 'dark';
    $('#themeLabel').textContent = dark ? 'Açık tema' : 'Koyu tema';
    $('#themeBtn').setAttribute('aria-label', dark ? 'Açık temaya geç' : 'Koyu temaya geç');
    $('#themeBtnMobile').setAttribute('aria-label', dark ? 'Açık temaya geç' : 'Koyu temaya geç');
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#081428' : '#0B3B82');
  }
  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    toast(next === 'dark' ? 'Koyu temaya geçildi.' : 'Açık temaya geçildi.');
  }

  /* ---------------- Görünüm geçişleri ---------------- */
  var VIEW_TITLES = { dashboard: 'Neredeyim?', topic: 'Konu Bul & Netleştir', design: 'Planla & Özet Çıkar', writing: 'Bölüm Bölüm Yaz', references: 'Kaynakça Ekle', checklist: 'Teslim Öncesi Kontrol', guide: 'Sıfırdan Tez Rehberi', complex: 'Karmaşık İşler', focus: 'Araçlar & Yedekleme' };
  var currentView = 'dashboard';

  function showView(view, pushHash) {
    if (!VIEW_TITLES[view]) view = 'dashboard';
    currentView = view;
    $$('.view').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== view; });
    $$('.nav-item').forEach(function (b) {
      var on = b.getAttribute('data-view') === view;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('#topbarTitle').textContent = VIEW_TITLES[view];
    document.title = VIEW_TITLES[view] + ' — Tezname';
    if (pushHash !== false && location.hash !== '#' + view) {
      try { history.replaceState(null, '', '#' + view); } catch (e) { /* file:// kısıtlaması */ }
    }
    if (view === 'focus') { renderFocus(); }
    if (view === 'writing') { renderWriting(); renderCoach(); }
    if (view === 'topic') { renderTopicResults(); }
    if (view === 'guide') { renderGuide(); renderEmails(); }
    if (view === 'dashboard') { renderNextAction(); }
    if (view === 'complex') { renderComplexTopicNote(); renderLitMatrix(); }
    if (view === 'references') { renderBibliography(); }
    if (view === 'writing') { renderCoachTopic(); }
    var toolsBtn = $('#toolsNavBtn');
    if (toolsBtn) toolsBtn.classList.toggle('active', view === 'focus');
    closeDrawer();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openDrawer() {
    $('#sidebar').classList.add('open');
    $('#backdrop').hidden = false;
    $('#menuBtn').setAttribute('aria-expanded', 'true');
  }
  function closeDrawer() {
    $('#sidebar').classList.remove('open');
    $('#backdrop').hidden = true;
    $('#menuBtn').setAttribute('aria-expanded', 'false');
  }

  /* ---------------- Hesaplamalar ---------------- */
  function totalWords() { return state.chapters.reduce(function (a, c) { return a + chapterWords(c); }, 0); }
  function roadmapStats() {
    var total = 0, done = 0, stagesDone = 0;
    state.roadmap.forEach(function (st) {
      total += st.tasks.length;
      var d = st.tasks.filter(function (t) { return t.done; }).length;
      done += d;
      if (st.tasks.length && d === st.tasks.length) stagesDone++;
    });
    return { total: total, done: done, stagesDone: stagesDone, pct: total ? Math.round(done / total * 100) : 0 };
  }
  function daysUntil(dateStr) {
    if (!dateStr) return null;
    var parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || !parts[0]) return null;
    var target = new Date(parts[0], parts[1] - 1, parts[2]);
    var now = new Date(); var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target - today) / 86400000);
  }
  function formatDateTR(dateStr) {
    var parts = (dateStr || '').split('-').map(Number);
    if (parts.length !== 3) return '';
    try { return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (e) { return dateStr; }
  }

  function ensureDaily() {
    var tk = todayKey();
    if (state.daily.date !== tk) { state.daily.date = tk; state.daily.baseline = totalWords(); }
    if (state.pomodoro.today !== tk) { state.pomodoro.today = tk; state.pomodoro.sessionsToday = 0; }
  }
  function todayWords() { ensureDaily(); return Math.max(0, totalWords() - state.daily.baseline); }

  /* ---------------- Genel Bakış ---------------- */
  function renderDashboardHead() {
    var m = state.meta;
    $('#dashTitle').textContent = m.title ? m.title : (m.student ? 'Merhaba ' + m.student.split(/\s+/)[0] + '! Tezine birlikte başlayalım' : 'Merhaba! Tezine birlikte başlayalım');
    var bits = [];
    if (m.student) bits.push(m.student);
    if (m.level) bits.push(LEVEL_LABELS[m.level] || (m.level + ' Tezi'));
    if (m.university) bits.push(m.university);
    if (m.advisor) bits.push('Danışman: ' + m.advisor);
    $('#dashSubtitle').textContent = bits.length ? bits.join(' · ') : 'Burada nerede olduğunu ve sıradaki tek adımını göreceksin. Her şey küçük adımlarla ilerler.';
  }

  function renderKPIs() {
    ensureDaily();
    var days = daysUntil(state.meta.deadline);
    var dv = $('#kpiDays'), dn = $('#kpiDaysNote');
    if (days === null) { dv.textContent = '—'; dn.textContent = 'Hedef tarih girilmedi'; }
    else if (days > 0) { dv.textContent = fmt(days); dn.textContent = formatDateTR(state.meta.deadline); }
    else if (days === 0) { dv.textContent = 'Bugün'; dn.textContent = 'Teslim günü geldi!'; }
    else { dv.textContent = fmt(Math.abs(days)); dn.textContent = 'gün önce teslim tarihi geçti'; }

    var rs = roadmapStats();
    $('#kpiProgress').textContent = '%' + rs.pct;
    $('#kpiProgressBar').style.width = rs.pct + '%';
    $('#kpiProgressBar').classList.toggle('done', rs.pct === 100 && rs.total > 0);
    $('#kpiProgressNote').textContent = rs.done + ' / ' + rs.total + ' görev tamamlandı';
    $('#sideProgressText').textContent = '%' + rs.pct;
    $('#sideProgressBar').style.width = rs.pct + '%';

    var tw = totalWords();
    $('#kpiWords').textContent = fmt(tw);
    var targetSum = state.chapters.reduce(function (a, c) { return a + (c.target || 0); }, 0);
    $('#kpiWordsNote').textContent = state.chapters.length + ' bölüm' + (targetSum ? ' · hedef ' + fmt(targetSum) + ' kelime' : '');

    $('#kpiSources').textContent = fmt(state.sources.length);
    var types = {};
    state.sources.forEach(function (s) { types[s.type] = (types[s.type] || 0) + 1; });
    $('#kpiSourcesNote').textContent = state.sources.length ? Object.keys(types).map(function (k) { return types[k] + ' ' + TYPE_LABELS[k].toLocaleLowerCase('tr-TR'); }).join(', ') : 'Kaynak listende';
  }

  var openStages = {};
  function renderRoadmap() {
    var ol = $('#roadmap');
    var rs = roadmapStats();
    $('#roadmapSummary').textContent = rs.stagesDone + ' / ' + state.roadmap.length + ' aşama';
    var firstIncomplete = state.roadmap.findIndex(function (st) { return !st.tasks.length || st.tasks.some(function (t) { return !t.done; }); });
    ol.innerHTML = state.roadmap.map(function (st, i) {
      var done = st.tasks.filter(function (t) { return t.done; }).length;
      var pct = st.tasks.length ? Math.round(done / st.tasks.length * 100) : 0;
      var complete = st.tasks.length > 0 && done === st.tasks.length;
      var isOpen = openStages[st.id] !== undefined ? openStages[st.id] : (i === firstIncomplete || (firstIncomplete < 0 && i === 0));
      var tasks = st.tasks.map(function (t) {
        return '<li class="task' + (t.done ? ' done' : '') + '">' +
          '<label><input type="checkbox" data-stage="' + esc(st.id) + '" data-task="' + esc(t.id) + '"' + (t.done ? ' checked' : '') + '><span class="task-text">' + esc(t.text) + '</span></label>' +
          '<button class="icon-action danger task-del" data-del-task="' + esc(t.id) + '" data-stage="' + esc(st.id) + '" aria-label="Görevi sil" title="Görevi sil">' + ICON_TRASH + '</button>' +
          '</li>';
      }).join('');
      return '<li class="stage' + (complete ? ' complete' : '') + (isOpen ? ' open' : '') + '" data-stage-id="' + esc(st.id) + '">' +
        '<button class="stage-head" data-toggle-stage="' + esc(st.id) + '" aria-expanded="' + isOpen + '">' +
          '<span class="stage-num">' + (complete ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : (i + 1)) + '</span>' +
          '<span><span class="stage-title">' + esc(st.title) + '</span>' + (STAGE_PLAIN[st.title] ? '<span class="stage-plain">' + esc(STAGE_PLAIN[st.title]) + '</span>' : '') +
          '<span class="stage-meta"><span class="bar bar-sm"><span class="bar-fill' + (complete ? ' done' : '') + '" style="width:' + pct + '%;display:block"></span></span><span>' + done + '/' + st.tasks.length + ' · %' + pct + '</span></span></span>' +
          '<svg class="stage-chevron" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>' +
        '<div class="stage-body">' +
          (st.tasks.length ? '<ul class="task-list">' + tasks + '</ul>' : '<p class="empty-note">Bu aşamada henüz görev yok.</p>') +
          '<form class="inline-form" data-add-task="' + esc(st.id) + '"><input type="text" placeholder="Bu aşamaya yeni görev ekle…" aria-label="' + esc(st.title) + ' aşamasına görev ekle" maxlength="200"><button class="btn btn-outline btn-sm" type="submit">Görev Ekle</button></form>' +
        '</div>' +
      '</li>';
    }).join('');
  }

  var ICON_TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  var ICON_UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  var ICON_DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
  var ICON_EDIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/></svg>';

  function fillMetaForm() {
    var m = state.meta;
    $('#metaTitle').value = m.title;
    $('#metaStudent').value = m.student;
    $('#metaAdvisor').value = m.advisor;
    $('#metaUniversity').value = m.university;
    $('#metaLevel').value = ['Lisans', 'Yüksek Lisans', 'Doktora'].indexOf(m.level) >= 0 ? m.level : 'Yüksek Lisans';
    $('#metaDeadline').value = m.deadline;
  }

  /* ---------------- Yazım ---------------- */
  function getActiveChapter() {
    return state.chapters.find(function (c) { return c.id === state.activeChapterId; }) || null;
  }

  function renderChapterList() {
    var list = $('#chapterList');
    $('#chapterCountPill').textContent = state.chapters.length + ' bölüm';
    if (!state.chapters.length) {
      list.innerHTML = '<li class="empty-note">Henüz bölüm eklenmedi.</li>';
    } else {
      list.innerHTML = state.chapters.map(function (c, i) {
        var w = chapterWords(c);
        var pct = c.target ? clamp(Math.round(w / c.target * 100), 0, 100) : 0;
        return '<li class="chapter-item' + (c.id === state.activeChapterId ? ' active' : '') + '">' +
          '<button class="chapter-select" data-select-chapter="' + esc(c.id) + '">' +
            '<strong>' + (i + 1) + '. ' + esc(c.title) + '</strong>' +
            '<small>' + fmt(w) + ' kelime' + (c.target ? ' / ' + fmt(c.target) : '') + '</small>' +
            (c.target ? '<div class="chapter-mini"><div class="' + (pct >= 100 ? 'done' : '') + '" style="width:' + pct + '%"></div></div>' : '') +
          '</button>' +
          '<span class="chapter-tools">' +
            '<button class="icon-action" data-move-chapter="' + esc(c.id) + '" data-dir="-1" aria-label="Yukarı taşı" title="Yukarı taşı"' + (i === 0 ? ' disabled' : '') + '>' + ICON_UP + '</button>' +
            '<button class="icon-action" data-move-chapter="' + esc(c.id) + '" data-dir="1" aria-label="Aşağı taşı" title="Aşağı taşı"' + (i === state.chapters.length - 1 ? ' disabled' : '') + '>' + ICON_DOWN + '</button>' +
            '<button class="icon-action danger" data-del-chapter="' + esc(c.id) + '" aria-label="Bölümü sil" title="Bölümü sil">' + ICON_TRASH + '</button>' +
          '</span>' +
        '</li>';
      }).join('');
    }
    var tw = totalWords();
    var targetSum = state.chapters.reduce(function (a, c) { return a + (c.target || 0); }, 0);
    $('#chapterTotal').textContent = 'Toplam: ' + fmt(tw) + ' kelime' + (targetSum ? ' · Hedef: ' + fmt(targetSum) + ' kelime (%' + Math.round(tw / targetSum * 100) + ')' : '') + ' · ≈ ' + fmt(Math.ceil(tw / WORDS_PER_PAGE)) + ' sayfa';
  }

  function renderEditor(loadContent) {
    var ch = getActiveChapter();
    $('#editorEmpty').hidden = !!ch;
    $('#editorContent').hidden = !ch;
    if (!ch) return;
    if (loadContent) {
      $('#chapterTitleInput').value = ch.title;
      $('#chapterTargetInput').value = ch.target || '';
      $('#chapterEditor').innerHTML = ch.content || '';
    }
    updateEditorStats();
    renderCoach();
  }

  function updateEditorStats() {
    var ch = getActiveChapter();
    if (!ch) return;
    var text = htmlToText($('#chapterEditor').innerHTML);
    var words = countWords(text);
    var chars = text.replace(/\s+$/, '').length;
    var noSpace = text.replace(/\s+/g, '').length;
    $('#statWords').textContent = fmt(words);
    $('#statChars').textContent = fmt(chars);
    $('#statCharsNoSpace').textContent = fmt(noSpace);
    var pages = words / WORDS_PER_PAGE;
    $('#statPages').textContent = pages === 0 ? '0' : (pages < 10 ? pages.toFixed(1).replace('.', ',') : fmt(Math.round(pages)));
    var pct = ch.target ? Math.round(words / ch.target * 100) : 0;
    $('#statTargetPct').textContent = ch.target ? '%' + pct : 'Hedef yok';
    $('#statTargetBar').style.width = clamp(pct, 0, 100) + '%';
    $('#statTargetBar').classList.toggle('done', ch.target > 0 && pct >= 100);
  }

  function syncEditorToState() {
    var ch = getActiveChapter();
    if (!ch || $('#editorContent').hidden) return;
    ch.content = $('#chapterEditor').innerHTML;
  }

  function renderWriting() {
    renderChapterList();
    renderEditor(true);
  }

  /* ---------------- Dışa aktarma ---------------- */
  function htmlToMarkdown(html) {
    var doc = new DOMParser().parseFromString('<!DOCTYPE html><body>' + sanitizeHTML(html), 'text/html');
    function inline(node) {
      var out = '';
      Array.prototype.forEach.call(node.childNodes, function (n) {
        if (n.nodeType === 3) { out += n.nodeValue.replace(/\u00a0/g, ' '); return; }
        if (n.nodeType !== 1) return;
        var t = n.tagName.toUpperCase();
        var inner = inline(n);
        if (t === 'BR') out += '  \n';
        else if (t === 'B' || t === 'STRONG') out += inner.trim() ? '**' + inner.trim() + '**' : '';
        else if (t === 'I' || t === 'EM') out += inner.trim() ? '*' + inner.trim() + '*' : '';
        else if (t === 'H2') out += '\n\n### ' + inner.trim() + '\n\n';
        else if (t === 'H3' || t === 'H4') out += '\n\n#### ' + inner.trim() + '\n\n';
        else if (t === 'P' || t === 'DIV') out += '\n\n' + inner.trim() + '\n\n';
        else if (t === 'BLOCKQUOTE') out += '\n\n' + inner.trim().split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n';
        else if (t === 'UL' || t === 'OL') {
          var idx = 0;
          out += '\n\n';
          Array.prototype.forEach.call(n.children, function (li) {
            if (li.tagName.toUpperCase() !== 'LI') return;
            idx++;
            out += (t === 'OL' ? idx + '. ' : '- ') + inline(li).trim().replace(/\n+/g, ' ') + '\n';
          });
          out += '\n';
        } else out += inner;
      });
      return out;
    }
    return inline(doc.body).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function exportOrderedSources() {
    return state.citationStyle === 'ieee' ? state.sources.slice() : sortedSources();
  }

  function levelLabel() { return (state.meta.level || 'Yüksek Lisans') + ' Tezi'; }

  function sortedSources() {
    return state.sources.slice().sort(function (a, b) {
      var ka = sortKey(a), kb = sortKey(b);
      var c = ka.localeCompare(kb, 'tr', { sensitivity: 'base' });
      if (c) return c;
      return String(a.year).localeCompare(String(b.year));
    });
  }

  function exportMarkdown() {
    syncEditorToState();
    var m = state.meta, d = state.design;
    var L = [];
    L.push('# ' + (m.title || 'Tez Başlığı'));
    L.push('');
    if (m.student) L.push('**Hazırlayan:** ' + m.student + '  ');
    if (m.advisor) L.push('**Danışman:** ' + m.advisor + '  ');
    if (m.university) L.push('**Üniversite / Enstitü:** ' + m.university + '  ');
    L.push('**Tez Düzeyi:** ' + levelLabel() + '  ');
    L.push('');
    if (d.ozet.trim()) {
      L.push('## Özet'); L.push(''); L.push(d.ozet.trim()); L.push('');
      if (d.keywordsTr.length) { L.push('**Anahtar Kelimeler:** ' + d.keywordsTr.join(', ')); L.push(''); }
    }
    if (d.abstract.trim()) {
      L.push('## Abstract'); L.push(''); L.push(d.abstract.trim()); L.push('');
      if (d.keywordsEn.length) { L.push('**Keywords:** ' + d.keywordsEn.join(', ')); L.push(''); }
    }
    var designLines = designAsText();
    if (designLines) { L.push('## Araştırma Tasarımı'); L.push(''); L.push(designLines); L.push(''); }
    if (state.chapters.length) {
      L.push('## İçindekiler'); L.push('');
      state.chapters.forEach(function (c, i) { L.push((i + 1) + '. ' + c.title); });
      L.push('');
    }
    state.chapters.forEach(function (c, i) {
      L.push('## ' + (i + 1) + '. ' + c.title); L.push('');
      var body = htmlToMarkdown(c.content);
      L.push(body || '_Bu bölüm henüz yazılmadı._'); L.push('');
    });
    if (state.sources.length) {
      L.push('## Kaynakça (' + STYLE_LABELS[state.citationStyle] + ')'); L.push('');
      exportOrderedSources().forEach(function (s, i) {
        var txt = formatReference(s, state.citationStyle, state.citationStyle === 'ieee' ? ieeeIndexOf(s) : i + 1).text();
        L.push((state.citationStyle === 'ieee' ? '' : '- ') + txt);
      });
      L.push('');
    }
    downloadFile(slugify(m.title) + '-taslak.md', '\ufeff' + L.join('\n'), 'text/markdown;charset=utf-8');
    toast('Markdown dosyası indirildi.', 'success');
  }

  function exportWord() {
    syncEditorToState();
    var m = state.meta, d = state.design;
    var parts = [];
    parts.push('<div class="cover">');
    if (m.university) parts.push('<p class="cover-uni">' + esc(m.university).toLocaleUpperCase('tr-TR') + '</p>');
    parts.push('<p class="cover-title">' + esc(m.title || 'Tez Başlığı') + '</p>');
    if (m.student) parts.push('<p class="cover-line">' + esc(m.student) + '</p>');
    parts.push('<p class="cover-line">' + esc(levelLabel()) + '</p>');
    if (m.advisor) parts.push('<p class="cover-line">Danışman: ' + esc(m.advisor) + '</p>');
    parts.push('<p class="cover-line">' + new Date().getFullYear() + '</p>');
    parts.push('</div>');

    function section(title, bodyHtml) {
      parts.push('<div class="section"><h1>' + esc(title) + '</h1>' + bodyHtml + '</div>');
    }
    function textToParas(t) {
      return String(t || '').split(/\n+/).filter(function (x) { return x.trim(); }).map(function (x) { return '<p>' + esc(x.trim()) + '</p>'; }).join('');
    }
    if (d.ozet.trim()) section('ÖZET', textToParas(d.ozet) + (d.keywordsTr.length ? '<p><b>Anahtar Kelimeler:</b> ' + esc(d.keywordsTr.join(', ')) + '</p>' : ''));
    if (d.abstract.trim()) section('ABSTRACT', textToParas(d.abstract) + (d.keywordsEn.length ? '<p><b>Keywords:</b> ' + esc(d.keywordsEn.join(', ')) + '</p>' : ''));

    var hasDesign = DESIGN_FIELDS.some(function (f) { return (d[f.key] || '').trim(); });
    if (hasDesign) {
      section('ARAŞTIRMA TASARIMI', DESIGN_FIELDS.filter(function (f) { return (d[f.key] || '').trim(); }).map(function (f) {
        return '<h2>' + esc(f.title) + '</h2>' + textToParas(d[f.key]);
      }).join(''));
    }
    if (state.chapters.length) {
      section('İÇİNDEKİLER', state.chapters.map(function (c, i) { return '<p class="toc">' + (i + 1) + '. ' + esc(c.title) + '</p>'; }).join(''));
    }
    state.chapters.forEach(function (c, i) {
      section((i + 1) + '. ' + c.title.toLocaleUpperCase('tr-TR'), sanitizeHTML(c.content) || '<p><i>Bu bölüm henüz yazılmadı.</i></p>');
    });
    if (state.sources.length) {
      section('KAYNAKÇA', exportOrderedSources().map(function (s, i) {
        var n = state.citationStyle === 'ieee' ? ieeeIndexOf(s) : i + 1;
        return '<p class="ref" style="margin-left:1.27cm;text-indent:-1.27cm;line-height:150%;text-align:left;">' + (state.citationStyle === 'ieee' ? '[' + n + '] ' : '') + formatReference(s, state.citationStyle, n).html() + '</p>';
      }).join(''));
    }

    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><meta http-equiv="Content-Type" content="text/html; charset=utf-8">' +
      '<title>' + esc(m.title || 'Tez Taslağı') + '</title>' +
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->' +
      '<style>' +
      '@page Section1 { size: 21cm 29.7cm; margin: 2.5cm 2.5cm 2.5cm 3.5cm; mso-page-orientation: portrait; }' +
      'div.section, div.cover { page: Section1; }' +
      'body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; }' +
      'p { margin: 0 0 6pt 0; text-align: justify; text-indent: 1.25cm; }' +
      'h1 { font-family: "Times New Roman", Times, serif; font-size: 14pt; text-align: center; margin: 0 0 18pt 0; page-break-before: always; }' +
      'h2 { font-family: "Times New Roman", Times, serif; font-size: 12pt; margin: 12pt 0 6pt 0; }' +
      'h3, h4 { font-family: "Times New Roman", Times, serif; font-size: 12pt; font-style: italic; margin: 10pt 0 6pt 0; }' +
      'blockquote { margin: 6pt 2cm; font-size: 11pt; }' +
      'div.cover { text-align: center; }' +
      'div.cover p { text-align: center; text-indent: 0; }' +
      'p.cover-uni { font-size: 14pt; font-weight: bold; margin-top: 36pt; }' +
      'p.cover-title { font-size: 16pt; font-weight: bold; margin-top: 120pt; margin-bottom: 72pt; }' +
      'p.cover-line { font-size: 13pt; margin-top: 12pt; }' +
      'p.toc { text-indent: 0; text-align: left; }' +
      'p.ref { text-indent: -1.27cm; margin-left: 1.27cm; text-align: left; margin-bottom: 6pt; mso-pagination: widow-orphan; }' +
      '</style></head><body>' + parts.join('\n') + '</body></html>';

    downloadFile(slugify(m.title) + '-taslak.doc', '\ufeff' + html, 'application/msword;charset=utf-8');
    toast('Word belgesi indirildi.', 'success');
  }

  /* ---------------- Kaynakça & Atıf ---------------- */
  var TYPE_LABELS = { book: 'Kitap', article: 'Makale', thesis: 'YÖK Tez', web: 'Web Sayfası', conference: 'Bildiri' };
  var STYLE_LABELS = { apa: 'APA 7', ieee: 'IEEE', mla: 'MLA 9', chicago: 'Chicago' };

  function parseAuthors(str) {
    return String(str || '').split(/\s*;\s*/).map(function (a) { return a.trim(); }).filter(Boolean).map(function (a) {
      var org = /^kurum\s*:\s*/i.test(a);
      if (org) a = a.replace(/^kurum\s*:\s*/i, '').trim();
      if (org) return { org: true, full: a, last: a, first: '' };
      var last, first;
      if (a.indexOf(',') >= 0) {
        var p = a.split(',');
        last = p[0].trim(); first = p.slice(1).join(' ').trim();
      } else {
        var w = a.split(/\s+/);
        last = w.length > 1 ? w.pop() : w[0];
        first = w.length && a.split(/\s+/).length > 1 ? w.join(' ') : '';
      }
      return { org: false, full: (first ? first + ' ' : '') + last, last: last, first: first };
    });
  }

  function initials(first) {
    return String(first || '').split(/\s+/).filter(Boolean).map(function (w) {
      return w.split('-').map(function (part) { return part ? part.charAt(0).toLocaleUpperCase('tr-TR') + '.' : ''; }).join('-');
    }).join(' ');
  }

  function joinList(arr, sep, lastSep) {
    if (!arr.length) return '';
    if (arr.length === 1) return arr[0];
    return arr.slice(0, -1).join(sep) + lastSep + arr[arr.length - 1];
  }

  function endDot(s) { s = String(s || '').trim(); return !s ? '' : (/[.?!]$/.test(s) ? s : s + '.'); }
  function doiUrl(doi) {
    doi = String(doi || '').trim();
    if (!doi) return '';
    if (/^https?:\/\//i.test(doi)) return doi;
    return 'https://doi.org/' + doi.replace(/^doi:\s*/i, '');
  }
  function pagesDash(p) { return String(p || '').trim().replace(/\s*-\s*/g, '–'); }

  function sortKey(s) {
    var a = parseAuthors(s.authors);
    if (a.length) return a[0].last;
    return s.title || '';
  }

  /* Parçaları hem düz metin hem HTML (italik) olarak üretir */
  function Frag() { this.parts = []; }
  Frag.prototype.add = function (text, italic) { if (text) this.parts.push({ t: String(text), i: !!italic }); return this; };
  Frag.prototype.text = function () { return this.parts.map(function (p) { return p.t; }).join('').replace(/\s+/g, ' ').trim(); };
  Frag.prototype.html = function () {
    return this.parts.map(function (p) { return p.i ? '<i>' + esc(p.t) + '</i>' : esc(p.t); }).join('').replace(/\s+/g, ' ').trim();
  };

  function apaAuthors(a) {
    if (!a.length) return '';
    var names = a.map(function (x) { return x.org ? x.full : (x.last + (x.first ? ', ' + initials(x.first) : '')); });
    if (names.length === 1) return names[0];
    if (names.length <= 20) return names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1];
    return names.slice(0, 19).join(', ') + ', … ' + names[names.length - 1];
  }
  function ieeeAuthors(a) {
    var names = a.map(function (x) { return x.org ? x.full : ((x.first ? initials(x.first) + ' ' : '') + x.last); });
    if (names.length > 6) return names[0] + ' et al.';
    return joinList(names, ', ', names.length === 2 ? ' ve ' : ', ve ');
  }
  function mlaAuthors(a) {
    if (!a.length) return '';
    var first = a[0].org ? a[0].full : (a[0].last + (a[0].first ? ', ' + a[0].first : ''));
    if (a.length === 1) return first;
    if (a.length === 2) return first + ', ve ' + a[1].full;
    return first + ', vd.';
  }
  function chicagoAuthors(a) {
    if (!a.length) return '';
    var names = a.map(function (x, i) {
      if (x.org) return x.full;
      if (i === 0) return x.last + (x.first ? ', ' + x.first : '');
      return x.full;
    });
    if (names.length > 10) return names.slice(0, 7).join(', ') + ', vd.';
    return joinList(names, ', ', names.length === 2 ? ' ve ' : ', ve ');
  }

  function thesisTypeEN(t) {
    var map = { 'Yüksek Lisans Tezi': 'Yüksek lisans tezi', 'Doktora Tezi': 'Doktora tezi', 'Tıpta Uzmanlık Tezi': 'Tıpta uzmanlık tezi', 'Sanatta Yeterlik Tezi': 'Sanatta yeterlik tezi' };
    return map[t] || t || 'Tez';
  }

  function tidyPunctuation(str) {
    return String(str || '')
      .replace(/,(<\/i>)?\s*,/g, ',$1')
      .replace(/,(<\/i>)?\s*\./g, '.$1')
      .replace(/\.(<\/i>)?\s*\./g, '.$1')
      .replace(/,([”"])\s*\./g, '$1.')
      .replace(/,([”"])\s*,/g, '$1,')
      .replace(/([”"])\s*\./g, '$1')
      .replace(/\s+([.,])/g, '$1')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function formatReference(s, style, index) {
    var f = formatReferenceRaw(s, style, index);
    var out = new Frag();
    out.text = function () { return tidyPunctuation(f.text()); };
    out.html = function () { return tidyPunctuation(f.html()); };
    return out;
  }

  function formatReferenceRaw(s, style, index) {
    var a = parseAuthors(s.authors);
    var f = new Frag();
    var year = (s.year || '').trim() || 't.y.';
    var title = (s.title || '').trim();
    var type = s.type;

    if (style === 'apa') {
      var au = apaAuthors(a);
      if (au) f.add(endDot(au) + ' ');
      f.add('(' + year + '). ');
      if (type === 'book') {
        if (s.edition) { f.add(title.replace(/\.$/, ''), true); f.add(' (' + s.edition + '. baskı).'); }
        else f.add(endDot(title), true);
        if (s.publisher) f.add(' ' + endDot(s.publisher));
      } else if (type === 'article') {
        f.add(endDot(title) + ' ');
        if (s.journal) { f.add(s.journal, true); if (s.volume) { f.add(', '); f.add(s.volume, true); } }
        if (s.issue) f.add('(' + s.issue + ')');
        if (s.pages) f.add(', ' + pagesDash(s.pages));
        f.add('.');
        if (s.doi) f.add(' ' + doiUrl(s.doi));
      } else if (type === 'thesis') {
        f.add(title, true);
        f.add(' [' + thesisTypeEN(s.thesisType) + (s.thesisUni ? ', ' + s.thesisUni : '') + '].');
        if (s.url) f.add(' ' + s.url);
      } else if (type === 'web') {
        f.add(endDot(title), true);
        if (s.site && s.site !== (a[0] && a[0].full)) f.add(' ' + endDot(s.site));
        if (s.url) f.add(' ' + s.url);
      } else if (type === 'conference') {
        f.add(endDot(title) + ' ');
        f.add(s.conference || '', true);
        if (s.confPages) f.add(' (ss. ' + pagesDash(s.confPages) + ')');
        f.add('.');
      }
    } else if (style === 'ieee') {
      f.add('[' + index + '] ');
      var ia = ieeeAuthors(a);
      if (ia) f.add(ia + ', ');
      if (type === 'book') {
        f.add(endDot(title), true);
        if (s.edition) f.add(' ' + s.edition + '. baskı.');
        if (s.city) f.add(' ' + s.city + ':');
        if (s.publisher) f.add(' ' + s.publisher + ',');
        f.add(' ' + year + '.');
      } else if (type === 'article') {
        f.add('“' + title + ',” ');
        if (s.journal) f.add(s.journal, true);
        if (s.volume) { f.add(', c. '); f.add(s.volume, true); }
        if (s.issue) f.add(', s. ' + s.issue);
        if (s.pages) f.add(', ss. ' + pagesDash(s.pages));
        f.add(', ' + year + '.');
        if (s.doi) f.add(' doi: ' + doiUrl(s.doi).replace('https://doi.org/', '') + '.');
      } else if (type === 'thesis') {
        f.add(title, true);
        f.add('. ' + (s.thesisType || 'Tez') + ', ' + (s.thesisUni || '') + ', ' + year + '.');
        if (s.url) f.add(' [Çevrim içi]. Erişim: ' + s.url);
      } else if (type === 'web') {
        f.add('“' + title + ',” ');
        if (s.site) f.add(s.site, true);
        f.add('. ' + year + '.');
        if (s.url) f.add(' [Çevrim içi]. Erişim: ' + s.url);
        if (s.access) f.add('. [Erişim tarihi: ' + s.access + ']');
      } else if (type === 'conference') {
        f.add('“' + title + ',” ');
        f.add(s.conference || '', true);
        if (s.confPlace) f.add(', ' + s.confPlace);
        f.add(', ' + year);
        if (s.confPages) f.add(', ss. ' + pagesDash(s.confPages));
        f.add('.');
      }
    } else if (style === 'mla') {
      var ma = mlaAuthors(a);
      if (ma) f.add(endDot(ma) + ' ');
      if (type === 'book') {
        f.add(endDot(title), true);
        if (s.edition) f.add(' ' + s.edition + '. baskı,');
        if (s.publisher) f.add(' ' + s.publisher + ',');
        f.add(' ' + year + '.');
      } else if (type === 'article') {
        f.add('“' + endDot(title) + '” ');
        if (s.journal) f.add(s.journal, true);
        if (s.volume) f.add(', c. ' + s.volume);
        if (s.issue) f.add(', s. ' + s.issue);
        f.add(', ' + year);
        if (s.pages) f.add(', ss. ' + pagesDash(s.pages));
        f.add('.');
        if (s.doi) f.add(' ' + doiUrl(s.doi) + '.');
      } else if (type === 'thesis') {
        f.add(endDot(title), true);
        f.add(' ' + year + '. ' + (s.thesisUni ? s.thesisUni + ', ' : '') + (s.thesisType || 'Tez') + '.');
        if (s.url) f.add(' ' + s.url + '.');
      } else if (type === 'web') {
        f.add('“' + endDot(title) + '” ');
        if (s.site) f.add(s.site, true);
        f.add(', ' + year);
        if (s.url) f.add(', ' + s.url);
        f.add('.');
        if (s.access) f.add(' Erişim tarihi ' + s.access + '.');
      } else if (type === 'conference') {
        f.add('“' + endDot(title) + '” ');
        f.add(s.conference || '', true);
        f.add(', ' + year);
        if (s.confPages) f.add(', ss. ' + pagesDash(s.confPages));
        f.add('.');
      }
    } else { /* chicago (yazar-tarih) */
      var ca = chicagoAuthors(a);
      if (ca) f.add(endDot(ca) + ' ');
      f.add(year + '. ');
      if (type === 'book') {
        f.add(endDot(title), true);
        if (s.edition) f.add(' ' + s.edition + '. baskı.');
        if (s.city) f.add(' ' + s.city + ':');
        if (s.publisher) f.add(' ' + endDot(s.publisher));
      } else if (type === 'article') {
        f.add('“' + endDot(title) + '” ');
        if (s.journal) f.add(s.journal, true);
        if (s.volume) f.add(' ' + s.volume);
        if (s.issue) f.add(' (' + s.issue + ')');
        if (s.pages) f.add(': ' + pagesDash(s.pages));
        f.add('.');
        if (s.doi) f.add(' ' + doiUrl(s.doi) + '.');
      } else if (type === 'thesis') {
        f.add('“' + endDot(title) + '” ');
        f.add((s.thesisType || 'Tez') + (s.thesisUni ? ', ' + s.thesisUni : '') + '.');
        if (s.url) f.add(' ' + s.url + '.');
      } else if (type === 'web') {
        f.add('“' + endDot(title) + '” ');
        if (s.site) f.add(endDot(s.site) + ' ');
        if (s.access) f.add('Erişim tarihi ' + s.access + '. ');
        if (s.url) f.add(s.url + '.');
      } else if (type === 'conference') {
        f.add('“' + endDot(title) + '” ');
        f.add((s.conference || '') + (s.confPlace ? ', ' + s.confPlace : ''), true);
        if (s.confPages) f.add(', ' + pagesDash(s.confPages));
        f.add('.');
      }
    }
    return f;
  }

  function formatInText(s, style, index) {
    var a = parseAuthors(s.authors);
    var year = (s.year || '').trim() || 't.y.';
    function shortTitle() {
      var t = (s.title || '').trim().split(/\s+/).slice(0, 3).join(' ');
      return t ? '“' + t + (s.title.trim().split(/\s+/).length > 3 ? '…' : '') + '”' : 'Başlıksız';
    }
    if (style === 'ieee') return '[' + (index || 1) + ']';
    if (!a.length) {
      if (style === 'apa') return '(' + shortTitle() + ', ' + year + ')';
      if (style === 'mla') return '(' + shortTitle() + ')';
      return '(' + shortTitle() + ' ' + year + ')';
    }
    var lasts = a.map(function (x) { return x.last; });
    if (style === 'apa') {
      var n = lasts.length === 1 ? lasts[0] : (lasts.length === 2 ? lasts[0] + ' ve ' + lasts[1] : lasts[0] + ' vd.');
      return '(' + n + ', ' + year + ')';
    }
    if (style === 'mla') {
      var m = lasts.length === 1 ? lasts[0] : (lasts.length === 2 ? lasts[0] + ' ve ' + lasts[1] : lasts[0] + ' vd.');
      return '(' + m + ')';
    }
    var c = lasts.length === 1 ? lasts[0] : (lasts.length <= 3 ? joinList(lasts, ', ', ' ve ') : lasts[0] + ' vd.');
    return '(' + c + ' ' + year + ')';
  }

  function ieeeIndexOf(src) {
    // IEEE numarası: kaynakçaya eklenme sırası
    var i = state.sources.findIndex(function (x) { return x.id === src.id; });
    return i >= 0 ? i + 1 : state.sources.length + 1;
  }

  var SOURCE_FIELDS = {
    authors: 'srcAuthors', year: 'srcYear', title: 'srcTitle', publisher: 'srcPublisher', city: 'srcCity', edition: 'srcEdition',
    journal: 'srcJournal', volume: 'srcVolume', issue: 'srcIssue', pages: 'srcPages', doi: 'srcDoi',
    thesisType: 'srcThesisType', thesisUni: 'srcThesisUni', thesisNo: 'srcThesisNo', url: 'srcUrl', site: 'srcSite', access: 'srcAccess',
    conference: 'srcConference', confPlace: 'srcConfPlace', confPages: 'srcConfPages'
  };

  function readSourceForm() {
    var o = { id: $('#srcEditId').value || null, type: $('#srcType').value };
    Object.keys(SOURCE_FIELDS).forEach(function (k) { var el = $('#' + SOURCE_FIELDS[k]); o[k] = el ? el.value.trim() : ''; });
    return o;
  }

  function fillSourceForm(s) {
    $('#srcEditId').value = s.id || '';
    $('#srcType').value = s.type || 'article';
    Object.keys(SOURCE_FIELDS).forEach(function (k) { var el = $('#' + SOURCE_FIELDS[k]); if (el && el.tagName !== 'SELECT') el.value = s[k] || ''; else if (el && s[k]) el.value = s[k]; });
    updateSourceTypeFields();
    updateCitationPreview();
    var editing = !!s.id;
    $('#saveSourceBtn').textContent = editing ? 'Değişiklikleri Kaydet' : 'Kaynakçaya Kaydet';
    $('#cancelEditSourceBtn').hidden = !editing;
  }

  function clearSourceForm() {
    fillSourceForm({ type: $('#srcType').value });
  }

  function updateSourceTypeFields() {
    var type = $('#srcType').value;
    $$('#sourceForm [data-for]').forEach(function (el) {
      el.hidden = el.getAttribute('data-for').split(/\s+/).indexOf(type) < 0;
    });
  }

  var previewCache = { inText: '', ref: '' };
  function updateCitationPreview() {
    var s = readSourceForm();
    var style = state.citationStyle;
    var idx = s.id ? ieeeIndexOf(s) : state.sources.length + 1;
    var hasAny = s.title || s.authors;
    if (!hasAny) {
      $('#previewInText').textContent = '—';
      $('#previewRef').textContent = 'Kaynak bilgilerini girdikçe önizleme burada oluşur.';
      previewCache = { inText: '', ref: '' };
    } else {
      var ref = formatReference(s, style, idx);
      previewCache.inText = formatInText(s, style, idx);
      previewCache.ref = ref.text();
      $('#previewInText').textContent = previewCache.inText;
      $('#previewRef').innerHTML = ref.html();
    }
    $('#previewNote').textContent = style === 'ieee' ? 'IEEE stilinde metin içi atıf, kaynağın kaynakçaya eklenme sırasına göre numaralandırılır.' : STYLE_LABELS[style] + ' stiline göre oluşturuldu. Enstitünüzün kılavuzundaki küçük farklılıkları kontrol edin.';
    $$('#styleSwitch .style-opt').forEach(function (b) {
      var on = b.getAttribute('data-style') === style;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  var bibQuery = '';
  function renderBibliography() {
    var list = $('#bibList');
    var sorted = state.citationStyle === 'ieee' ? state.sources.slice() : sortedSources();
    $('#bibCount').textContent = state.sources.length;
    $('#bibCount').parentElement.innerHTML = '<span id="bibCount">' + state.sources.length + '</span> kaynak · ' + (state.citationStyle === 'ieee' ? 'eklenme sırasına göre numaralı' : 'alfabetik sıralı');
    var q = bibQuery.toLocaleLowerCase('tr-TR').trim();
    var filtered = sorted.filter(function (s) {
      if (!q) return true;
      return [s.authors, s.title, s.year, s.journal, s.publisher, s.thesisUni, s.conference, s.site, TYPE_LABELS[s.type]].join(' ').toLocaleLowerCase('tr-TR').indexOf(q) >= 0;
    });
    if (!state.sources.length) {
      list.innerHTML = '<li class="empty-note">Kaynakçanız henüz boş. Soldaki formu doldurup “Kaynakçaya Kaydet” düğmesine basın.</li>';
      renderBibCheck();
      return;
    }
    if (!filtered.length) {
      list.innerHTML = '<li class="empty-note">Aramanızla eşleşen kaynak bulunamadı.</li>';
      renderBibCheck();
      return;
    }
    list.innerHTML = filtered.map(function (s, i) {
      var idx = ieeeIndexOf(s);
      var ref = formatReference(s, state.citationStyle, idx);
      var alpha = sorted.indexOf(s) + 1;
      var prefix = state.citationStyle === 'ieee' ? '' : '<span class="bib-num">' + alpha + '.</span> ';
      return '<li class="bib-item" data-id="' + esc(s.id) + '">' +
        '<span class="bib-type">' + esc(TYPE_LABELS[s.type]) + '</span>' +
        '<p class="bib-entry">' + prefix + ref.html() + '</p>' +
        '<p class="bib-intext">Metin içi: <code>' + esc(formatInText(s, state.citationStyle, idx)) + '</code></p>' +
        '<div class="bib-actions">' +
          '<button class="btn btn-ghost btn-xs" data-copy-ref="' + esc(s.id) + '">Kaynakçayı Kopyala</button>' +
          '<button class="btn btn-ghost btn-xs" data-copy-intext="' + esc(s.id) + '">Atfı Kopyala</button>' +
          '<button class="btn btn-ghost btn-xs" data-edit-source="' + esc(s.id) + '">Düzenle</button>' +
          '<button class="btn btn-ghost btn-xs btn-danger-text" data-del-source="' + esc(s.id) + '">Sil</button>' +
        '</div>' +
      '</li>';
    }).join('');
    renderBibCheck();
  }

  function bibliographyText() {
    var sorted = state.citationStyle === 'ieee' ? state.sources.slice() : sortedSources();
    return sorted.map(function (s, i) {
      return formatReference(s, state.citationStyle, state.citationStyle === 'ieee' ? ieeeIndexOf(s) : i + 1).text();
    }).join('\n\n');
  }

  function bibEscape(s) { return String(s || '').replace(/([{}])/g, '').replace(/&/g, '\\&').replace(/%/g, '\\%'); }

  function toBibTeX() {
    var used = {};
    var entries = sortedSources().map(function (s) {
      var a = parseAuthors(s.authors);
      var base = slugify(a.length ? a[0].last : (s.title || 'kaynak')).replace(/-/g, '') + (s.year || '').replace(/\D/g, '');
      var key = base || 'kaynak';
      var n = 1;
      while (used[key]) { n++; key = base + String.fromCharCode(96 + n); }
      used[key] = true;
      var typeMap = { book: 'book', article: 'article', thesis: (s.thesisType === 'Doktora Tezi' ? 'phdthesis' : 'mastersthesis'), web: 'misc', conference: 'inproceedings' };
      var fields = [];
      function add(k, v) { if (v && String(v).trim()) fields.push('  ' + k + ' = {' + bibEscape(String(v).trim()) + '}'); }
      add('author', a.map(function (x) { return x.org ? '{' + x.full + '}' : (x.first ? x.last + ', ' + x.first : x.last); }).join(' and '));
      add('title', s.title);
      add('year', s.year);
      if (s.type === 'book') { add('publisher', s.publisher); add('address', s.city); if (s.edition) add('edition', s.edition); }
      if (s.type === 'article') { add('journal', s.journal); add('volume', s.volume); add('number', s.issue); add('pages', pagesDash(s.pages)); add('doi', (s.doi || '').replace(/^https?:\/\/doi\.org\//i, '')); }
      if (s.type === 'thesis') { add('school', s.thesisUni); add('type', s.thesisType); if (s.thesisNo) add('note', 'Tez No: ' + s.thesisNo); add('url', s.url); }
      if (s.type === 'web') { if (s.url) fields.push('  howpublished = {\\url{' + bibEscape(s.url) + '}}'); if (s.site) add('note', s.site); add('url', s.url); if (s.access) add('urldate', s.access); if (s.doi) add('doi', s.doi); }
      if (s.type === 'conference') { add('booktitle', s.conference); add('address', s.confPlace); add('pages', pagesDash(s.confPages)); }
      return '@' + typeMap[s.type] + '{' + key + ',\n' + fields.join(',\n') + '\n}';
    });
    return '% Tezname tarafından oluşturuldu — UTF-8\n\n' + entries.join('\n\n') + '\n';
  }

  /* ---------------- Araştırma Tasarımı & Özet ---------------- */
  function renderDesignCards() {
    $('#designGrid').innerHTML = DESIGN_FIELDS.map(function (f) {
      return '<div class="card design-card">' +
        '<div class="card-head"><h2>' + esc(f.title) + '</h2></div>' +
        '<p class="design-guide">' + esc(f.guide) + '</p>' +
        '<textarea id="design-' + f.key + '" data-design="' + f.key + '" rows="5" placeholder="' + esc(f.ph) + '" aria-label="' + esc(f.title) + '"></textarea>' +
        '<div class="design-foot"><span data-design-count="' + f.key + '">0 kelime</span></div>' +
      '</div>';
    }).join('');
  }

  function fillDesign() {
    DESIGN_FIELDS.forEach(function (f) {
      var el = $('#design-' + f.key);
      el.value = state.design[f.key] || '';
      updateDesignCount(f.key);
    });
    $('#ozetText').value = state.design.ozet || '';
    $('#abstractText').value = state.design.abstract || '';
    updateAbstractIndicator('ozet');
    updateAbstractIndicator('abstract');
    renderTags('keywordsTr');
    renderTags('keywordsEn');
  }

  function updateDesignCount(key) {
    var el = $('[data-design-count="' + key + '"]');
    if (el) el.textContent = countWords(state.design[key]) + ' kelime';
  }

  function updateAbstractIndicator(which) {
    var n = countWords(state.design[which]);
    var status = $('#' + which + 'Status');
    $('#' + which + 'Count').textContent = fmt(n) + ' kelime';
    status.classList.remove('ok', 'low', 'high');
    if (n === 0) { status.textContent = 'İdeal aralık: 150–300 kelime'; }
    else if (n < 150) { status.textContent = 'İdeal aralığın altında (150–300)'; status.classList.add('low'); }
    else if (n <= 300) { status.textContent = 'İdeal aralıkta (150–300)'; status.classList.add('ok'); }
    else { status.textContent = 'İdeal aralığın üstünde (150–300)'; status.classList.add('high'); }
    var bar = $('#' + which + 'Bar');
    bar.style.width = clamp(Math.round(n / 300 * 100), 0, 100) + '%';
    bar.classList.toggle('done', n >= 150 && n <= 300);
    bar.style.background = n > 300 ? 'var(--danger)' : '';
  }

  function renderTags(key) {
    var box = $('#' + key + 'Tags');
    box.innerHTML = (state.design[key] || []).map(function (t, i) {
      return '<span class="tag">' + esc(t) + '<button type="button" data-remove-tag="' + key + '" data-index="' + i + '" aria-label="' + esc(t) + ' etiketini kaldır">×</button></span>';
    }).join('');
  }

  function designAsText() {
    var d = state.design;
    return DESIGN_FIELDS.filter(function (f) { return (d[f.key] || '').trim(); }).map(function (f) {
      return '### ' + f.title + '\n' + d[f.key].trim();
    }).join('\n\n');
  }

  function designAsPlain() {
    var d = state.design;
    var out = DESIGN_FIELDS.filter(function (f) { return (d[f.key] || '').trim(); }).map(function (f) { return f.title.toLocaleUpperCase('tr-TR') + '\n' + d[f.key].trim(); });
    if (d.ozet.trim()) out.push('ÖZET\n' + d.ozet.trim() + (d.keywordsTr.length ? '\nAnahtar Kelimeler: ' + d.keywordsTr.join(', ') : ''));
    if (d.abstract.trim()) out.push('ABSTRACT\n' + d.abstract.trim() + (d.keywordsEn.length ? '\nKeywords: ' + d.keywordsEn.join(', ') : ''));
    return out.join('\n\n');
  }

  /* ---------------- Kontrol listesi ---------------- */
  function checklistStats() {
    var total = 0, done = 0;
    state.checklist.forEach(function (c) { total += c.items.length; done += c.items.filter(function (i) { return i.done; }).length; });
    return { total: total, done: done, pct: total ? Math.round(done / total * 100) : 0 };
  }

  function renderChecklist() {
    var st = checklistStats();
    $('#readinessPct').textContent = '%' + st.pct;
    $('#readinessRing').style.setProperty('--p', st.pct);
    $('#readinessNote').textContent = st.done + ' / ' + st.total + ' madde tamamlandı';
    var msg = 'Kontrollere başlamak için maddeleri işaretleyin.';
    if (st.pct === 100 && st.total) msg = 'Tebrikler! Tüm biçimsel kontroller tamamlandı. Teslime hazırsın.';
    else if (st.pct >= 75) msg = 'Son aşamadasın. Kalan birkaç maddeyi tamamla.';
    else if (st.pct >= 40) msg = 'İyi gidiyorsun. Biçimsel kontrollerin yarısına yaklaştın.';
    else if (st.pct > 0) msg = 'Başlangıç yapıldı. Okulunun kılavuzunu yanında bulundurarak devam et.';
    $('#readinessMsg').textContent = msg;

    $('#checklistGrid').innerHTML = state.checklist.map(function (c) {
      var done = c.items.filter(function (i) { return i.done; }).length;
      var pct = c.items.length ? Math.round(done / c.items.length * 100) : 0;
      return '<div class="card check-cat">' +
        '<div class="card-head"><h3>' + esc(c.title) + '</h3></div>' +
        '<div class="cat-progress"><div class="bar bar-sm"><div class="bar-fill' + (pct === 100 && c.items.length ? ' done' : '') + '" style="width:' + pct + '%"></div></div><span>' + done + '/' + c.items.length + ' · %' + pct + '</span></div>' +
        '<ul class="check-list">' + (c.items.length ? c.items.map(function (it) {
          return '<li class="check-item' + (it.done ? ' done' : '') + '">' +
            '<label><input type="checkbox" data-check-cat="' + esc(c.id) + '" data-check-item="' + esc(it.id) + '"' + (it.done ? ' checked' : '') + '><span class="check-text">' + esc(it.text) + (it.custom ? '<span class="custom-badge">özel</span>' : '') + '</span></label>' +
            (it.custom ? '<button class="icon-action danger" data-del-rule="' + esc(it.id) + '" data-check-cat="' + esc(c.id) + '" aria-label="Kuralı sil" title="Kuralı sil">' + ICON_TRASH + '</button>' : '') +
          '</li>';
        }).join('') : '<li class="empty-note">Bu kategoride madde yok.</li>') + '</ul>' +
      '</div>';
    }).join('');

    var sel = $('#customRuleCat');
    var prev = sel.value;
    sel.innerHTML = state.checklist.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.title) + '</option>'; }).join('');
    if (prev && state.checklist.some(function (c) { return c.id === prev; })) sel.value = prev;
    enhanceChecklist();
  }

  /* ---------------- Pomodoro ---------------- */
  var timer = { phase: 'work', remaining: 25 * 60, total: 25 * 60, running: false, endAt: 0, interval: null };

  function phaseLength(phase) {
    var m = state.pomodoro.mode === 50 ? 50 : 25;
    return (phase === 'work' ? m : (m === 50 ? 10 : 5)) * 60;
  }

  function resetTimerPhase(phase) {
    timer.phase = phase || 'work';
    timer.total = phaseLength(timer.phase);
    timer.remaining = timer.total;
    timer.running = false;
    timer.endAt = 0;
    stopTicking();
    renderTimer();
  }

  function stopTicking() { if (timer.interval) { clearInterval(timer.interval); timer.interval = null; } }

  function startTimer() {
    if (timer.running) return;
    if (timer.remaining <= 0) timer.remaining = timer.total;
    timer.running = true;
    timer.endAt = Date.now() + timer.remaining * 1000;
    stopTicking();
    timer.interval = setInterval(tickTimer, 250);
    renderTimer();
  }

  function pauseTimer() {
    if (!timer.running) return;
    timer.remaining = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
    timer.running = false;
    stopTicking();
    renderTimer();
  }

  function tickTimer() {
    if (!timer.running) return;
    timer.remaining = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
    if (timer.remaining <= 0) { completePhase(false); return; }
    renderTimer();
  }

  function completePhase(skipped) {
    stopTicking();
    timer.running = false;
    ensureDaily();
    if (timer.phase === 'work') {
      if (!skipped) {
        state.pomodoro.sessionsTotal++;
        state.pomodoro.sessionsToday++;
        state.pomodoro.focusMinutes += Math.round(timer.total / 60);
        saveState();
        toast('Çalışma oturumu tamamlandı! Şimdi kısa bir mola zamanı.', 'success');
      }
      $('#timerAnnounce').textContent = 'Çalışma süresi bitti. Mola başladı.';
      resetTimerPhase('break');
    } else {
      if (!skipped) toast('Mola bitti. Yeni bir çalışma oturumuna hazırsın.', 'success');
      $('#timerAnnounce').textContent = 'Mola bitti.';
      resetTimerPhase('work');
    }
    renderFocus();
    try {
      if (!skipped && 'Notification' in window && Notification.permission === 'granted') new Notification('Tezname', { body: timer.phase === 'break' ? 'Çalışma oturumu tamamlandı.' : 'Mola bitti.' });
    } catch (e) {}
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }

  function renderTimer() {
    var disp = $('#timerDisplay');
    disp.textContent = fmtTime(timer.remaining);
    $('#timerPhase').textContent = timer.phase === 'work' ? 'Çalışma' : 'Mola';
    var ring = $('#timerRing');
    ring.classList.toggle('break', timer.phase === 'break');
    var progress = timer.total ? (1 - timer.remaining / timer.total) * 100 : 0;
    ring.style.setProperty('--p', progress.toFixed(2));
    $('#timerStartBtn').disabled = timer.running;
    $('#timerStartBtn').textContent = (!timer.running && timer.remaining < timer.total) ? 'Devam Et' : 'Başlat';
    $('#timerPauseBtn').disabled = !timer.running;
    $$('.mode-switch .style-opt').forEach(function (b) {
      var on = Number(b.getAttribute('data-mode')) === state.pomodoro.mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    if (currentView === 'focus') document.title = (timer.running ? fmtTime(timer.remaining) + ' · ' : '') + 'Araçlar & Yedekleme — Tezname';
  }

  function renderFocus() {
    ensureDaily();
    renderTimer();
    $('#sessionsToday').textContent = state.pomodoro.sessionsToday;
    $('#sessionsTotal').textContent = state.pomodoro.sessionsTotal;
    $('#focusMinutes').textContent = fmt(state.pomodoro.focusMinutes);
    var tw = todayWords();
    var goal = state.daily.goal || 0;
    $('#dailyGoalInput').value = goal || '';
    $('#todayWords').textContent = fmt(tw);
    $('#todayGoalText').textContent = '/ ' + fmt(goal) + ' kelime';
    var pct = goal ? Math.round(tw / goal * 100) : 0;
    $('#todayBar').style.width = clamp(pct, 0, 100) + '%';
    $('#todayBar').classList.toggle('done', goal > 0 && tw >= goal);
    $('#todayNote').textContent = !goal ? 'Bir günlük hedef belirle.' : (tw >= goal ? 'Bugünkü hedefine ulaştın! (%' + pct + ')' : 'Hedefinin %' + pct + ' kadarı tamamlandı. ' + fmt(goal - tw) + ' kelime kaldı.');
    var info = $('#backupInfo');
    if (state.updatedAt) {
      try { info.textContent = 'Son kayıt: ' + new Date(state.updatedAt).toLocaleString('tr-TR'); } catch (e) { info.textContent = ''; }
    } else info.textContent = 'Henüz kayıtlı bir değişiklik yok.';
  }

  /* ---------------- Yedekleme ---------------- */
  function exportJSON() {
    syncEditorToState();
    saveState();
    var payload = { app: 'Tezname', exportedAt: new Date().toISOString(), data: state };
    downloadFile('tezname-yedek-' + todayKey() + '.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    toast('Yedek dosyası indirildi.', 'success');
  }

  function importJSONFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try { parsed = JSON.parse(String(reader.result).replace(/^\ufeff/, '')); }
      catch (e) { toast('Dosya okunamadı. Geçerli bir JSON yedeği seçin.', 'error'); return; }
      var data = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!data || typeof data !== 'object' || !(data.meta || data.chapters || data.sources || data.roadmap)) {
        toast('Bu dosya bir Tezname yedeğine benzemiyor.', 'error');
        return;
      }
      confirmDialog({
        title: 'Yedeği geri yükle',
        message: 'Bu yedek, şu anki tüm verilerinin üzerine yazılacak. Devam etmek istiyor musun?',
        confirmText: 'Geri Yükle'
      }).then(function (ok) {
        if (!ok) return;
        state = normalize(data);
        ensureDaily();
        saveState();
        renderAll();
        toast('Yedek başarıyla geri yüklendi.', 'success');
      });
    };
    reader.onerror = function () { toast('Dosya okunurken bir hata oluştu.', 'error'); };
    reader.readAsText(file, 'utf-8');
  }

  function hasUserData() {
    var m = state.meta;
    return !!(m.title || m.student || m.advisor || m.university || m.deadline || state.chapters.length || state.sources.length ||
      roadmapStats().done || checklistStats().done || DESIGN_FIELDS.some(function (f) { return state.design[f.key]; }) || state.design.ozet || state.design.abstract);
  }

  function loadSample() {
    var go = function () {
      state = sampleState();
      state.onboarding = { done: true, dismissed: false, stage: 'topic', field: 'sosyal' };
      openStages = {};
      saveState();
      renderAll();
      showView('dashboard');
      toast('Örnek tez yüklendi. Tüm bölümleri gezebilirsin.', 'success');
    };
    if (hasUserData()) {
      confirmDialog({ title: 'Örnek tezi yükle', message: 'Mevcut verilerin örnek tez ile değiştirilecek. Önce yedek almak istersen “Araçlar & Yedekleme” bölümünü kullanabilirsin. Devam edilsin mi?', confirmText: 'Örnek Tezi Yükle' }).then(function (ok) { if (ok) go(); });
    } else go();
  }

  function resetAll() {
    confirmDialog({ title: 'Tüm verileri sıfırla', message: 'Tez bilgileri, bölümler, kaynakça, araştırma tasarımı, kontrol listesi ve zamanlayıcı istatistikleri kalıcı olarak silinecek. Bu işlem geri alınamaz.', confirmText: 'Evet, Sıfırla', danger: true }).then(function (ok) {
      if (!ok) return;
      state = defaultState();
      openStages = {};
      resetTimerPhase('work');
      saveState();
      renderAll();
      showView('dashboard');
      toast('Tüm veriler sıfırlandı.', 'success');
      openWizard();
    });
  }

  /* ---------------- Tümünü çiz ---------------- */
  function renderAll() {
    fillMetaForm();
    renderDashboardHead();
    renderRoadmap();
    renderWriting();
    updateSourceTypeFields();
    updateCitationPreview();
    renderBibliography();
    fillDesign();
    renderChecklist();
    renderFocus();
    renderKPIs();
    refreshBeginnerUI();
    if (typeof renderUpgradeAll === 'function') renderUpgradeAll();
  }

  /* ---------------- Olaylar ---------------- */
  function bindEvents() {
    $$('.nav-item').forEach(function (b) {
      b.addEventListener('click', function () { showView(b.getAttribute('data-view')); });
    });
    $('#menuBtn').addEventListener('click', function () {
      if ($('#sidebar').classList.contains('open')) closeDrawer(); else openDrawer();
    });
    $('#backdrop').addEventListener('click', closeDrawer);
    $('#themeBtn').addEventListener('click', toggleTheme);
    $('#themeBtnMobile').addEventListener('click', toggleTheme);
    $('#sampleBtn').addEventListener('click', loadSample);
    $('#resetBtn').addEventListener('click', resetAll);
    $('#resetBtn2').addEventListener('click', resetAll);

    $('#modalConfirm').addEventListener('click', function () { closeModal(true); });
    $('#modalCancel').addEventListener('click', function () { closeModal(false); });
    $('#modalBackdrop').addEventListener('click', function (e) { if (e.target === $('#modalBackdrop')) closeModal(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (modalResolve) closeModal(false);
        else closeDrawer();
      }
    });

    /* Meta */
    var metaMap = { metaTitle: 'title', metaStudent: 'student', metaAdvisor: 'advisor', metaUniversity: 'university', metaLevel: 'level', metaDeadline: 'deadline' };
    Object.keys(metaMap).forEach(function (id) {
      var el = $('#' + id);
      var handler = function () { state.meta[metaMap[id]] = el.value; renderDashboardHead(); renderKPIs(); saveSoon(); };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });

    /* Yol haritası */
    var roadmap = $('#roadmap');
    roadmap.addEventListener('click', function (e) {
      var toggle = e.target.closest('[data-toggle-stage]');
      if (toggle) {
        var id = toggle.getAttribute('data-toggle-stage');
        var li = toggle.closest('.stage');
        var open = !li.classList.contains('open');
        openStages[id] = open;
        li.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', String(open));
        return;
      }
      var del = e.target.closest('[data-del-task]');
      if (del) {
        var st = state.roadmap.find(function (s) { return s.id === del.getAttribute('data-stage'); });
        if (!st) return;
        st.tasks = st.tasks.filter(function (t) { return t.id !== del.getAttribute('data-del-task'); });
        openStages[st.id] = true;
        saveState(); renderRoadmap(); renderKPIs();
        toast('Görev silindi.');
      }
    });
    roadmap.addEventListener('change', function (e) {
      var cb = e.target;
      if (cb.matches('input[type="checkbox"][data-task]')) {
        var st = state.roadmap.find(function (s) { return s.id === cb.getAttribute('data-stage'); });
        if (!st) return;
        var t = st.tasks.find(function (x) { return x.id === cb.getAttribute('data-task'); });
        if (!t) return;
        t.done = cb.checked;
        openStages[st.id] = true;
        var wasComplete = st.tasks.length && st.tasks.every(function (x) { return x.done; });
        saveState(); renderRoadmap(); renderKPIs();
        if (wasComplete && cb.checked) toast('“' + st.title + '” aşaması tamamlandı!', 'success');
      }
    });
    roadmap.addEventListener('submit', function (e) {
      var form = e.target.closest('[data-add-task]');
      if (!form) return;
      e.preventDefault();
      var input = form.querySelector('input');
      var text = input.value.trim();
      if (!text) { toast('Lütfen bir görev yazın.', 'error'); return; }
      var st = state.roadmap.find(function (s) { return s.id === form.getAttribute('data-add-task'); });
      if (!st) return;
      st.tasks.push({ id: uid(), text: text, done: false });
      openStages[st.id] = true;
      saveState(); renderRoadmap(); renderKPIs();
      var again = $('[data-add-task="' + st.id + '"] input');
      if (again) again.focus();
      toast('Görev eklendi.', 'success');
    });

    /* Yazım: şablonlar */
    $$('.template-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tpl = TEMPLATES[btn.getAttribute('data-template')];
        if (!tpl) return;
        var apply = function (mode) {
          syncEditorToState();
          var fresh = tpl.chapters.map(function (c) { return { id: uid(), title: c[0], target: c[1], content: '' }; });
          if (mode === 'replace') state.chapters = fresh;
          else state.chapters = state.chapters.concat(fresh);
          if (mode === 'replace' || !state.activeChapterId) state.activeChapterId = state.chapters[0].id;
          saveState(); renderWriting(); renderKPIs();
          toast(tpl.name + ' şablonu uygulandı.', 'success');
        };
        if (!state.chapters.length) { apply('replace'); return; }
        confirmDialog({
          title: tpl.name + ' şablonu',
          message: 'Mevcut bölümlerin var. Şablonun bölümleri listenin sonuna eklenecek; mevcut bölümlerin ve metinlerin korunur. Devam edilsin mi?',
          confirmText: 'Sona Ekle',
          cancelText: 'Vazgeç'
        }).then(function (ok) {
          if (ok) { apply('append'); return; }
        });
      });
    });

    $('#addChapterForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('#newChapterTitle');
      var title = input.value.trim();
      if (!title) { toast('Lütfen bir bölüm adı yazın.', 'error'); return; }
      syncEditorToState();
      var ch = { id: uid(), title: title, target: 0, content: '' };
      state.chapters.push(ch);
      state.activeChapterId = ch.id;
      input.value = '';
      saveState(); renderWriting(); renderKPIs();
      $('#chapterEditor').focus();
      toast('Bölüm eklendi.', 'success');
    });

    $('#chapterList').addEventListener('click', function (e) {
      var sel = e.target.closest('[data-select-chapter]');
      if (sel) {
        syncEditorToState();
        state.activeChapterId = sel.getAttribute('data-select-chapter');
        saveSoon(); renderWriting();
        return;
      }
      var mv = e.target.closest('[data-move-chapter]');
      if (mv) {
        syncEditorToState();
        var id = mv.getAttribute('data-move-chapter');
        var dir = Number(mv.getAttribute('data-dir'));
        var i = state.chapters.findIndex(function (c) { return c.id === id; });
        var j = i + dir;
        if (i < 0 || j < 0 || j >= state.chapters.length) return;
        var tmp = state.chapters[i]; state.chapters[i] = state.chapters[j]; state.chapters[j] = tmp;
        saveState(); renderChapterList();
        return;
      }
      var del = e.target.closest('[data-del-chapter]');
      if (del) {
        var cid = del.getAttribute('data-del-chapter');
        var ch = state.chapters.find(function (c) { return c.id === cid; });
        if (!ch) return;
        confirmDialog({ title: 'Bölümü sil', message: '“' + ch.title + '” bölümü ve içindeki metin silinecek. Devam edilsin mi?', confirmText: 'Sil', danger: true }).then(function (ok) {
          if (!ok) return;
          syncEditorToState();
          var idx = state.chapters.findIndex(function (c) { return c.id === cid; });
          state.chapters = state.chapters.filter(function (c) { return c.id !== cid; });
          if (state.activeChapterId === cid) {
            var next = state.chapters[Math.min(idx, state.chapters.length - 1)];
            state.activeChapterId = next ? next.id : null;
          }
          saveState(); renderWriting(); renderKPIs();
          toast('Bölüm silindi.');
        });
      }
    });

    $('#chapterTitleInput').addEventListener('input', function () {
      var ch = getActiveChapter(); if (!ch) return;
      ch.title = this.value;
      renderChapterList(); saveSoon();
    });
    $('#chapterTitleInput').addEventListener('blur', function () {
      var ch = getActiveChapter(); if (!ch) return;
      if (!ch.title.trim()) { ch.title = 'Adsız Bölüm'; this.value = ch.title; renderChapterList(); saveState(); }
    });
    $('#chapterTargetInput').addEventListener('input', function () {
      var ch = getActiveChapter(); if (!ch) return;
      ch.target = Math.max(0, parseInt(this.value, 10) || 0);
      updateEditorStats(); renderChapterList(); renderKPIs(); saveSoon();
    });

    var editor = $('#chapterEditor');
    editor.addEventListener('input', function () {
      syncEditorToState();
      updateEditorStats();
      renderChapterList();
      renderKPIs();
      if (currentView === 'focus') renderFocus();
      saveSoon();
    });
    editor.addEventListener('blur', function () { syncEditorToState(); saveState(); });
    editor.addEventListener('paste', function (e) {
      // Yapıştırılan içeriği düz metne indirger; biçim karmaşasını önler
      if (!e.clipboardData) return;
      e.preventDefault();
      var text = e.clipboardData.getData('text/plain') || '';
      var html = text.split(/\n{2,}/).map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
      document.execCommand('insertHTML', false, html);
    });

    $$('.toolbar button').forEach(function (b) {
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () {
        editor.focus();
        var cmd = b.getAttribute('data-cmd');
        var val = b.getAttribute('data-value') || null;
        try {
          if (cmd === 'formatBlock' && val) {
            var ok = document.execCommand('formatBlock', false, val);
            if (!ok) document.execCommand('formatBlock', false, '<' + val + '>');
          } else {
            document.execCommand(cmd, false, null);
          }
        } catch (err) {}
        syncEditorToState(); updateEditorStats(); renderChapterList(); saveSoon();
      });
    });

    $('#exportDocBtn').addEventListener('click', exportWord);
    $('#exportMdBtn').addEventListener('click', exportMarkdown);

    /* Kaynakça */
    $('#srcType').addEventListener('change', function () { updateSourceTypeFields(); updateCitationPreview(); });
    $('#sourceForm').addEventListener('input', updateCitationPreview);
    $('#sourceForm').addEventListener('change', updateCitationPreview);
    $('#styleSwitch').addEventListener('click', function (e) {
      var b = e.target.closest('[data-style]');
      if (!b) return;
      state.citationStyle = b.getAttribute('data-style');
      saveState(); updateCitationPreview(); renderBibliography();
    });
    $('#sourceForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var s = readSourceForm();
      if (!s.title && !s.authors) { toast('Kaydetmek için en az yazar veya başlık girin.', 'error'); $('#srcAuthors').focus(); return; }
      if (s.id) {
        var idx = state.sources.findIndex(function (x) { return x.id === s.id; });
        if (idx >= 0) state.sources[idx] = s; else { s.id = uid(); state.sources.push(s); }
        toast('Kaynak güncellendi.', 'success');
      } else {
        s.id = uid();
        state.sources.push(s);
        toast('Kaynak kaynakçaya eklendi.', 'success');
      }
      saveState();
      clearSourceForm();
      renderBibliography(); renderKPIs();
    });
    $('#clearSourceFormBtn').addEventListener('click', function () { clearSourceForm(); });
    $('#cancelEditSourceBtn').addEventListener('click', function () { clearSourceForm(); toast('Düzenleme iptal edildi.'); });
    $('#copyInTextBtn').addEventListener('click', function () { copyWithToast(previewCache.inText, 'Metin içi atıf'); });
    $('#copyRefBtn').addEventListener('click', function () { copyWithToast(previewCache.ref, 'Kaynakça girdisi'); });

    $('#bibSearch').addEventListener('input', function () { bibQuery = this.value; renderBibliography(); });
    $('#bibList').addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var id = btn.getAttribute('data-copy-ref') || btn.getAttribute('data-copy-intext') || btn.getAttribute('data-edit-source') || btn.getAttribute('data-del-source');
      var s = state.sources.find(function (x) { return x.id === id; });
      if (!s) return;
      if (btn.hasAttribute('data-copy-ref')) {
        var sorted = sortedSources();
        var n = state.citationStyle === 'ieee' ? ieeeIndexOf(s) : sorted.indexOf(s) + 1;
        copyWithToast(formatReference(s, state.citationStyle, n).text(), 'Kaynakça girdisi');
      } else if (btn.hasAttribute('data-copy-intext')) {
        copyWithToast(formatInText(s, state.citationStyle, ieeeIndexOf(s)), 'Metin içi atıf');
      } else if (btn.hasAttribute('data-edit-source')) {
        fillSourceForm(s);
        $('#sourceForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('#srcAuthors').focus({ preventScroll: true });
        toast('Kaynak düzenleme için forma yüklendi.');
      } else if (btn.hasAttribute('data-del-source')) {
        confirmDialog({ title: 'Kaynağı sil', message: '“' + (s.title || s.authors) + '” kaynağı kaynakçanızdan silinecek. Devam edilsin mi?', confirmText: 'Sil', danger: true }).then(function (ok) {
          if (!ok) return;
          state.sources = state.sources.filter(function (x) { return x.id !== s.id; });
          if ($('#srcEditId').value === s.id) clearSourceForm();
          saveState(); renderBibliography(); renderKPIs(); updateCitationPreview();
          toast('Kaynak silindi.');
        });
      }
    });
    $('#copyBibBtn').addEventListener('click', function () { copyWithToast(bibliographyText(), 'Kaynakça'); });
    $('#exportTxtBtn').addEventListener('click', function () {
      if (!state.sources.length) { toast('Kaynak listen henüz boş.', 'error'); return; }
      var head = 'KAYNAKÇA (' + STYLE_LABELS[state.citationStyle] + ')\r\n' + (state.meta.title ? state.meta.title + '\r\n' : '') + '\r\n';
      downloadFile('kaynakca-' + state.citationStyle + '.txt', '\ufeff' + head + bibliographyText().replace(/\n/g, '\r\n') + '\r\n', 'text/plain;charset=utf-8');
      toast('Kaynakça .txt olarak indirildi.', 'success');
    });
    $('#exportBibBtn').addEventListener('click', function () {
      if (!state.sources.length) { toast('Kaynak listen henüz boş.', 'error'); return; }
      downloadFile('kaynakca.bib', '\ufeff' + toBibTeX(), 'application/x-bibtex;charset=utf-8');
      toast('BibTeX dosyası indirildi.', 'success');
    });

    /* Tasarım */
    $('#designGrid').addEventListener('input', function (e) {
      var key = e.target.getAttribute('data-design');
      if (!key) return;
      state.design[key] = e.target.value;
      updateDesignCount(key);
      saveSoon();
    });
    $('#ozetText').addEventListener('input', function () { state.design.ozet = this.value; updateAbstractIndicator('ozet'); saveSoon(); });
    $('#abstractText').addEventListener('input', function () { state.design.abstract = this.value; updateAbstractIndicator('abstract'); saveSoon(); });
    $$('[data-tag-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var key = form.getAttribute('data-tag-form');
        var input = form.querySelector('input');
        var vals = input.value.split(/[,;]/).map(function (x) { return x.trim(); }).filter(Boolean);
        if (!vals.length) return;
        var added = 0;
        vals.forEach(function (v) {
          var exists = state.design[key].some(function (t) { return t.toLocaleLowerCase('tr-TR') === v.toLocaleLowerCase('tr-TR'); });
          if (!exists) { state.design[key].push(v); added++; }
        });
        input.value = '';
        renderTags(key); saveState();
        if (!added) toast('Bu anahtar kelime zaten ekli.', 'error');
      });
    });
    document.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-remove-tag]');
      if (rm) {
        var key = rm.getAttribute('data-remove-tag');
        state.design[key].splice(Number(rm.getAttribute('data-index')), 1);
        renderTags(key); saveState();
      }
      var ca = e.target.closest('[data-copy-abstract]');
      if (ca) {
        var which = ca.getAttribute('data-copy-abstract');
        var d = state.design;
        var txt = (d[which] || '').trim();
        if (which === 'ozet' && d.keywordsTr.length) txt += '\n\nAnahtar Kelimeler: ' + d.keywordsTr.join(', ');
        if (which === 'abstract' && d.keywordsEn.length) txt += '\n\nKeywords: ' + d.keywordsEn.join(', ');
        copyWithToast(txt, which === 'ozet' ? 'Özet' : 'Abstract');
      }
    });
    $('#copyDesignBtn').addEventListener('click', function () { copyWithToast(designAsPlain(), 'Araştırma tasarımı'); });

    /* Kontrol listesi */
    $('#checklistGrid').addEventListener('change', function (e) {
      var cb = e.target;
      if (!cb.matches('input[type="checkbox"][data-check-item]')) return;
      var cat = state.checklist.find(function (c) { return c.id === cb.getAttribute('data-check-cat'); });
      if (!cat) return;
      var it = cat.items.find(function (x) { return x.id === cb.getAttribute('data-check-item'); });
      if (!it) return;
      it.done = cb.checked;
      saveState(); renderChecklist();
      var st = checklistStats();
      if (st.total && st.done === st.total && cb.checked) toast('Tüm biçimsel kontroller tamamlandı!', 'success');
    });
    $('#checklistGrid').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del-rule]');
      if (!del) return;
      var cat = state.checklist.find(function (c) { return c.id === del.getAttribute('data-check-cat'); });
      if (!cat) return;
      cat.items = cat.items.filter(function (x) { return x.id !== del.getAttribute('data-del-rule'); });
      saveState(); renderChecklist();
      toast('Kural silindi.');
    });
    $('#customRuleForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var text = $('#customRuleText').value.trim();
      if (!text) { toast('Lütfen bir kural yazın.', 'error'); return; }
      var cat = state.checklist.find(function (c) { return c.id === $('#customRuleCat').value; }) || state.checklist[0];
      cat.items.push({ id: uid(), text: text, done: false, custom: true });
      $('#customRuleText').value = '';
      saveState(); renderChecklist();
      toast('Kural eklendi.', 'success');
    });

    /* Pomodoro */
    $('#timerStartBtn').addEventListener('click', startTimer);
    $('#timerPauseBtn').addEventListener('click', pauseTimer);
    $('#timerResetBtn').addEventListener('click', function () { resetTimerPhase(timer.phase); toast('Zamanlayıcı sıfırlandı.'); });
    $('#timerSkipBtn').addEventListener('click', function () { completePhase(true); });
    $$('.mode-switch .style-opt').forEach(function (b) {
      b.addEventListener('click', function () {
        var mode = Number(b.getAttribute('data-mode')) === 50 ? 50 : 25;
        if (mode === state.pomodoro.mode) return;
        var change = function () {
          state.pomodoro.mode = mode;
          saveState();
          resetTimerPhase('work');
          toast(mode + ' / ' + (mode === 50 ? 10 : 5) + ' moduna geçildi.');
        };
        if (timer.running || timer.remaining < timer.total) {
          confirmDialog({ title: 'Modu değiştir', message: 'Devam eden oturum sıfırlanacak. Mod değiştirilsin mi?', confirmText: 'Değiştir' }).then(function (ok) { if (ok) change(); });
        } else change();
      });
    });
    $('#dailyGoalInput').addEventListener('input', function () {
      state.daily.goal = Math.max(0, parseInt(this.value, 10) || 0);
      var tw = todayWords(), goal = state.daily.goal;
      $('#todayGoalText').textContent = '/ ' + fmt(goal) + ' kelime';
      var pct = goal ? Math.round(tw / goal * 100) : 0;
      $('#todayBar').style.width = clamp(pct, 0, 100) + '%';
      $('#todayBar').classList.toggle('done', goal > 0 && tw >= goal);
      $('#todayNote').textContent = !goal ? 'Bir günlük hedef belirle.' : (tw >= goal ? 'Bugünkü hedefine ulaştın! (%' + pct + ')' : 'Hedefinin %' + pct + ' kadarı tamamlandı. ' + fmt(goal - tw) + ' kelime kaldı.');
      saveSoon();
    });
    $('#resetTodayBtn').addEventListener('click', function () {
      state.daily.baseline = totalWords();
      state.daily.date = todayKey();
      saveState(); renderFocus();
      toast('Bugünün kelime sayacı sıfırlandı.');
    });

    /* Yedekleme */
    $('#exportJsonBtn').addEventListener('click', exportJSON);
    $('#importJsonBtn').addEventListener('click', function () { $('#importJsonInput').click(); });
    $('#importJsonInput').addEventListener('change', function () {
      importJSONFile(this.files && this.files[0]);
      this.value = '';
    });

    window.addEventListener('hashchange', function () {
      var v = location.hash.replace('#', '');
      if (VIEW_TITLES[v] && v !== currentView) showView(v, false);
    });
    window.addEventListener('beforeunload', function () { syncEditorToState(); saveState(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { syncEditorToState(); saveState(); }
      else if (timer.running) tickTimer();
    });
  }


  /* =========================================================
     Tezname — Yeni başlayanlar için rehberli deneyim
     ========================================================= */

  /* ---------- Durum alanları ---------- */
  function ensureBeginnerState() {
    if (!state.onboarding || typeof state.onboarding !== 'object') state.onboarding = { done: false, dismissed: false, stage: '', field: '' };
    if (!state.topic || typeof state.topic !== 'object') state.topic = { field: '', who: '', curious: '', ideas: [] };
  }

  var LEVEL_LABELS = { 'Lisans': 'Lisans Bitirme Projesi', 'Yüksek Lisans': 'Yüksek Lisans Tezi', 'Doktora': 'Doktora Tezi' };

  /* ---------- Yol haritası: günlük dil açıklamaları ---------- */
  var STAGE_PLAIN = {
    'Konu Seçimi': 'Ne hakkında yazacağına karar ver. Aklında konu yoksa “Konu Bul & Netleştir” bölümü sana öneriler hazırlar.',
    'Literatür Taraması': 'Konunla ilgili daha önce yazılmış kitap, makale ve tezleri bul, oku ve not al. Böylece konuyu kimlerin nasıl çalıştığını görürsün.',
    'Tez Önerisi': 'Neyi, neden ve nasıl araştıracağını 2–5 sayfalık kısa bir planla anlat ve danışmanına / enstitüye sun.',
    'Yöntem / Metodoloji': 'Bilgiyi nasıl toplayacağına karar ver: anket mi, görüşme mi, deney mi? Kimlerden toplayacağını da belirle.',
    'Veri Toplama & Analiz': 'Planladığın bilgileri topla, düzenle ve incele. Sonuçları tablo ya da alıntılarla göster.',
    'Yazım Süreci': 'Bölümleri tek tek yaz. “Bölüm Bölüm Yaz” sayfasında her bölüm için ne yazacağını anlatan rehberler var.',
    'Biçimsel Kontrol': 'Kenar boşlukları, yazı tipi, sayfa numaraları ve kaynakçanın okulunun kurallarına uyduğunu kontrol et.',
    'Savunma Hazırlığı': 'Jüri önünde tezini anlatacağın sunumu hazırla, olası sorulara çalış ve teslim işlemlerini tamamla.'
  };

  /* ---------- Başlangıç sihirbazı ---------- */
  var wizard = { step: 0, level: '', field: '', stage: '', name: '', months: '' };
  var wizardLastFocus = null;

  var WIZ_LEVELS = [
    { v: 'Lisans', t: 'Lisans Bitirme Projesi', d: 'Üniversitenin son yılında hazırlanan mezuniyet çalışması. Genellikle daha kısa ve kapsamı daha dardır.' },
    { v: 'Yüksek Lisans', t: 'Yüksek Lisans Tezi', d: 'Yüksek lisans eğitiminin sonunda yazılan, bir konuyu derinlemesine inceleyen araştırma.' },
    { v: 'Doktora', t: 'Doktora Tezi', d: 'Alana yeni bir katkı sunması beklenen, en kapsamlı tez türü.' }
  ];
  var WIZ_FIELDS = [
    { v: 'sosyal', t: 'Sosyal Bilimler', d: 'Eğitim, psikoloji, işletme, sosyoloji, tarih, hukuk, iletişim…' },
    { v: 'fen', t: 'Fen & Mühendislik', d: 'Mühendislik, bilgisayar, matematik, fizik, kimya, biyoloji…' },
    { v: 'saglik', t: 'Sağlık Bilimleri', d: 'Hemşirelik, tıp, beslenme, fizyoterapi, eczacılık…' },
    { v: 'genel', t: 'Emin değilim', d: 'Sorun değil! Her alana uyan genel bir bölüm listesiyle başlarız.' }
  ];
  var WIZ_STAGES = [
    { v: 'none', t: 'Henüz konum bile yok', d: 'Nereden başlayacağını bilmiyorsun. Önce birlikte konu bulalım.' },
    { v: 'idea', t: 'Aklımda bir fikir var ama net değil', d: 'Bir şeyler düşünüyorsun ama nasıl yazacağını bilmiyorsun. Fikrini netleştirelim.' },
    { v: 'topic', t: 'Konum belli, yazmaya başlayacağım', d: 'Konun belli. Planını çıkarıp yazmaya geçelim.' }
  ];
  var WIZ_MONTHS = [
    { v: '3', t: 'Yaklaşık 3 ay' }, { v: '6', t: 'Yaklaşık 6 ay' }, { v: '12', t: 'Yaklaşık 1 yıl' }, { v: '', t: 'Henüz belli değil' }
  ];

  function wizCards(list, key, selected) {
    return '<div class="wiz-cards">' + list.map(function (o) {
      var on = o.v === selected;
      return '<button type="button" class="wiz-card' + (on ? ' selected' : '') + '" data-wiz-key="' + key + '" data-wiz-value="' + esc(o.v) + '" aria-pressed="' + on + '">' +
        '<span class="wiz-card-check" aria-hidden="true"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><strong>' + esc(o.t) + '</strong>' + (o.d ? '<span>' + esc(o.d) + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function renderWizard() {
    var body = $('#wizardBody');
    var html = '';
    var s = wizard.step;
    if (s === 0) {
      html = '<div class="wiz-welcome"><p class="eyebrow">Hoş geldin</p><h2 id="wizardTitle">Tez yazmak gözünü korkutmasın.</h2>' +
        '<p class="wiz-lead">4 kısa soruyla sana özel yol haritanı hazırlayalım.</p>' +
        '<ul class="wiz-points"><li>Hiç tez yazmamış olsan da adım adım ilerleyeceksin.</li><li>Her sayfada ne yapman gerektiğini sade bir dille anlatıyoruz.</li><li>Yazdıkların yalnızca senin bilgisayarında saklanır.</li></ul></div>';
    } else if (s === 1) {
      html = '<p class="wiz-step">Soru 1 / 4</p><h2 id="wizardTitle">Hangi düzeyde yazıyorsun?</h2><p class="wiz-lead">Sana uygun bölüm listesini ve önerileri buna göre hazırlayacağız.</p>' + wizCards(WIZ_LEVELS, 'level', wizard.level);
    } else if (s === 2) {
      html = '<p class="wiz-step">Soru 2 / 4</p><h2 id="wizardTitle">Bölümün hangisine daha yakın?</h2><p class="wiz-lead">Tezinin bölüm başlıkları alanına göre biraz değişir. Emin değilsen son seçeneği işaretle.</p>' + wizCards(WIZ_FIELDS, 'field', wizard.field);
    } else if (s === 3) {
      html = '<p class="wiz-step">Soru 3 / 4</p><h2 id="wizardTitle">Şu an neredesin?</h2><p class="wiz-lead">Sana ilk olarak ne yapman gerektiğini söyleyebilmemiz için soruyoruz.</p>' + wizCards(WIZ_STAGES, 'stage', wizard.stage);
    } else {
      html = '<p class="wiz-step">Soru 4 / 4 · İsteğe bağlı</p><h2 id="wizardTitle">Adın ve yaklaşık teslim süren</h2><p class="wiz-lead">İstersen boş bırakabilirsin; sonradan da ekleyebilirsin.</p>' +
        '<label class="field wiz-field"><span>Adın</span><input type="text" id="wizName" placeholder="Adın (isteğe bağlı)" value="' + esc(wizard.name) + '" maxlength="80"></label>' +
        '<label class="field wiz-field wiz-topic"><span>Tez konun (biliyorsan)</span><input type="text" id="wizTopic" placeholder="Örn. Hemşirelerde tükenmişlik sendromu" value="' + esc(wizard.topic || '') + '" maxlength="220"><small class="hint">Yazarsan konuna özel 8 adımlık yol haritanı ve araştırma sorularını hazırlarız. Bilmiyorsan boş bırak.</small></label>' +
        '<span class="wiz-label">Teslime yaklaşık ne kadar süren var?</span>' +
        '<div class="wiz-cards wiz-cards-small">' + WIZ_MONTHS.map(function (o) {
          var on = o.v === wizard.months;
          return '<button type="button" class="wiz-card' + (on ? ' selected' : '') + '" data-wiz-key="months" data-wiz-value="' + o.v + '" aria-pressed="' + on + '"><span class="wiz-card-check" aria-hidden="true"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><strong>' + esc(o.t) + '</strong></button>';
        }).join('') + '</div>';
    }
    body.innerHTML = html;
    $$('#wizardProgress span').forEach(function (el, i) { el.classList.toggle('on', i <= s); });
    $('#wizardBack').hidden = s === 0;
    $('#wizardSkip').hidden = s !== 4;
    $('#wizardNext').textContent = s === 0 ? 'Başlayalım' : (s === 4 ? 'Yol Haritamı Hazırla' : 'Devam');
    var first = body.querySelector('button, input');
    if (first && s !== 0) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }

  function openWizard() {
    ensureBeginnerState();
    wizardLastFocus = document.activeElement;
    wizard = {
      step: 0,
      level: state.onboarding.done ? state.meta.level : '',
      field: state.onboarding.field || '',
      stage: state.onboarding.stage || '',
      name: state.meta.student || '',
      months: '',
      topic: state.meta.title || ''
    };
    $('#wizardBackdrop').hidden = false;
    document.body.classList.add('no-scroll');
    renderWizard();
    closeDrawer();
  }

  function closeWizard(markDismissed) {
    $('#wizardBackdrop').hidden = true;
    document.body.classList.remove('no-scroll');
    if (markDismissed) { ensureBeginnerState(); state.onboarding.dismissed = true; saveState(); }
    if (wizardLastFocus && wizardLastFocus.focus) { try { wizardLastFocus.focus(); } catch (e) {} }
  }

  function wizardNext() {
    var s = wizard.step;
    if (s === 1 && !wizard.level) { toast('Devam etmek için bir seçenek işaretle.', 'error'); return; }
    if (s === 2 && !wizard.field) { toast('Devam etmek için bir seçenek işaretle. Emin değilsen “Emin değilim” seçeneğini seçebilirsin.', 'error'); return; }
    if (s === 3 && !wizard.stage) { toast('Devam etmek için bir seçenek işaretle.', 'error'); return; }
    if (s === 4) {
      var n = $('#wizName'); if (n) wizard.name = n.value.trim();
      var wt = $('#wizTopic'); if (wt) wizard.topic = wt.value.trim();
      finishWizard();
      return;
    }
    wizard.step++;
    renderWizard();
  }

  function addMonthsISO(m) {
    var d = new Date();
    d.setMonth(d.getMonth() + m);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function finishWizard() {
    ensureBeginnerState();
    if (wizard.level) state.meta.level = wizard.level;
    if (wizard.name) state.meta.student = wizard.name;
    if (wizard.months) state.meta.deadline = addMonthsISO(parseInt(wizard.months, 10));
    state.onboarding.done = true;
    state.onboarding.dismissed = false;
    state.onboarding.stage = wizard.stage || 'none';
    state.onboarding.field = wizard.field || 'genel';

    var tplKey = TEMPLATES[state.onboarding.field] ? state.onboarding.field : 'genel';
    var applySkeleton = function (replace) {
      var fresh = TEMPLATES[tplKey].chapters.map(function (c) { return { id: uid(), title: c[0], target: c[1], content: '' }; });
      state.chapters = replace ? fresh : state.chapters;
      state.activeChapterId = state.chapters[0] ? state.chapters[0].id : null;
    };
    var chaptersHaveText = state.chapters.some(function (c) { return chapterWords(c) > 0; });
    if (!state.chapters.length) applySkeleton(true);
    else if (!chaptersHaveText) applySkeleton(true);

    // Başlangıç adımına göre yol haritası: konusu belli olan için konu seçimi tamamlanmış sayılır
    var wizHadProgress = roadmapHasProgress();
    if (state.onboarding.stage === 'topic' && state.roadmap[0]) {
      state.roadmap[0].tasks.forEach(function (t) { t.done = true; });
    }
    var wizTopic = (wizard.topic || '').trim();
    var planMade = false;
    if (wizTopic.length >= 6 && tokenizeTR(wizTopic).length >= 2) {
      ensurePlanState();
      state.plan = buildPlan(wizTopic);
      if (!wizHadProgress) {
        state.meta.title = state.plan.topic;
        state.roadmap = state.plan.stages.map(function (st) { return { id: uid(), title: st.title, tasks: st.tasks.map(function (t) { return { id: uid(), text: t, done: false }; }) }; });
        if (!(state.design.problem || '').trim()) state.design.problem = state.plan.problem;
        if (!(state.design.purpose || '').trim()) state.design.purpose = state.plan.purpose;
        if (!(state.design.questions || '').trim()) state.design.questions = state.plan.questions.map(function (q, i) { return (i + 1) + '. ' + q; }).join('\n');
        if (!(state.design.hypotheses || '').trim()) state.design.hypotheses = state.plan.hypotheses;
        if (!(state.design.method || '').trim()) state.design.method = state.plan.method;
        state.plan.applied = true;
      } else if (!state.meta.title.trim()) {
        state.meta.title = state.plan.topic;
      }
      planMade = true;
    }
    saveState();
    renderAll();
    closeWizard(false);
    showView('dashboard');
    var card = $('#nextCard');
    if (card) { card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse'); }
    toast(planMade ? 'Konuna özel yol haritan hazır! Ayrıntılar “Neredeyim?” sayfasının üstündeki kartta.' : 'Yol haritan hazır! Şimdi yapman gereken tek şey aşağıda yazıyor.', 'success');
  }

  /* ---------- Şimdi Yapman Gereken Tek Şey ---------- */
  function designFilled() {
    return DESIGN_FIELDS.filter(function (f) { return (state.design[f.key] || '').trim(); }).length;
  }

  function computeNextAction() {
    ensureBeginnerState();
    var rs = roadmapStats();
    var stageIdx = state.roadmap.findIndex(function (st) { return !st.tasks.length || st.tasks.some(function (t) { return !t.done; }); });
    var stepNo = stageIdx < 0 ? state.roadmap.length : stageIdx + 1;
    var a;
    if (!state.onboarding.done && !hasUserData()) {
      a = { title: 'Başlangıç sihirbazını tamamla', text: '4 kısa soruyla sana özel yol haritanı hazırlayalım. Sadece 1 dakika sürer.', btn: 'Sihirbazı Başlat', action: 'wizard', step: 1 };
    } else if (!state.meta.title.trim()) {
      a = { title: 'Tez konunu bul ve netleştir', text: 'Henüz bir tez başlığın yok. Üç basit soruyu cevapla, sana uygun konu önerileri hazırlayalım.', btn: 'Konu Bulmaya Git', view: 'topic', step: 1 };
    } else if (!state.chapters.length) {
      a = { title: 'Tezinin bölüm listesini oluştur', text: 'Tezinin hangi bölümlerden oluşacağını belirle. Alanına uygun hazır bir liste seçebilirsin.', btn: 'Bölüm Listesi Oluştur', view: 'writing', step: 2 };
    } else if (designFilled() < 3) {
      a = { title: 'Araştırma planını çıkar', text: '“' + state.meta.title.trim() + '” için neyi, neden ve nasıl araştıracağını birkaç cümleyle yaz. Her kutu için hazır başlangıç cümleleri var.', btn: 'Planlamaya Başla', view: 'design', step: 3 };
    } else {
      var pending = state.chapters.find(function (c) {
        if (/kaynak|ekler/i.test(c.title)) return false;
        var w = chapterWords(c);
        return c.target ? w < c.target * 0.8 : w < 300;
      });
      if (pending) {
        var w = chapterWords(pending);
        a = { title: '“' + pending.title + '” bölümünü yaz', text: w ? 'Bu bölümde şu an ' + fmt(w) + ' kelime var' + (pending.target ? ', hedefin ' + fmt(pending.target) + ' kelime' : '') + '. Kaldığın yerden devam et; ne yazacağını anlatan rehber bölümün üstünde.' : 'Bu bölüm henüz boş. Bölümün üstündeki rehbere bak ve “Taslak Başlangıç Ekle” ile başla.', btn: 'Bu Bölümü Yaz', view: 'writing', chapter: pending.id, step: Math.max(stepNo, 4) };
      } else if (state.sources.length < 5) {
        a = { title: 'Kullandığın kaynakları kaynakçaya ekle', text: 'Şu an ' + state.sources.length + ' kaynağın var. Okuduğun kitap, makale ve tezleri ekle; kaynakça biçimini senin yerine hazırlayalım.', btn: 'Kaynak Ekle', view: 'references', step: 6 };
      } else if (!(state.design.ozet || '').trim()) {
        a = { title: 'Tezinin özetini yaz', text: 'Bölümlerin büyük ölçüde hazır. Şimdi araştırmanı 150–300 kelimeyle anlatan özeti yaz.', btn: 'Özeti Yaz', view: 'design', step: 6 };
      } else if (checklistStats().pct < 100) {
        a = { title: 'Teslim öncesi kontrolleri yap', text: 'Kenar boşlukları, yazı tipi ve sayfa numaraları gibi biçim kurallarını kontrol listesinden tek tek işaretle.', btn: 'Kontrol Listesine Git', view: 'checklist', step: 7 };
      } else if (rs.pct < 100) {
        a = { title: 'Yol haritandaki kalan görevleri tamamla', text: 'Yazım ve kontroller tamam görünüyor. Yol haritasında işaretlemediğin görevleri gözden geçir.', btn: 'Yol Haritasına Bak', action: 'roadmap', step: stepNo };
      } else {
        a = { title: 'Tebrikler, tezin teslime hazır görünüyor!', text: 'Son bir kez danışmanının geri bildirimlerini kontrol et ve savunma sunumunu hazırla.', btn: 'Savunma Rehberine Bak', view: 'guide', step: 8 };
      }
    }
    return a;
  }

  var nextActionCurrent = null;
  function renderNextAction() {
    if (!$('#nextCard')) return;
    ensureBeginnerState();
    var a = computeNextAction();
    nextActionCurrent = a;
    $('#nextTitle').textContent = a.title;
    $('#nextText').textContent = a.text;
    $('#nextActionBtn').textContent = a.btn;
    var total = state.roadmap.length || 8;
    $('#nextStepLabel').textContent = 'Adım ' + Math.min(a.step || 1, total) + ' / ' + total;
    var rs = roadmapStats();
    $('#nextProgressText').textContent = '%' + rs.pct;
    $('#nextProgressBar').style.width = rs.pct + '%';
    $('#nextProgressBar').classList.toggle('done', rs.pct === 100 && rs.total > 0);
  }

  function runNextAction() {
    var a = nextActionCurrent || computeNextAction();
    if (a.action === 'wizard') { openWizard(); return; }
    if (a.action === 'roadmap') { var rm = $('#roadmap'); if (rm) rm.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (a.chapter) { syncEditorToState(); state.activeChapterId = a.chapter; }
    if (a.view) showView(a.view);
  }

  /* ---------- Konu Bul & Netleştir ---------- */
  var TOPIC_EXAMPLES = [
    { field: 'eğitim teknolojileri', who: 'üniversite öğrencileri', curious: 'motivasyon' },
    { field: 'sosyal medya', who: 'lise öğrencileri', curious: 'özgüven' },
    { field: 'uzaktan çalışma', who: 'çalışanlar', curious: 'iş doyumu' },
    { field: 'yapay zekâ', who: 'sağlık çalışanları', curious: 'kullanım kaygısı' },
    { field: 'sürdürülebilirlik', who: 'tüketiciler', curious: 'satın alma davranışı' }
  ];

  function capTR(s) { s = String(s || '').trim(); return s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s; }
  var TITLE_SMALL = ['ve', 'ile', 'veya', 'ya', 'de', 'da', 'için', 'gibi'];
  function titleCaseTR(s) {
    return String(s || '').trim().split(/\s+/).map(function (w, i) {
      var lw = w.toLocaleLowerCase('tr-TR');
      if (i > 0 && TITLE_SMALL.indexOf(lw) >= 0) return lw;
      return capTR(w);
    }).join(' ');
  }

  function generateTopicIdeas(field, who, curious) {
    var F = titleCaseTR(field), W = titleCaseTR(who), C = titleCaseTR(curious);
    var ideas = [
      { title: F + ' ve ' + W + ': ' + C + ' Üzerine Bir İnceleme',
        why: 'Konuyu, kimi incelediğini ve neyi merak ettiğini tek başlıkta toplar. Keşfetmeye yönelik çalışmalar için uygundur.' },
      { title: W + ' Açısından ' + F + ' Kullanımı ile ' + C + ' Arasındaki İlişki',
        why: 'İki şey arasında bir bağ olup olmadığını sorar. Anketle yapılan çalışmalar için uygundur.' },
      { title: F + ' Uygulamalarının ' + W + ' Üzerindeki Etkisi: ' + C + ' Örneği',
        why: 'Bir uygulamanın ya da durumun etkisini anlamaya odaklanır.' },
      { title: W + ' Gözünden ' + F + ': ' + C + ' Deneyimlerinin İncelenmesi',
        why: 'İnsanların kendi deneyimlerini ve görüşlerini anlatmasına dayanır. Görüşme yapılan çalışmalar için uygundur.' }
    ];
    ideas.forEach(function (idea) {
      idea.questions = [
        W.charAt(0).toLocaleUpperCase('tr-TR') + W.slice(1) + ' arasında ' + C + ' düzeyi nasıldır?',
        F.charAt(0).toLocaleUpperCase('tr-TR') + F.slice(1) + ' ile ' + C + ' arasında bir ilişki var mıdır?',
        C.charAt(0).toLocaleUpperCase('tr-TR') + C.slice(1) + ', yaş, cinsiyet ya da deneyim gibi özelliklere göre değişmekte midir?'
      ];
    });
    return ideas;
  }

  function renderTopicChips() {
    var box = $('#topicChips');
    if (!box) return;
    box.innerHTML = '<span class="chip-label">Fikir almak için örnek seç:</span>' + TOPIC_EXAMPLES.map(function (e, i) {
      return '<button type="button" class="chip" data-topic-example="' + i + '">' + esc(capTR(e.field)) + ' · ' + esc(e.who) + ' · ' + esc(e.curious) + '</button>';
    }).join('');
    $('#topicFieldList').innerHTML = TOPIC_EXAMPLES.map(function (e) { return '<option value="' + esc(e.field) + '">'; }).join('');
  }

  function renderTopicResults() {
    ensureBeginnerState();
    var t = state.topic;
    $('#topicField').value = t.field || '';
    $('#topicWho').value = t.who || '';
    $('#topicCurious').value = t.curious || '';
    var ideas = Array.isArray(t.ideas) ? t.ideas : [];
    $('#topicResultsCard').hidden = !ideas.length;
    $('#topicResults').innerHTML = ideas.map(function (idea, i) {
      var chosen = state.meta.title.trim() === idea.title;
      return '<article class="topic-idea' + (chosen ? ' chosen' : '') + '">' +
        '<span class="topic-idea-num">Öneri ' + (i + 1) + '</span>' +
        '<h3>' + esc(idea.title) + '</h3>' +
        '<p class="muted">' + esc(idea.why) + '</p>' +
        '<p class="topic-q-label">Bu konuyla cevaplayabileceğin araştırma soruları:</p>' +
        '<ul class="topic-questions">' + idea.questions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' +
        '<button type="button" class="btn ' + (chosen ? 'btn-outline' : 'btn-primary') + ' btn-sm" data-choose-topic="' + i + '">' + (chosen ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg> Tez Konun Oldu' : 'Bunu Tez Konum Yap') + '</button>' +
      '</article>';
    }).join('');
    var hasTitle = !!state.meta.title.trim();
    $('#currentTopicCard').hidden = !hasTitle;
    $('#currentTopicTitle').textContent = state.meta.title;
  }

  function chooseTopic(i) {
    ensureBeginnerState();
    var idea = state.topic.ideas[i];
    if (!idea) return;
    state.meta.title = idea.title;
    if (!(state.design.questions || '').trim()) {
      state.design.questions = idea.questions.map(function (q, k) { return (k + 1) + '. ' + q; }).join('\n');
    }
    if (state.roadmap[0] && state.onboarding && state.onboarding.stage !== 'none') { /* konu netleşiyor */ }
    saveState();
    fillMetaForm();
    renderDashboardHead();
    fillDesign();
    renderTopicResults();
    renderNextAction();
    ensurePlanState();
    state.plan = buildPlan(idea.title);
    saveState();
    renderPlan();
    renderComplexTopicNote();
    toast('“' + idea.title + '” tez konun oldu. Konuna özel yol haritası “Neredeyim?” sayfasında hazır.', 'success');
  }

  /* ---------- Planlama kartları: başlangıç cümleleri ve örnekler ---------- */
  var DESIGN_HELP = {
    problem: { plain: 'Problem cümlesi ne demek? Kısaca: “Ortada ne sorun var, neden araştırıyorsun?”', starter: 'Bu araştırmanın problemi, [kim/ne] açısından [konu] konusunun yeterince incelenmemiş olmasıdır.', example: 'Bu araştırmanın problemi, uzaktan eğitim sürecinde üniversite öğrencilerinin motivasyonlarının hangi etmenlerden etkilendiğinin yeterince bilinmemesidir.' },
    purpose: { plain: 'Amaç ne demek? Kısaca: “Bu çalışmanın sonunda neyi öğrenmiş ya da göstermiş olmak istiyorsun?”', starter: 'Bu araştırmada, [hedef kitle] üzerindeki [konu] etkisinin incelenmesi amaçlanmaktadır.', example: 'Bu araştırmada, uzaktan eğitimin üniversite öğrencilerinin akademik motivasyonu üzerindeki etkisinin incelenmesi amaçlanmaktadır.' },
    importance: { plain: 'Önem ne demek? Kısaca: “Bu çalışma kime, ne fayda sağlayacak?”', starter: 'Bu araştırma, [kim] için [hangi konuda] yol gösterici bilgiler sunması açısından önemlidir.', example: 'Bu araştırma, öğretim elemanlarına uzaktan eğitimde öğrenci motivasyonunu artıracak uygulamalar konusunda yol gösterici bilgiler sunması açısından önemlidir.' },
    questions: { plain: 'Araştırma sorusu ne demek? Kısaca: “Çalışmanın sonunda cevaplamak istediğin sorular neler?” Her satıra bir soru yaz.', starter: '1. [Hedef kitle] arasında [konu] düzeyi nasıldır?\n2. [Konu], [özellik: cinsiyet, yaş vb.] göre değişmekte midir?', example: '1. Üniversite öğrencilerinin akademik motivasyon düzeyleri nasıldır?\n2. Motivasyon düzeyleri cinsiyete göre değişmekte midir?' },
    hypotheses: { plain: 'Hipotez ne demek? Kısaca: “Araştırmadan önce tahmin ettiğin sonuç.” H0 “fark/ilişki yok”, H1 “fark/ilişki var” der. Görüşme yaptığın bir çalışmada boş bırakabilirsin.', starter: 'H0: [Gruplar] arasında [konu] açısından anlamlı bir fark yoktur.\nH1: [Gruplar] arasında [konu] açısından anlamlı bir fark vardır.', example: 'H0: Kız ve erkek öğrencilerin motivasyon düzeyleri arasında anlamlı bir fark yoktur.\nH1: Kız ve erkek öğrencilerin motivasyon düzeyleri arasında anlamlı bir fark vardır.' },
    method: { plain: 'Yöntem ne demek? Kısaca: “Bilgiyi kimden, nasıl toplayacaksın ve nasıl inceleyeceksin?”', starter: 'Araştırma [nicel/nitel] yöntemle yürütülecektir. Veriler [kim] arasından seçilen [kaç] kişiden [anket/görüşme] ile toplanacak ve [nasıl] analiz edilecektir.', example: 'Araştırma nicel yöntemle yürütülecektir. Veriler üniversite öğrencileri arasından seçilen 300 kişiden çevrim içi anket ile toplanacak ve istatistik programıyla analiz edilecektir.' },
    limitations: { plain: 'Sınırlılık ne demek? Kısaca: “Çalışman neleri kapsamıyor ya da hangi kısıtları var?”', starter: 'Bu araştırma, [zaman] döneminde [yer/grup] ile ve [kullanılan araç] ile sınırlıdır.', example: 'Bu araştırma, 2025-2026 eğitim-öğretim yılında bir devlet üniversitesinde öğrenim gören öğrenciler ile sınırlıdır.' }
  };

  function enhanceDesignCards() {
    DESIGN_FIELDS.forEach(function (f) {
      var ta = $('#design-' + f.key);
      var help = DESIGN_HELP[f.key];
      if (!ta || !help) return;
      var card = ta.closest('.design-card');
      var guide = card.querySelector('.design-guide');
      if (guide) guide.textContent = help.plain;
      if (card.querySelector('.design-tools')) return;
      var tools = document.createElement('div');
      tools.className = 'design-tools';
      tools.innerHTML = '<button type="button" class="btn btn-outline btn-sm" data-starter="' + f.key + '">Hazır Başlangıç Cümlesi Ekle</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-example="' + f.key + '" aria-expanded="false">Örnek Gör</button>';
      ta.parentNode.insertBefore(tools, ta);
      var ex = document.createElement('div');
      ex.className = 'example-box';
      ex.id = 'example-' + f.key;
      ex.hidden = true;
      ex.innerHTML = '<span class="example-label">Örnek</span><p>' + esc(help.example).replace(/\n/g, '<br>') + '</p>';
      ta.parentNode.insertBefore(ex, ta.nextSibling);
    });
  }

  function insertStarter(key) {
    var ta = $('#design-' + key);
    var help = DESIGN_HELP[key];
    if (!ta || !help) return;
    var cur = ta.value;
    ta.value = cur.trim() ? cur.replace(/\s+$/, '') + '\n' + help.starter : help.starter;
    state.design[key] = ta.value;
    updateDesignCount(key);
    saveState();
    ta.focus();
    var start = ta.value.indexOf('[', ta.value.length - help.starter.length);
    if (start >= 0) { var end = ta.value.indexOf(']', start); try { ta.setSelectionRange(start, end + 1); } catch (e) {} }
    renderNextAction();
    toast('Başlangıç cümlesi eklendi. Köşeli parantezli yerleri doldur.', 'success');
  }

  /* ---------- Bölüm rehberleri ---------- */
  var CHAPTER_GUIDES = [
    { match: /giri[şs]|problem/i, tips: ['Okuyucuya konunu tanıt: Neden bu konu önemli?', 'Araştırmanın problemini, amacını ve önemini kısaca anlat.', 'Araştırma sorularını ve varsa sınırlılıkları yaz.', 'Tezin geri kalanında hangi bölümlerin olduğunu bir paragrafla özetleyebilirsin.'],
      starter: '<h2>Problem Durumu</h2><p>[Konunu] son yıllarda giderek daha fazla önem kazanmıştır. [Bu konunun neden önemli olduğunu 2–3 cümleyle anlat.]</p><p>Ancak [hangi konuda eksik ya da sorun olduğunu yaz]. Bu nedenle bu araştırmada [neyi araştırdığını yaz].</p><h2>Araştırmanın Amacı</h2><p>Bu araştırmanın amacı, [neyi, kim üzerinde incelediğini yaz].</p><h2>Araştırmanın Önemi</h2><p>Bu araştırma, [kime ve nasıl fayda sağlayacağını yaz] açısından önemlidir.</p>' },
    { match: /literat|kuramsal|genel bilgi|ilgili ara|kaynak tarama|kavramsal/i, tips: ['Konunla ilgili temel kavramları açıkla.', 'Daha önce yapılmış çalışmaları anlat: kim, ne zaman, ne bulmuş?', 'Çalışmaları konularına göre grupla, tek tek listelemek yerine karşılaştır.', 'Her bilgiyi aldığın kaynağı metin içinde göster, örn. (Yılmaz, 2023).'],
      starter: '<h2>[Temel Kavram 1]</h2><p>[Kavramın ne anlama geldiğini kendi cümlelerinle açıkla] (Yazar, Yıl).</p><h2>[Temel Kavram 2]</h2><p>[İkinci kavramı açıkla ve konunla ilişkisini kur] (Yazar, Yıl).</p><h2>İlgili Araştırmalar</h2><p>[Yazar] (Yıl) tarafından yapılan araştırmada [ne incelendiği ve ne bulunduğu] görülmüştür.</p><p>Benzer şekilde, [Yazar] (Yıl) [bulguları] ortaya koymuştur. Bu çalışmalar genel olarak [ortak sonucu] göstermektedir.</p>' },
    { match: /y[öo]ntem|materyal|gere[çc]/i, tips: ['Araştırmanın türünü söyle: anket mi (nicel), görüşme mi (nitel), ikisi birden mi?', 'Kimlerle çalıştığını yaz: kaç kişi, nasıl seçildiler?', 'Bilgiyi hangi araçla topladığını anlat: anket, ölçek, görüşme formu, deney…', 'Topladığın bilgiyi nasıl incelediğini (analiz) açıkla.'],
      starter: '<h2>Araştırma Modeli</h2><p>Bu araştırma, [nicel / nitel / karma] araştırma yöntemiyle yürütülmüştür. [Neden bu yöntemi seçtiğini bir cümleyle açıkla.]</p><h2>Çalışma Grubu / Örneklem</h2><p>Araştırmanın katılımcıları, [kimlerden] oluşmaktadır. Çalışmaya [kaç] kişi katılmıştır.</p><h2>Veri Toplama Araçları</h2><p>Veriler, [hangi anket, ölçek ya da görüşme formu] ile toplanmıştır.</p><h2>Verilerin Analizi</h2><p>Toplanan veriler [hangi program ya da yöntem] ile analiz edilmiştir.</p>' },
    { match: /bulgu/i, tips: ['Elde ettiğin sonuçları sırayla, araştırma sorularına göre sun.', 'Tabloları ve şekilleri numaralandır ve altına kısa açıklama yaz.', 'Bu bölümde yorum yapma; sadece “ne bulduğunu” anlat.', 'Rakamları metinde de kısaca özetle.'],
      starter: '<h2>[Birinci Araştırma Sorusuna İlişkin Bulgular]</h2><p>Araştırmaya katılan [kaç] kişinin [neye ilişkin] sonuçları incelendiğinde, [bulduğun sonucu yaz].</p><p>[Tablo 1. Tablo başlığı buraya]</p><h2>[İkinci Araştırma Sorusuna İlişkin Bulgular]</h2><p>[İkinci soruya ilişkin bulgularını yaz.]</p>' },
    { match: /tart[ıi][şs]ma/i, tips: ['Bulgularının ne anlama geldiğini yorumla.', 'Sonuçlarını daha önceki çalışmalarla karşılaştır: benzer mi, farklı mı?', 'Beklemediğin sonuçlar varsa olası nedenlerini yaz.', 'Bulgular bölümünde yazdıklarını tekrar etmek yerine “neden böyle?” sorusuna cevap ver.'],
      starter: '<p>Bu araştırmada elde edilen bulgular, [ana bulgunu bir cümleyle yaz]. Bu sonuç, [Yazar] (Yıl) tarafından yapılan çalışmanın bulgularıyla [benzerlik göstermektedir / farklılık göstermektedir].</p><p>Bu durumun olası nedenlerinden biri [nedenini yaz] olabilir.</p>' },
    { match: /sonu[çc]|[öo]neri/i, tips: ['Araştırma sorularına verdiğin cevapları kısaca özetle.', 'Çalışmanın en önemli sonuçlarını maddeler hâlinde yazabilirsin.', 'Uygulamaya yönelik öneriler sun: kim ne yapabilir?', 'Gelecekte bu konuda araştırma yapacaklara öneriler ekle.'],
      starter: '<h2>Sonuçlar</h2><p>Bu araştırmada [neyin incelendiğini yaz]. Elde edilen sonuçlara göre [en önemli sonucunu yaz].</p><h2>Öneriler</h2><ul><li>[Uygulamaya yönelik öneri]</li><li>[Gelecek araştırmalara yönelik öneri]</li></ul>' },
    { match: /kaynak/i, tips: ['Tezinde metin içinde gösterdiğin tüm kaynakları buraya listele.', '“Kaynakça Ekle” sayfası kaynakları senin için doğru biçimde hazırlar.', 'Kaynakları yazar soyadına göre alfabetik sırala (IEEE stilinde numaraya göre).', 'Metinde kullandığın her kaynak kaynakçada olmalı; kaynakçadaki her kaynak da metinde kullanılmış olmalı.'],
      starter: '<p>[Kaynaklarını “Kaynakça Ekle” sayfasından ekleyip .txt olarak indirebilir ya da Word çıktısında otomatik oluşturabilirsin.]</p>' },
    { match: /ek/i, tips: ['Anket, görüşme soruları, izin belgeleri gibi ekleri buraya koy.', 'Her eki numaralandır: Ek 1, Ek 2…', 'Etik kurul izni gibi belgeleri de ek olarak verebilirsin.'],
      starter: '<h2>Ek 1. [Ek başlığı]</h2><p>[Ek içeriğini buraya ekle.]</p>' }
  ];
  var CHAPTER_GUIDE_DEFAULT = { tips: ['Bu bölümde okuyucuya ne anlatmak istediğini bir cümleyle belirle.', 'Konuyu alt başlıklara bölerek yaz.', 'Kullandığın bilgilerin kaynağını metin içinde göster.', 'Bitirdiğinde danışmanına gösterip geri bildirim al.'],
    starter: '<h2>[Alt başlık]</h2><p>[Bu bölümde anlatmak istediğin konuyu buraya yazmaya başla.]</p><p>[Destekleyen bilgileri ve kaynaklarını ekle] (Yazar, Yıl).</p>' };

  function guideForChapter(ch) {
    if (!ch) return CHAPTER_GUIDE_DEFAULT;
    for (var i = 0; i < CHAPTER_GUIDES.length; i++) if (CHAPTER_GUIDES[i].match.test(ch.title)) return CHAPTER_GUIDES[i];
    return CHAPTER_GUIDE_DEFAULT;
  }

  function renderCoach() {
    var ch = getActiveChapter();
    var list = $('#coachList');
    if (!list) return;
    var g = guideForChapter(ch);
    list.innerHTML = g.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    if (typeof renderCoachTopic === 'function') renderCoachTopic();
  }

  function insertDraftStarter() {
    var ch = getActiveChapter();
    if (!ch) return;
    var g = guideForChapter(ch);
    var editor = $('#chapterEditor');
    var empty = !htmlToText(editor.innerHTML).trim();
    editor.innerHTML = empty ? g.starter : editor.innerHTML + g.starter;
    ch.content = editor.innerHTML;
    updateEditorStats();
    renderChapterList();
    renderKPIs();
    saveState();
    editor.focus();
    toast('Taslak başlangıç eklendi. Köşeli parantezli yerleri kendi bilgilerinle değiştir.', 'success');
  }

  /* ---------- Teslim öncesi kontrol: nasıl yapılır açıklamaları ---------- */
  var CHECK_HOW = {
    'Sayfa boyutu A4': 'Word’de Düzen → Boyut → A4 seç.',
    'Sol kenar boşluğu': 'Word’de Düzen → Kenar Boşlukları → Özel Kenar Boşlukları yolundan sol boşluğu 4 cm yap (okulunun kılavuzuna göre değişebilir).',
    'Sağ, üst ve alt': 'Aynı pencerede sağ, üst ve alt boşlukları 2,5 cm yap.',
    'Paragraf girintileri': 'Metni seç, Giriş sekmesinde “İki Yana Yasla” düğmesine bas. Paragraf ayarlarından ilk satır girintisini 1,25 cm yapabilirsin.',
    'Tablo ve şekiller': 'Tabloya tıkla, ortala düğmesini kullan. Tablo çok genişse yazı boyutunu küçült ya da sayfayı yatay yap.',
    'Ana metin yazı tipi': 'Tüm metni Ctrl+A ile seç, Giriş sekmesinden yazı tipini Times New Roman, boyutunu 12 yap.',
    'Satır aralığı': 'Metni seç, Giriş → Satır ve Paragraf Aralığı → 1,5 seç.',
    'Başlıkların düzeyi': 'Başlıklar için Word’ün “Başlık 1, Başlık 2” stillerini kullan; böylece hepsi aynı görünür ve içindekiler otomatik oluşur.',
    'Dipnotlar': 'Dipnot eklemek için Başvurular → Dipnot Ekle. Dipnot yazısını 10 punto yapabilirsin.',
    'Doğrudan alıntılar': 'Bir kaynaktan kelimesi kelimesine aldığın cümleyi tırnak içinde yaz ve yanına yazar, yıl ve sayfa numarasını ekle.',
    'Ön sayfalar küçük Roma': 'Sayfa numarasını ekledikten sonra numaraya çift tıkla, Sayfa Numarası Biçimi → i, ii, iii seç.',
    'Ana metin 1': 'Giriş bölümünün başında Düzen → Kesmeler → Sonraki Sayfa ile bölüm kesmesi ekle; sonra numarayı 1’den başlat.',
    'Sayfa numaralarının konumu': 'Ekle → Sayfa Numarası menüsünden konumunu seç (örn. sayfanın altı, orta).',
    'Dış kapakta': 'İlk sayfada numarayı gizlemek için üstbilgiye çift tıkla ve “İlk Sayfada Farklı” seçeneğini işaretle.',
    'Dış kapak ve iç kapak': 'Okulunun kılavuzundaki kapak örneğini indir ve üzerindeki bilgileri kendine göre değiştir.',
    'Onay sayfası': 'Kılavuzdaki onay sayfası örneğini kullan; jüri üyelerinin adları ve imza yerleri bulunmalı.',
    'Etik beyan': 'Kılavuzda yer alan etik beyan metnini aynen ekle ve imzala.',
    'Özet ve Abstract': '“Planla & Özet Çıkar” sayfasında yazdığın Özet ve Abstract’ı kullan; Word çıktısına otomatik eklenir.',
    'İçindekiler listesi': 'Başlık stillerini kullandıysan Başvurular → İçindekiler ile otomatik oluştur. Son değişiklikten sonra sağ tık → Alanı Güncelle.',
    'Tablo listesi': 'Başvurular → Şekil Ekle / Tablo Dizini Ekle ile otomatik liste oluşturabilirsin.',
    'Teşekkür ve ithaf': 'İstersen ailene, danışmanına ya da destek olanlara kısa bir teşekkür yazısı ekleyebilirsin.',
    'benzerlik raporu alındı': 'Tezinin Word ya da PDF dosyasını danışmanın veya enstitünün kullandığı intihal programına yükle ve raporu indir.',
    'Benzerlik oranı': 'Rapordaki yüzdeyi okulunun izin verdiği üst sınırla karşılaştır. Sınırı enstitünden öğrenebilirsin.',
    'Rapordaki eşleşmeler': 'Raporda renkli işaretlenen cümlelere bak; başka kaynaktan alınmışsa kendi cümlelerinle yeniden yaz ve kaynak göster.',
    'doğrudan ve dolaylı alıntılar': 'Başkasının fikrini kendi cümlelerinle anlatsan bile yanına (Yazar, Yıl) şeklinde kaynak ekle.',
    'Etik kurul onay belgesi': 'İnsanlarla anket ya da görüşme yapacaksan veri toplamadan ÖNCE üniversitenin etik kuruluna başvur.',
    'Ölçek / anket kullanım': 'Başkasının geliştirdiği bir anketi kullanacaksan sahibinden e-posta ile izin iste.',
    'Kurum uygulama izinleri': 'Okul, hastane gibi kurumlarda veri toplayacaksan kurumdan ve gerekiyorsa il müdürlüğünden yazılı izin al.',
    'Katılımcı onam': 'Katılımcılara çalışmayı anlatan ve gönüllü katıldıklarını gösteren bir form imzalat; isimleri tezde kullanma.',
    'Danışman onayı': 'Danışmanından tezin teslime hazır olduğuna dair imzalı onay formunu al.',
    'Jüri üyelerine': 'Enstitünün belirlediği tarihten önce tezi jüri üyelerine ulaştır.',
    'Savunma tarihi': 'Savunma günü, saati ve yerini enstitüden ya da danışmanından öğren.',
    'Savunma sunumu': '10–20 slaytlık kısa bir sunum hazırla: amaç, yöntem, bulgular, sonuç.',
    'Cilt rengi': 'Enstitünün istediği cilt rengini ve kapak yazısını kırtasiyeye / ciltçiye göster.',
    'Basılı nüshalar': 'Enstitünün istediği kopya sayısını ve elektronik teslim şeklini öğren ve hazırla.'
  };

  function howFor(text) {
    var keys = Object.keys(CHECK_HOW);
    for (var i = 0; i < keys.length; i++) if (text.indexOf(keys[i]) >= 0) return CHECK_HOW[keys[i]];
    return '';
  }

  function enhanceChecklist() {
    $$('#checklistGrid .check-item').forEach(function (li) {
      var cb = li.querySelector('input[data-check-item]');
      if (!cb) return;
      var cat = state.checklist.find(function (c) { return c.id === cb.getAttribute('data-check-cat'); });
      var it = cat && cat.items.find(function (x) { return x.id === cb.getAttribute('data-check-item'); });
      if (!it || it.custom) return;
      var how = howFor(it.text);
      if (!how) return;
      li.querySelectorAll('.check-how').forEach(function (old) { old.remove(); });
      var label = li.querySelector('label');
      var span = document.createElement('span');
      span.className = 'check-how';
      span.textContent = 'Nasıl yapılır? ' + how;
      label.appendChild(span);
    });
  }

  /* ---------- Rehber: SSS, sözlük, e-postalar ---------- */
  var GUIDE_ITEMS = [
    { cat: 'sss', q: 'Tez nedir?', a: '<p>Tez, bir öğrencinin seçtiği bir konuyu belirli kurallara göre araştırıp yazdığı uzun bir çalışmadır. Amaç, bir soruya sistemli şekilde cevap aramak ve bunu düzgün biçimde raporlamaktır. Lisans bitirme projesi, yüksek lisans tezi ve doktora tezi benzer adımları izler; farkları kapsam ve derinliktir.</p>' },
    { cat: 'sss', q: 'Teze nereden başlamalıyım?', a: '<p>Sırasıyla: (1) konu bul, (2) konuyla ilgili kaynakları oku, (3) planını çıkar, (4) bölüm bölüm yaz, (5) kaynakçanı düzenle, (6) biçimi kontrol et, (7) savunmaya hazırlan. Sol menü tam olarak bu sırayla dizildi. Ne yapacağını bilmiyorsan “Neredeyim?” sayfasındaki “Şimdi Yapman Gereken Tek Şey” kartını takip et.</p>' },
    { cat: 'sss', q: 'Literatür taraması nasıl yapılır? (Google Scholar & YÖK Tez adım adım)', a: '<p>Literatür taraması, konunla ilgili daha önce yapılmış çalışmaları bulup okumaktır.</p><ol><li>Konunu anlatan 2–3 anahtar kelime belirle, örn. “uzaktan eğitim”, “motivasyon”.</li><li><strong>Google Scholar</strong> (scholar.google.com) sitesine gir ve anahtar kelimeleri yaz. Türkçe ve yabancı kaynaklar çıkar.</li><li><strong>YÖK Ulusal Tez Merkezi</strong> (tez.yok.gov.tr) sitesinde aynı kelimeleri aratarak Türkiye’de yazılmış tezleri bul.</li><li>Başlığı ve özeti konuna uyan çalışmaları indir ya da kaydet.</li><li>Her çalışma için birkaç cümlelik not al: kim yazmış, ne yapmış, ne bulmuş?</li><li>Bulduğun kaynakları “Kaynakça Ekle” sayfasına kaydet.</li></ol>' },
    { cat: 'sss', q: 'İntihal / Turnitin oranı nedir, nasıl düşürülür?', a: '<p>İntihal, başkasının yazdıklarını kaynak göstermeden kendi çalışmanmış gibi kullanmaktır. Turnitin ve iThenticate gibi programlar tezini milyonlarca kaynakla karşılaştırır ve benzerlik oranını yüzde olarak verir. Okulların kabul ettiği üst sınır farklıdır; enstitünden öğren.</p><p>Oranı düşürmek için:</p><ul><li>Okuduğun bilgileri kendi cümlelerinle yeniden yaz.</li><li>Kelimesi kelimesine aldığın cümleleri tırnak içine al ve sayfa numarasıyla kaynak göster.</li><li>Kendi cümlelerinle anlattığın bilgilerin yanına da (Yazar, Yıl) ekle.</li><li>Kaynakçanın eksiksiz olduğundan emin ol.</li></ul>' },
    { cat: 'sss', q: 'Nitel mi nicel mi seçmeliyim?', a: '<p><strong>Nicel araştırma</strong> sayılarla çalışır. Çok kişiden anket toplar, sonuçları istatistikle inceler. “Ne kadar?”, “Kaç kişi?”, “İlişki var mı?” gibi sorulara uygundur.</p><p><strong>Nitel araştırma</strong> sözlerle çalışır. Az sayıda kişiyle derinlemesine görüşme yapar, cevapları temalara ayırır. “Nasıl deneyimliyorlar?”, “Ne düşünüyorlar?” gibi sorulara uygundur.</p><p><strong>Karma yöntem</strong> ikisini birlikte kullanır. Hangisinin uygun olduğuna araştırma sorularına bakarak ve danışmanına danışarak karar ver.</p>' },
    { cat: 'sss', q: 'Savunma jürisinde ne sorarlar?', a: '<p>Savunmada jüri, tezini anlamanı ve savunabilmeni görmek ister. Sık sorulan sorular:</p><ul><li>Neden bu konuyu seçtin?</li><li>Araştırmanın amacı ve soruları neler?</li><li>Neden bu yöntemi ve bu örneklemi seçtin?</li><li>En önemli bulgun ne, bu sonuç neden böyle çıkmış olabilir?</li><li>Çalışmanın sınırlılıkları neler?</li><li>Bu çalışma alana ne katkı sağlıyor?</li></ul><p>Sunumunu birkaç kez sesli prova et ve danışmanınla deneme savunması yap.</p>' },
    { cat: 'sss', q: 'Danışman hocamla nasıl iletişim kurmalıyım?', a: '<p>Danışmanın, tez sürecinde sana yol gösteren hocandır. Düzenli aralıklarla kısa ve kibar e-postalarla ilerleme bildir, sorularını toplu hâlde sor ve gönderdiğin dosyalara anlaşılır isimler ver. “Sıfırdan Tez Rehberi” sayfasının altındaki hazır e-posta şablonlarını kullanabilirsin.</p>' },
    { cat: 'sss', q: 'Tez yazarken motivasyonumu nasıl korurum?', a: '<p>Büyük hedefi küçük parçalara böl: “Bugün giriş bölümüne 300 kelime yazacağım” gibi. “Araçlar & Yedekleme” sayfasındaki zamanlayıcıyla 25 dakikalık odaklanma oturumları yap ve günlük kelime hedefini takip et. Her gün az da olsa yazmak, ara sıra çok yazmaktan daha etkilidir.</p>' },
    { cat: 'sozluk', q: 'Danışman', a: '<p>Tez sürecinde sana rehberlik eden öğretim üyesi.</p>' },
    { cat: 'sozluk', q: 'Literatür (alanyazın)', a: '<p>Bir konu hakkında daha önce yazılmış kitap, makale ve tezlerin tümü.</p>' },
    { cat: 'sozluk', q: 'Problem cümlesi', a: '<p>Araştırmanın cevap aradığı temel sorun ya da soru.</p>' },
    { cat: 'sozluk', q: 'Hipotez', a: '<p>Araştırma yapmadan önce kurduğun, test edilecek tahmin.</p>' },
    { cat: 'sozluk', q: 'Evren ve örneklem', a: '<p>Evren, araştırma sonuçlarının geçerli olduğu tüm kişilerdir. Örneklem, bu gruptan seçip gerçekten veri topladığın kişilerdir.</p>' },
    { cat: 'sozluk', q: 'Veri', a: '<p>Araştırmada topladığın bilgiler: anket cevapları, görüşme kayıtları, ölçümler vb.</p>' },
    { cat: 'sozluk', q: 'Atıf', a: '<p>Bir bilgiyi kimden aldığını metin içinde kısaca göstermek, örn. (Yılmaz, 2023).</p>' },
    { cat: 'sozluk', q: 'Kaynakça', a: '<p>Tezin sonunda, yararlandığın tüm kaynakların tam bilgileriyle yer aldığı liste.</p>' },
    { cat: 'sozluk', q: 'İntihal', a: '<p>Başkasının fikir ya da sözlerini kaynak göstermeden kullanmak.</p>' },
    { cat: 'sozluk', q: 'Etik kurul', a: '<p>İnsanlarla yapılan araştırmaların katılımcılara zarar vermediğini denetleyen üniversite kurulu.</p>' },
    { cat: 'sozluk', q: 'Jüri ve savunma', a: '<p>Jüri, tezini değerlendiren hocalardan oluşan kuruldur. Savunma, tezini jüriye sunduğun ve sorularını cevapladığın toplantıdır.</p>' },
    { cat: 'sozluk', q: 'Enstitü', a: '<p>Lisansüstü eğitimi ve tez işlemlerini yürüten üniversite birimi.</p>' },
    { cat: 'sozluk', q: 'Özet / Abstract', a: '<p>Tezin başında yer alan, çalışmayı 150–300 kelimeyle anlatan kısa yazı. Abstract, özetin İngilizcesidir.</p>' }
  ];
  var guideFilter = 'all';

  function renderGuide() {
    var list = $('#faqList');
    if (!list) return;
    var q = ($('#guideSearch').value || '').toLocaleLowerCase('tr-TR').trim();
    var items = GUIDE_ITEMS.filter(function (it) {
      if (guideFilter !== 'all' && it.cat !== guideFilter) return false;
      if (!q) return true;
      return (it.q + ' ' + it.a.replace(/<[^>]+>/g, ' ')).toLocaleLowerCase('tr-TR').indexOf(q) >= 0;
    });
    list.innerHTML = items.length ? items.map(function (it) {
      return '<details class="faq-item"><summary><span class="faq-tag">' + (it.cat === 'sozluk' ? 'Sözlük' : 'Soru') + '</span><span>' + esc(it.q) + '</span></summary><div class="faq-answer">' + it.a + '</div></details>';
    }).join('') : '<p class="empty-note">Aramanla eşleşen bir sonuç bulunamadı. Farklı bir kelime deneyebilirsin.</p>';
    $$('#guideFilters .chip').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-guide-filter') === guideFilter); });
  }

  function emailTemplates() {
    var name = state.meta.student.trim() || '[Adın Soyadın]';
    var title = state.meta.title.trim() || '[Tez konun]';
    var advisor = state.meta.advisor.trim() || '[Danışman Hocanın Adı]';
    var level = LEVEL_LABELS[state.meta.level] || 'tez';
    return [
      { id: 'tanisma', t: 'İlk tanışma ve konu önerisi', subject: level + ' konusu hakkında görüşme talebi',
        body: 'Sayın ' + advisor + ',\n\nBen ' + name + '. ' + level + ' sürecimde danışmanım olmanızdan büyük memnuniyet duyuyorum.\n\nTez konusu olarak "' + title + '" üzerine çalışmayı düşünüyorum. Bu konunun uygunluğu ve nasıl ilerlemem gerektiği konusunda görüşlerinizi almak isterim.\n\nUygun olduğunuz bir zamanda kısa bir görüşme yapabilir miyiz?\n\nSaygılarımla,\n' + name },
      { id: 'taslak', t: 'Taslak gönderme', subject: level + ' taslağı – ' + name,
        body: 'Sayın ' + advisor + ',\n\n"' + title + '" başlıklı çalışmamın [bölüm adı] bölümünün taslağını ekte gönderiyorum.\n\nÖzellikle [geri bildirim istediğin konu, örn. yöntemin uygunluğu] hakkındaki değerlendirmelerinizi rica ederim.\n\nDeğerli geri bildirimleriniz için şimdiden teşekkür ederim.\n\nSaygılarımla,\n' + name },
      { id: 'toplanti', t: 'Toplantı talebi', subject: 'Tez çalışmam hakkında toplantı talebi',
        body: 'Sayın ' + advisor + ',\n\nTez çalışmamda [geldiğin aşama, örn. literatür taraması] aşamasındayım ve bazı konularda görüşünüze ihtiyaç duyuyorum:\n\n1. [Soru 1]\n2. [Soru 2]\n\nBu hafta ya da önümüzdeki hafta sizin için uygun olan bir zamanda görüşebilir miyiz?\n\nİlginiz için teşekkür ederim.\n\nSaygılarımla,\n' + name }
    ];
  }

  function renderEmails() {
    var grid = $('#emailGrid');
    if (!grid) return;
    grid.innerHTML = emailTemplates().map(function (m) {
      return '<article class="email-card"><h3>' + esc(m.t) + '</h3><p class="email-subject"><strong>Konu:</strong> ' + esc(m.subject) + '</p>' +
        '<pre class="email-body" id="email-' + m.id + '">' + esc(m.body) + '</pre>' +
        '<button type="button" class="btn btn-outline btn-sm" data-copy-email="' + m.id + '">E-postayı Kopyala</button></article>';
    }).join('');
  }


  var SOURCE_HINTS = {
    srcType: 'Elindeki kaynak kitap mı, dergi makalesi mi, tez mi? Seçimine göre kutular değişir.',
    srcYear: 'Kaynağın yayımlandığı yıl. Kitapta ilk sayfalarda, makalede dergi bilgisinin yanında yazar.',
    srcAuthors: 'Yazarın adı ve soyadı. Birden fazla yazar varsa aralarına noktalı virgül (;) koy. Yazar bir kurumsa başına “kurum:” yaz.',
    srcTitle: 'Kitabın, makalenin ya da tezin adı. Olduğu gibi yaz.',
    srcPublisher: 'Kitabı basan yayınevi. Kapağın içindeki ilk sayfalarda yazar.',
    srcJournal: 'Makalenin yayımlandığı derginin adı.',
    srcVolume: 'Derginin cilt numarası (“Cilt 48” ya da “Vol. 48”). Yazmıyorsa boş bırak.',
    srcIssue: 'Derginin sayı numarası (“Sayı 3” ya da “No. 3”). Yazmıyorsa boş bırak.',
    srcPages: 'Makalenin dergideki başlangıç ve bitiş sayfası, örn. 115-138.',
    srcDoi: 'Makalenin ilk sayfasında yazan 10.xxxx/... kodu; yoksa boş bırakabilirsin.',
    srcThesisUni: 'Tezin yapıldığı üniversite ve enstitü.',
    srcUrl: 'Kaynağa ulaştığın internet adresi. Tarayıcının adres çubuğundan kopyalayabilirsin.',
    srcSite: 'Web sitesinin adı, örn. TÜİK, YÖK.',
    srcConference: 'Bildirinin sunulduğu kongre ya da sempozyumun adı.',
    srcAccess: 'Sayfayı açtığın tarih. İsteğe bağlıdır.'
  };
  function addSourceHints() {
    Object.keys(SOURCE_HINTS).forEach(function (id) {
      var el = $('#' + id);
      if (!el) return;
      var label = el.closest('label');
      if (!label) return;
      var hint = label.querySelector('.hint');
      if (!hint) { hint = document.createElement('small'); hint.className = 'hint'; label.appendChild(hint); }
      hint.textContent = SOURCE_HINTS[id];
    });
  }

  /* ---------- Başlangıç kurulumu ---------- */
  function refreshBeginnerUI() {
    ensureBeginnerState();
    renderNextAction();
    renderTopicResults();
    renderCoach();
    enhanceChecklist();
    renderEmails();
  }

  function bindBeginnerEvents() {
    ['#wizardOpenBtn', '#wizardOpenBtn2', '#wizardOpenBtn3'].forEach(function (sel) {
      var b = $(sel); if (b) b.addEventListener('click', openWizard);
    });
    $('#wizardClose').addEventListener('click', function () { closeWizard(true); });
    $('#wizardBackdrop').addEventListener('click', function (e) { if (e.target === $('#wizardBackdrop')) closeWizard(true); });
    $('#wizardBack').addEventListener('click', function () { if (wizard.step > 0) { if (wizard.step === 4) { var n = $('#wizName'); if (n) wizard.name = n.value.trim(); var wt = $('#wizTopic'); if (wt) wizard.topic = wt.value.trim(); } wizard.step--; renderWizard(); } });
    $('#wizardNext').addEventListener('click', wizardNext);
    $('#wizardSkip').addEventListener('click', function () { var n = $('#wizName'); if (n) wizard.name = n.value.trim(); var wt = $('#wizTopic'); if (wt) wizard.topic = wt.value.trim(); finishWizard(); });
    $('#wizardBody').addEventListener('click', function (e) {
      var c = e.target.closest('[data-wiz-key]');
      if (!c) return;
      var nm = $('#wizName'); if (nm) wizard.name = nm.value.trim();
      var wtt = $('#wizTopic'); if (wtt) wizard.topic = wtt.value.trim();
      wizard[c.getAttribute('data-wiz-key')] = c.getAttribute('data-wiz-value');
      renderWizard();
    });
    $('#wizardBody').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.id === 'wizName') { e.preventDefault(); wizardNext(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#wizardBackdrop').hidden && !modalResolve) closeWizard(true);
    });

    $('#nextActionBtn').addEventListener('click', runNextAction);

    var tools = $('#toolsNavBtn');
    if (tools) tools.addEventListener('click', function () { showView('focus'); });

    document.addEventListener('click', function (e) {
      var g = e.target.closest('[data-goto]');
      if (g) { showView(g.getAttribute('data-goto')); return; }
      var ex = e.target.closest('[data-topic-example]');
      if (ex) {
        var item = TOPIC_EXAMPLES[Number(ex.getAttribute('data-topic-example'))];
        $('#topicField').value = item.field; $('#topicWho').value = item.who; $('#topicCurious').value = item.curious;
        return;
      }
      var ch = e.target.closest('[data-choose-topic]');
      if (ch) { chooseTopic(Number(ch.getAttribute('data-choose-topic'))); return; }
      var st = e.target.closest('[data-starter]');
      if (st) { insertStarter(st.getAttribute('data-starter')); return; }
      var ev = e.target.closest('[data-example]');
      if (ev) {
        var box = $('#example-' + ev.getAttribute('data-example'));
        box.hidden = !box.hidden;
        ev.textContent = box.hidden ? 'Örnek Gör' : 'Örneği Gizle';
        ev.setAttribute('aria-expanded', String(!box.hidden));
        return;
      }
      var gf = e.target.closest('[data-guide-filter]');
      if (gf) { guideFilter = gf.getAttribute('data-guide-filter'); renderGuide(); return; }
      var em = e.target.closest('[data-copy-email]');
      if (em) {
        var m = emailTemplates().find(function (x) { return x.id === em.getAttribute('data-copy-email'); });
        if (m) copyWithToast('Konu: ' + m.subject + '\n\n' + m.body, 'E-posta şablonu');
      }
    });

    var tf = $('#topicForm');
    if (tf) tf.addEventListener('submit', function (e) {
      e.preventDefault();
      ensureBeginnerState();
      var f = $('#topicField').value.trim(), w = $('#topicWho').value.trim(), c = $('#topicCurious').value.trim();
      if (!f || !w || !c) { toast('Öneri oluşturmak için üç soruyu da cevapla.', 'error'); return; }
      state.topic = { field: f, who: w, curious: c, ideas: generateTopicIdeas(f, w, c) };
      saveState();
      renderTopicResults();
      $('#topicResultsCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast('Senin için 4 konu önerisi hazırlandı.', 'success');
    });

    var ds = $('#draftStarterBtn');
    if (ds) ds.addEventListener('click', insertDraftStarter);
    $('#chapterTitleInput').addEventListener('input', renderCoach);
    $('#chapterList').addEventListener('click', function () { setTimeout(renderCoach, 0); });

    var gs = $('#guideSearch');
    if (gs) gs.addEventListener('input', renderGuide);
  }


  /* =========================================================
     Tezname — Konuya Özel Yol Haritası Motoru
     ========================================================= */

  function ensurePlanState() {
    if (!state.plan || typeof state.plan !== 'object') state.plan = null;
    if (!Array.isArray(state.litMatrix)) state.litMatrix = null;
    if (typeof state.cxTab !== 'string') state.cxTab = 'method';
  }

  function trLower(s) { return String(s || '').toLocaleLowerCase('tr-TR'); }

  var TR_STOP = ('ve ile bir bu şu o da de ki için gibi ya veya ya da ama fakat ancak ise mi mı mu mü her çok daha en olan olarak olduğu olduğunu ' +
    'üzerine üzerindeki üzerinde üzerine ilişkin dair yönelik karşı ait göre arasında arasındaki ilişkisi ilişki etkileri etki etkisi etkisinin etkisine etkisini ' +
    'analizi analiz incelenmesi inceleme incelemesi değerlendirilmesi değerlendirme araştırılması araştırma araştırması belirlenmesi belirlenmesine ' +
    'örneği örnek çalışması çalışma bakımından açısından kapsamında bağlamında sürecinde süreçleri süreç yönelik rolü önemi düzeyleri düzeylerinin ' +
    'the of and in on a an to for its with from by at is are').split(/\s+/).filter(Boolean);
  var TR_STOP_SET = {};
  TR_STOP.forEach(function (w) { TR_STOP_SET[w] = 1; });

  var SUFFIXES = ['larının', 'lerinin', 'larda', 'lerde', 'lardan', 'lerden', 'ların', 'lerin', 'ları', 'leri', 'ında', 'inde', 'unda', 'ünde', 'ndan', 'nden',
    'nın', 'nin', 'nun', 'nün', 'daki', 'deki', 'taki', 'teki', 'yla', 'yle', 'lar', 'ler', 'dan', 'den', 'tan', 'ten', 'da', 'de', 'ta', 'te',
    'ya', 'ye', 'na', 'ne', 'ın', 'in', 'un', 'ün', 'sı', 'si', 'su', 'sü', 'ı', 'i', 'u', 'ü', 'a', 'e'];

  function lightStem(w) {
    w = trLower(w).replace(/['’].*$/, '');
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < SUFFIXES.length; i++) {
        var s = SUFFIXES[i];
        if (w.length - s.length >= 4 && w.slice(-s.length) === s) { w = w.slice(0, -s.length); break; }
      }
    }
    return w;
  }

  function tokenizeTR(text) {
    return String(text || '').replace(/[“”"«»()\[\]{}:;,!?.\/\\|]+/g, ' ').split(/\s+/).map(function (w) { return w.replace(/^[-–—]+|[-–—]+$/g, ''); }).filter(Boolean);
  }

  function extractKeywords(topic) {
    var toks = tokenizeTR(topic);
    var phrases = [], cur = [];
    toks.forEach(function (t) {
      var lw = trLower(t).replace(/['’].*$/, '');
      var stem = lightStem(t);
      var stop = TR_STOP_SET[lw] || TR_STOP_SET[stem] || lw.length < 2 || /^\d+$/.test(lw);
      if (stop) { if (cur.length) phrases.push(cur); cur = []; }
      else cur.push(t);
    });
    if (cur.length) phrases.push(cur);
    var chunked = [];
    function caseBreak(w) {
      var lw = trLower(w).replace(/['’].*$/, '');
      if (lw.length < 5) return false;
      return /(n[ıiuü]n|[ıiuü]n|nd[ae]|l[ae]rd[ae]|d[ae]n|t[ae]n)$/.test(lw) && !/(neden|zaten|bazen)$/.test(lw);
    }
    phrases.forEach(function (p) {
      if (p.length <= 3) { chunked.push(p); return; }
      var cur = [];
      p.forEach(function (w, i) {
        cur.push(w);
        var last = i === p.length - 1;
        if (!last && ((caseBreak(w) && cur.length >= 2) || cur.length >= 3)) { chunked.push(cur); cur = []; }
      });
      if (cur.length) {
        if (cur.length === 1 && chunked.length && chunked[chunked.length - 1].length < 3) chunked[chunked.length - 1] = chunked[chunked.length - 1].concat(cur);
        else chunked.push(cur);
      }
    });
    phrases = chunked;
    var out = [];
    phrases.forEach(function (p) {
      var ph = p.join(' ');
      if (out.map(trLower).indexOf(trLower(ph)) < 0) out.push(ph);
    });
    if (!out.length) out = [String(topic || '').trim()];
    return out.slice(0, 6);
  }

  var FIELD_WORDS = {
    saglik: ['hemşire', 'hemşirelik', 'hasta', 'hastane', 'tıp', 'tıbbi', 'sağlık', 'klinik', 'doktor', 'hekim', 'ebe', 'fizyoterapi', 'beslenme', 'diyet', 'obezite', 'diyabet', 'kanser', 'ilaç', 'eczacı', 'eczacılık', 'cerrahi', 'yoğun bakım', 'aşı', 'hastalık', 'sendrom', 'tükenmişlik', 'depresyon hastaları', 'gebelik', 'yaşlı bakım', 'covid', 'tedavi', 'ameliyat', 'ağrı'],
    fen: ['güneş', 'enerji', 'panel', 'verimlilik', 'mühendislik', 'yazılım', 'algoritma', 'makine', 'malzeme', 'beton', 'kimya', 'fizik', 'matematik', 'biyoloji', 'sensör', 'robot', 'elektrik', 'elektronik', 'inşaat', 'çevre', 'su arıtma', 'batarya', 'ısı', 'termal', 'simülasyon', 'optimizasyon', 'ağ', 'siber', 'görüntü işleme', 'derin öğrenme', 'nanoteknoloji', 'tarım', 'toprak', 'bitki', 'iklim', 'deprem', 'yapı', 'motor', 'yakıt', 'hidrojen', 'rüzgar', 'rüzgâr', 'fotovoltaik', 'üretim', 'kalite kontrol'],
    isletme: ['kobi', 'kobiler', 'işletme', 'işletmeler', 'ekonomi', 'ekonomik', 'yönetim', 'pazarlama', 'müşteri', 'marka', 'finans', 'finansal', 'muhasebe', 'banka', 'bankacılık', 'yatırım', 'girişimcilik', 'girişimci', 'insan kaynakları', 'çalışan', 'çalışanlar', 'iş doyumu', 'örgütsel', 'liderlik', 'tedarik', 'lojistik', 'e-ticaret', 'tüketici', 'şirket', 'ihracat', 'enflasyon', 'borsa', 'turizm', 'otel', 'perakende', 'satın alma', 'dijital dönüşüm', 'kurumsal'],
    sosyal: ['öğrenci', 'öğrenciler', 'öğrencilerinde', 'eğitim', 'öğretmen', 'öğretmenler', 'okul', 'üniversite', 'akademik', 'psikoloji', 'psikolojik', 'sosyal', 'sosyoloji', 'toplum', 'iletişim', 'medya', 'çocuk', 'ergen', 'aile', 'ebeveyn', 'kültür', 'tarih', 'edebiyat', 'dil', 'hukuk', 'siyaset', 'din', 'felsefe', 'kaygı', 'özgüven', 'motivasyon', 'bağımlılık', 'zorbalık', 'rehberlik', 'özel eğitim', 'uzaktan eğitim', 'sanat', 'müzik', 'spor', 'göç', 'kadın', 'toplumsal']
  };
  var FIELD_LABELS = { sosyal: 'Sosyal / Eğitim / Psikoloji', fen: 'Fen / Mühendislik / Teknoloji', saglik: 'Sağlık / Tıp / Hemşirelik', isletme: 'İşletme / Ekonomi / Yönetim', genel: 'Genel' };

  function detectField(topic) {
    var low = ' ' + trLower(topic) + ' ';
    var stems = tokenizeTR(topic).map(lightStem);
    var scores = { sosyal: 0, fen: 0, saglik: 0, isletme: 0 };
    Object.keys(FIELD_WORDS).forEach(function (f) {
      FIELD_WORDS[f].forEach(function (w) {
        if (w.indexOf(' ') >= 0) { if (low.indexOf(w) >= 0) scores[f] += 2; return; }
        var ws = lightStem(w);
        var hit = stems.some(function (s) { return s === ws || (ws.length >= 5 && s.indexOf(ws) === 0); });
        if (hit) scores[f] += 1;
      });
    });
    // Sağlık çalışanları / hemşireler işletme ve sosyal sinyallerini bastırsın
    if (scores.saglik > 0 && /(hemşire|hasta|hastane|tıp|sağlık)/.test(low)) scores.saglik += 1;
    var best = 'genel', bestScore = 0;
    ['saglik', 'fen', 'isletme', 'sosyal'].forEach(function (f) { if (scores[f] > bestScore) { best = f; bestScore = scores[f]; } });
    return best;
  }

  var APPROACH_LABELS = { nicel: 'Nicel (sayısal veri, anket / ölçüm)', nitel: 'Nitel (görüşme, deneyim ve görüşler)', uygulamali: 'Uygulamalı / Deneysel (tasarım, model, deney)', karma: 'Karma (nicel + nitel birlikte)' };

  function detectApproach(topic) {
    var low = trLower(topic);
    var has = function (arr) { return arr.some(function (w) { return low.indexOf(w) >= 0; }); };
    var karma = has(['karma yöntem', 'karma araştırma', 'karma ']) || /\bkarma\b/.test(low);
    var nitel = has(['deneyim', 'algı', 'görüş', 'fenomen', 'nitel', 'yaşantı', 'anlamlandır', 'bakış açı', 'metafor', 'söylem', 'gözünden']);
    var uyg = has(['tasarım', 'geliştiril', 'model', 'algoritma', 'sistem', 'prototip', 'optimizasyon', 'simülasyon', 'deneysel', 'uygulama geliştirme', 'yazılım']);
    var nicel = has(['etki', 'ilişki', 'fark', 'düzey', 'karşılaştır', 'yordama', 'belirleyici', 'faktör', 'arasındaki']);
    if (karma || (nitel && nicel) || (has(['karşılaştır']) && nitel)) return 'karma';
    if (nitel) return 'nitel';
    if (uyg && !nicel) return 'uygulamali';
    if (detectField(topic) === 'fen' && /(verimlilik|performans|analiz|ölçüm|karşılaştırmalı)/.test(low) && !/(öğrenci|çalışan|kullanıcı|tüketici|hemşire|öğretmen).*?(görüş|algı|tutum)/.test(low)) return 'uygulamali';
    if (uyg && /(tasarım|geliştiril|algoritma|prototip)/.test(low)) return 'uygulamali';
    if (nicel) return 'nicel';
    if (uyg) return 'uygulamali';
    return 'genel';
  }

  function kwJoin(kws, n, sep) {
    var a = kws.slice(0, n || 3).map(function (k) { return '“' + k + '”'; });
    if (a.length <= 1) return a.join('');
    return a.slice(0, -1).join(sep || ', ') + ' ve ' + a[a.length - 1];
  }

  function searchQuery(kws) {
    return kws.slice(0, 3).map(function (k) { return k.indexOf(' ') >= 0 ? '"' + k + '"' : k; }).join(' ');
  }

  function topicCore(topic) {
    return String(topic || '').trim().replace(/[.?!]+$/, '');
  }

  /* Konu içindeki "X'in Y'ye etkisi" kalıbını ayırmaya çalış */
  function splitEffect(topic) {
    var t = topicCore(topic);
    var m = t.match(/^(.+?)(?:nın|nin|nun|nün|ın|in|un|ün)\s+(.+?)\s+(?:üzerindeki|üzerine|üzerindeki)?\s*(?:etkisi|etkileri|etkisinin incelenmesi)$/i);
    if (!m) m = t.match(/^(.+?)\s+(?:ile|ve)\s+(.+?)\s+arasındaki\s+ilişki/i);
    if (!m) return null;
    var y = m[2].replace(/\s+(üzerindeki|üzerine)$/i, '').trim();
    var yw = y.split(/\s+/);
    var last = yw[yw.length - 1];
    var stripped = last.replace(/(y[ae]|n[ae]|[ae])$/i, function (suf) { return ''; });
    // yalnızca ünlüyle biten köklere gelen yönelme ekini at: başarı+ya, motivasyon+a, öğrenci+ye
    if (stripped !== last && /[aeıioöuü]$/i.test(stripped) && /(y[ae]|n[ae])$/i.test(last)) yw[yw.length - 1] = stripped;
    else if (stripped !== last && /(n[ae])$/i.test(last) && stripped.length >= 4 && !/[aeıioöuü]$/i.test(last.charAt(last.length - 2))) yw[yw.length - 1] = stripped;
    return { x: m[1].trim(), y: yw.join(' ') };
  }

  function buildPlan(topic) {
    topic = topicCore(topic);
    var kws = extractKeywords(topic);
    var field = detectField(topic);
    var approach = detectApproach(topic);
    var k1 = kws[0] || topic, k2 = kws[1] || k1, k3 = kws[2] || k2;
    var K = kwJoin(kws, 3);
    var eff = splitEffect(topic);
    var q = [], hyp = '', method = '', design = '';
    var isQual = approach === 'nitel';
    var isApplied = approach === 'uygulamali';
    var isMixed = approach === 'karma';

    if (isApplied) {
      design = field === 'fen' ? 'Deneysel / tasarım ve geliştirme araştırması' : 'Uygulamalı tasarım araştırması';
      q = [
        '“' + topic + '” kapsamında mevcut yöntem, sistem ya da uygulamaların güçlü ve zayıf yönleri nelerdir?',
        k1 + ' için önerilen ' + (kws.length > 1 ? k2 + ' odaklı ' : '') + 'tasarım, model ya da yöntem nasıl geliştirilebilir?',
        'Geliştirilen çözüm, belirlenen ölçütlere (verimlilik, doğruluk, maliyet, kullanılabilirlik vb.) göre mevcut yaklaşımlarla karşılaştırıldığında nasıl bir performans göstermektedir?'
      ];
      hyp = 'H0: Önerilen çözüm ile mevcut yaklaşım arasında performans ölçütleri açısından anlamlı bir fark yoktur.\nH1: Önerilen çözüm, performans ölçütleri açısından mevcut yaklaşımdan anlamlı biçimde farklıdır (daha iyidir).';
      method = 'Araştırma, uygulamalı/deneysel bir yaklaşımla yürütülecektir. Önce “' + topic + '” ile ilgili mevcut yöntemler incelenecek, ardından önerilen tasarım/model geliştirilecek ve belirlenen ölçütlerle test edilecektir. Sonuçlar karşılaştırmalı tablolar ve grafiklerle sunulacaktır.';
    } else if (isQual) {
      design = 'Nitel araştırma – olgubilim (fenomenoloji) ya da durum çalışması';
      q = [
        'Katılımcılar “' + topic + '” konusunu nasıl deneyimlemekte ve anlamlandırmaktadır?',
        'Katılımcıların ' + k1 + ' ile ilgili görüşleri ve algıları nelerdir?',
        'Katılımcılara göre ' + k2 + ' sürecinde karşılaşılan sorunlar ve çözüm önerileri nelerdir?'
      ];
      hyp = 'Nitel araştırmalarda hipotez kurulmaz; araştırma sorularıyla ilerlenir. Danışmanın isterse bu alanı boş bırakabilirsin.';
      method = 'Araştırma, nitel araştırma yöntemlerinden olgubilim (fenomenoloji) deseninde yürütülecektir. “' + topic + '” konusunda deneyimi olan katılımcılarla yarı yapılandırılmış görüşmeler yapılacak, görüşme kayıtları yazıya dökülerek tematik analiz ya da içerik analizi ile çözümlenecektir.';
    } else if (isMixed) {
      design = 'Karma yöntem – açıklayıcı sıralı desen (önce anket, sonra görüşme)';
      q = [
        eff ? eff.x + ' ile ' + eff.y + ' arasında anlamlı bir ilişki var mıdır?' : '“' + topic + '” kapsamında incelenen değişkenlerin düzeyi nedir ve aralarında anlamlı bir ilişki var mıdır?',
        'İncelenen değişkenler demografik özelliklere göre anlamlı farklılık göstermekte midir?',
        'Katılımcılar elde edilen nicel sonuçları nasıl açıklamakta ve deneyimlemektedir?'
      ];
      hyp = eff ? 'H0: ' + eff.x + ' ile ' + eff.y + ' arasında anlamlı bir ilişki yoktur.\nH1: ' + eff.x + ' ile ' + eff.y + ' arasında anlamlı bir ilişki vardır.'
        : 'H0: “' + topic + '” kapsamında incelenen değişkenler arasında anlamlı bir ilişki/fark yoktur.\nH1: “' + topic + '” kapsamında incelenen değişkenler arasında anlamlı bir ilişki/fark vardır.';
      method = 'Araştırma, karma yöntemle ve açıklayıcı sıralı desende yürütülecektir. İlk aşamada “' + topic + '” konusunda anket/ölçek ile nicel veri toplanıp istatistiksel olarak analiz edilecek; ikinci aşamada nicel bulguları derinleştirmek için seçilen katılımcılarla yarı yapılandırılmış görüşmeler yapılacak ve nitel veriler tematik analizle çözümlenecektir.';
    } else {
      design = 'Nicel araştırma – ilişkisel tarama modeli';
      q = [
        (eff ? capTR(eff.y) + ' düzeyi katılımcılar arasında nasıldır?' : 'Katılımcılar arasında ' + k1 + ' düzeyi nasıldır?'),
        eff ? eff.x + ' ile ' + eff.y + ' arasında anlamlı bir ilişki var mıdır?' : kws.length > 1 ? k1 + ' ile ' + k2 + ' arasında anlamlı bir ilişki var mıdır?' : '“' + topic + '” kapsamında incelenen değişkenler arasında anlamlı bir ilişki var mıdır?',
        capTR(eff ? eff.y : k2) + ' düzeyi; cinsiyet, yaş' + (field === 'isletme' ? ', çalışma süresi' : field === 'saglik' ? ', mesleki deneyim' : ', bölüm/sınıf') + ' gibi değişkenlere göre anlamlı farklılık göstermekte midir?'
      ];
      if (eff) q.push(eff.x + ', ' + eff.y + ' düzeyini anlamlı biçimde yordamakta mıdır?');
      hyp = eff ? 'H0: ' + eff.x + ' ile ' + eff.y + ' arasında anlamlı bir ilişki yoktur.\nH1: ' + eff.x + ' ile ' + eff.y + ' arasında anlamlı bir ilişki vardır.'
        : 'H0: ' + (kws.length > 1 ? k1 + ' ile ' + k2 : '“' + topic + '” kapsamındaki değişkenler') + ' arasında anlamlı bir ilişki yoktur.\nH1: ' + (kws.length > 1 ? k1 + ' ile ' + k2 : '“' + topic + '” kapsamındaki değişkenler') + ' arasında anlamlı bir ilişki vardır.';
      method = 'Araştırma, nicel araştırma yöntemlerinden ilişkisel tarama modelinde yürütülecektir. “' + topic + '” konusunda veriler, geçerliği ve güvenirliği kanıtlanmış ölçekler ya da araştırmacı tarafından hazırlanan anket ile toplanacak; veriler SPSS veya Jamovi programında betimsel istatistikler, normallik testleri ve uygun karşılaştırma/ilişki testleri (t-testi, ANOVA, korelasyon, regresyon vb.) ile analiz edilecektir.';
    }

    var problem = '“' + topic + '” konusu son yıllarda önem kazanmasına rağmen, ' + K + ' ile ilgili çalışmaların ' +
      (field === 'saglik' ? 'Türkiye’deki sağlık çalışanları ve kurumları bağlamında' : field === 'isletme' ? 'özellikle Türkiye’deki işletmeler bağlamında' : field === 'fen' ? 'uygulama ve ölçüm koşulları açısından' : 'incelenen grup ve bağlam açısından') +
      ' sınırlı olduğu görülmektedir. Bu araştırmanın problemi, “' + topic + '” konusunun yeterince açık biçimde ortaya konmamış olmasıdır.';
    var purpose = isQual ? 'Bu araştırmanın amacı, katılımcıların “' + topic + '” konusundaki deneyim ve görüşlerini derinlemesine incelemektir.'
      : isApplied ? 'Bu araştırmanın amacı, “' + topic + '” kapsamında mevcut durumu incelemek ve daha iyi sonuç veren bir tasarım, model ya da yöntem ortaya koymaktır.'
      : 'Bu araştırmanın amacı, “' + topic + '” konusunu incelemek' + (eff ? '; ' + eff.x + ' ile ' + eff.y + ' arasındaki ilişkiyi belirlemektir.' : ' ve ilgili değişkenler arasındaki ilişkileri ortaya koymaktır.');

    var dataWord = isQual ? 'görüşme' : isApplied ? 'deney / ölçüm / simülasyon' : isMixed ? 'anket ve görüşme' : 'anket / ölçek';
    var sampleHint = isQual ? 'Bu konuda deneyimi olan 8–15 katılımcıyla derinlemesine görüşme (doygunluk noktasına kadar)' : isApplied ? 'Deney düzeneği, veri seti ya da test senaryoları' : '“Örneklem Büyüklüğü Hesaplayıcı” ile hesaplanan en az katılımcı sayısı';
    var ethicsNote = (field === 'saglik') ? 'Hastane/kurum izni ve etik kurul onayı sağlık araştırmalarında zorunludur; süreci erken başlat.' : (isApplied && field === 'fen') ? 'İnsan katılımcı yoksa etik kurul gerekmeyebilir; laboratuvar güvenliği ve veri kaynak izinlerini kontrol et.' : 'İnsanlardan veri toplayacaksan etik kurul onayı gerekir; başvuruyu erken yap.';

    var stages = [
      { title: 'Konu Seçimi', goal: '“' + topic + '” konusunu netleştir ve danışmanınla kesinleştir.',
        tasks: ['“' + topic + '” başlığını tek cümlede, araştırılabilir biçimde yaz', K + ' kavramlarını tanımlayarak konunun sınırlarını belirle', 'Google Scholar ve YÖK Tez’de benzer başlıkları arayıp konunun özgünlüğünü kontrol et', 'Danışmanla “' + topic + '” konusunu görüş ve kesinleştir'],
        tip: 'Konu çok genişse ' + k2 + ' ya da belirli bir grup/yer ekleyerek daralt.', deliverable: 'Danışmanın onayladığı kesin tez başlığı.' },
      { title: 'Literatür Taraması', goal: K + ' hakkında daha önce yapılmış çalışmaları bul ve özetle.',
        tasks: ['Anahtar kelimeleri belirle: ' + kws.map(function (k) { return '“' + k + '”'; }).join(', '), 'Google Scholar, DergiPark ve YÖK Tez’de ' + kwJoin(kws, 2) + ' ile tarama yap', '“' + topic + '” ile doğrudan ilgili 20–40 kaynağı seç ve indir', 'Okuduğun her kaynak için “Karmaşık İşler → Literatür Özet Tablosu”na bir satır ekle', k1 + ' ile ilgili kuramsal açıklamaları ve önceki bulguları not al'],
        tip: 'Türkçe kaynaklar için DergiPark ve YÖK Tez, yabancı kaynaklar için Google Scholar en iyi başlangıçtır.', deliverable: 'Doldurulmuş literatür özet tablosu ve kaynak listesi.' },
      { title: 'Tez Önerisi', goal: '“' + topic + '” için neyi, neden ve nasıl araştıracağını yaz.',
        tasks: ['“' + topic + '” için problem cümlesini yaz', 'Araştırma sorularını yaz: ' + q[0], isQual ? 'Nitel çalışmada hipotez yerine araştırma sorularını netleştir' : 'H0 ve H1 hipotezlerini yaz', 'Araştırmanın amacını ve önemini ' + k2 + ' açısından açıkla', 'Öneri formunu hazırlayıp danışmanına / enstitüye sun'],
        tip: 'Bu sayfadaki “Bu Planı Tezime Uygula” düğmesi problem cümlesi, sorular ve hipotez taslaklarını senin için hazırlar.', deliverable: 'Onaylanmış tez önerisi.' },
      { title: 'Yöntem / Metodoloji', goal: '“' + topic + '” konusunu ' + APPROACH_LABELS[approach === 'genel' ? 'nicel' : approach].split(' (')[0].toLocaleLowerCase('tr-TR') + ' yaklaşımla nasıl araştıracağını planla.',
        tasks: ['Araştırma desenini belirle: ' + design, 'Evren ve örneklemi tanımla: ' + sampleHint, 'Veri toplama aracını hazırla (' + dataWord + ') – “Karmaşık İşler → Anket / Görüşme Taslağı” yardımcı olur', '“Yöntem & İstatistik Seçici” ile kullanacağın analizi önceden belirle', ethicsNote],
        tip: 'Yöntem, araştırma sorularına göre seçilir. Emin değilsen “Karmaşık İşler” bölümündeki seçiciyi kullan.', deliverable: 'Yöntem planı, veri toplama aracı ve etik kurul başvurusu.' },
      { title: 'Veri Toplama & Analiz', goal: '“' + topic + '” için verileri topla ve analiz et.',
        tasks: [isApplied ? k1 + ' için deney/ölçüm ya da simülasyon verilerini topla' : 'Hazırladığın ' + dataWord + ' ile ' + k1 + ' konusunda verileri topla', 'Verileri düzenle, eksik ve hatalı kayıtları kontrol et', isQual ? 'Görüşmeleri yazıya dök ve ' + k2 + ' ile ilgili temaları çıkar' : isApplied ? 'Sonuçları ölçütlere göre hesapla ve mevcut yöntemlerle karşılaştır' : 'Verileri analiz et (' + (isMixed ? 'istatistiksel analiz + tematik analiz' : 'uygun istatistik testi') + ')', 'Bulguları araştırma sorularına göre tablo, şekil' + (isQual ? ' ve katılımcı alıntılarıyla' : 'larla') + ' sun'],
        tip: 'Her tabloyu bir araştırma sorusunun altına yerleştir; böylece bulgular bölümü kendiliğinden düzenlenir.', deliverable: 'Analiz sonuçları ve bulgu tabloları.' },
      { title: 'Yazım Süreci', goal: '“' + topic + '” tezinin bölümlerini sırayla yaz.',
        tasks: ['Giriş: ' + k1 + ' konusunun neden önemli olduğunu ve problemi yaz', 'Literatür / kuramsal çerçeve: ' + K + ' kavramlarını ve ilgili araştırmaları yaz', 'Yöntem bölümünü yaz', 'Bulgular bölümünü araştırma sorularına göre yaz', 'Tartışma: bulgularını ' + k2 + ' ile ilgili önceki çalışmalarla karşılaştır', 'Sonuç, öneriler, Özet ve Abstract’ı hazırla'],
        tip: 'En kolay bölümden başlayabilirsin; çoğu öğrenci önce Yöntem bölümünü yazar.', deliverable: 'Tüm bölümleri yazılmış tez taslağı.' },
      { title: 'Biçimsel Kontrol', goal: 'Tezini okulunun kurallarına uygun hâle getir.',
        tasks: ['Enstitü tez yazım kılavuzunu incele', 'Sayfa düzeni, yazı tipi, tablo/şekil başlıkları ve kaynakçayı kontrol et', '“' + topic + '” ile ilgili doğrudan alıntıları ve parafrazları kontrol et; “Parafraz Koçu”nu kullan', 'İntihal raporunu al ve eşleşmeleri düzelt', 'Danışman geri bildirimlerine göre düzelt'],
        tip: 'Kaynak gösterilmemiş her bilgi benzerlik oranını yükseltir.', deliverable: 'Biçim kurallarına uygun, benzerlik oranı sınırın altında tez.' },
      { title: 'Savunma Hazırlığı', goal: '“' + topic + '” tezini jüri önünde başarıyla savun.',
        tasks: ['“' + topic + '” için 15–20 dakikalık savunma sunumu hazırla', 'Olası jüri sorularına hazırlan: “Neden ' + k1 + ' konusunu seçtin?”, “Örneklemin neden bu kadar?”, “Bulguların önceki çalışmalardan farkı ne?”', 'Sunum provası yap', 'Ciltleme ve teslim işlemlerini tamamla'],
        tip: 'Jüri genellikle yöntem ve sınırlılıklar hakkında soru sorar; bu kısımları iyi bil.', deliverable: 'Savunma sunumu ve teslim edilmiş tez.' }
    ];

    var chapterTips = {
      giris: '“' + topic + '” konusunun günümüzdeki önemini ' + kwJoin(kws, 2) + ' üzerinden anlat; ardından problem, amaç ve araştırma sorularını ver.',
      literatur: K + ' kavramlarını ayrı alt başlıklarda tanımla ve “' + topic + '” ile ilgili önceki çalışmaları yöntem ve bulgularına göre grupla.',
      yontem: 'Desen: ' + design + '. Veri toplama: ' + dataWord + '. Örneklem: ' + sampleHint + '.',
      bulgular: 'Bulguları şu soruların sırasıyla sun: ' + q.map(function (x, i) { return (i + 1) + ') ' + x; }).join(' '),
      tartisma: 'Bulgularını ' + k2 + ' alanındaki önceki çalışmalarla karşılaştır; benzer ve farklı sonuçların olası nedenlerini ' + k1 + ' bağlamında tartış.',
      sonuc: '“' + topic + '” için ulaştığın cevapları özetle; uygulamaya ve gelecek araştırmalara yönelik öneriler sun.'
    };

    return {
      topic: topic, keywords: kws, field: field, approach: approach, design: design,
      problem: problem, purpose: purpose, questions: q, hypotheses: hyp, method: method,
      stages: stages, chapterTips: chapterTips, query: searchQuery(kws),
      createdAt: new Date().toISOString(), applied: false
    };
  }

  var ENGINE_EXAMPLES = [
    'Üniversite öğrencilerinde sosyal medya bağımlılığının akademik başarıya etkisi',
    'Güneş enerjisi panellerinde verimlilik analizi',
    'Hemşirelerde tükenmişlik sendromu'
  ];

  function renderEngineChips() {
    var box = $('#topicEngineChips');
    if (!box) return;
    box.innerHTML = '<span class="chip-label">Denemek için örnek konu seç:</span>' + ENGINE_EXAMPLES.map(function (t, i) {
      return '<button type="button" class="chip" data-engine-example="' + i + '">' + esc(t) + '</button>';
    }).join('');
  }

  function renderPlan() {
    ensurePlanState();
    var box = $('#topicEngineResult');
    if (!box) return;
    var p = state.plan;
    var inp = $('#topicEngineInput');
    if (p && inp && !inp.value) inp.value = p.topic;
    if (!p) { box.hidden = true; box.innerHTML = ''; return; }
    var gq = 'https://scholar.google.com/scholar?q=' + encodeURIComponent(p.keywords.slice(0, 3).join(' '));
    var dq = 'https://dergipark.org.tr/tr/search?q=' + encodeURIComponent(p.keywords.slice(0, 3).join(' ')) + '&section=articles';
    var approachKey = p.approach === 'genel' ? 'nicel' : p.approach;
    box.hidden = false;
    box.innerHTML =
      '<div class="te-result-head"><p class="eyebrow">Sana Özel Yol Haritası</p><h3>“' + esc(p.topic) + '”</h3>' +
        '<div class="te-badges"><span class="te-badge gold"><strong>Alan:</strong> ' + esc(FIELD_LABELS[p.field] || 'Genel') + '</span>' +
        '<span class="te-badge gold"><strong>Yaklaşım:</strong> ' + esc(APPROACH_LABELS[approachKey]) + '</span>' +
        '<span class="te-badge"><strong>Önerilen desen:</strong> ' + esc(p.design) + '</span></div>' +
        '<div class="te-keywords"><span class="te-kw-label">Konundan çıkarılan anahtar kelimeler:</span>' + p.keywords.map(function (k) { return '<span class="te-kw">' + esc(k) + '</span>'; }).join('') + '</div>' +
        '<p class="fine-print">Alan ve yaklaşım tahmini, konundaki kelimelere bakılarak yapılır. Danışmanın farklı bir yöntem önerirse onun önerisi geçerlidir.</p>' +
      '</div>' +
      '<div class="te-block"><h4>Kaynak Aramaya Hemen Başla</h4><div class="te-search-grid">' +
        '<div class="te-search"><strong>Google Scholar</strong><small>Türkçe ve yabancı makale, kitap ve tezler.</small><a class="btn btn-outline btn-sm" href="' + esc(gq) + '" target="_blank" rel="noopener noreferrer">Google Scholar’da Ara <svg class="ico ico-inline" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17L17 7M9 7h8v8"/></svg></a></div>' +
        '<div class="te-search"><strong>DergiPark</strong><small>Türkiye’deki akademik dergilerde yayımlanan makaleler.</small><a class="btn btn-outline btn-sm" href="' + esc(dq) + '" target="_blank" rel="noopener noreferrer">DergiPark’ta Ara <svg class="ico ico-inline" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17L17 7M9 7h8v8"/></svg></a></div>' +
        '<div class="te-search"><strong>YÖK Ulusal Tez Merkezi</strong><small>Arama kutusuna bu sorguyu yapıştır:</small><span class="te-query" id="teYokQuery">' + esc(p.query) + '</span><div class="cx-actions" style="margin-top:0;display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-outline btn-sm" data-copy-yok>Sorguyu Kopyala</button><a class="btn btn-ghost btn-sm" href="https://tez.yok.gov.tr/UlusalTezMerkezi/" target="_blank" rel="noopener noreferrer">YÖK Tez’i Aç <svg class="ico ico-inline" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17L17 7M9 7h8v8"/></svg></a></div></div>' +
      '</div></div>' +
      '<ol class="te-stages">' + p.stages.map(function (st, i) {
        return '<li class="te-stage"><span class="te-stage-num">' + (i + 1) + '</span><div><h4>' + esc(st.title) + '</h4><p class="te-stage-goal">' + esc(st.goal) + '</p>' +
          '<ul>' + st.tasks.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
          '<p class="te-tip"><strong>İpucu:</strong> ' + esc(st.tip) + '</p><p class="te-deliver"><strong>Bu adımın sonunda elinde olacak:</strong> ' + esc(st.deliverable) + '</p></div></li>';
      }).join('') + '</ol>' +
      '<div class="te-plan-grid">' +
        '<div class="te-plan-item wide"><h4>Problem Cümlesi (taslak)</h4><p>' + esc(p.problem) + '</p></div>' +
        '<div class="te-plan-item"><h4>Araştırma Soruları</h4><ol>' + p.questions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ol></div>' +
        '<div class="te-plan-item"><h4>Hipotezler</h4><p>' + esc(p.hypotheses) + '</p></div>' +
        '<div class="te-plan-item wide"><h4>Önerilen Yöntem</h4><p>' + esc(p.method) + '</p></div>' +
      '</div>' +
      '<div class="te-actions"><button type="button" class="btn btn-primary" id="applyPlanBtn">' + (p.applied ? 'Planı Yeniden Uygula' : 'Bu Planı Tezime Uygula') + '</button>' +
        '<button type="button" class="btn btn-outline" data-goto="complex">Karmaşık İşler Yardımcısına Git →</button>' +
        (p.applied ? '<span class="te-applied"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg> Bu plan tezine uygulandı</span>' : '<span class="fine-print">Uygula: yol haritanı, problem cümleni, sorularını, hipotezlerini ve yöntemini bu plana göre doldurur.</span>') + '</div>';
  }

  function generatePlanFromInput(topic, opts) {
    opts = opts || {};
    topic = String(topic || '').trim();
    if (topic.length < 6 || tokenizeTR(topic).length < 2) { toast('Lütfen tez konunu birkaç kelimeyle yaz. Örn. “Hemşirelerde tükenmişlik sendromu”.', 'error'); return null; }
    ensurePlanState();
    var prevApplied = state.plan && state.plan.applied && state.plan.topic === topicCore(topic);
    state.plan = buildPlan(topic);
    if (prevApplied) state.plan.applied = true;
    saveState();
    renderPlan();
    renderComplexTopicNote();
    if (!opts.silent) toast('“' + state.plan.topic + '” için sana özel yol haritan hazır!', 'success');
    return state.plan;
  }

  function roadmapHasProgress() { return roadmapStats().done > 0; }

  function applyPlan() {
    ensurePlanState();
    var p = state.plan;
    if (!p) return;
    var designHasText = ['problem', 'questions', 'hypotheses', 'method', 'purpose'].some(function (k) { return (state.design[k] || '').trim(); });
    var needsConfirm = roadmapHasProgress() || designHasText || (state.meta.title.trim() && state.meta.title.trim() !== p.topic);
    var go = function () {
      state.meta.title = p.topic;
      state.roadmap = p.stages.map(function (st) {
        return { id: uid(), title: st.title, tasks: st.tasks.map(function (t) { return { id: uid(), text: t, done: false }; }) };
      });
      state.design.problem = p.problem;
      if (!(state.design.purpose || '').trim()) state.design.purpose = p.purpose;
      state.design.questions = p.questions.map(function (q, i) { return (i + 1) + '. ' + q; }).join('\n');
      state.design.hypotheses = p.hypotheses;
      state.design.method = p.method;
      if (!state.design.keywordsTr.length) state.design.keywordsTr = p.keywords.slice(0, 5);
      var tplKey = p.field === 'fen' ? 'fen' : p.field === 'saglik' ? 'saglik' : (p.field === 'sosyal' || p.field === 'isletme') ? 'sosyal' : 'genel';
      if (!state.chapters.length) {
        state.chapters = TEMPLATES[tplKey].chapters.map(function (c) { return { id: uid(), title: c[0], target: c[1], content: '' }; });
        state.activeChapterId = state.chapters[0].id;
      }
      ensureBeginnerState();
      state.onboarding.done = true;
      if (!state.onboarding.field) state.onboarding.field = tplKey;
      p.applied = true;
      openStages = {};
      saveState();
      renderAll();
      renderPlan();
      renderComplexTopicNote();
      toast('Plan tezine uygulandı: yol haritan, problem cümlen, araştırma soruların, hipotezlerin ve yöntemin güncellendi.', 'success');
      var rm = $('#roadmap');
      if (rm) rm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    if (needsConfirm) {
      confirmDialog({ title: 'Bu planı tezine uygula', message: 'Yol haritandaki görevler bu konuya özel yeni görevlerle değiştirilecek (işaretlerin sıfırlanır). Problem cümlesi, araştırma soruları, hipotezler ve yöntem alanları yeni taslaklarla güncellenecek. Devam edilsin mi?', confirmText: 'Uygula' }).then(function (ok) { if (ok) go(); });
    } else go();
  }

  function chapterTipFor(ch) {
    ensurePlanState();
    var p = state.plan;
    if (!p || !p.applied || !ch) return '';
    var t = ch.title, tips = p.chapterTips || {};
    if (/kaynak|ekler|^ek/i.test(t)) return '';
    if (/giri[şs]|problem/i.test(t)) return tips.giris;
    if (/literat|kuramsal|genel bilgi|ilgili ara|kaynak tarama|kavramsal/i.test(t)) return tips.literatur;
    if (/y[öo]ntem|materyal|gere[çc]/i.test(t)) return tips.yontem;
    if (/bulgu/i.test(t)) return tips.bulgular;
    if (/tart[ıi][şs]ma/i.test(t)) return tips.tartisma;
    if (/sonu[çc]|[öo]neri/i.test(t)) return tips.sonuc;
    return '';
  }

  function renderCoachTopic() {
    var list = $('#coachList');
    if (!list) return;
    var d = $('#coachTopicTip');
    if (!d) return;
    var tip = chapterTipFor(getActiveChapter());
    d.hidden = !tip;
    d.innerHTML = tip ? '<strong>Konuna özel öneri:</strong> ' + esc(tip) : '';
  }

  /* =========================================================
     Tezname — Karmaşık İşler Yardımcısı
     ========================================================= */

  function currentTopicText() {
    ensurePlanState();
    if (state.plan && state.plan.topic) return state.plan.topic;
    return (state.meta.title || '').trim();
  }

  function renderComplexTopicNote() {
    var el = $('#cxTopicNote');
    if (!el) return;
    var t = currentTopicText();
    el.innerHTML = t ? 'Şu anki tez konun: <strong>“' + esc(t) + '”</strong>. Araçlar bu konuyu kullanır.' : 'Henüz bir tez konun yok. <button type="button" class="btn btn-outline btn-xs" data-goto-engine>Konunu yaz, yol haritanı çıkar</button>';
    var sv = $('#svTopic');
    if (sv && !sv.value && t) sv.value = t;
  }

  var CX_TABS = ['method', 'sample', 'matrix', 'survey', 'para'];
  function showCxTab(tab) {
    if (CX_TABS.indexOf(tab) < 0) tab = 'method';
    ensurePlanState();
    state.cxTab = tab;
    $$('#cxTabs .cx-tab').forEach(function (b) {
      var on = b.getAttribute('data-cx-tab') === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    CX_TABS.forEach(function (k) { var p = $('#cx-' + k); if (p) p.hidden = k !== tab; });
    saveSoon();
  }

  /* ---------- 1. Yöntem & İstatistik Seçici ---------- */
  var MS_QUESTIONS = [
    { key: 'data', q: 'Elindeki ya da toplayacağın bilgi ne tür?', opts: [
      ['survey', 'Sayısal veri / anket', 'Puanlar, ölçekler, anket cevapları, ölçüm sonuçları'],
      ['text', 'Görüşme / metin', 'İnsanların anlattıkları, yazılı belgeler, gözlem notları'],
      ['experiment', 'Deney / ölçüm', 'Laboratuvar, cihaz, simülasyon ya da test sonuçları']
    ] },
    { key: 'goal', q: 'Ne öğrenmek istiyorsun?', opts: [
      ['two', 'İki grubu karşılaştırmak', 'Örn. kadınlar ile erkekler, deney grubu ile kontrol grubu'],
      ['multi', '3 veya daha fazla grubu karşılaştırmak', 'Örn. 1., 2., 3. ve 4. sınıf öğrencileri'],
      ['relation', 'İlişkiye / etkiye bakmak', 'Örn. X arttıkça Y artıyor mu? X, Y’yi etkiliyor mu?'],
      ['experience', 'Deneyimleri / görüşleri anlamak', 'Örn. öğretmenler bu süreci nasıl yaşıyor?']
    ] },
    { key: 'dist', q: 'Sayısal verilerin normal dağılıyor mu?', opts: [
      ['normal', 'Evet, normal dağılıyor', 'Normallik testi (Shapiro-Wilk vb.) uygun çıktı'],
      ['nonnormal', 'Hayır, normal dağılmıyor', 'Normallik testi uygun çıkmadı'],
      ['unknown', 'Emin değilim', 'Henüz test etmedim ya da bilmiyorum']
    ] }
  ];
  var msAnswers = { data: '', goal: '', dist: '' };

  function renderMsQuestions() {
    var box = $('#msQuestions');
    if (!box) return;
    box.innerHTML = MS_QUESTIONS.map(function (Q, i) {
      return '<fieldset class="cx-q"><legend><b class="q-num">' + (i + 1) + '</b>' + esc(Q.q) + '</legend><div class="cx-options">' +
        Q.opts.map(function (o) {
          return '<label class="cx-opt"><input type="radio" name="ms-' + Q.key + '" value="' + o[0] + '"' + (msAnswers[Q.key] === o[0] ? ' checked' : '') + '><span><strong>' + esc(o[1]) + '</strong><small>' + esc(o[2]) + '</small></span></label>';
        }).join('') + '</div>' + (Q.key === 'dist' ? '<small class="hint">Görüşme/metin verisi seçtiysen bu soruyu “Emin değilim” bırakabilirsin.</small>' : '') + '</fieldset>';
    }).join('');
  }

  function methodRecommendation(a) {
    var topic = currentTopicText();
    var T = topic ? '“' + topic + '” konulu bu araştırmada ' : 'Bu araştırmada ';
    var r = { design: '', test: '', software: '', why: '', paragraph: '', qualitative: false };
    if (a.data === 'text' || a.goal === 'experience') {
      r.qualitative = true;
      r.design = a.data === 'text' ? 'Nitel araştırma – olgubilim (fenomenoloji) veya durum çalışması' : 'Karma yöntem (sayısal veri + görüşme) ya da nitel araştırma';
      r.test = a.goal === 'experience' || a.data === 'text' ? 'Tematik Analiz veya İçerik Analizi' : 'Betimsel istatistikler + Tematik Analiz';
      r.software = 'MAXQDA, NVivo veya elle kodlama (Word/Excel); sayılar için SPSS / Jamovi';
      r.why = 'Görüşme ve metin verileri sayı değil, anlam taşır. Bu yüzden cevaplar kodlanır, benzer kodlar temalar altında toplanır ve temalar katılımcı alıntılarıyla desteklenir.';
      r.paragraph = T + 'nitel araştırma yöntemi kullanılmıştır. Katılımcılarla yarı yapılandırılmış görüşmeler yapılmış, görüşmeler katılımcıların izniyle kaydedilerek yazıya dökülmüştür. Elde edilen veriler ' + (r.test.indexOf('İçerik') >= 0 ? 'içerik analizi' : 'tematik analiz') + ' ile çözümlenmiş; kodlar, kategoriler ve temalar oluşturulmuş, bulgular katılımcıların doğrudan alıntılarıyla desteklenmiştir. Araştırmanın inandırıcılığını artırmak için uzman görüşü alınmış ve katılımcı teyidi yapılmıştır.';
      if (a.data !== 'text' && a.goal !== 'experience') {
        r.paragraph = T + 'karma yöntem kullanılmıştır. Nicel veriler anket/ölçek yoluyla toplanarak istatistiksel olarak analiz edilmiş; nitel veriler ise yarı yapılandırılmış görüşmelerle toplanarak tematik analiz ile çözümlenmiştir. İki veri türünden elde edilen bulgular birlikte yorumlanmıştır.';
      }
      return r;
    }
    var normal = a.dist === 'normal';
    var unsure = a.dist === 'unknown';
    var note = unsure ? ' Dağılımın normal olup olmadığını bilmiyorsan önce normallik testini (Shapiro-Wilk) yap; normal çıkarsa ilk testi, çıkmazsa parantez içindeki alternatifi kullan.' : '';
    if (a.goal === 'two') {
      r.design = a.data === 'experiment' ? 'Nicel araştırma – deneysel / yarı deneysel desen' : 'Nicel araştırma – karşılaştırma (nedensel karşılaştırma) deseni';
      r.test = normal ? 'Bağımsız Örneklem t-Testi' : a.dist === 'nonnormal' ? 'Mann-Whitney U Testi' : 'Bağımsız Örneklem t-Testi (normal değilse Mann-Whitney U)';
      r.why = 'İki ayrı grubun ortalamaları/puanları karşılaştırılıyor. Veriler normal dağılıyorsa parametrik t-testi, dağılmıyorsa parametrik olmayan Mann-Whitney U testi kullanılır.' + (a.data === 'experiment' ? ' Aynı kişilerin deney öncesi ve sonrası ölçümleri karşılaştırılıyorsa bunun yerine Bağımlı Örneklem t-Testi (veya Wilcoxon) kullanılır.' : '') + note;
      r.paragraph = T + 'nicel araştırma yöntemi ve ' + (a.data === 'experiment' ? 'deneysel desen' : 'karşılaştırmalı tarama deseni') + ' kullanılmıştır. İki grubun puanları arasındaki farkı incelemek için ' + (normal ? 'verilerin normal dağılım göstermesi nedeniyle Bağımsız Örneklem t-Testi' : a.dist === 'nonnormal' ? 'verilerin normal dağılım göstermemesi nedeniyle Mann-Whitney U testi' : 'normallik testi sonuçlarına göre Bağımsız Örneklem t-Testi veya Mann-Whitney U testi') + ' uygulanmıştır. Analizler ' + 'SPSS / Jamovi programında yapılmış ve anlamlılık düzeyi p < ,05 olarak kabul edilmiştir.';
    } else if (a.goal === 'multi') {
      r.design = 'Nicel araştırma – karşılaştırma deseni';
      r.test = normal ? 'Tek Yönlü ANOVA (fark çıkarsa Tukey gibi post-hoc testi)' : a.dist === 'nonnormal' ? 'Kruskal-Wallis H Testi' : 'Tek Yönlü ANOVA (normal değilse Kruskal-Wallis H)';
      r.why = 'Üç veya daha fazla grubun puanları karşılaştırılıyor. Normal dağılımda Tek Yönlü ANOVA, normal olmayan dağılımda Kruskal-Wallis H testi kullanılır. Fark bulunursa hangi gruplar arasında olduğunu görmek için ikili karşılaştırmalar yapılır.' + note;
      r.paragraph = T + 'nicel araştırma yöntemi kullanılmıştır. Üç veya daha fazla grubun puanları arasındaki farkı belirlemek amacıyla ' + (normal ? 'verilerin normal dağılım göstermesi nedeniyle Tek Yönlü Varyans Analizi (ANOVA)' : a.dist === 'nonnormal' ? 'verilerin normal dağılım göstermemesi nedeniyle Kruskal-Wallis H testi' : 'normallik testi sonuçlarına göre Tek Yönlü Varyans Analizi (ANOVA) veya Kruskal-Wallis H testi') + ' uygulanmıştır. Anlamlı fark bulunması durumunda farkın hangi gruplardan kaynaklandığını belirlemek için çoklu karşılaştırma testleri yapılmıştır. Analizler SPSS / Jamovi programında gerçekleştirilmiş ve anlamlılık düzeyi p < ,05 olarak kabul edilmiştir.';
    } else {
      r.design = a.data === 'experiment' ? 'Nicel araştırma – deneysel desen (değişkenler arası ilişki/etki)' : 'Nicel araştırma – ilişkisel tarama modeli';
      r.test = normal ? 'Pearson Korelasyon ve/veya Çoklu Doğrusal Regresyon' : a.dist === 'nonnormal' ? 'Spearman Sıra Korelasyonu' : 'Pearson Korelasyon / Çoklu Regresyon (normal değilse Spearman)';
      r.why = 'İki ya da daha fazla değişken arasında ilişki veya etki olup olmadığı inceleniyor. Normal dağılımda Pearson korelasyonu ve regresyon, normal olmayan dağılımda Spearman korelasyonu kullanılır. Birden fazla değişkenin etkisine bakıyorsan Çoklu Regresyon uygundur.' + note;
      r.paragraph = T + 'nicel araştırma yöntemlerinden ilişkisel tarama modeli kullanılmıştır. Değişkenler arasındaki ilişkiyi belirlemek amacıyla ' + (normal ? 'verilerin normal dağılım göstermesi nedeniyle Pearson Momentler Çarpımı Korelasyon analizi' : a.dist === 'nonnormal' ? 'verilerin normal dağılım göstermemesi nedeniyle Spearman Sıra Farkları Korelasyon analizi' : 'normallik testi sonuçlarına göre Pearson veya Spearman korelasyon analizi') + ' yapılmış; değişkenlerin birbirini yordama düzeyini incelemek için regresyon analizi uygulanmıştır. Analizler SPSS / Jamovi programında gerçekleştirilmiş ve anlamlılık düzeyi p < ,05 olarak kabul edilmiştir.';
    }
    r.software = 'SPSS veya Jamovi (Jamovi ücretsizdir ve yeni başlayanlar için daha kolaydır)';
    return r;
  }
  var msLastParagraph = '';

  function runMethodSelector() {
    if (!msAnswers.data || !msAnswers.goal) { toast('Lütfen ilk iki soruyu cevapla.', 'error'); return; }
    if (!msAnswers.dist) msAnswers.dist = 'unknown';
    var r = methodRecommendation(msAnswers);
    msLastParagraph = r.paragraph;
    var out = $('#msOutput');
    out.hidden = false;
    out.innerHTML = '<div class="cx-result-grid">' +
      '<div class="cx-result"><small>Önerilen araştırma deseni</small><strong>' + esc(r.design) + '</strong></div>' +
      '<div class="cx-result"><small>Kullanılacak analiz</small><strong>' + esc(r.test) + '</strong></div>' +
      '<div class="cx-result"><small>Hangi programla?</small><strong>' + esc(r.software) + '</strong></div></div>' +
      '<p class="cx-why"><strong>Neden bu öneri?</strong> ' + esc(r.why) + '</p>' +
      '<h3>Yöntem Bölümüne Yapıştırılacak Hazır Paragraf</h3><div class="cx-text" id="msParagraph">' + esc(r.paragraph) + '</div>' +
      '<div class="form-actions cx-actions"><button type="button" class="btn btn-outline btn-sm" data-ms-copy>Paragrafı Kopyala</button><button type="button" class="btn btn-primary btn-sm" data-ms-insert>Yöntem Bölümüne Ekle</button></div>' +
      '<p class="fine-print">Bu öneri genel bir başlangıç rehberidir. Analiz seçimini danışmanınla teyit et.</p>';
  }

  function insertMethodParagraph() {
    if (!msLastParagraph) return;
    syncEditorToState();
    var ch = state.chapters.find(function (c) { return /y[öo]ntem|materyal|gere[çc]/i.test(c.title); });
    if (!ch) {
      if (!state.chapters.length) {
        toast('Önce “Bölüm Bölüm Yaz” sayfasında bölüm listeni oluştur. Paragraf panoya kopyalandı.', 'error');
      } else {
        toast('Yöntem adlı bir bölüm bulunamadı. Paragraf panoya kopyalandı; istediğin bölüme yapıştırabilirsin.', 'error');
      }
      copyText(msLastParagraph).catch(function () {});
      return;
    }
    ch.content = (ch.content || '') + '<h2>Verilerin Analizi</h2><p>' + esc(msLastParagraph) + '</p>';
    state.activeChapterId = ch.id;
    saveState();
    renderAll();
    showView('writing');
    renderEditor(true);
    toast('Paragraf “' + ch.title + '” bölümünün sonuna eklendi.', 'success');
  }

  /* ---------- 2. Örneklem Büyüklüğü ---------- */
  function computeSample(N, conf, errPct, unknown) {
    var Z = { 90: 1.645, 95: 1.96, 99: 2.576 }[conf] || 1.96;
    var e = errPct / 100, p = 0.5;
    var n0 = (Z * Z * p * (1 - p)) / (e * e);
    var n = unknown ? n0 : n0 / (1 + (n0 - 1) / N);
    var min = Math.ceil(n - 1e-9);
    if (!unknown) min = Math.min(min, N);
    return { Z: Z, n0: n0, n: n, min: min, reserve: Math.ceil(min * 1.15 - 1e-9) };
  }
  var ssLastText = '';

  function runSample(e) {
    if (e) e.preventDefault();
    var unknown = $('#ssUnknown').checked;
    var N = parseInt($('#ssN').value, 10);
    var conf = parseInt($('#ssConf').value, 10);
    var err = parseInt($('#ssErr').value, 10);
    if (!unknown && (!N || N < 1)) { toast('Evren büyüklüğünü yaz ya da “Bilinmiyor / Çok büyük” kutusunu işaretle.', 'error'); return; }
    var r = computeSample(N, conf, err, unknown);
    var evren = unknown ? 'evren büyüklüğü bilinmediği için' : fmt(N) + ' kişilik evren için';
    ssLastText = 'Araştırmanın örneklem büyüklüğü, Cochran (1977) tarafından önerilen örneklem hesaplama formülü' + (unknown ? '' : ' ve sonlu evren düzeltmesi') + ' kullanılarak belirlenmiştir. Hesaplamada güven düzeyi %' + conf + ' (Z = ' + String(r.Z).replace('.', ',') + '), hata payı %' + err + ' ve p = 0,5 olarak alınmıştır. Buna göre ' + evren + ' ulaşılması gereken en az örneklem büyüklüğü ' + fmt(r.min) + ' olarak hesaplanmıştır. Olası veri kayıpları göz önünde bulundurularak yaklaşık %15 yedek payıyla ' + fmt(r.reserve) + ' kişiye ulaşılması hedeflenmiştir.';
    var out = $('#ssOutput');
    out.hidden = false;
    out.innerHTML = '<div class="ss-big"><div class="ss-number"><small>En az ulaşman gereken kişi sayısı</small><strong id="ssMin">' + fmt(r.min) + '</strong></div>' +
      '<div class="ss-number alt"><small>+%15 yedek / kayıp payı ile hedefle</small><strong>' + fmt(r.reserve) + '</strong></div></div>' +
      '<p class="cx-why">Hesap: n₀ = Z² × p × (1 − p) / e² = ' + r.n0.toFixed(2).replace('.', ',') + (unknown ? '' : '; n = n₀ / (1 + (n₀ − 1) / N) = ' + r.n.toFixed(2).replace('.', ',')) + '. Sonuç yukarı yuvarlanır. Anketlerin bir kısmı eksik ya da hatalı dönebileceği için hesaplanan sayıdan biraz fazlasına ulaşmak güvenlidir.</p>' +
      '<h3>Yöntem Bölümüne Yazılacak Açıklama</h3><div class="cx-text" id="ssText">' + esc(ssLastText) + '</div>' +
      '<div class="form-actions cx-actions"><button type="button" class="btn btn-outline btn-sm" data-ss-copy>Açıklamayı Kopyala</button></div>' +
      '<p class="fine-print">Bu hesap anket/ölçek çalışmalarında oran tahmini için uygundur. Nitel görüşmelerde sayı değil “doygunluk” esas alınır; deneysel çalışmalarda güç analizi gerekebilir.</p>';
  }

  /* ---------- 3. Literatür Özet Tablosu ---------- */
  var LIT_COLS = [['author', 'Yazar & Yıl'], ['aim', 'Konu / Amaç'], ['method', 'Yöntem / Örneklem'], ['finding', 'Temel Bulgu'], ['contribution', 'Benim Tezime Katkısı']];
  function emptyLitRow() { return { id: uid(), author: '', aim: '', method: '', finding: '', contribution: '', example: false }; }
  function exampleLitRow(topic) {
    var t = topic || 'uzaktan eğitim ve akademik öz-yeterlik';
    return { id: uid(), author: 'Yılmaz (2021)', aim: '“' + t + '” konusunda değişkenler arasındaki ilişkiyi belirlemek', method: 'İlişkisel tarama; 320 üniversite öğrencisi, anket', finding: 'Değişkenler arasında pozitif ve anlamlı ilişki bulunmuştur.', contribution: 'Araştırma sorularımı ve ölçek seçimimi destekliyor; tartışma bölümünde karşılaştıracağım.', example: true };
  }
  function ensureLitMatrix() {
    ensurePlanState();
    if (!Array.isArray(state.litMatrix)) state.litMatrix = [exampleLitRow(currentTopicText())];
  }
  function renderLitMatrix() {
    var body = $('#litBody');
    if (!body) return;
    ensureLitMatrix();
    var rows = state.litMatrix;
    $('#litCount').textContent = rows.filter(function (r) { return !r.example && LIT_COLS.some(function (c) { return (r[c[0]] || '').trim(); }); }).length + ' kaynak';
    body.innerHTML = rows.length ? rows.map(function (r) {
      return '<tr data-lit-id="' + esc(r.id) + '"' + (r.example ? ' class="example"' : '') + '>' + LIT_COLS.map(function (c) {
        return '<td><textarea data-lit-col="' + c[0] + '" aria-label="' + esc(c[1]) + '" placeholder="' + esc(c[1]) + (r.example ? ' (örnek satır)' : '') + '">' + esc(r[c[0]]) + '</textarea></td>';
      }).join('') + '<td><button type="button" class="icon-action danger" data-lit-del="' + esc(r.id) + '" aria-label="Satırı sil" title="Satırı sil">' + ICON_TRASH + '</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="empty-note">Henüz satır yok. “+ Satır Ekle” ile başla.</td></tr>';
  }
  function litSynthesis() {
    ensureLitMatrix();
    var rows = state.litMatrix.filter(function (r) { return LIT_COLS.some(function (c) { return (r[c[0]] || '').trim(); }); });
    if (!rows.length) return '';
    var topic = currentTopicText();
    var L = [];
    L.push('# İlgili Araştırmalar' + (topic ? ': ' + topic : ''));
    L.push('');
    L.push((topic ? '“' + topic + '” konusunda ' : '') + 'incelenen ' + rows.length + ' çalışma aşağıda yazar, amaç, yöntem ve bulguları açısından özetlenmiştir.');
    L.push('');
    rows.forEach(function (r, i) {
      var a = (r.author || '').trim() || ('Kaynak ' + (i + 1));
      var s = '**' + a + '**, ' + ((r.aim || '').trim() ? (r.aim || '').trim().replace(/[.]$/, '') + ' amacıyla bir çalışma yürütmüştür.' : 'konuyla ilgili bir çalışma yürütmüştür.');
      if ((r.method || '').trim()) s += ' Araştırmada ' + r.method.trim().replace(/[.]$/, '') + ' kullanılmıştır.';
      if ((r.finding || '').trim()) s += ' Çalışmanın sonucunda ' + lowerFirst(r.finding.trim().replace(/[.]$/, '')) + ' bulgusuna ulaşılmıştır.';
      if ((r.contribution || '').trim()) s += ' Bu çalışma, bu tez açısından şu katkıyı sağlamaktadır: ' + lowerFirst(r.contribution.trim().replace(/[.]$/, '')) + '.';
      L.push((i + 1) + '. ' + s);
    });
    L.push('');
    L.push('## Özet Tablo');
    L.push('');
    L.push('| ' + LIT_COLS.map(function (c) { return c[1]; }).join(' | ') + ' |');
    L.push('| ' + LIT_COLS.map(function () { return '---'; }).join(' | ') + ' |');
    rows.forEach(function (r) { L.push('| ' + LIT_COLS.map(function (c) { return (r[c[0]] || '').trim().replace(/\|/g, '/').replace(/\n+/g, ' '); }).join(' | ') + ' |'); });
    L.push('');
    L.push('Genel olarak incelenen çalışmalar değerlendirildiğinde, ' + (topic ? '“' + topic + '” konusunda ' : '') + 'bulguların [benzerlikleri / farklılıkları] dikkat çekmektedir. Bu tez, [literatürdeki hangi boşluğu] ele alması bakımından önceki çalışmalardan ayrılmaktadır.');
    return L.join('\n');
  }
  function lowerFirst(s) { return s ? s.charAt(0).toLocaleLowerCase('tr-TR') + s.slice(1) : s; }
  var litLastText = '';

  function exportLitToChapter() {
    var text = litSynthesis();
    if (!text) { toast('Önce tabloya en az bir kaynak yaz.', 'error'); return; }
    litLastText = text;
    syncEditorToState();
    var ch = state.chapters.find(function (c) { return /literat|kuramsal|genel bilgi|ilgili ara|kaynak tarama|kavramsal/i.test(c.title); });
    var out = $('#litOutput');
    out.hidden = false;
    if (!ch) {
      out.innerHTML = '<h3>Literatür Özeti (Markdown)</h3><div class="cx-text">' + esc(text) + '</div><p class="fine-print">Literatür adlı bir bölüm bulunamadığı için metin aşağıda gösterildi. “Bölüm Bölüm Yaz” sayfasında bölüm listeni oluşturduktan sonra tekrar deneyebilir ya da metni kopyalayabilirsin.</p>';
      return;
    }
    var html = '<h2>İlgili Araştırmalar</h2>' + text.split('\n').filter(function (l) { return /^\d+\. /.test(l); }).map(function (l) {
      return '<p>' + esc(l.replace(/^\d+\. /, '')).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') + '</p>';
    }).join('');
    var rows = state.litMatrix.filter(function (r) { return LIT_COLS.some(function (c) { return (r[c[0]] || '').trim(); }); });
    html += '<p><strong>Özet tablo:</strong></p><ul>' + rows.map(function (r) { return '<li>' + esc(LIT_COLS.map(function (c) { return (r[c[0]] || '').trim(); }).filter(Boolean).join(' — ')) + '</li>'; }).join('') + '</ul>';
    ch.content = (ch.content || '') + html;
    saveState();
    renderWriting();
    out.innerHTML = '<h3>Literatür Özeti (Markdown)</h3><div class="cx-text">' + esc(text) + '</div><div class="form-actions cx-actions"><button type="button" class="btn btn-outline btn-sm" data-goto="writing">Literatür bölümüne git →</button></div>';
    toast('Literatür özeti “' + ch.title + '” bölümünün sonuna eklendi.', 'success');
  }

  /* ---------- 4. Anket / Görüşme Taslağı ---------- */
  var svLastText = '';
  function consentText(topic, kind) {
    return 'GÖNÜLLÜ KATILIM VE AYDINLATILMIŞ ONAM METNİ\n\nDeğerli katılımcı,\n\nBu ' + (kind === 'interview' ? 'görüşme' : 'anket') + ', ' + (topic ? '“' + topic + '” konulu ' : '') + 'bir tez çalışması kapsamında yapılmaktadır. Araştırmanın amacı, bu konuya ilişkin bilgi toplamaktır. ' +
      (kind === 'interview' ? 'Görüşme yaklaşık 30–45 dakika sürecektir ve izninizle ses kaydı alınabilir.' : 'Anketi doldurmak yaklaşık 10–15 dakika sürmektedir.') + '\n\n' +
      '• Katılım tamamen gönüllüdür. İstediğiniz anda, hiçbir gerekçe göstermeden ve herhangi bir olumsuz sonuçla karşılaşmadan araştırmadan ayrılabilirsiniz.\n' +
      '• Adınız, soyadınız gibi kimliğinizi belli eden bilgiler istenmemektedir / paylaşılmayacaktır. Veriler yalnızca bilimsel amaçla kullanılacak ve gizli tutulacaktır.\n' +
      '• Soruların doğru ya da yanlış cevabı yoktur; içtenlikle cevap vermeniz araştırma için çok değerlidir.\n' +
      '• Sorularınız için araştırmacıyla iletişime geçebilirsiniz: [Ad Soyad, e-posta]\n\n' +
      'Yukarıdaki bilgileri okudum ve anladım. Araştırmaya gönüllü olarak katılmayı kabul ediyorum.\n\n☐ Kabul ediyorum';
  }
  function buildSurveyDraft(topic, kind) {
    var kws = extractKeywords(topic);
    var k1 = kws[0] || topic, k2 = kws[1] || k1, k3 = kws[2] || k2;
    var field = detectField(topic);
    var demo = ['Yaşınız:', 'Cinsiyetiniz: ☐ Kadın ☐ Erkek ☐ Belirtmek istemiyorum'];
    if (field === 'saglik') demo.push('Mesleğiniz / göreviniz:', 'Mesleki deneyim süreniz: ☐ 0–5 yıl ☐ 6–10 yıl ☐ 11 yıl ve üzeri', 'Çalıştığınız birim:');
    else if (field === 'isletme') demo.push('Eğitim durumunuz:', 'Çalıştığınız sektör / işletme büyüklüğü:', 'Toplam çalışma süreniz:');
    else if (field === 'fen') demo.push('Uzmanlık / çalışma alanınız:', 'Konuyla ilgili deneyim süreniz:');
    else demo.push('Öğrenim gördüğünüz bölüm / sınıf:', 'Eğitim durumunuz:');
    var lines = [];
    if (kind === 'interview') {
      var qs = [
        k1 + ' denince aklınıza ilk olarak neler geliyor? Bu kavramı nasıl tanımlarsınız?',
        k1 + ' ile ilgili kendi deneyimlerinizi anlatır mısınız? Sizi en çok etkileyen durum neydi?',
        kws.length > 1 ? k2 + ' ile ' + k1 + ' arasında sizce nasıl bir ilişki var?' : 'Bu konunun günlük hayatınıza / işinize etkileri nelerdir?',
        'Bu süreçte karşılaştığınız zorluklar ya da sorunlar nelerdir? Bunlarla nasıl başa çıkıyorsunuz?',
        (kws.length > 2 ? k3 : k2) + ' konusunda çevrenizden (kurum, yönetici, aile, arkadaş vb.) ne tür destekler alıyorsunuz? Hangi desteklere ihtiyaç duyuyorsunuz?',
        'Sizce bu konuda neler yapılmalı? Çözüm önerileriniz nelerdir?',
        'Eklemek istediğiniz, konuşmadığımız başka bir şey var mı?'
      ];
      lines.push('YARI YAPILANDIRILMIŞ GÖRÜŞME FORMU');
      lines.push('Konu: ' + topic);
      lines.push('');
      lines.push('Kişisel Bilgiler');
      demo.forEach(function (d, i) { lines.push((i + 1) + '. ' + d); });
      lines.push('');
      lines.push('Görüşme Soruları');
      qs.forEach(function (q, i) { lines.push((i + 1) + '. ' + q); lines.push('   Sonda (gerekirse): Biraz daha açar mısınız? Buna bir örnek verebilir misiniz?'); });
    } else {
      var items = [
        k1 + ' konusunu önemli buluyorum.',
        k1 + ' hakkında yeterli bilgiye sahip olduğumu düşünüyorum.',
        kws.length > 1 ? k1 + ' ile ' + k2 + ' arasında bir ilişki olduğunu düşünüyorum.' : k1 + ' konusunun günlük hayatımı etkilediğini düşünüyorum.',
        k2 + ' konusunda kendimi yeterli hissediyorum.',
        k1 + ' ile ilgili karşılaştığım sorunları çözebiliyorum.',
        (kws.length > 2 ? k3 : k2) + ' konusunda çevremden yeterli destek görüyorum.',
        k1 + ' konusunda daha fazla eğitim / bilgilendirme yapılmasını isterim.',
        'Genel olarak ' + k2 + ' durumumdan memnunum.'
      ];
      lines.push('5’Lİ LİKERT ANKET TASLAĞI');
      lines.push('Konu: ' + topic);
      lines.push('');
      lines.push('Bölüm A – Kişisel Bilgiler');
      demo.forEach(function (d, i) { lines.push((i + 1) + '. ' + d); });
      lines.push('');
      lines.push('Bölüm B – ' + k1 + ' ile İlgili Görüşler');
      lines.push('Lütfen her ifadeye ne ölçüde katıldığınızı işaretleyiniz: 1 = Kesinlikle Katılmıyorum, 2 = Katılmıyorum, 3 = Kararsızım, 4 = Katılıyorum, 5 = Kesinlikle Katılıyorum');
      items.forEach(function (q, i) { lines.push((i + 1) + '. ' + q + '   [1] [2] [3] [4] [5]'); });
      lines.push('');
      lines.push('Not: Hazır ve geçerliği kanıtlanmış bir ölçek kullanacaksan ölçek sahibinden izin alman gerekir. Bu taslak, kendi anketini hazırlarken başlangıç noktasıdır; soruları uzman görüşüne sunup pilot uygulama yap.');
    }
    return { consent: consentText(topic, kind), body: lines.join('\n'), demo: demo };
  }
  function runSurvey() {
    var topic = ($('#svTopic').value || '').trim() || currentTopicText();
    if (!topic) { toast('Önce tez konunu yaz.', 'error'); $('#svTopic').focus(); return; }
    var kind = ($('input[name="svType"]:checked') || {}).value || 'likert';
    var d = buildSurveyDraft(topic, kind);
    svLastText = d.consent + '\n\n----------------------------------------\n\n' + d.body;
    var out = $('#svOutput');
    out.hidden = false;
    out.innerHTML = '<h3>Gönüllü Katılım / Etik Onam Giriş Metni</h3><div class="cx-text">' + esc(d.consent) + '</div>' +
      '<h3>' + (kind === 'interview' ? 'Görüşme Formu Taslağı' : 'Anket Taslağı') + '</h3><div class="cx-text" id="svDraft">' + esc(d.body) + '</div>' +
      '<div class="form-actions cx-actions"><button type="button" class="btn btn-outline btn-sm" data-sv-copy>Tümünü Kopyala</button></div>';
    toast('Taslak hazırlandı.', 'success');
  }

  /* ---------- 5. Parafraz Koçu ---------- */
  function paraWords(t) {
    return trLower(t).replace(/[^\p{L}\p{N}\s'’]/gu, ' ').split(/\s+/).map(function (w) { return w.replace(/['’].*$/, ''); }).filter(Boolean);
  }
  function analyzeParaphrase(src, mine) {
    var a = paraWords(src), b = paraWords(mine);
    if (!a.length || !b.length) return null;
    var setA = {};
    a.forEach(function (w) { setA[w] = 1; });
    var contentB = b.filter(function (w) { return !TR_STOP_SET[w]; });
    var shared = contentB.filter(function (w) { return setA[w]; }).length;
    var overlap = contentB.length ? Math.round(shared / contentB.length * 100) : 0;
    // en uzun ortak ardışık kelime dizisi
    var best = 0, bestSeq = [], endB = 0;
    var dp = [];
    for (var i = 0; i <= a.length; i++) dp.push(new Array(b.length + 1).fill(0));
    for (i = 1; i <= a.length; i++) {
      for (var j = 1; j <= b.length; j++) {
        if (a[i - 1] === b[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
          if (dp[i][j] > best) { best = dp[i][j]; endB = j; }
        }
      }
    }
    bestSeq = b.slice(endB - best, endB);
    return { overlap: overlap, run: best, seq: bestSeq.join(' ') };
  }
  function renderParaphrase() {
    var box = $('#paraMeter');
    if (!box) return;
    var src = $('#paraSource').value, mine = $('#paraMine').value;
    var r = analyzeParaphrase(src, mine);
    if (!r) {
      box.className = 'para-meter';
      box.innerHTML = '<p>İki kutuyu da doldurduğunda benzerlik oranı burada görünecek.</p>';
      return;
    }
    var level = (r.run >= 5 || r.overlap >= 70) ? 'bad' : (r.run >= 4 || r.overlap >= 45) ? 'warn' : 'ok';
    var msg = level === 'bad' ? 'Uyarı: Metnin kaynağa çok benziyor. Cümlenin yapısını değiştir, kelimeleri eş anlamlılarıyla değiştir ve kaynağa bakmadan yeniden yaz.'
      : level === 'warn' ? 'Dikkat: Bazı bölümler kaynağa benziyor. Özellikle art arda aynı kalan kelimeleri yeniden düzenle.'
      : 'Güzel! Metnin kaynaktan yeterince farklı görünüyor. Yine de bilginin yanına (Yazar, Yıl) biçiminde kaynak göstermeyi unutma.';
    box.className = 'para-meter ' + level;
    box.innerHTML = '<div class="para-meter-row"><span class="para-pct" id="paraPct">%' + r.overlap + '</span><span>kelime benzerliği (ortak anlamlı kelimeler)</span><span>· En uzun aynı kalan dizi: <strong id="paraRun">' + r.run + '</strong> kelime</span></div>' +
      (r.run >= 3 ? '<p class="para-seq">Aynı kalan dizi: <mark>' + esc(r.seq) + '</mark></p>' : '') +
      '<p>' + msg + '</p><p class="fine-print">Hatırlatma: Parafraz yapsan da kaynağı metin içinde (Yazar, Yıl) biçiminde belirt ve kaynakçana ekle. Bu gösterge basit bir kelime karşılaştırmasıdır; okulunun intihal programının yerini tutmaz.</p>';
  }

  /* ---------- Bağlama ---------- */
  function bindUpgradeEvents() {
    var ef = $('#topicEngineForm');
    if (ef) ef.addEventListener('submit', function (e) {
      e.preventDefault();
      var p = generatePlanFromInput($('#topicEngineInput').value);
      if (p) $('#topicEngineResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    document.addEventListener('click', function (e) {
      var ex = e.target.closest('[data-engine-example]');
      if (ex) {
        var t = ENGINE_EXAMPLES[Number(ex.getAttribute('data-engine-example'))];
        $('#topicEngineInput').value = t;
        generatePlanFromInput(t);
        return;
      }
      if (e.target.closest('#applyPlanBtn')) { applyPlan(); return; }
      if (e.target.closest('[data-copy-yok]')) { copyWithToast(state.plan ? state.plan.query : '', 'YÖK Tez arama sorgusu'); return; }
      if (e.target.closest('[data-goto-engine]')) {
        showView('dashboard');
        var inp = $('#topicEngineInput');
        if (inp) { inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(function () { inp.focus({ preventScroll: true }); }, 350); }
        return;
      }
      var tb = e.target.closest('[data-cx-tab]');
      if (tb) { showCxTab(tb.getAttribute('data-cx-tab')); return; }
      if (e.target.closest('[data-ms-copy]')) { copyWithToast(msLastParagraph, 'Yöntem paragrafı'); return; }
      if (e.target.closest('[data-ms-insert]')) { insertMethodParagraph(); return; }
      if (e.target.closest('[data-ss-copy]')) { copyWithToast(ssLastText, 'Örneklem açıklaması'); return; }
      if (e.target.closest('[data-sv-copy]')) { copyWithToast(svLastText, 'Taslak'); return; }
      var ld = e.target.closest('[data-lit-del]');
      if (ld) {
        var id = ld.getAttribute('data-lit-del');
        state.litMatrix = state.litMatrix.filter(function (r) { return r.id !== id; });
        saveState(); renderLitMatrix();
        return;
      }
    });

    var msq = $('#msQuestions');
    if (msq) msq.addEventListener('change', function (e) {
      var n = e.target.name || '';
      if (n.indexOf('ms-') === 0) msAnswers[n.slice(3)] = e.target.value;
    });
    var msb = $('#msRunBtn'); if (msb) msb.addEventListener('click', runMethodSelector);
    var ssf = $('#ssForm'); if (ssf) ssf.addEventListener('submit', runSample);
    var ssu = $('#ssUnknown'); if (ssu) ssu.addEventListener('change', function () { $('#ssN').disabled = this.checked; });

    var lb = $('#litBody');
    if (lb) lb.addEventListener('input', function (e) {
      var ta = e.target.closest('[data-lit-col]');
      if (!ta) return;
      var tr = ta.closest('[data-lit-id]');
      var row = state.litMatrix.find(function (r) { return r.id === tr.getAttribute('data-lit-id'); });
      if (!row) return;
      row[ta.getAttribute('data-lit-col')] = ta.value;
      row.example = false;
      tr.classList.remove('example');
      saveSoon();
      $('#litCount').textContent = state.litMatrix.filter(function (r) { return !r.example && LIT_COLS.some(function (c) { return (r[c[0]] || '').trim(); }); }).length + ' kaynak';
    });
    var la = $('#litAddBtn');
    if (la) la.addEventListener('click', function () {
      ensureLitMatrix();
      state.litMatrix.push(emptyLitRow());
      saveState(); renderLitMatrix();
      var last = $('#litBody tr:last-child textarea'); if (last) last.focus();
    });
    var le = $('#litExportBtn'); if (le) le.addEventListener('click', exportLitToChapter);
    var lc = $('#litCopyBtn'); if (lc) lc.addEventListener('click', function () { litLastText = litSynthesis(); copyWithToast(litLastText, 'Literatür özeti'); });

    var svr = $('#svRunBtn'); if (svr) svr.addEventListener('click', runSurvey);
    ['#paraSource', '#paraMine'].forEach(function (s) { var el = $(s); if (el) el.addEventListener('input', renderParaphrase); });
  }

  function renderUpgradeAll() {
    ensurePlanState();
    renderEngineChips();
    renderMsQuestions();
    renderPlan();
    renderComplexTopicNote();
    renderLitMatrix();
    showCxTab(state.cxTab || 'method');
    renderParaphrase();
    renderCoachTopic();
  }


  /* ================================================================
     Kaynakça kolaylıkları: DOI/ISBN, akıllı yapıştırma, editörde atıf,
     Word'e asılı girintili kopyalama ve kaynakça kontrolü
     ================================================================ */

  function setQiStatus(id, msg, kind) {
    var el = $(id);
    if (!el) return;
    el.hidden = !msg;
    el.textContent = String(msg || '').replace(/^\s*✓\s*/, '');
    el.className = 'qi-status' + (kind ? ' ' + kind : '');
  }

  function decodeEntities(s) {
    var t = document.createElement('textarea');
    t.innerHTML = String(s || '').replace(/<[^>]+>/g, '');
    return t.value;
  }

  function cleanMetaText(s) {
    return decodeEntities(String(s || '')).replace(/\s+/g, ' ').trim();
  }

  /* ---- Evrensel algılama: DOI / ISSN / ISBN / BibTeX / web linki / ad ---- */
  function detectQuickImport(raw) {
    var s = String(raw || '').trim();
    if (!s) return null;
    var m = s.match(/10\.\d{4,9}\/[^\s"'<>]+/);
    if (m) {
      var doi = m[0].replace(/[.,;:)\]}>]+$/, '');
      try { doi = decodeURIComponent(doi); } catch (e) {}
      doi = doi.replace(/[.,;:)\]}>]+$/, '');
      return { kind: 'doi', value: doi };
    }
    if (/^\s*@\s*[A-Za-z]+\s*[{(]/.test(s)) return { kind: 'bibtex', value: s };
    var issnClean = s.replace(/^\s*\(?\s*(?:e-?|p-?|print\s+|online\s+)?issn\s*(?:\(online\)|\(print\))?\s*:?\s*/i, '').replace(/\)\s*$/, '').trim();
    var im = issnClean.match(/^(\d{4})[\s\-–—]?(\d{3}[\dXx])$/);
    if (im) return { kind: 'issn', value: im[1] + '-' + im[2].toUpperCase() };
    var cleaned = s.replace(/^\s*isbn(-1[03])?\s*:?\s*/i, '').replace(/[\s\-–—]/g, '');
    if (/^\d{9}[\dXx]$/.test(cleaned) || /^\d{13}$/.test(cleaned)) return { kind: 'isbn', value: cleaned.toUpperCase() };
    if (/^https?:\/\/\S+$/i.test(s)) return { kind: 'url', value: s };
    if (/^www\.[^\s\/]+\.\S*$/i.test(s)) return { kind: 'url', value: 'https://' + s };
    if (s.length >= 3) return { kind: 'title', value: s };
    return null;
  }
  function detectDoiOrIsbn(raw) { return detectQuickImport(raw); }

  function fetchJSON(url, timeoutMs) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs || 15000);
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (res) {
      clearTimeout(timer);
      if (res.status === 404) { var e = new Error('notfound'); e.code = 'notfound'; throw e; }
      if (!res.ok) { var e2 = new Error('http ' + res.status); e2.code = 'http'; throw e2; }
      return res.json();
    }, function (err) {
      clearTimeout(timer);
      var e3 = new Error('network'); e3.code = err && err.name === 'AbortError' ? 'timeout' : 'network';
      throw e3;
    });
  }

  /* DOI: önce Crossref; ağ hatasında doi.org üzerinden CSL-JSON dene */
  function fetchDoiViaDoiOrg(doi) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
    var opts = { headers: { Accept: 'application/vnd.citationstyles.csl+json' } };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch('https://doi.org/' + encodeURIComponent(doi).replace(/%2F/gi, '/'), opts).then(function (res) {
      clearTimeout(timer);
      if (res.status === 404) { var e = new Error('notfound'); e.code = 'notfound'; throw e; }
      if (!res.ok) { var e2 = new Error('http ' + res.status); e2.code = 'http'; throw e2; }
      return res.json();
    }, function (err) {
      clearTimeout(timer);
      var e3 = new Error('network'); e3.code = err && err.name === 'AbortError' ? 'timeout' : 'network';
      throw e3;
    }).then(function (data) {
      if (!data || typeof data !== 'object') { var e = new Error('notfound'); e.code = 'notfound'; throw e; }
      return data.message && data.message.DOI ? data.message : data;
    });
  }

  function fetchDoiRecord(doi) {
    return fetchJSON('https://api.crossref.org/works/' + encodeURIComponent(doi)).then(function (data) {
      if (!data || !data.message) { var e = new Error('notfound'); e.code = 'notfound'; throw e; }
      return data.message;
    }, function (err) {
      if (err && err.code === 'notfound') throw err;
      return fetchDoiViaDoiOrg(doi);
    });
  }

  function crossrefTypeToForm(t) {
    t = String(t || '');
    if (/^(book|monograph|edited-book|reference-book|book-set|book-chapter)$/.test(t)) return 'book';
    if (/proceedings/.test(t)) return 'conference';
    if (/dissertation/.test(t)) return 'thesis';
    return 'article';
  }

  function firstMeta(v) {
    // Crossref dizileri, doi.org CSL-JSON ise düz metin döndürür
    if (Array.isArray(v)) return v[0] || '';
    return typeof v === 'string' ? v : '';
  }

  function crossrefToSource(msg) {
    var type = crossrefTypeToForm(msg.type);
    var authors = (msg.author || msg.editor || []).map(function (a) {
      if (a.family) return a.given ? a.family + ', ' + a.given : a.family;
      if (a.name) return 'kurum: ' + a.name;
      if (a.literal) return a.literal;
      return '';
    }).filter(Boolean).join('; ');
    var year = '';
    var dates = [msg.issued, msg['published-print'], msg['published-online'], msg.published, msg.created];
    for (var i = 0; i < dates.length && !year; i++) {
      var dp = dates[i] && dates[i]['date-parts'] && dates[i]['date-parts'][0];
      if (dp && dp[0]) year = String(dp[0]);
    }
    var title = cleanMetaText(firstMeta(msg.title));
    if (firstMeta(msg.subtitle) && title && title.indexOf(cleanMetaText(firstMeta(msg.subtitle))) < 0) title += ': ' + cleanMetaText(firstMeta(msg.subtitle));
    var container = cleanMetaText(firstMeta(msg['container-title']));
    var s = { type: type, authors: authors, year: year, title: title, doi: msg.DOI || '' };
    if (type === 'book') {
      s.publisher = cleanMetaText(msg.publisher || '');
      s.city = cleanMetaText(msg['publisher-location'] || '');
    } else if (type === 'conference') {
      s.conference = container || cleanMetaText((msg.event && msg.event.name) || '');
      s.confPlace = cleanMetaText((msg.event && msg.event.location) || '');
      s.confPages = msg.page || '';
    } else if (type === 'thesis') {
      s.thesisUni = cleanMetaText(msg.publisher || (msg.institution && msg.institution[0] && msg.institution[0].name) || '');
      s.thesisType = /phd|doktora|doctoral/i.test(String(msg.degree || '')) ? 'Doktora Tezi' : 'Yüksek Lisans Tezi';
      s.url = msg.URL || '';
    } else {
      s.journal = container;
      s.volume = msg.volume || '';
      s.issue = msg.issue || '';
      s.pages = msg.page || '';
    }
    return s;
  }

  function openLibraryToSource(data) {
    var authors = (data.authors || []).map(function (a) { return cleanMetaText(a.name || ''); }).filter(Boolean).join('; ');
    var ym = String(data.publish_date || '').match(/\b(1[5-9]\d{2}|20\d{2})\b/);
    var title = cleanMetaText(data.title || '');
    if (data.subtitle) title += ': ' + cleanMetaText(data.subtitle);
    return {
      type: 'book', authors: authors, year: ym ? ym[1] : '', title: title,
      publisher: (data.publishers || []).map(function (p) { return cleanMetaText(p.name || ''); }).filter(Boolean).join(', '),
      city: (data.publish_places || []).map(function (p) { return cleanMetaText(p.name || ''); }).filter(Boolean).join(', ')
    };
  }

  function googleBooksToSource(vi) {
    var title = cleanMetaText(vi.title || '');
    var sub = cleanMetaText(vi.subtitle || '');
    if (sub && title.indexOf(sub) < 0) title += ': ' + sub;
    var ym = String(vi.publishedDate || '').match(/\b(1[5-9]\d{2}|20\d{2})\b/);
    return {
      type: 'book', title: title,
      authors: (vi.authors || []).map(function (a) { return cleanMetaText(a); }).filter(Boolean).join('; '),
      year: ym ? ym[1] : '', publisher: cleanMetaText(vi.publisher || ''), city: ''
    };
  }

  function applyImportedSource(s) {
    fillSourceForm({ type: s.type || 'article' });
    $('#srcType').value = s.type || 'article';
    Object.keys(SOURCE_FIELDS).forEach(function (k) {
      var el = $('#' + SOURCE_FIELDS[k]);
      if (el && s[k] != null && String(s[k]).trim()) el.value = String(s[k]).trim();
    });
    updateSourceTypeFields();
    updateCitationPreview();
  }

  function networkErrorMessage(err) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'İnternet bağlantısı yok gibi görünüyor. Bağlantını kontrol edip tekrar dene ya da bilgileri aşağıdaki forma elle yazabilirsin.';
    }
    if (err && err.code === 'timeout') return 'Bilgiler zamanında gelmedi. Biraz sonra tekrar dene ya da bilgileri aşağıdaki forma elle yazabilirsin.';
    return 'Bilgilere şu an ulaşılamadı (internet bağlantısı ya da kaynak servisi yanıt vermiyor olabilir). Biraz sonra tekrar dene ya da bilgileri aşağıdaki forma elle yazabilirsin.';
  }

  function scrollToSourceForm() {
    var f = $('#sourceForm');
    if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---- Sonuç kartları (ISSN dergi paneli, ad ile arama) ---- */
  var qiItems = [];
  var qiJournalTitle = '';

  function clearQiResults() {
    var box = $('#qiResults');
    if (!box) return;
    box.hidden = true;
    box.innerHTML = '';
    qiItems = [];
  }

  function qiAuthorsText(item) {
    var list = (item.author || item.editor || []).map(function (a) {
      if (a.family) return a.given ? a.given + ' ' + a.family : a.family;
      return a.name || a.literal || '';
    }).filter(Boolean);
    if (!list.length) return '';
    return list.length > 3 ? list.slice(0, 3).join(', ') + ' ve diğerleri' : list.join(', ');
  }

  function qiYearText(item) {
    var dates = [item.issued, item['published-print'], item['published-online'], item.published, item.created];
    for (var i = 0; i < dates.length; i++) {
      var dp = dates[i] && dates[i]['date-parts'] && dates[i]['date-parts'][0];
      if (dp && dp[0]) return String(dp[0]);
    }
    return '';
  }

  function qiCardHtml(item, idx, showContainer) {
    var title = cleanMetaText(firstMeta(item.title)) || '(Başlıksız kayıt)';
    var meta = [];
    var au = qiAuthorsText(item);
    if (au) meta.push(au);
    var y = qiYearText(item);
    if (y) meta.push(y);
    if (showContainer) {
      var c = cleanMetaText(firstMeta(item['container-title']) || item.publisher || '');
      if (c) meta.push(c);
    }
    if (item.volume) meta.push('Cilt ' + item.volume + (item.issue ? ', Sayı ' + item.issue : ''));
    else if (item.issue) meta.push('Sayı ' + item.issue);
    var doi = item.DOI ? '<span class="qi-card-doi">DOI: ' + esc(item.DOI) + '</span>' : '';
    return '<li class="qi-card">' +
      '<div class="qi-card-body">' +
        '<p class="qi-card-title">' + esc(title) + '</p>' +
        (meta.length ? '<p class="qi-card-meta">' + esc(meta.join(' · ')) + '</p>' : '') +
        doi +
      '</div>' +
      '<button type="button" class="btn btn-outline btn-sm qi-fill" data-qi-fill="' + idx + '">Forma Doldur</button>' +
    '</li>';
  }

  function qiCardsHtml(items, showContainer, startIdx) {
    return '<ul class="qi-cards">' + items.map(function (it, i) { return qiCardHtml(it, startIdx + i, showContainer); }).join('') + '</ul>';
  }

  function renderIssnPanel(issn, journal, items) {
    var box = $('#qiResults');
    qiItems = items.slice();
    var name = cleanMetaText(journal && journal.title || '') || 'Dergi';
    var publisher = cleanMetaText(journal && journal.publisher || '');
    qiJournalTitle = name;
    var html = '<div class="qi-journal">' +
      '<p class="qi-journal-label">ISSN ' + esc(issn) + ' · Dergi bulundu</p>' +
      '<p class="qi-journal-name">' + esc(name) + (publisher ? ' <span class="qi-journal-pub">— ' + esc(publisher) + '</span>' : '') + '</p>' +
      '<p class="qi-journal-note">Dergi adı aşağıdaki forma yazıldı. Kaynakçan için bu dergideki makalelerden birini seçebilir ya da dergi içinde arama yapabilirsin.</p>' +
      '<form class="qi-jsearch" id="qiJournalSearchForm" novalidate>' +
        '<label class="field qi-input"><span class="sr-only">Bu dergi içinde makale ara</span>' +
        '<input type="search" id="qiJournalSearchInput" placeholder="Bu dergi içinde makale ara (örn. konu ya da başlık)" autocomplete="off"></label>' +
        '<button type="submit" class="btn btn-outline btn-sm" id="qiJournalSearchBtn">Bu dergi içinde makale ara</button>' +
      '</form>' +
    '</div>' +
    '<div id="qiJournalArticles">' + qiJournalArticlesHtml(items, '') + '</div>';
    box.innerHTML = html;
    box.hidden = false;
    box.setAttribute('data-issn', issn);
  }

  function qiJournalArticlesHtml(items, q) {
    if (!items.length) {
      return '<p class="qi-empty">' + (q ? '“' + esc(q) + '” için bu dergide makale bulunamadı. Farklı bir kelime dene.' : 'Bu dergi için listelenecek makale bulunamadı. Dergi adını formda kullanabilirsin.') + '</p>';
    }
    return '<p class="qi-results-head">' + (q ? '“' + esc(q) + '” için bulunan makaleler' : 'Bu dergideki son makaleler') + '</p>' + qiCardsHtml(items, false, 0);
  }

  function renderTitleResults(query, items) {
    var box = $('#qiResults');
    qiItems = items.slice();
    if (!items.length) {
      box.innerHTML = '<p class="qi-empty">“' + esc(query) + '” için sonuç bulunamadı. Başlığı daha kısa yazmayı ya da İngilizce adını denemeyi dene; bilgileri aşağıdaki forma elle de yazabilirsin.</p>';
    } else {
      box.innerHTML = '<p class="qi-results-head">“' + esc(query) + '” için bulunan kaynaklar — doğru olanı seçip “Forma Doldur” düğmesine bas:</p>' + qiCardsHtml(items, true, 0);
    }
    box.hidden = false;
    box.removeAttribute('data-issn');
  }

  function searchJournalWorks(issn, q) {
    var target = $('#qiJournalArticles');
    var btn = $('#qiJournalSearchBtn');
    if (!target) return;
    if (btn) btn.disabled = true;
    target.innerHTML = '<p class="qi-empty">Dergi içinde aranıyor…</p>';
    var url = 'https://api.crossref.org/journals/' + encodeURIComponent(issn) + '/works?rows=6' + (q ? '&query=' + encodeURIComponent(q) : '&sort=published&order=desc');
    fetchJSON(url).then(function (data) {
      var items = (data && data.message && data.message.items) || [];
      qiItems = items.slice();
      target.innerHTML = qiJournalArticlesHtml(items, q);
    }, function (err) {
      target.innerHTML = '<p class="qi-empty">' + esc(networkErrorMessage(err)) + '</p>';
    }).then(function () { if (btn) btn.disabled = false; });
  }

  function fillFromQiItem(idx) {
    var item = qiItems[idx];
    if (!item) return;
    var s = crossrefToSource(item);
    if (s.type === 'article' && !s.journal && qiJournalTitle && $('#qiResults').getAttribute('data-issn')) s.journal = qiJournalTitle;
    applyImportedSource(s);
    var msg = 'Seçtiğin kaynağın bilgileri forma dolduruldu! Kontrol edip “Kaynakçaya Kaydet” düğmesine basabilirsin.';
    toast(msg, 'success');
    scrollToSourceForm();
  }

  function todayTurkish() {
    var months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    var d = new Date();
    return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
  }

  function lookupIssn(issn) {
    var base = 'https://api.crossref.org/journals/' + encodeURIComponent(issn);
    return Promise.all([
      fetchJSON(base).then(function (d) { return d && d.message; }, function (err) { if (err && err.code === 'notfound') return null; throw err; }),
      fetchJSON(base + '/works?rows=6&sort=published&order=desc').then(function (d) { return (d && d.message && d.message.items) || []; }, function (err) { if (err && err.code === 'notfound') return []; throw err; })
    ]).then(function (res) {
      var journal = res[0], items = res[1];
      if (!journal) {
        setQiStatus('#doiStatus', 'Bu ISSN için dergi bulunamadı: ' + issn + '. Numarayı kontrol et ya da derginin adını yazarak aramayı dene.', 'err');
        return false;
      }
      var jTitle = cleanMetaText(journal.title || '');
      applyImportedSource({ type: 'article', journal: jTitle });
      renderIssnPanel(issn, journal, items);
      setQiStatus('#doiStatus', '✓ ISSN ' + issn + ' bir dergi kodu: ' + jTitle + (journal.publisher ? ' — ' + cleanMetaText(journal.publisher) : '') + '. Dergi adı forma yazıldı. Aşağıdaki listeden kullandığın makaleyi seçip “Forma Doldur” düğmesine basabilirsin.', 'ok');
      return false;
    }, function (err) {
      setQiStatus('#doiStatus', networkErrorMessage(err), 'err');
      return false;
    });
  }

  function lookupIsbn(isbn) {
    var olErr = null;
    return fetchJSON('https://openlibrary.org/api/books?bibkeys=ISBN:' + encodeURIComponent(isbn) + '&format=json&jscmd=data').then(function (data) {
      return (data && data['ISBN:' + isbn]) || null;
    }, function (err) { olErr = err; return null; }).then(function (rec) {
      if (rec) {
        applyImportedSource(openLibraryToSource(rec));
        var msg = 'Kitap bilgileri Open Library’den otomatik dolduruldu! Kontrol edip “Kaynakçaya Kaydet” düğmesine basabilirsin.';
        setQiStatus('#doiStatus', '✓ ' + msg, 'ok');
        toast(msg, 'success');
        return true;
      }
      setQiStatus('#doiStatus', 'Open Library’de bulunamadı, Google Books’ta aranıyor: ' + isbn + ' …', 'loading');
      var gbErr = null;
      // Önce CORS destekli Google Books GData JSON akışı denenir (volumes API anahtarsız isteklerde şu an kota hatası/429 veriyor);
      // GData'ya ulaşılamazsa Google Books volumes API denenir.
      var gdataOk = false;
      return fetchJSON('https://www.google.com/books/feeds/volumes?q=isbn:' + encodeURIComponent(isbn) + '&alt=json').then(function (data) {
        gdataOk = !!(data && data.feed);
        var entries = (data && data.feed && data.feed.entry) || [];
        var pick = function (e, k) { return (e[k] || []).map(function (x) { return x && x.$t; }).filter(Boolean); };
        for (var j = 0; j < entries.length; j++) {
          var e = entries[j];
          var ids = pick(e, 'dc$identifier').join(' ').replace(/-/g, '');
          if (ids.indexOf(isbn) < 0 && entries.length > 1) continue;
          var t = pick(e, 'dc$title')[0];
          if (!t) continue;
          return { title: t, authors: pick(e, 'dc$creator'), publishedDate: pick(e, 'dc$date')[0] || '', publisher: pick(e, 'dc$publisher').join(', ') };
        }
        return null;
      }, function (err) { gbErr = err; return null; }).then(function (gv) {
        if (gv || gdataOk) return gv;
        return fetchJSON('https://www.googleapis.com/books/v1/volumes?q=isbn:' + encodeURIComponent(isbn)).then(function (data) {
          var items = (data && data.items) || [];
          for (var i = 0; i < items.length; i++) {
            if (items[i] && items[i].volumeInfo && items[i].volumeInfo.title) { gbErr = null; return items[i].volumeInfo; }
          }
          return null;
        }, function (err) { gbErr = err; return null; });
      }).then(function (vi) {
        if (vi) {
          applyImportedSource(googleBooksToSource(vi));
          var msg2 = 'Kitap bilgileri Google Books’tan otomatik dolduruldu! Kontrol edip “Kaynakçaya Kaydet” düğmesine basabilirsin.';
          setQiStatus('#doiStatus', '✓ ' + msg2, 'ok');
          toast(msg2, 'success');
          return true;
        }
        if (gbErr && olErr && gbErr.code !== 'notfound') setQiStatus('#doiStatus', networkErrorMessage(gbErr), 'err');
        else setQiStatus('#doiStatus', 'Bu ISBN için kayıt bulunamadı: ' + isbn + '. Türkçe kitaplarda bu olabilir. Kitabın adını bu kutuya yazıp aramayı dene ya da bilgileri aşağıdaki forma elle yaz.', 'err');
        return false;
      });
    });
  }

  function lookupTitle(query) {
    return fetchJSON('https://api.crossref.org/works?query=' + encodeURIComponent(query) + '&rows=5').then(function (data) {
      var items = ((data && data.message && data.message.items) || []).filter(function (it) { return it && (firstMeta(it.title) || it.DOI); }).slice(0, 5);
      renderTitleResults(query, items);
      if (items.length) setQiStatus('#doiStatus', '✓ “' + query + '” için ' + items.length + ' sonuç bulundu. Aşağıdan doğru kaynağı seçip “Forma Doldur” düğmesine bas.', 'ok');
      else setQiStatus('#doiStatus', '“' + query + '” için sonuç bulunamadı.', 'err');
      return false;
    }, function (err) {
      setQiStatus('#doiStatus', networkErrorMessage(err), 'err');
      return false;
    });
  }

  function importBibTeXFromBox(text) {
    var s = null;
    try {
      var entry = parseBibTeXEntry(text);
      if (entry) s = bibTeXToSource(entry);
    } catch (e) { s = null; }
    if (!s || !(s.title || s.authors)) {
      setQiStatus('#doiStatus', 'BibTeX kaydını anlayamadım. Metni olduğu gibi kopyalayıp tekrar dene ya da bilgileri aşağıdaki forma elle yaz.', 'err');
      return false;
    }
    applyImportedSource(s);
    var msg = 'BibTeX kaydı ayrıştırılıp forma dolduruldu! Kontrol edip “Kaynakçaya Kaydet” düğmesine basabilirsin.';
    setQiStatus('#doiStatus', '✓ ' + msg, 'ok');
    toast(msg, 'success');
    return true;
  }

  function importWebUrl(url) {
    var host = '';
    try { host = new URL(url).hostname.replace(/^www\./i, ''); } catch (e) { host = ''; }
    applyImportedSource({ type: 'web', url: url, site: host, access: todayTurkish() });
    var msg = 'Web adresi forma eklendi; sayfa başlığını ve varsa yazarı ekleyip kaydedebilirsin.';
    setQiStatus('#doiStatus', '✓ ' + msg, 'ok');
    toast(msg, 'success');
    return true;
  }

  function runDoiIsbnLookup(value) {
    var input = $('#doiInput');
    if (value != null) input.value = value;
    clearQiResults();
    qiJournalTitle = '';
    var det = detectQuickImport(input.value);
    if (!det) {
      setQiStatus('#doiStatus', input.value.trim() ? 'Bunu anlayamadım. DOI, ISBN, ISSN (örn. 2146-5959), makale/kitap adı ya da bir web linki yapıştırabilirsin.' : 'Önce bir DOI, ISBN, ISSN, makale/kitap adı ya da web linki yapıştır.', 'err');
      input.focus();
      return Promise.resolve(false);
    }
    var btn = $('#doiFetchBtn');
    btn.disabled = true;
    var p;
    if (det.kind === 'doi') {
      setQiStatus('#doiStatus', 'DOI aranıyor: ' + det.value + ' …', 'loading');
      p = fetchDoiRecord(det.value).then(function (rec) {
        var s = crossrefToSource(rec);
        applyImportedSource(s);
        var label = { article: 'Makale', book: 'Kitap', conference: 'Bildiri', thesis: 'Tez' }[s.type] || 'Kaynak';
        var msg = label + ' bilgileri otomatik dolduruldu! Kontrol edip “Kaynakçaya Kaydet” düğmesine basabilirsin.';
        setQiStatus('#doiStatus', '✓ ' + msg, 'ok');
        toast(msg, 'success');
        return true;
      }, function (err) {
        if (err && err.code === 'notfound') setQiStatus('#doiStatus', 'Bu DOI için kayıt bulunamadı: ' + det.value + '. Numarayı kontrol et ya da bilgileri aşağıdaki forma elle yaz.', 'err');
        else setQiStatus('#doiStatus', networkErrorMessage(err), 'err');
        return false;
      });
    } else if (det.kind === 'issn') {
      setQiStatus('#doiStatus', 'ISSN aranıyor: ' + det.value + ' …', 'loading');
      p = lookupIssn(det.value);
    } else if (det.kind === 'isbn') {
      setQiStatus('#doiStatus', 'ISBN aranıyor: ' + det.value + ' …', 'loading');
      p = lookupIsbn(det.value);
    } else if (det.kind === 'bibtex') {
      p = Promise.resolve(importBibTeXFromBox(det.value));
    } else if (det.kind === 'url') {
      p = Promise.resolve(importWebUrl(det.value));
    } else {
      setQiStatus('#doiStatus', '“' + det.value + '” adı ile kaynak aranıyor …', 'loading');
      p = lookupTitle(det.value);
    }
    return p.then(function (ok) {
      btn.disabled = false;
      if (ok) scrollToSourceForm();
      return ok;
    }, function () { btn.disabled = false; setQiStatus('#doiStatus', networkErrorMessage(null), 'err'); return false; });
  }

  /* ---- BibTeX / APA akıllı yapıştırma ---- */
  function stripLatex(s) {
    s = String(s || '');
    var accents = { '"': { a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' }, "'": { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', c: 'ć', s: 'ś' }, '`': { a: 'à', e: 'è', o: 'ò' }, '^': { a: 'â', e: 'ê', i: 'î', o: 'ô', u: 'û' }, '~': { a: 'ã', n: 'ñ', o: 'õ' }, 'c': { c: 'ç', C: 'Ç', s: 'ş', S: 'Ş' }, 'v': { s: 'š', c: 'č', z: 'ž', S: 'Š', C: 'Č' }, 'u': { g: 'ğ', G: 'Ğ' } };
    s = s.replace(/\\(["'`^~cvu])\s*\{?([A-Za-z])\}?/g, function (m, acc, ch) { return (accents[acc] && accents[acc][ch]) || ch; });
    s = s.replace(/\\i\b\s*/g, 'ı').replace(/\\ss\b/g, 'ß');
    s = s.replace(/\\url\s*\{([^}]*)\}/g, '$1').replace(/\\href\s*\{([^}]*)\}\s*\{[^}]*\}/g, '$1');
    s = s.replace(/\\&/g, '&').replace(/\\%/g, '%').replace(/\\_/g, '_');
    s = s.replace(/\\[a-zA-Z]+\s*/g, '');
    s = s.replace(/[{}]/g, '');
    s = s.replace(/---?/g, '-').replace(/~/g, ' ');
    return decodeEntities(s).replace(/\s+/g, ' ').trim();
  }

  function parseBibTeXEntry(text) {
    var start = text.search(/@\s*[A-Za-z]+\s*[{(]/);
    if (start < 0) return null;
    var head = text.slice(start).match(/^@\s*([A-Za-z]+)\s*([{(])\s*([^,]*),/);
    if (!head) return null;
    var entryType = head[1].toLowerCase();
    var body = text.slice(start + head[0].length);
    var fields = {};
    var i = 0;
    while (i < body.length) {
      while (i < body.length && /[\s,]/.test(body[i])) i++;
      if (i >= body.length || body[i] === '}' || body[i] === ')') break;
      var km = body.slice(i).match(/^([A-Za-z][\w-]*)\s*=\s*/);
      if (!km) { i++; continue; }
      var key = km[1].toLowerCase();
      i += km[0].length;
      var val = '';
      if (body[i] === '{') {
        var depth = 0, j = i;
        for (; j < body.length; j++) {
          if (body[j] === '{') depth++;
          else if (body[j] === '}') { depth--; if (depth === 0) break; }
        }
        val = body.slice(i + 1, j);
        i = j + 1;
      } else if (body[i] === '"') {
        var depth2 = 0, k = i + 1;
        for (; k < body.length; k++) {
          if (body[k] === '{') depth2++;
          else if (body[k] === '}') depth2--;
          else if (body[k] === '"' && depth2 === 0) break;
        }
        val = body.slice(i + 1, k);
        i = k + 1;
      } else {
        var m2 = body.slice(i).match(/^([^,}\s]+)/);
        val = m2 ? m2[1] : '';
        i += val.length;
      }
      fields[key] = val;
    }
    return { entryType: entryType, fields: fields };
  }

  function bibAuthorsToForm(a) {
    return String(a || '').split(/\s+and\s+/i).map(function (x) {
      var org = /^\s*\{.*\}\s*$/.test(x);
      var v = stripLatex(x);
      if (!v) return '';
      if (org || (v.indexOf(',') < 0 && v.split(/\s+/).length > 3)) return 'kurum: ' + v;
      return v;
    }).filter(Boolean).join('; ');
  }

  function bibTeXToSource(entry) {
    var f = entry.fields, t = entry.entryType;
    var g = function (k) { return f[k] ? stripLatex(f[k]) : ''; };
    var type = 'article';
    if (/^(book|inbook|incollection|booklet)$/.test(t)) type = 'book';
    else if (/^(mastersthesis|phdthesis|thesis)$/.test(t)) type = 'thesis';
    else if (/^(inproceedings|conference|proceedings)$/.test(t)) type = 'conference';
    else if (/^(misc|online|electronic|webpage|unpublished|techreport|report)$/.test(t) && !g('journal')) type = (g('url') || g('howpublished')) ? 'web' : 'article';
    var yearM = (g('year') || g('date')).match(/\d{4}/);
    var s = { type: type, authors: bibAuthorsToForm(f.author || f.editor || ''), year: yearM ? yearM[0] : '', title: g('title') };
    var doi = g('doi').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
    if (!doi && /^https?:\/\/(dx\.)?doi\.org\//i.test(g('url'))) doi = g('url').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
    if (type === 'book') {
      s.publisher = g('publisher'); s.city = g('address'); s.edition = g('edition');
    } else if (type === 'thesis') {
      s.thesisUni = g('school') || g('institution') || g('publisher');
      s.thesisType = t === 'phdthesis' || /doktora|phd|doctor/i.test(g('type')) ? 'Doktora Tezi' : 'Yüksek Lisans Tezi';
      s.url = g('url');
      var no = (g('note') + ' ' + g('number')).match(/\b\d{5,}\b/);
      if (no) s.thesisNo = no[0];
    } else if (type === 'conference') {
      s.conference = g('booktitle') || g('series') || g('organization'); s.confPlace = g('address'); s.confPages = g('pages');
    } else if (type === 'web') {
      s.url = g('url'); s.site = g('howpublished') || g('organization') || g('publisher') || g('note'); s.access = g('urldate'); s.doi = doi;
    } else {
      s.journal = g('journal') || g('journaltitle') || g('booktitle'); s.volume = g('volume'); s.issue = g('number') || g('issue'); s.pages = g('pages'); s.doi = doi;
    }
    return s;
  }

  function isInitials(p) {
    // Satır sonundaki nokta önceden silinmiş olabileceği için "B" de baş harf sayılır
    return /^([A-ZÇĞİÖŞÜ]\.?\s*-?\s*)+$/.test(p) && p.replace(/[^A-ZÇĞİÖŞÜ]/g, '').length <= 4;
  }

  function splitApaAuthors(a) {
    a = String(a || '').replace(/\s+/g, ' ').trim().replace(/[,.]$/, '').replace(/,?\s*…\s*$/, '');
    if (!a) return '';
    var chunks = a.split(/,?\s*&\s*|\s+and\s+|\s+ve\s+|;\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
    var out = [];
    chunks.forEach(function (chunk) {
      var parts = chunk.split(/,\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
      var cur = '';
      parts.forEach(function (p) {
        if (!cur) { cur = p; return; }
        if (isInitials(p) || /^(Jr\.?|Sr\.?|II|III)$/i.test(p)) { cur += ', ' + p; out.push(cur); cur = ''; }
        else { out.push(cur); cur = p; }
      });
      if (cur) out.push(cur);
    });
    return out.map(function (x) {
      x = x.trim();
      if (x.indexOf(',') < 0 && /^[A-ZÇĞİÖŞÜ]\./.test(x)) {
        var m = x.match(/^((?:[A-ZÇĞİÖŞÜ]\.\s*-?\s*)+)(.+)$/);
        if (m) x = m[2].trim() + ', ' + m[1].trim();
      }
      if (x.indexOf(',') < 0 && x.split(/\s+/).length > 3) return 'kurum: ' + x;
      return x;
    }).join('; ');
  }

  function plainCitationToSource(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    t = t.replace(/^\s*(\[\d+\]|\d+\.)\s*/, '');
    var doiM = t.match(/10\.\d{4,9}\/[^\s"'<>]+/);
    var doi = doiM ? doiM[0].replace(/[.,;)\]]+$/, '') : '';
    var urlM = t.match(/https?:\/\/[^\s]+/);
    var url = urlM ? urlM[0].replace(/[.,;)\]]+$/, '') : '';

    // IEEE biçimi: A. Yılmaz and B. Demir, "Title," Journal, vol. 4, no. 2, pp. 1-9, 2020.
    var ieee = t.match(/^(.+?),\s*[“"'](.+?)[,.]?[”"'],?\s*(.*)$/);
    if (ieee && /\b(19|20)\d{2}\b/.test(ieee[3]) && !/\((19|20)\d{2}[a-z]?\)/.test(t)) {
      var rest = ieee[3];
      var yI = rest.match(/\b(19|20)\d{2}\b/);
      var vol = rest.match(/\bvol\.\s*([\w-]+)/i), no = rest.match(/\bno\.\s*([\w-]+)/i), pp = rest.match(/\bpp?\.\s*([\d\w]+\s*[-–]\s*[\d\w]+|\d+)/i);
      var journal = rest.split(/,\s*(?:vol\.|no\.|pp?\.|(?:19|20)\d{2})/i)[0].replace(/,\s*$/, '').trim();
      var ai = ieee[1].split(/,\s*and\s+|\s+and\s+|,\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
      var sI = { type: 'article', authors: splitApaAuthors(ai.join('; ')), year: yI ? yI[0] : '', title: ieee[2].replace(/[,.]$/, ''), journal: journal, volume: vol ? vol[1] : '', issue: no ? no[1] : '', pages: pp ? pp[1] : '', doi: doi };
      if (/proc\.|conference|symposium|kongre/i.test(rest)) { sI.type = 'conference'; sI.conference = journal; sI.confPages = sI.pages; }
      return sI;
    }

    var ym = t.match(/\((n\.d\.|t\.y\.|(?:1[5-9]|20)\d{2}[a-z]?)(?:,\s*[^)]*)?\)/);
    if (!ym) return null;
    var authors = splitApaAuthors(t.slice(0, ym.index));
    var year = /n\.d\.|t\.y\./.test(ym[1]) ? '' : ym[1].replace(/[a-z]$/, '');
    var after = t.slice(ym.index + ym[0].length).replace(/^\s*\.\s*/, '').trim();
    var titleEnd = -1;
    var re = /([.?!])\s+(?=[A-ZÇĞİÖŞÜ0-9“"])/g, mm;
    while ((mm = re.exec(after))) {
      var before = after.slice(0, mm.index);
      if (/(^|\s)[A-ZÇĞİÖŞÜ]$/.test(before)) continue;
      titleEnd = mm.index + 1; break;
    }
    var title = (titleEnd > 0 ? after.slice(0, titleEnd) : after).replace(/\s*[.]$/, '').trim();
    var tail = titleEnd > 0 ? after.slice(titleEnd).trim() : '';
    title = title.replace(/^[“"]|[”"]$/g, '');
    var s = { authors: authors, year: year, title: title };
    var tailNoUrl = tail.replace(/https?:\/\/\S+/g, '').replace(/doi:\s*\S+/i, '').replace(/Retrieved from\s*/i, '').trim();

    if (/\btez|thesis|dissertation/i.test(tailNoUrl)) {
      s.type = 'thesis';
      s.thesisType = /doktora|doctoral|ph\.?\s?d/i.test(tailNoUrl) ? 'Doktora Tezi' : (/uzmanlık/i.test(tailNoUrl) ? 'Tıpta Uzmanlık Tezi' : 'Yüksek Lisans Tezi');
      var uni = tailNoUrl.replace(/\[[^\]]*\]|\([^)]*\)/g, '').replace(/^[\s.,]+/, '').split(/\.\s/)[0].replace(/\.$/, '').trim();
      s.thesisUni = uni;
      s.url = url;
      var tn = tailNoUrl.match(/\b\d{5,}\b/); if (tn) s.thesisNo = tn[0];
      return s;
    }
    var volM = tailNoUrl.match(/,\s*(\d+)\s*(?:\(([^)]+)\))?\s*(?:,\s*(?:pp?\.\s*)?([\d\w]+\s*[-–]\s*[\d\w]+|[A-Za-z]?\d+))?/);
    if (volM || doi || /\bdergisi|journal|review\b/i.test(tailNoUrl)) {
      s.type = 'article';
      s.journal = (volM ? tailNoUrl.slice(0, volM.index) : tailNoUrl.split(/\.\s|\.$/)[0]).replace(/[.,]\s*$/, '').trim();
      if (volM) { s.volume = volM[1]; s.issue = volM[2] || ''; s.pages = volM[3] || ''; }
      else { var pg = tailNoUrl.match(/,\s*(\d+\s*[-–]\s*\d+)/); if (pg) s.pages = pg[1]; }
      s.doi = doi || (url && /doi\.org/.test(url) ? url.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : '');
      if (!s.journal && url && !doi) { s.type = 'web'; s.url = url; }
      return s;
    }
    if (/kongre|sempozyum|conference|symposium|proceedings|bildiri/i.test(tailNoUrl)) {
      s.type = 'conference';
      s.conference = tailNoUrl.replace(/^.*?içinde\s*/i, '').split(/,|\.\s/)[0].replace(/\s*\(.*$/, '').trim();
      var cp = tailNoUrl.match(/(?:ss\.|pp\.)\s*(\d+\s*[-–]\s*\d+)/); if (cp) s.confPages = cp[1];
      return s;
    }
    if (url && !/yayın|press|publishing|akademi|kitabevi|yayınevi|books/i.test(tailNoUrl)) {
      s.type = 'web'; s.site = tailNoUrl.replace(/\.$/, '').split(/\.\s/)[0].trim(); s.url = url;
      return s;
    }
    s.type = 'book';
    var ed = title.match(/\((\d+)\.\s*(?:baskı|bs\.|ed\.)\)/i) || tailNoUrl.match(/\((\d+)(?:st|nd|rd|th)?\.?\s*(?:baskı|bs\.|ed\.)\)/i);
    if (ed) { s.edition = ed[1]; s.title = s.title.replace(/\s*\(\d+\.\s*(?:baskı|bs\.|ed\.)\)/i, ''); }
    var pub = tailNoUrl.replace(/\.$/, '').trim();
    var colon = pub.match(/^([^:]{2,40}):\s*(.+)$/);
    if (colon) { s.city = colon[1].trim(); pub = colon[2].trim(); }
    s.publisher = pub.replace(/\.$/, '').trim();
    return s;
  }

  function runSmartPaste(example) {
    var ta = $('#pasteInput');
    if (example) ta.value = example;
    var text = ta.value.trim();
    if (!text) { setQiStatus('#pasteStatus', 'Önce Google Scholar’dan kopyaladığın kaynağı ya da BibTeX kaydını buraya yapıştır.', 'err'); ta.focus(); return false; }
    var s = null, from = '';
    try {
      if (/@\s*[A-Za-z]+\s*[{(]/.test(text)) {
        var entry = parseBibTeXEntry(text);
        if (entry) { s = bibTeXToSource(entry); from = 'BibTeX'; }
      }
      if (!s) { s = plainCitationToSource(text); from = 'kaynak satırı'; }
    } catch (e) { s = null; }
    if (!s || !(s.title || s.authors)) {
      setQiStatus('#pasteStatus', 'Bu metni anlayamadım. Google Scholar’daki “Alıntıla” bölümünden APA satırını ya da BibTeX metnini olduğu gibi kopyalayıp yapıştırdığından emin ol. İstersen bilgileri aşağıdaki forma elle de yazabilirsin.', 'err');
      return false;
    }
    applyImportedSource(s);
    var missing = [];
    if (!s.authors) missing.push('yazar');
    if (!s.year) missing.push('yıl');
    if (!s.title) missing.push('başlık');
    var label = TYPE_LABELS[s.type] || 'Kaynak';
    var msg = label + ' bilgileri ' + from + ' içinden ayrıştırılıp forma dolduruldu. Kontrol edip “Kaynakçaya Kaydet” düğmesine basabilirsin.' + (missing.length ? ' Eksik görünen bilgi: ' + missing.join(', ') + '.' : '');
    setQiStatus('#pasteStatus', '✓ ' + msg, 'ok');
    toast(msg, 'success');
    var f = $('#sourceForm'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }

  var PASTE_EXAMPLES = {
    apa: 'Yılmaz, A., & Demir, B. (2022). Uzaktan eğitimde öğrenci motivasyonu. Eğitim Bilimleri Dergisi, 14(2), 45-62. https://doi.org/10.xxxx/yyyy',
    bibtex: '@article{kaya2021motivasyon,\n  author = {Kaya, Mehmet and Arslan, Zeynep},\n  title = {Çevrim içi öğrenmede motivasyon ve öz-düzenleme},\n  journal = {Yükseköğretim Dergisi},\n  year = {2021},\n  volume = {11},\n  number = {2},\n  pages = {321--336},\n  doi = {10.1234/yd.2021.5678}\n}'
  };

  function showQiTab(tab) {
    $$('.qi-tab').forEach(function (b) {
      var on = b.getAttribute('data-qi-tab') === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#qiPanelDoi').hidden = tab !== 'doi';
    $('#qiPanelPaste').hidden = tab !== 'paste';
  }

  /* ---- Editörde tek tıkla metin içi atıf ---- */
  var savedEditorRange = null;
  function rememberEditorSelection() {
    var ed = $('#chapterEditor');
    var sel = window.getSelection && window.getSelection();
    if (!ed || !sel || !sel.rangeCount) return;
    var r = sel.getRangeAt(0);
    if (ed.contains(r.commonAncestorContainer)) savedEditorRange = r.cloneRange();
  }

  function citationForSource(s) {
    return formatInText(s, state.citationStyle, ieeeIndexOf(s));
  }

  function renderCiteList() {
    var list = $('#citeList');
    var q = ($('#citeSearch').value || '').toLocaleLowerCase('tr-TR').trim();
    if (!state.sources.length) {
      $('#citeSearchWrap').hidden = true;
      list.innerHTML = '<div class="cite-empty"><p>Henüz kayıtlı kaynağın yok. Önce “6. Kaynakça Ekle” bölümünde kaynaklarını ekle; sonra buradan tek tıkla metne atıf koyabilirsin.</p><button type="button" class="btn btn-primary btn-sm" id="citeGoRefs">6. Kaynakça Ekle’ye Git</button></div>';
      return;
    }
    $('#citeSearchWrap').hidden = false;
    var sorted = state.citationStyle === 'ieee' ? state.sources.slice() : sortedSources();
    var filtered = sorted.filter(function (s) {
      if (!q) return true;
      return [s.authors, s.title, s.year].join(' ').toLocaleLowerCase('tr-TR').indexOf(q) >= 0;
    });
    if (!filtered.length) { list.innerHTML = '<div class="cite-empty"><p>Aramanla eşleşen kaynak bulunamadı.</p></div>'; return; }
    list.innerHTML = filtered.map(function (s) {
      var a = parseAuthors(s.authors);
      var who = a.length ? a.map(function (x) { return x.last; }).join(', ') : 'Yazar yok';
      return '<button type="button" class="cite-item" data-cite-id="' + esc(s.id) + '">' +
        '<span class="cite-item-top"><strong>' + esc(who) + (s.year ? ' (' + esc(s.year) + ')' : '') + '</strong><code>' + esc(citationForSource(s)) + '</code></span>' +
        '<small>' + esc(s.title || 'Başlıksız') + ' · ' + esc(TYPE_LABELS[s.type] || '') + '</small>' +
      '</button>';
    }).join('');
  }

  function openCiteModal() {
    if (!getActiveChapter()) { toast('Önce bir bölüm seç ya da ekle.', 'error'); return; }
    rememberEditorSelection();
    $('#citeSearch').value = '';
    $('#citeModalLead').textContent = 'Bir kaynağa tıkla; ' + STYLE_LABELS[state.citationStyle] + ' stiline uygun metin içi atıf, imlecin olduğu yere eklensin.';
    renderCiteList();
    $('#citeBackdrop').hidden = false;
    setTimeout(function () { var t = state.sources.length ? $('#citeSearch') : $('#citeGoRefs'); if (t) t.focus(); }, 30);
  }

  function closeCiteModal(refocus) {
    $('#citeBackdrop').hidden = true;
    if (refocus) { try { $('#chapterEditor').focus(); } catch (e) {} }
  }

  function insertCitationAtCursor(text) {
    var ed = $('#chapterEditor');
    // Editorye odaklanmak imleci başa taşıyıp kayıtlı konumu ezebilir; bu yüzden konumu önce sakla
    var keep = savedEditorRange;
    ed.focus();
    var sel = window.getSelection();
    var range = null;
    if (keep && ed.contains(keep.commonAncestorContainer)) range = keep;
    else if (sel.rangeCount && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) range = sel.getRangeAt(0);
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(ed);
      range.collapse(false);
    }
    range.deleteContents();
    var prefix = '';
    try {
      var pre = range.cloneRange();
      pre.selectNodeContents(ed);
      pre.setEnd(range.startContainer, range.startOffset);
      var before = pre.toString();
      if (before && !/\s$/.test(before)) prefix = ' ';
    } catch (e) {}
    var node = document.createTextNode(prefix + text);
    range.insertNode(node);
    var after = document.createRange();
    after.setStartAfter(node);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    savedEditorRange = after.cloneRange();
    syncEditorToState();
    updateEditorStats();
    renderChapterList();
    renderKPIs();
    saveState();
  }

  /* ---- Word'e hazır asılı girintili kopyalama ---- */
  function bibliographyEntriesHtml() {
    var sorted = state.citationStyle === 'ieee' ? state.sources.slice() : sortedSources();
    return sorted.map(function (s, i) {
      var n = state.citationStyle === 'ieee' ? ieeeIndexOf(s) : i + 1;
      var ref = formatReference(s, state.citationStyle, n).html();
      var prefix = state.citationStyle === 'ieee' ? '[' + n + '] ' : '';
      return '<p class="MsoNormal" style="margin:0 0 6pt 1.27cm;margin-left:1.27cm;text-indent:-1.27cm;line-height:1.5;font-family:\'Times New Roman\',serif;font-size:12pt;text-align:left;">' + prefix + ref + '</p>';
    });
  }

  function copyBibliographyForWord() {
    if (!state.sources.length) { toast('Kaynak listen henüz boş. Önce kaynak ekle.', 'error'); return; }
    var entries = bibliographyEntriesHtml();
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"></head><body><!--StartFragment-->' + entries.join('') + '<!--EndFragment--></body></html>';
    var plain = bibliographyText();
    function done() { toast('Kaynakça Word’e hazır şekilde kopyalandı. Word’de Ctrl+V ile yapıştır; asılı girinti ve italikler korunur.', 'success'); }
    function fallbackHtml() {
      return new Promise(function (resolve, reject) {
        var div = document.createElement('div');
        div.setAttribute('contenteditable', 'true');
        div.style.position = 'fixed'; div.style.left = '-9999px'; div.style.top = '0';
        div.innerHTML = entries.join('');
        document.body.appendChild(div);
        var sel = window.getSelection();
        var prev = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
        var r = document.createRange(); r.selectNodeContents(div);
        sel.removeAllRanges(); sel.addRange(r);
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        sel.removeAllRanges(); if (prev) sel.addRange(prev);
        div.remove();
        ok ? resolve() : reject(new Error('copy failed'));
      });
    }
    var p;
    if (navigator.clipboard && window.ClipboardItem && navigator.clipboard.write && window.isSecureContext) {
      try {
        p = navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]).catch(fallbackHtml);
      } catch (e) { p = fallbackHtml(); }
    } else {
      p = fallbackHtml();
    }
    p.then(done, function () {
      copyText(plain).then(function () { toast('Kaynakça düz metin olarak kopyalandı (bu tarayıcı biçimli kopyalamayı desteklemiyor).', 'success'); })
        .catch(function () { toast('Kopyalama başarısız oldu. Kaynakları elle seçip kopyalayabilirsin.', 'error'); });
    });
  }

  /* ---- Kaynakça kontrolü: tekrar ve metinde geçmeyen kaynaklar ---- */
  function normDoi(d) {
    return String(d || '').trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/, '').replace(/[./]+$/, '');
  }
  function normTitle(t) {
    return String(t || '').toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function bigramSim(a, b) {
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    var grams = {}, total = 0, i;
    for (i = 0; i < a.length - 1; i++) { var g = a.slice(i, i + 2); grams[g] = (grams[g] || 0) + 1; total++; }
    var hit = 0, total2 = 0;
    for (i = 0; i < b.length - 1; i++) { var h = b.slice(i, i + 2); total2++; if (grams[h]) { grams[h]--; hit++; } }
    return 2 * hit / (total + total2);
  }

  function findDuplicateGroups() {
    var src = state.sources, parent = src.map(function (_, i) { return i; });
    function find(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
    var reasons = {};
    for (var i = 0; i < src.length; i++) {
      for (var j = i + 1; j < src.length; j++) {
        var a = src[i], b = src[j], dup = false, why = '';
        var da = normDoi(a.doi), db = normDoi(b.doi);
        if (da && db && da === db) { dup = true; why = 'aynı DOI'; }
        if (!dup) {
          var ta = normTitle(a.title), tb = normTitle(b.title);
          var ya = String(a.year || '').replace(/\D/g, ''), yb = String(b.year || '').replace(/\D/g, '');
          if (ta && tb && ya === yb && (ta === tb || (Math.min(ta.length, tb.length) >= 12 && bigramSim(ta, tb) >= 0.9))) { dup = true; why = 'çok benzer başlık ve aynı yıl'; }
        }
        if (dup) { parent[find(i)] = find(j); reasons[a.id] = reasons[a.id] || why; reasons[b.id] = reasons[b.id] || why; }
      }
    }
    var groups = {};
    src.forEach(function (s, i) { var r = find(i); (groups[r] = groups[r] || []).push(s); });
    return Object.keys(groups).map(function (k) { return groups[k]; }).filter(function (g) { return g.length > 1; }).map(function (g) {
      return { ids: g.map(function (s) { return s.id; }), label: g.map(function (s) { return s.title || s.authors; }).join('  ↔  '), why: reasons[g[0].id] || '' };
    });
  }

  function allChapterText() {
    syncEditorToState();
    return state.chapters.map(function (c) { return htmlToText(c.content || ''); }).join('\n').replace(/\s+/g, ' ');
  }

  function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function isSourceCited(s, text, style) {
    if (!text) return false;
    if (style === 'ieee') {
      var n = ieeeIndexOf(s);
      if (new RegExp('\\[\\s*' + n + '\\s*[,\\]]').test(text)) return true;
      var ranges = text.match(/\[\s*\d+\s*[-–]\s*\d+\s*\]/g) || [];
      for (var k = 0; k < ranges.length; k++) { var mr = ranges[k].match(/\d+/g); if (n >= +mr[0] && n <= +mr[1]) return true; }
    }
    var a = parseAuthors(s.authors);
    var year = String(s.year || '').replace(/\D/g, '');
    var low = text.toLocaleLowerCase('tr-TR');
    if (!a.length) {
      var st = String(s.title || '').trim().split(/\s+/).slice(0, 2).join(' ').toLocaleLowerCase('tr-TR');
      return !!st && low.indexOf(st) >= 0;
    }
    var surname = String(a[0].last || '').toLocaleLowerCase('tr-TR');
    if (!surname) return false;
    var re = new RegExp(escapeRe(surname), 'g');
    var m;
    while ((m = re.exec(low))) {
      if (!year || style === 'mla') return true;
      var win = low.slice(m.index, m.index + surname.length + 90);
      if (win.indexOf(year) >= 0) return true;
    }
    return false;
  }

  function sourceShortLabel(s) {
    var a = parseAuthors(s.authors);
    return (a.length ? a[0].last : 'Yazar yok') + (s.year ? ' (' + s.year + ')' : '') + (s.title ? ' – ' + (s.title.length > 70 ? s.title.slice(0, 70) + '…' : s.title) : '');
  }

  function renderBibCheck() {
    var box = $('#bibCheck');
    if (!box) return;
    if (!state.sources.length) {
      box.innerHTML = '<h3>Kaynakça Kontrolü</h3><ul><li class="info"><span class="bc-ico"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.2"/></svg></span><span>Kaynak ekledikçe burada tekrar eden kaynakları ve metinde henüz atıf yapılmamış kaynakları kontrol edeceğim.</span></li></ul>';
      return;
    }
    var dups = findDuplicateGroups();
    var text = allChapterText();
    var cited = [], uncited = [];
    state.sources.forEach(function (s) { (isSourceCited(s, text, state.citationStyle) ? cited : uncited).push(s); });
    var dupIds = {};
    dups.forEach(function (g) { g.ids.forEach(function (id) { dupIds[id] = true; }); });
    var uncitedIds = {};
    uncited.forEach(function (s) { uncitedIds[s.id] = true; });
    var items = [];
    if (dups.length) {
      items.push('<li class="warn"><span class="bc-ico"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4.2L21 19.5H3L12 4.2z"/><path d="M12 10v4.2M12 16.8v.2"/></svg></span><span><strong>' + dups.length + ' tekrar eden kaynak grubu bulundu.</strong> Aynı kaynağı iki kez eklemiş olabilirsin; işaretli kaynakları kontrol edip fazlalığı silebilirsin.<ul class="bc-sub">' +
        dups.map(function (g) { return '<li>' + esc(g.label) + ' <em>(' + esc(g.why) + ')</em></li>'; }).join('') + '</ul></span></li>');
    } else {
      items.push('<li class="ok"><span class="bc-ico"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span>Tekrar eden kaynak yok.</span></li>');
    }
    var hasChapters = state.chapters.length > 0;
    var summary = hasChapters ? (cited.length + ' kaynağın metinde atıf yapılmış, ' + uncited.length + ' kaynağın henüz hiçbir bölümde geçmiyor.') : 'Henüz bölüm yazılmadığı için atıf kontrolü yapılamadı.';
    var warn = hasChapters && uncited.length > 0;
    items.push('<li class="' + (warn ? 'warn' : (hasChapters ? 'ok' : 'info')) + '"><span class="bc-ico">' + (warn ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4.2L21 19.5H3L12 4.2z"/><path d="M12 10v4.2M12 16.8v.2"/></svg>' : (hasChapters ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.2"/></svg>')) + '</span><span>' + esc(summary) +
      (warn ? '<ul class="bc-sub">' + uncited.map(function (s) { return '<li>' + esc(sourceShortLabel(s)) + '</li>'; }).join('') + '</ul><small>İpucu: “5. Bölüm Bölüm Yaz” sayfasındaki “Kaynak Ekle (Atıf)” düğmesiyle bu kaynakları metne kolayca ekleyebilirsin. Kullanmadığın kaynağı kaynakçadan çıkarman da gerekebilir.</small>' : '') +
      '</span></li>');
    box.innerHTML = '<h3>Kaynakça Kontrolü <span class="pill">' + state.sources.length + ' kaynak</span></h3><ul>' + items.join('') + '</ul>';

    $$('#bibList .bib-item').forEach(function (li) {
      var id = li.getAttribute('data-id');
      li.classList.toggle('bib-dup', !!dupIds[id]);
      Array.prototype.forEach.call(li.querySelectorAll('.bib-dup-badge, .bib-uncited-badge'), function (x) { x.remove(); });
      var typeEl = li.querySelector('.bib-type');
      if (typeEl && dupIds[id]) typeEl.insertAdjacentHTML('afterend', '<span class="bib-dup-badge">Tekrar olabilir</span>');
      if (typeEl && uncitedIds[id] && hasChapters) typeEl.insertAdjacentHTML('afterend', '<span class="bib-uncited-badge">Metinde geçmiyor</span>');
    });
  }

  function bindReferenceHelpers() {
    $$('.qi-tab').forEach(function (b) { b.addEventListener('click', function () { showQiTab(b.getAttribute('data-qi-tab')); }); });
    $('#doiForm').addEventListener('submit', function (e) { e.preventDefault(); runDoiIsbnLookup(); });
    $$('[data-doi-example]').forEach(function (b) {
      b.addEventListener('click', function () { runDoiIsbnLookup(b.getAttribute('data-doi-example')); });
    });
    var qiBox = $('#qiResults');
    if (qiBox) {
      qiBox.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-qi-fill]');
        if (b) fillFromQiItem(parseInt(b.getAttribute('data-qi-fill'), 10));
      });
      qiBox.addEventListener('submit', function (e) {
        if (e.target && e.target.id === 'qiJournalSearchForm') {
          e.preventDefault();
          var issn = qiBox.getAttribute('data-issn');
          var inp = $('#qiJournalSearchInput');
          if (issn) searchJournalWorks(issn, inp ? inp.value.trim() : '');
        }
      });
    }
    $('#pasteParseBtn').addEventListener('click', function () { runSmartPaste(); });
    $$('[data-paste-example]').forEach(function (b) {
      b.addEventListener('click', function () { runSmartPaste(PASTE_EXAMPLES[b.getAttribute('data-paste-example')]); });
    });

    var ed = $('#chapterEditor');
    ['keyup', 'mouseup', 'input', 'focus'].forEach(function (ev) { ed.addEventListener(ev, rememberEditorSelection); });
    document.addEventListener('selectionchange', function () { if (document.activeElement === ed) rememberEditorSelection(); });
    var citeBtn = $('#insertCiteBtn');
    citeBtn.addEventListener('mousedown', function (e) { e.preventDefault(); rememberEditorSelection(); });
    citeBtn.addEventListener('click', openCiteModal);
    $('#citeModalClose').addEventListener('click', function () { closeCiteModal(true); });
    $('#citeModalCancel').addEventListener('click', function () { closeCiteModal(true); });
    $('#citeBackdrop').addEventListener('click', function (e) { if (e.target === this) closeCiteModal(true); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#citeBackdrop').hidden) closeCiteModal(true); });
    $('#citeSearch').addEventListener('input', renderCiteList);
    $('#citeList').addEventListener('click', function (e) {
      var go = e.target.closest('#citeGoRefs');
      if (go) { closeCiteModal(false); showView('references'); return; }
      var b = e.target.closest('[data-cite-id]');
      if (!b) return;
      var s = state.sources.find(function (x) { return x.id === b.getAttribute('data-cite-id'); });
      if (!s) return;
      var cite = citationForSource(s);
      closeCiteModal(false);
      insertCitationAtCursor(cite);
      toast('Atıf eklendi: ' + cite, 'success');
    });

    $('#copyBibWordBtn').addEventListener('click', copyBibliographyForWord);
  }


  /* ---------------- Başlat ---------------- */
  function init() {
    storageOK = storageAvailable();
    state = loadState();
    ensureDaily();
    applyTheme(currentTheme());
    renderDesignCards();
    enhanceDesignCards();
    renderTopicChips();
    renderGuide();
    addSourceHints();
    resetTimerPhase('work');
    bindEvents();
    bindBeginnerEvents();
    bindUpgradeEvents();
    bindReferenceHelpers();
    renderAll();
    var initial = location.hash.replace('#', '');
    showView(VIEW_TITLES[initial] ? initial : 'dashboard', false);
    if (!storageOK) toast('Tarayıcı depolaması kullanılamıyor; değişiklikler kaydedilmeyebilir.', 'error');
    // Gün değişimini kontrol et
    setInterval(function () { ensureDaily(); if (currentView === 'focus') renderFocus(); }, 60000);
    ensureBeginnerState();
    if (!state.onboarding.done && !state.onboarding.dismissed && !hasUserData()) openWizard();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* ---------- Flagship görünüm: ilerleme halkası + kaydırınca beliren kartlar ---------- */
  (function flagshipEnhancements() {
    var bar = document.getElementById('nextProgressBar');
    var ring = document.getElementById('nextRingValue');
    var ringLabel = document.getElementById('nextRingLabel');
    var ringText = document.getElementById('nextProgressText');
    if (bar && ring) {
      var C = 2 * Math.PI * 52;
      ring.style.strokeDasharray = C.toFixed(2);
      var syncRing = function () {
        var pct = parseFloat(bar.style.width) || 0;
        pct = Math.max(0, Math.min(100, pct));
        ring.style.strokeDashoffset = (C * (1 - pct / 100)).toFixed(2);
        if (ringLabel) ringLabel.textContent = ringText ? ringText.textContent : ('%' + Math.round(pct));
        ring.classList.toggle('done', bar.classList.contains('done'));
      };
      if (window.MutationObserver) new MutationObserver(syncRing).observe(bar, { attributes: true, attributeFilter: ['style', 'class'] });
      syncRing();
    }

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !window.IntersectionObserver) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-revealed'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
    var SEL = '.view .card, .view .next-card, .view .kpi, .view .cx-panel, .view .guide-card, .view .topic-idea';
    var arm = function (root) {
      var els = (root || document).querySelectorAll(SEL);
      Array.prototype.forEach.call(els, function (el) {
        if (el.dataset.revealBound) return;
        el.dataset.revealBound = '1';
        var r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.92 || (r.height === 0 && r.width === 0)) { el.classList.add('is-revealed'); return; }
        el.classList.add('reveal');
        io.observe(el);
      });
    };
    arm(document);
    if (window.MutationObserver) {
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; arm(document); });
      }).observe(document.getElementById('main') || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    }
    setTimeout(function () {
      Array.prototype.forEach.call(document.querySelectorAll('.reveal:not(.is-revealed)'), function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('is-revealed');
      });
    }, 2500);
  })();
})();
