// Interfeys tili: o'zbekcha (asl) va ruscha. Kalit — o'zbekcha matnning o'zi, shuning uchun
// tarjimasi yo'q matn o'zbekcha ko'rinadi (sahifa buzilmaydi). Ruscha lug'at locales/ru da.
// {nom} — o'rnini to'ldiriladigan joy: t("{n} ta mahsulot", { n: 5 }).
import ru from "./locales/ru/index.js";

const KEY = "rasta-lang";
export const LANGS = [["uz", "O‘zbekcha", "UZ"], ["ru", "Русский", "RU"]];
const DICTS = { ru };

function stored() {
  try {
    const value = localStorage.getItem(KEY);
    if (value && DICTS[value] || value === "uz") return value;
  } catch { /* brauzer xotirasi yopiq */ }
  return "uz";
}

export const lang = stored();
const dict = DICTS[lang] || null;
document.documentElement.lang = lang;

const fill = (text, vars) => vars ? text.replace(/\{(\w+)\}/g, (all, name) => name in vars ? String(vars[name]) : all) : text;

export function t(text, vars) {
  if (text == null) return text;
  const out = dict && Object.hasOwn(dict, text) ? dict[text] : text;
  return fill(out, vars);
}

// Bo'limga xos tarjimachi: bir xil o'zbekcha so'z joyiga qarab boshqacha tarjima qilinadigan
// bo'lsa (masalan, landingdagi "Mahsulot" — «Продукт», katalogda — «Товар»), bo'lim o'z lug'atini
// umumiydan ustun qo'yadi.
export function scoped(own) {
  if (!dict) return t;
  return (text, vars) => text != null && Object.hasOwn(own, text) ? fill(own[text], vars) : t(text, vars);
}

// Server xabarlari (HTTPException detail): aniq mos kelsa — lug'atdan; ichida o'zgaruvchi bo'lsa
// (masalan, mahsulot nomi) — "{...}" li kalitlar namuna sifatida solishtiriladi.
let patterns = null;
export function tServer(text) {
  if (!dict || typeof text !== "string") return text;
  if (Object.hasOwn(dict, text)) return dict[text];
  patterns ||= Object.keys(dict).filter(key => /\{\w+\}/.test(key)).map(key => {
    const names = [];
    const source = key.split(/(\{\w+\})/).map(part => {
      const m = part.match(/^\{(\w+)\}$/);
      // ochko'z: nom ichida qo'shtirnoq yoki qavs bo'lsa ham oxirgi ajratkichgacha oladi
      if (m) { names.push(m[1]); return "([\\s\\S]*)"; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("");
    return [new RegExp("^" + source + "$"), names, dict[key]];
  });
  for (const [re, names, target] of patterns) {
    const m = text.match(re);
    if (m) return fill(target, Object.fromEntries(names.map((name, i) => [name, m[i + 1]])));
  }
  return text;
}

export function setLang(value) {
  if (value === lang) return;
  try { localStorage.setItem(KEY, value); } catch { /* bu seansda o'zgarmaydi */ }
  location.reload();
}

// Oddiy (React'siz) kontrollerlar ham ishlatadi
window.t = t;
window.tServer = tServer;
window.rastaLang = lang;
window.rastaSetLang = setLang;
