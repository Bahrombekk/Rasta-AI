// Tashqi sahifa (landing) mazmuni: standart matnlar shu yerda, super admin o'zgartirganlari serverda saqlanadi
// va shu standartlar ustiga qo'yiladi. Tuzilish (bo'limlar soni, kartalar soni) standartdagidek qoladi.
import { lang, scoped } from "./i18n.js";
import landingRu from "./locales/ru/landing.js";

export const t = scoped(landingRu);

const link = (label, href) => ({ label, href });

export const DEFAULTS = {
  nav: {
    links: [link("Mahsulot", "#mahsulot"), link("Yechimlar", "#yechimlar"), link("Imkoniyatlar", "#imkoniyatlar"), link("Demo", "#demo")],
    login: "Kirish", demo: "Demo so‘rash",
  },
  hero: {
    title: "Javoningizda nima bo‘layotganini", accent: "soniyalarda ko‘ring",
    lead: "Agent javonni suratga oladi — Rasta AI mahsulotlarni taniydi, raqobatchilar ulushini hisoblaydi va bo‘sh joylarni belgilaydi. Siz esa faqat qaror qabul qilasiz.",
    primary: link("Bepul sinab ko‘rish", "#demo"), secondary: link("Natijani ko‘rish", "#mahsulot"),
    note: "Yangi mahsulot uchun bitta rasm yetarli · Har bir kompaniya ma’lumotlari alohida saqlanadi",
  },
  compare: {
    show: true, beforeTitle: "Oldin", beforeNote: "Qo‘lda: 25 daqiqa, xatolar bilan",
    afterTitle: "Keyin · Rasta AI", afterNote: "Bir necha soniya · real javonda 98,6% aniqlik",
    stats: [{ value: "152", label: "mahsulot" }, { value: "30", label: "mahsulot turi" }, { value: "4", label: "qator" }],
  },
  trust: {
    // Haqiqiy mijozlar super admin panelida kiritilib, shu blok o'sha yerda yoqiladi.
    show: false, title: "Rasta AI’dan foydalanayotgan kompaniyalar",
    names: ["Kompaniya nomi"],
  },
  app: {
    show: true, badge: "Savdo agentlari va merchandayzerlar uchun", title: "Agent suratga oladi.", accent: "Menejer darhol ko‘radi.",
    lead: "Rasta AI telefonda ilova o‘rnatmasdan, brauzerda ishlaydi va agentning ishini bitta joyga yig‘adi: tashriflar, topshiriqlar, javon rasmi va tovar topshirish. Hisobot esa o‘zi tayyor bo‘ladi.",
    primary: link("Ilovani sinab ko‘rish", "/login"), secondary: link("Demo so‘rash", "#demo"),
    perks: ["Ilova o‘rnatish shart emas", "Rasm yuborilgach natija darhol", "Tovar topshirish qaydi"],
  },
  sides: {
    show: true, eyebrow: "Kimga nima beradi", title: "Bir ilova — ikki tomon uchun foyda",
    lead: "Agent ortiqcha qog‘ozbozlikdan qutuladi, menejer esa taxmin emas, aniq raqamlar bilan ishlaydi.",
    cards: [
      { title: "Agent uchun", items: ["Biriktirilgan do‘konlar va topshiriqlar ro‘yxati", "Bir tugma bilan suratga olish — qolganini AI qiladi",
        "Topshirilgan tovarni tashrif ichida qayd etish", "Admin izohi va qaytarilgan hisobotlar shu yerda"] },
      { title: "Menejer uchun", items: ["Har bir tashrif — rasm, vaqt va izoh bilan", "Javondagi ulush va bo‘sh joylar avtomatik",
        "Hisobotni bir bosishda tasdiqlash yoki qaytarish", "Agentlar reytingi va muddati o‘tgan topshiriqlar"] },
    ],
  },
  panel: {
    show: true, eyebrow: "Menejer uchun", title: "Bitta panel — barcha savdo nuqtalari",
    lead: "Har kuni ertalab qaysi do‘konga e’tibor kerakligini, qaysi agent qaysi do‘konga borganini va brendingiz javonda qanday turganini biling.",
  },
  features: {
    show: true, eyebrow: "Imkoniyatlar", title: "Qo‘lda qilinadigan ishni AI bajaradi",
    cards: [
      { title: "Mahsulotni bir qarashda taniydi", text: "Har bir mahsulot katalogingiz bilan solishtiriladi. Yangi mahsulot qo‘shish uchun bitta rasm kifoya — modelni qayta o‘rgatish yoki kutish shart emas." },
      { title: "Bo‘sh joyni o‘z vaqtida", text: "Tugagan mahsulot va bo‘sh qolgan joy har bir tahlilda belgilanadi — sotuv yo‘qolishidan oldin." },
      { title: "Tashriflar nazorati", text: "Kim qaysi do‘konga borgani, qaysi topshiriq bajarilgani va qancha tovar topshirilgani — bitta ro‘yxatda." },
      { title: "Bir bosishda tasdiqlash", text: "Menejer hisobotni ko‘radi va tasdiqlaydi yoki izoh bilan qaytaradi." },
      { title: "Noma’lum mahsulotlarni guruhlaydi", text: "Katalogda yo‘q mahsulotlar o‘xshashligi bo‘yicha guruhlanadi — bitta bosishda katalogga qo‘shasiz." },
    ],
  },
  day: {
    show: true, eyebrow: "Bir tashrif misolida", title: "Agentning bir kuni — Rasta bilan",
    steps: [
      { time: "09:00", title: "Topshiriqlar tayyor", note: "3 ta do‘kon biriktirilgan" },
      { time: "10:12", title: "Tashrif boshlandi", note: "Yunusobod do‘koni" },
      { time: "10:14", title: "Javon suratga olindi", note: "zona belgilandi" },
      { time: "10:14", title: "AI natija", note: "65 mahsulot · 3 bo‘sh joy" },
      { time: "10:31", title: "Menejer tasdiqladi", note: "izoh: “Bliss qo‘shilsin”" },
    ],
  },
  results: {
    show: true,
    items: [
      // Faqat o'lchangan raqamlar (BENCHMARK.md: real javon sinovi va RTX 5090 dagi tezlik).
      { value: "98,6%", name: "SKU aniqligi", note: "real javon sinovida" }, { value: "~1 s", name: "tahlil vaqti", note: "170 tagacha mahsulotli javon, GPU" },
      { value: "94%", name: "bo‘sh qatorlar topildi", note: "butunlay bo‘sh javon qatorlari" }, { value: "1 rasm", name: "yangi mahsulot uchun", note: "modelni qayta o‘qitmasdan" },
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
      { title: "Mahsulot", links: [link("Javon tahlili", "#mahsulot"), link("Tashriflar", "#ilova"), link("Hisobotlar", "#panel"), link("Imkoniyatlar", "#imkoniyatlar")] },
      { title: "Kompaniya", links: [link("Kimlar uchun", "#yechimlar"), link("Aloqa", "#demo")] },
      { title: "Yordam", links: [link("Tizimga kirish", "/login"), link("Demo so‘rash", "#demo")] },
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

// Ko'rsatish uchun tarjima (faqat Landing.jsx ishlatadi; super admin muharriri o'zbekcha mazmun bilan ishlaydi).
// Admin o'zgartirgan matnlar hozircha faqat o'zbekcha, shuning uchun ruscha mehmon standart matnlarning tarjimasini
// ko'radi. Tuzilish esa saqlangan mazmundan olinadi: ko'rsatish belgilari, havolalar, aloqa, mijozlar nomi, rasmlar.
// Saqlangan matnning o'zi lug'atda bo'lsa (masalan, menyu bandlari boshqa tartibda) — uning tarjimasi olinadi.
const KEEP = new Set(["show", "href", "url", "src", "image"]);
const NEUTRAL = new Set(["value", "time"]); // raqamlar: admin o'zgartirgan bo'lsa — o'zgarishsiz

function localize(current, base, key) {
  if (Array.isArray(current)) return current.map((item, i) => localize(item, Array.isArray(base) ? base[i] : undefined, key));
  if (current && typeof current === "object") {
    return Object.fromEntries(Object.entries(current).map(([name, value]) => [name, localize(value, base?.[name], name)]));
  }
  if (typeof current !== "string" || !current || KEEP.has(key)) return current;
  const own = t(current);
  if (own !== current) return own;
  if (NEUTRAL.has(key) || typeof base !== "string") return current;
  return t(base);
}

export function localizeContent(merged) {
  if (lang === "uz" || !merged) return merged;
  const content = localize(merged, DEFAULTS, "");
  content.contact = { ...merged.contact, place: t(merged.contact.place) };
  content.trust = { ...content.trust, names: merged.trust.names };
  return content;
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
