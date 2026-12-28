/* =========================================================
   Tezname — Uygulama Mantığı
   Tüm veriler tarayıcının localStorage alanında saklanır.
   ========================================================= */
(function () {
  'use strict';

  var STORAGE_KEY = 'tezYardimcisi.veri.v1';
  var THEME_KEY = 'tezYardimcisi.tema';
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
    { key: 'hypotheses', title: 'Hipotezler (H0 / H1)', guide: 'Nicel araştırmalarda sıfır hipotezini (H0) ve alternatif hipotezi (H1) birlikte yazın. Nitel araştırmalarda bu alanı boş bırakabilirsiniz.', ph: 'H0: …\nH1: …' },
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
      updatedAt: null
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
    return s;
  }

  function loadState() {
    if (!storageOK) return defaultState();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return normalize(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  var state = null;

  function saveState() {
    state.updatedAt = new Date().toISOString();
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
      .catch(function () { toast('Kopyalama başarısız oldu. Metni elle seçip kopyalayabilirsiniz.', 'error'); });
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
    if (meta) meta.setAttribute('content', dark ? '#11151D' : '#14213D');
  }
  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    toast(next === 'dark' ? 'Koyu temaya geçildi.' : 'Açık temaya geçildi.');
  }

  /* ---------------- Görünüm geçişleri ---------------- */
  var VIEW_TITLES = { dashboard: 'Genel Bakış', writing: 'Yazım Atölyesi', references: 'Kaynakça & Atıf', design: 'Araştırma Tasarımı', checklist: 'Biçimsel Kontrol', focus: 'Pomodoro & Yedekleme' };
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
    if (view === 'writing') { renderWriting(); }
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
    $('#dashTitle').textContent = m.title ? m.title : 'Tezinize hoş geldiniz';
    var bits = [];
    if (m.student) bits.push(m.student);
    if (m.level) bits.push(m.level + ' Tezi');
    if (m.university) bits.push(m.university);
    if (m.advisor) bits.push('Danışman: ' + m.advisor);
    $('#dashSubtitle').textContent = bits.length ? bits.join(' · ') : 'Tez bilgilerinizi girin, yol haritasındaki adımları işaretleyerek ilerlemenizi takip edin.';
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
    $('#kpiSourcesNote').textContent = state.sources.length ? Object.keys(types).map(function (k) { return types[k] + ' ' + TYPE_LABELS[k].toLocaleLowerCase('tr-TR'); }).join(', ') : 'Kaynakçanızda';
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
          '<span class="stage-num">' + (complete ? '✓' : (i + 1)) + '</span>' +
          '<span><span class="stage-title">' + esc(st.title) + '</span>' +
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
        var txt = formatReference(s, state.citationStyle, state.citationStyle === 'ieee' ? ieeeIndexOf(s) : i + 1).text;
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
        return '<p class="ref">' + formatReference(s, state.citationStyle, state.citationStyle === 'ieee' ? ieeeIndexOf(s) : i + 1).html + '</p>';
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
      'p.ref { text-indent: -1.25cm; margin-left: 1.25cm; text-align: left; margin-bottom: 6pt; }' +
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
      return;
    }
    if (!filtered.length) {
      list.innerHTML = '<li class="empty-note">Aramanızla eşleşen kaynak bulunamadı.</li>';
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
    if (st.pct === 100 && st.total) msg = 'Tebrikler! Tüm biçimsel kontroller tamamlandı. Teslime hazırsınız.';
    else if (st.pct >= 75) msg = 'Son aşamadasınız. Kalan birkaç maddeyi tamamlayın.';
    else if (st.pct >= 40) msg = 'İyi gidiyorsunuz. Biçimsel kontrollerin yarısına yaklaştınız.';
    else if (st.pct > 0) msg = 'Başlangıç yapıldı. Kılavuzunuzu yanınızda bulundurarak devam edin.';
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
      if (!skipped) toast('Mola bitti. Yeni bir çalışma oturumuna hazırsınız.', 'success');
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
    if (currentView === 'focus') document.title = (timer.running ? fmtTime(timer.remaining) + ' · ' : '') + 'Pomodoro & Yedekleme — Tezname';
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
    $('#todayNote').textContent = !goal ? 'Bir günlük hedef belirleyin.' : (tw >= goal ? 'Bugünkü hedefinize ulaştınız! (%' + pct + ')' : 'Hedefinizin %' + pct + ' kadarı tamamlandı. ' + fmt(goal - tw) + ' kelime kaldı.');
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
        message: 'Bu yedek, şu anki tüm verilerinizin üzerine yazılacak. Devam etmek istiyor musunuz?',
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
      openStages = {};
      saveState();
      renderAll();
      showView('dashboard');
      toast('Örnek tez yüklendi. Tüm bölümleri gezebilirsiniz.', 'success');
    };
    if (hasUserData()) {
      confirmDialog({ title: 'Örnek tezi yükle', message: 'Mevcut verileriniz örnek tez ile değiştirilecek. Önce yedek almak isterseniz “Pomodoro & Yedekleme” bölümünü kullanabilirsiniz. Devam edilsin mi?', confirmText: 'Örnek Tezi Yükle' }).then(function (ok) { if (ok) go(); });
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
    $('#sampleBtn2').addEventListener('click', loadSample);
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
          message: 'Mevcut bölümleriniz var. Şablonun bölümleri listenizin sonuna eklenecek; mevcut bölümleriniz ve metinleriniz korunur. Devam edilsin mi?',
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
      if (!state.sources.length) { toast('Kaynakçanız boş.', 'error'); return; }
      var head = 'KAYNAKÇA (' + STYLE_LABELS[state.citationStyle] + ')\r\n' + (state.meta.title ? state.meta.title + '\r\n' : '') + '\r\n';
      downloadFile('kaynakca-' + state.citationStyle + '.txt', '\ufeff' + head + bibliographyText().replace(/\n/g, '\r\n') + '\r\n', 'text/plain;charset=utf-8');
      toast('Kaynakça .txt olarak indirildi.', 'success');
    });
    $('#exportBibBtn').addEventListener('click', function () {
      if (!state.sources.length) { toast('Kaynakçanız boş.', 'error'); return; }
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
      $('#todayNote').textContent = !goal ? 'Bir günlük hedef belirleyin.' : (tw >= goal ? 'Bugünkü hedefinize ulaştınız! (%' + pct + ')' : 'Hedefinizin %' + pct + ' kadarı tamamlandı. ' + fmt(goal - tw) + ' kelime kaldı.');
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

  /* ---------------- Başlat ---------------- */
  function init() {
    storageOK = storageAvailable();
    state = loadState();
    ensureDaily();
    applyTheme(currentTheme());
    renderDesignCards();
    resetTimerPhase('work');
    bindEvents();
    renderAll();
    var initial = location.hash.replace('#', '');
    showView(VIEW_TITLES[initial] ? initial : 'dashboard', false);
    if (!storageOK) toast('Tarayıcı depolaması kullanılamıyor; değişiklikler kaydedilmeyebilir.', 'error');
    // Gün değişimini kontrol et
    setInterval(function () { ensureDaily(); if (currentView === 'focus') renderFocus(); }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
