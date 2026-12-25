/// Bakım Takip otomatik mailleri. Asıl kod bakim_mail.js içinde.
/// Saatler UTC'dir: 05:00 UTC = 08:00 Türkiye.

// Pazartesi 08:00: haftalık özet (her zaman gider)
cronAdd("bakim-mail-haftalik", "0 5 * * 1", function () {
  require(__hooks + "/bakim_mail.js").calistir(true);
});

// Diğer günler 08:00: sadece yeni yaklaşan ya da yeni geçen bakım varsa gider
cronAdd("bakim-mail-gunluk", "0 5 * * 0,2,3,4,5,6", function () {
  require(__hooks + "/bakim_mail.js").calistir(false);
});
