// ═══════════ AYAR ═══════════
// Boş bırakılırsa mail, PocketBase Mail settings'teki gönderen adresine (kendine) gider.
// Örnek: var ALICILAR = ["bir@ornek.com", "iki@ornek.com"];
var ALICILAR = [];
var SAAT_SINIR = 200; // bakıma bu kadar saat kala uyar
var GUN_SINIR = 14;   // bakıma bu kadar gün kala uyar
var BAKIM_URL = "https://essizercument-del.github.io/Termal/bakim.html";
// ════════════════════════════

var GUN_MS = 86400000, TR_MS = 3 * 3600000; // Türkiye UTC+3
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function oku(v) { if (!v) return null; var d = new Date(String(v).replace(" ", "T")); return isNaN(d.getTime()) ? null : d.getTime(); }
function gunNo(ms) { return Math.floor((ms + TR_MS) / GUN_MS); }
function gunFark(v, simdi) { var t = oku(v); return t === null ? null : gunNo(t) - gunNo(simdi); }
function iki(n) { return (n < 10 ? "0" : "") + n; }
function tarih(v) { var t = typeof v === "number" ? v : oku(v); if (t === null) return ""; var d = new Date(t + TR_MS); return iki(d.getUTCDate()) + "." + iki(d.getUTCMonth() + 1) + "." + d.getUTCFullYear(); }
function sayi(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

function kayitlar(tablo, filtre, sira, metin, sayilar, zorunlu) {
  var l;
  try { l = $app.findRecordsByFilter(tablo, filtre || "id != ''", sira || "", 0, 0); }
  catch (e) { if (zorunlu) throw e; return []; }
  var out = [];
  for (var i = 0; i < l.length; i++) {
    var o = { id: l[i].id };
    metin.forEach(function (k) { o[k] = l[i].getString(k); });
    sayilar.forEach(function (k) { o[k] = l[i].getFloat(k); });
    out.push(o);
  }
  return out;
}

function veriTopla() {
  return {
    kmp: kayitlar("kompresorler", "", "kod", ["kod", "ad"], ["bakim_periyodu_saat"], true),
    bakim: kayitlar("bakim_kayitlari", "", "-tarih,-created", ["kompresor", "tarih", "sonraki_bakim_tarih"], ["calisma_saati", "sonraki_bakim_saat"], true),
    olcum: kayitlar("kompresor_olcumleri", "", "-olcum_tarihi", ["kompresor", "olcum_tarihi"], ["calisma_saati"]),
    chiller: kayitlar("chiller_olcumleri", "", "-olcum_tarihi", ["kompresor", "olcum_tarihi"], ["ch_saat", "d1_saat", "d2_saat", "d1_saat_b", "d2_saat_b"]),
    ariza: kayitlar("kompresor_notlari", "durum = 'Açık'", "-tarih", ["kompresor", "tarih", "tur", "aciklama"], []),
    unite: kayitlar("uniteler", "", "", ["ad"], []),
    tag: kayitlar("tagler", "", "", ["ad", "unite"], ["sari_limit", "kirmizi_limit", "sira"]),
    motor: kayitlar("motor_bakim", "", "-tarih,-created", ["tag", "unite_ad", "tag_ad", "tarih", "tur", "sonraki_tarih"], []),
    sicaklik: kayitlar("sicaklik_olcumleri", "", "olcum_tarihi", ["tag", "olcum_tarihi", "aciklama"], ["sicaklik", "ortam"]),
    degisim: kayitlar("motor_degisim", "", "tarih", ["tag", "tarih"], [])
  };
}

// { liste:[{anahtar, gecti, sira, ad, is, ne, link}], eksik:[...] }
function hesapla(v, simdi) {
  var liste = [], eksik = [], sonB = {}, olc = {};
  v.bakim.forEach(function (b) { if (!sonB[b.kompresor]) sonB[b.kompresor] = b; });
  v.chiller.forEach(function (o) { o.calisma_saati = Math.max(o.ch_saat, o.d1_saat, o.d2_saat, o.d1_saat_b, o.d2_saat_b); });
  v.olcum.concat(v.chiller).forEach(function (o) { if (o.calisma_saati) (olc[o.kompresor] = olc[o.kompresor] || []).push(o); });

  v.kmp.forEach(function (k) {
    var b = sonB[k.id], l = olc[k.id] || [], ad = k.kod + (k.ad ? " · " + k.ad : "");
    if (!b) { eksik.push(k.kod + " (bakım kaydı yok)"); return; }
    var gun = gunFark(b.sonraki_bakim_tarih, simdi);
    var hedef = b.sonraki_bakim_saat || (b.calisma_saati && k.bakim_periyodu_saat ? b.calisma_saati + k.bakim_periyodu_saat : 0);
    var kalan = hedef && l.length ? hedef - l[0].calisma_saati : null;
    if (hedef && !l.length) eksik.push(k.kod + " (sayaç girilmemiş)");
    else if (hedef && gunFark(l[0].olcum_tarihi, simdi) < -30) eksik.push(k.kod + " (sayaç " + (-gunFark(l[0].olcum_tarihi, simdi)) + " gündür girilmemiş)");
    else if (gun === null && kalan === null) eksik.push(k.kod + " (sonraki bakım girilmemiş)");
    var gecti = (gun !== null && gun < 0) || (kalan !== null && kalan < 0);
    var yakin = (gun !== null && gun <= GUN_SINIR) || (kalan !== null && kalan <= SAAT_SINIR);
    if (!gecti && !yakin) return;
    var ne = [];
    if (gun !== null) ne.push(tarih(b.sonraki_bakim_tarih) + (gun < 0 ? " (" + (-gun) + " gün geçti)" : " (" + gun + " gün kaldı)"));
    if (kalan !== null) {
      var s = kalan < 0 ? sayi(-kalan) + " saat geçti" : sayi(kalan) + " saat kaldı", ilk = l[l.length - 1];
      var gunler = (oku(l[0].olcum_tarihi) - oku(ilk.olcum_tarihi)) / GUN_MS, fark = l[0].calisma_saati - ilk.calisma_saati;
      if (kalan > 0 && gunler >= 1 && fark > 0) s += ", tahmini " + Math.max(0, Math.round(kalan / Math.min(24, fark / gunler) - (simdi - oku(l[0].olcum_tarihi)) / GUN_MS)) + " gün";
      ne.push(s + " (son sayaç " + sayi(l[0].calisma_saati) + " h, " + tarih(l[0].olcum_tarihi) + ")");
    }
    liste.push({ anahtar: "k:" + b.id + ":" + hedef + ":" + b.sonraki_bakim_tarih, gecti: gecti, sira: gecti ? -1 : gun === null ? 7 : gun, ad: ad, is: "Bakım", ne: ne.join(" · "), link: BAKIM_URL + "?kmp=" + encodeURIComponent(k.kod) });
  });

  // Motorlar: her iş türünün SON kaydındaki plan geçerli. Aynı ünite + iş + tarih tek satırda toplanır.
  var uAd = {}, tAd = {}, isim = {}, gorulen = {}, grup = {};
  v.unite.forEach(function (u) { uAd[u.id] = u.ad; });
  v.tag.forEach(function (t) { tAd[t.id] = { ad: t.ad, unite: uAd[t.unite] || "" }; isim[(uAd[t.unite] || "") + "\n" + t.ad] = t.id; });
  v.motor.forEach(function (m) {
    var id = m.tag || isim[m.unite_ad + "\n" + m.tag_ad], t = tAd[id];
    if (!t || gorulen[id + m.tur]) return;
    gorulen[id + m.tur] = 1;
    var gun = gunFark(m.sonraki_tarih, simdi);
    if (gun === null || gun > GUN_SINIR) return;
    var a = t.unite + "|" + m.tur + "|" + tarih(m.sonraki_tarih);
    if (!grup[a]) {
      grup[a] = { anahtar: "m:" + a, gecti: gun < 0, sira: gun, unite: t.unite, tagler: [], is: m.tur, link: BAKIM_URL,
        ne: tarih(m.sonraki_tarih) + (gun < 0 ? " (" + (-gun) + " gün geçti)" : " (" + gun + " gün kaldı)") };
      liste.push(grup[a]);
    }
    grup[a].tagler.push(t.ad);
  });
  liste.forEach(function (x) { if (x.tagler) x.ad = x.unite + " / " + (x.tagler.length > 5 ? x.tagler.length + " motor" : x.tagler.join(", ")); });
  liste.sort(function (a, b) { return a.sira - b.sira; });
  return { liste: liste, eksik: eksik };
}

// ─── Motor sıcaklıkları: Termal Takip'teki (sicaklikv9.html) Değişim Raporu kurallarının aynısı ───
// ΔT = motor - ortam. Referans: tagin (ya da son motor değişiminden sonraki) ilk 5 ortamlı ölçümünün ΔT ortalaması.
// Not: Termal'deki elle "Referansı Yenile" bilgisi NAS'a kopyalanmadığı için burada dikkate alınamaz.
var REF_OLCUM = 5, DT_ESIK = 5, ARDISIK = 2;
function r1(n) { return Math.round(n * 10) / 10; }
function motorDegistiNotu(not) {
  return /motor\s*de[gğ][iı][sş]t[iı]|yeni\s*motor/.test(String(not || "").toLowerCase().replace(/\u0307/g, ""));
}
function deltaT(ms, degisim, son) {
  if (!ms[son].ortam) return null;
  var bas = 0, i;
  for (i = 0; i <= son; i++) if (motorDegistiNotu(ms[i].aciklama)) bas = i;
  degisim.forEach(function (d) { for (var j = 0; j <= son; j++) if (ms[j].t > d) { if (j > bas) bas = j; break; } });
  var ref = [], ort = function () { return ref.reduce(function (a, x) { return a + x; }, 0) / ref.length; };
  for (i = bas; i < son && ref.length < REF_OLCUM; i++) {
    if (!ms[i].ortam) continue;
    var dt = ms[i].sicaklik - ms[i].ortam;
    if (ref.length && dt - ort() >= DT_ESIK) continue;
    ref.push(dt);
  }
  var simdiki = r1(ms[son].sicaklik - ms[son].ortam);
  if (!ref.length) return { simdiki: simdiki, fark: null, yukseliyor: false };
  var fark = r1(simdiki - r1(ort()));
  return { simdiki: simdiki, fark: fark, yukseliyor: fark >= DT_ESIK };
}
// { liste:[{anahtar, seviye, ad, durum, sicaklik, dt, tarih, link}], normal:n, bekleyen:n, olcumsuz:n }
function motorSicaklik(v) {
  var uAd = {}, olc = {}, deg = {}, isim = {}, out = { liste: [], normal: 0, bekleyen: 0, olcumsuz: 0 };
  v.unite.forEach(function (u) { uAd[u.id] = u.ad; });
  v.tag.forEach(function (t) { isim[(uAd[t.unite] || "") + "\n" + t.ad] = t.id; });
  v.sicaklik.forEach(function (m) { m.t = oku(m.olcum_tarihi); if (m.t !== null) (olc[m.tag] = olc[m.tag] || []).push(m); });
  v.degisim.concat(v.motor.filter(function (m) { return m.tur === "Motor değişimi"; })).forEach(function (d) {
    var id = d.tag || isim[d.unite_ad + "\n" + d.tag_ad], t = oku(d.tarih); if (id && t !== null) (deg[id] = deg[id] || []).push(t);
  });
  v.tag.forEach(function (t) {
    var ms = (olc[t.id] || []).slice().sort(function (a, b) { return a.t - b.t; }), d = deg[t.id] || [], n = ms.length;
    if (!n) { out.olcumsuz++; return; }
    var son = ms[n - 1], sari = t.sari_limit || 75, kirmizi = t.kirmizi_limit || 80;
    // Son ölçümden sonra motor değişmiş: ölçüm eski motora ait
    if (d.some(function (x) { return x >= son.t; })) { out.bekleyen++; return; }
    var dt = deltaT(ms, d, n - 1), art = 0;
    for (var i = n - 1; i >= 0; i--) {
      var x = ms[i].sicaklik >= kirmizi ? deltaT(ms, d, i) : null;
      if (x && x.yukseliyor) art++; else break;
    }
    var yuk = !!(dt && dt.yukseliyor), kir = son.sicaklik >= kirmizi, sar = son.sicaklik >= sari;
    if (!kir && !sar && !yuk) { out.normal++; return; }
    var sev = art >= ARDISIK ? 3 : kir ? 2 : 1;
    out.liste.push({
      anahtar: "s:" + t.id, seviye: sev, ad: (uAd[t.unite] || "") + " / " + t.ad, sicaklik: son.sicaklik, tarih: tarih(son.t),
      durum: sev === 3 ? "Değişim adayı" : sev === 2 ? "Kritik" : "Dikkat",
      neden: sev === 3 ? "Kırmızı sınır + ΔT yükselişi, " + art + " ardışık ölçüm" : art ? "Kırmızı sınır + ΔT yükselişi, teyit bekleniyor" : (kir ? "Kırmızı sınırda" : sar ? "Sarı sınırda" : "Sıcaklık normal") + (yuk ? ", ΔT yükseliyor" : ""),
      teyit: art > 0, dt: dt ? dt.simdiki + " K" + (dt.fark === null ? "" : " (" + (dt.fark >= 0 ? "+" : "") + dt.fark + ")") : "ortam yok",
      link: BAKIM_URL + "?tag=" + encodeURIComponent(t.id)
    });
  });
  out.liste.sort(function (a, b) { return b.seviye - a.seviye || b.sicaklik - a.sicaklik; });
  return out;
}
function motorTablo(l) {
  return tablo(["Durum", "Motor", "Sıcaklık", "ΔT (referansa göre)", "Neden"], l.map(function (x) {
    return ['<b style="color:' + (x.seviye > 1 ? "#b42318" : "#9a6700") + '">' + x.durum + "</b>", '<a style="color:#0b4a75" href="' + esc(x.link) + '">' + esc(x.ad) + "</a>",
      "<b>" + String(x.sicaklik).replace(".", ",") + " °C</b><br><span style=\"color:#5b6875;font-size:12px\">" + x.tarih + "</span>", String(x.dt).replace(/\./g, ","), esc(x.neden)];
  })) + (l.some(function (x) { return x.teyit; }) ? '<p style="font-size:13px;color:#5b6875">Sıcaklık ve ΔT yükselişi birlikte olan motorlarda değişim kararı öncesinde titreşim analiziyle teyit önerilir.</p>' : "");
}

function tablo(basliklar, satirlar) {
  var td = "padding:7px 8px;border-bottom:1px solid #dde3ea;text-align:left;vertical-align:top;font-size:14px";
  return '<table style="border-collapse:collapse;width:100%"><tr>' + basliklar.map(function (b) { return '<th style="' + td + ';color:#5b6875;font-size:12px">' + b + "</th>"; }).join("") + "</tr>" +
    satirlar.map(function (s) { return "<tr>" + s.map(function (h) { return '<td style="' + td + '">' + h + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
}
function bakimTablo(l) {
  return tablo(["Durum", "Ekipman / motor", "İş", "Ne zaman"], l.map(function (x) {
    return ['<b style="color:' + (x.gecti ? "#b42318" : "#9a6700") + '">' + (x.gecti ? "Geçti" : "Yaklaşıyor") + "</b>", '<a style="color:#0b4a75" href="' + esc(x.link) + '">' + esc(x.ad) + "</a>", esc(x.is), esc(x.ne)];
  }));
}

function mailYaz(haftalik, v, h, yeni, simdi, mo, yeniMo) {
  var gecen = h.liste.filter(function (x) { return x.gecti; }).length, b = function (t) { return '<h3 style="margin:22px 0 6px;font-size:16px;color:#0b4a75">' + t + "</h3>"; };
  var ic = "", konu;
  if (haftalik) {
    var ad = {}; v.kmp.forEach(function (k) { ad[k.id] = k.kod; });
    konu = "Bakım Takip haftalık özet: " + gecen + " geçen, " + (h.liste.length - gecen) + " yaklaşan" + (v.ariza.length ? ", " + v.ariza.length + " açık arıza/not" : "") + (mo.liste.length ? ", " + mo.liste.length + " motor dikkat istiyor" : "");
    if (v.ariza.length) ic += b("Açık arıza / notlar") + tablo(["Tarih", "Ekipman", "Tür", "Açıklama"], v.ariza.map(function (a) { return [tarih(a.tarih), esc(ad[a.kompresor] || ""), esc(a.tur), esc(a.aciklama)]; }));
    ic += b("Bakımlar") + (h.liste.length ? bakimTablo(h.liste) : "<p>Yaklaşan ya da geçen bakım yok.</p>");
    ic += b("Dikkat isteyen motorlar") + (mo.liste.length ? motorTablo(mo.liste) : "<p>Sıcaklığı dikkat isteyen motor yok.</p>") +
      '<p style="font-size:13px;color:#5b6875">' + mo.normal + " motor normal" + (mo.bekleyen ? ", " + mo.bekleyen + " motor değişti (yeni ölçüm bekleniyor)" : "") + (mo.olcumsuz ? ", " + mo.olcumsuz + " tag'de sıcaklık ölçümü yok" : "") + ".</p>";
    if (h.eksik.length) ic += b("Bilgisi eksik ekipmanlar") + "<p>" + h.eksik.map(esc).join("<br>") + "</p>";
  } else {
    var ortak = yeni.length + yeniMo.length;
    if (yeniMo.length) konu = ortak === 1 ? "Motor " + yeniMo[0].durum.toLowerCase() + ": " + yeniMo[0].ad + " (" + yeniMo[0].sicaklik + " °C)" : "Bakım Takip uyarısı: " + ortak + " kayıt";
    else konu = yeni.length === 1 ? (yeni[0].gecti ? "Bakım geçti: " : "Bakım yaklaşıyor: ") + yeni[0].ad : "Bakım uyarısı: " + yeni.length + " iş";
    ic = (yeniMo.length ? b("Motor sıcaklığı") + motorTablo(yeniMo) : "") + (yeni.length ? b("Bakım") + bakimTablo(yeni) : "");
  }
  return { konu: konu, html: '<div style="font-family:Arial,sans-serif;color:#1c2733;max-width:680px"><h2 style="margin:0;font-size:20px">Bakım Takip</h2><div style="color:#5b6875;font-size:13px;margin-bottom:12px">' + tarih(simdi) + "</div>" + ic +
    '<p style="color:#5b6875;font-size:12px;margin-top:22px">Bu mail otomatik gönderildi. Hesap, girilen bakım, sayaç ve sıcaklık kayıtlarına göredir. <a href="' + BAKIM_URL + '">Bakım Takip\'i aç</a></p></div>' };
}

// Hangi uyarı gönderildi bilgisi: sadece adminin gördüğü küçük bir tablo (kendiliğinden açılır)
function durumKaydi() {
  var c;
  try { c = $app.findCollectionByNameOrId("bildirim_durum"); }
  catch (e) {
    c = new Collection({ type: "base", name: "bildirim_durum", fields: [{ name: "ad", type: "text", required: true, max: 50 }, { name: "veri", type: "text", max: 500000 }] });
    $app.save(c);
    c = $app.findCollectionByNameOrId("bildirim_durum");
  }
  try { return $app.findFirstRecordByFilter("bildirim_durum", "ad = 'bakim-mail'"); }
  catch (e) { var r = new Record(c); r.set("ad", "bakim-mail"); r.set("veri", "{}"); return r; }
}

function calistir(haftalik) {
  try {
    var simdi = Date.now(), v = veriTopla(), h = hesapla(v, simdi), kayit = durumKaydi(), eski = {};
    try { eski = JSON.parse(kayit.getString("veri") || "{}"); } catch (e) { }
    var durum = {}, yeni = h.liste.filter(function (x) { var d = x.gecti ? "gecti" : "yaklasti"; durum[x.anahtar] = d; return eski[x.anahtar] !== d; });
    // Motorlar: sadece kritik ya da değişim adayı olunca ertesi sabah uyarılır, "Dikkat" haftalık özette kalır
    var mo = motorSicaklik(v), yeniMo = mo.liste.filter(function (x) { if (x.seviye < 2) return false; durum[x.anahtar] = x.seviye; return !(eski[x.anahtar] >= x.seviye); });
    if (haftalik || yeni.length || yeniMo.length) {
      var m = mailYaz(haftalik, v, h, yeni, simdi, mo, yeniMo), meta = $app.settings().meta;
      var kime = ALICILAR.length ? ALICILAR : [meta.senderAddress];
      $app.newMailClient().send(new MailerMessage({
        from: { address: meta.senderAddress, name: meta.senderName }, to: kime.map(function (a) { return { address: a }; }), subject: m.konu, html: m.html
      }));
      console.log("bakim-mail: gonderildi - " + m.konu);
    } else console.log("bakim-mail: yeni uyari yok, mail atilmadi");
    // Mail gittikten sonra yaz: gonderim basarisizsa ertesi gun tekrar denenir
    kayit.set("veri", JSON.stringify(durum));
    $app.save(kayit);
  } catch (e) {
    console.log("bakim-mail HATA: " + e);
    $app.logger().error("bakim-mail gonderilemedi", "hata", String(e));
    throw e;
  }
}

module.exports = { calistir: calistir, hesapla: hesapla, motorSicaklik: motorSicaklik };
