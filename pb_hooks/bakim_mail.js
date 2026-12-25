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
    tag: kayitlar("tagler", "", "", ["ad", "unite"], []),
    motor: kayitlar("motor_bakim", "", "-tarih,-created", ["tag", "unite_ad", "tag_ad", "tur", "sonraki_tarih"], [])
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

function mailYaz(haftalik, v, h, yeni, simdi) {
  var gecen = h.liste.filter(function (x) { return x.gecti; }).length, b = function (t) { return '<h3 style="margin:22px 0 6px;font-size:16px;color:#0b4a75">' + t + "</h3>"; };
  var ic = "", konu;
  if (haftalik) {
    var ad = {}; v.kmp.forEach(function (k) { ad[k.id] = k.kod; });
    konu = "Bakım Takip haftalık özet: " + gecen + " geçen, " + (h.liste.length - gecen) + " yaklaşan" + (v.ariza.length ? ", " + v.ariza.length + " açık arıza/not" : "");
    if (v.ariza.length) ic += b("Açık arıza / notlar") + tablo(["Tarih", "Ekipman", "Tür", "Açıklama"], v.ariza.map(function (a) { return [tarih(a.tarih), esc(ad[a.kompresor] || ""), esc(a.tur), esc(a.aciklama)]; }));
    ic += b("Bakımlar") + (h.liste.length ? bakimTablo(h.liste) : "<p>Yaklaşan ya da geçen bakım yok.</p>");
    if (h.eksik.length) ic += b("Bilgisi eksik ekipmanlar") + "<p>" + h.eksik.map(esc).join("<br>") + "</p>";
  } else {
    konu = yeni.length === 1 ? (yeni[0].gecti ? "Bakım geçti: " : "Bakım yaklaşıyor: ") + yeni[0].ad : "Bakım uyarısı: " + yeni.length + " iş";
    ic = bakimTablo(yeni);
  }
  return { konu: konu, html: '<div style="font-family:Arial,sans-serif;color:#1c2733;max-width:680px"><h2 style="margin:0;font-size:20px">Bakım Takip</h2><div style="color:#5b6875;font-size:13px;margin-bottom:12px">' + tarih(simdi) + "</div>" + ic +
    '<p style="color:#5b6875;font-size:12px;margin-top:22px">Bu mail otomatik gönderildi. Hesap, girilen bakım ve sayaç kayıtlarına göredir. <a href="' + BAKIM_URL + '">Bakım Takip\'i aç</a></p></div>' };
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
    if (haftalik || yeni.length) {
      var m = mailYaz(haftalik, v, h, yeni, simdi), meta = $app.settings().meta;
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

module.exports = { calistir: calistir, hesapla: hesapla };
