// Tashqi sahifa (landing) mazmuni: standart matnlar shu yerda, super admin o'zgartirganlari serverda saqlanadi
// va shu standartlar ustiga qo'yiladi. Tuzilish (bo'limlar soni, kartalar soni) standartdagidek qoladi.
const link = (label, href) => ({ label, href });

export const DEFAULTS = {
  nav: {
    links: [link("Mahsulot", "#mahsulot"), link("Yechimlar", "#yechimlar"), link("Tariflar", "#demo"), link("Blog", "#demo")],
    login: "Kirish", demo: "Demo so‘rash",
  },
  hero: {
    title: "Javoningizda nima bo‘layotganini", accent: "soniyalarda ko‘ring",
    lead: "Agent javonni suratga oladi — Rasta AI mahsulotlarni taniydi, raqobatchilar ulushini hisoblaydi va bo‘sh joylarni belgilaydi. Siz esa faqat qaror qabul qilasiz.",
    primary: link("Bepul sinab ko‘rish", "#demo"), secondary: link("2 daqiqalik video", "#mahsulot"),
    note: "Kredit karta talab qilinmaydi · 30 kun bepul · O‘rnatish 1 kunda",
  },
  compare: {
    show: true, beforeTitle: "Oldin", beforeNote: "Qo‘lda: 25 daqiqa, xatolar bilan",
    afterTitle: "Keyin · Rasta AI", afterNote: "3 soniya, 97% aniqlik",
    stats: [{ value: "152", label: "mahsulot" }, { value: "30", label: "mahsulot turi" }, { value: "4", label: "qator" }],
  },
  trust: {
    show: true, title: "Ichimlik, sut va konditer mahsulotlari ishlab chiqaruvchilari tanlovi",
    names: ["Sharq Ichimliklari", "Oltin Vodiy", "Toza Sut", "Yashil Bog‘", "Nur Konditer", "Bahor Foods"],
  },
  app: {
    show: true, badge: "Savdo agentlari va merchandayzerlar uchun", title: "Agent suratga oladi.", accent: "Menejer darhol ko‘radi.",
    lead: "Rasta AI mobil ilovasi agentning butun kunini bitta joyga yig‘adi: marshrut, tashriflar, javon rasmi va tovar topshirish. Hisobot esa o‘zi tayyor bo‘ladi.",
    primary: link("Ilovani sinab ko‘rish", "/login"), secondary: link("Demo so‘rash", "#demo"),
    perks: ["Internetsiz ishlaydi", "Rasm sifatini tekshiradi", "GPS bilan tasdiqlaydi"],
  },
  sides: {
    show: true, eyebrow: "Kimga nima beradi", title: "Bir ilova — ikki tomon uchun foyda",
    lead: "Agent ortiqcha qog‘ozbozlikdan qutuladi, menejer esa taxmin emas, aniq raqamlar bilan ishlaydi.",
    cards: [
      { title: "Agent uchun", items: ["Kunlik marshrut va do‘konlar ro‘yxati", "Bir tugma bilan suratga olish — qolganini AI qiladi",
        "Internet bo‘lmasa ham ish to‘xtamaydi", "Admin izohi va qaytarilgan hisobotlar shu yerda"] },
      { title: "Menejer uchun", items: ["Har bir tashrif — rasm, vaqt va GPS bilan", "Javondagi ulush va bo‘sh joylar avtomatik",
        "Hisobotni bir bosishda tasdiqlash yoki qaytarish", "Agentlar reytingi va muddati o‘tgan topshiriqlar"] },
    ],
  },
  panel: {
    show: true, eyebrow: "Menejer uchun", title: "Bitta panel — barcha savdo nuqtalari",
    lead: "Har kuni ertalab qaysi do‘konga e’tibor kerakligini, qaysi agent qayerda ekanini va brendingiz javonda qanday turganini biling.",
  },
  features: {
    show: true, eyebrow: "Imkoniyatlar", title: "Qo‘lda qilinadigan ishni AI bajaradi",
    cards: [
      { title: "Mahsulotni bir qarashda taniydi", text: "Har bir mahsulot katalogingiz bilan solishtiriladi. Yangi mahsulot qo‘shish uchun bitta rasm kifoya — modelni qayta o‘rgatish yoki kutish shart emas." },
      { title: "Bo‘sh joyni o‘z vaqtida", text: "Tugagan mahsulot haqida darhol xabar oling — sotuv yo‘qolishidan oldin." },
      { title: "Agentlar qayerda", text: "Tashrif, topshiriq va yetkazilgan tovar — xaritada, real vaqtda." },
      { title: "Bir bosishda tasdiqlash", text: "Menejer hisobotni ko‘radi va tasdiqlaydi yoki izoh bilan qaytaradi." },
      { title: "Internetsiz ham ishlaydi", text: "Podvaldagi do‘konda ham agent ishini to‘xtatmaydi." },
    ],
  },
  day: {
    show: true, eyebrow: "Real vaqt", title: "Agentning bir kuni — Rasta bilan",
    steps: [
      { time: "09:00", title: "Marshrut tayyor", note: "5 ta do‘kon, 18 km" },
      { time: "10:12", title: "Do‘konga keldi", note: "GPS: 18 m" },
      { time: "10:14", title: "Javon suratga olindi", note: "sifat: yaxshi" },
      { time: "10:14", title: "AI natija", note: "65 mahsulot · 3 bo‘sh joy" },
      { time: "10:31", title: "Menejer tasdiqladi", note: "izoh: “Bliss qo‘shilsin”" },
    ],
  },
  results: {
    show: true,
    items: [
      { value: "5×", name: "tezroq audit", note: "qo‘lda tekshiruvga nisbatan" }, { value: "97%", name: "aniqlik", note: "mahsulotni tanishda" },
      { value: "−40%", name: "bo‘sh joylar", note: "pilotning birinchi oyida" }, { value: "1 kun", name: "ishga tushirish", note: "katalog va agentlar bilan" },
    ],
  },
  cta: {
    show: true, title: "Javoningizni bugun tahlil qiling",
    lead: "15 daqiqalik demo — o‘z rasmlaringiz bilan. Natijani shu yerning o‘zida ko‘rasiz.",
    primary: "Demo so‘rash", secondary: "Telegram orqali yozish",
  },
  contact: { place: "Toshkent, O‘zbekiston", email: "hello@rasta.ai", phone: "+998 71 200 00 00", telegram: "" },
  footer: {
    tagline: "Savdo nuqtalari uchun AI", copyright: "© 2026 Rasta AI. Barcha huquqlar himoyalangan.",
    columns: [
      { title: "Mahsulot", links: [link("Javon tahlili", "#mahsulot"), link("Tashriflar", "#ilova"), link("Hisobotlar", "#panel"), link("Mobil ilova", "#ilova")] },
      { title: "Kompaniya", links: [link("Biz haqimizda", "#yechimlar"), link("Blog", "#demo"), link("Vakansiyalar", "#demo"), link("Aloqa", "#demo")] },
      { title: "Yordam", links: [link("Hujjatlar", "#demo"), link("Integratsiya", "#demo"), link("Maxfiylik", "#demo"), link("Shartlar", "#demo")] },
    ],
  },
};

// Erkin uzunlikdagi ro'yxatlar: saqlangani butunicha olinadi. Qolgan ro'yxatlarda elementlar soni standartdagidek.
const FREE = new Set(["nav.links", "trust.names", "app.perks", "sides.cards.0.items", "sides.cards.1.items",
  "footer.columns.0.links", "footer.columns.1.links", "footer.columns.2.links"]);

export function mergeContent(saved, base = DEFAULTS, path = "") {
  if (Array.isArray(base)) {
    if (!Array.isArray(saved)) return base;
    if (FREE.has(path)) return saved.filter(item => item != null).map(item => mergeContent(item, base[0], path + ".0"));
    return base.map((item, i) => mergeContent(saved[i], item, `${path}.${i}`));
  }
  if (base && typeof base === "object") {
    const source = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    return Object.fromEntries(Object.keys(base).map(key => [key, mergeContent(source[key], base[key], path ? `${path}.${key}` : key)]));
  }
  return typeof saved === typeof base ? saved : base;
}

// Havola manzili: faqat sahifa ichidagi langar, ichki yo'l, https, pochta va telefon.
export const safeHref = value => /^(#|\/(?!\/)|https:\/\/|mailto:|tel:)/.test(value || "") ? value : "#";

let pending;
// Serverdan saqlangan mazmun; javob kechiksa yoki xato bo'lsa — standart matnlar.
export function loadContent() {
  pending ||= Promise.race([
    fetch("/api/landing", { headers: { Accept: "application/json" } }).then(response => response.ok ? response.json() : null)
      .then(data => data?.content || null).catch(() => null),
    new Promise(resolve => setTimeout(resolve, 1500, null)),
  ]);
  return pending;
}
