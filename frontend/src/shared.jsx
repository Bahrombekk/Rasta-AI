import { useEffect, useState } from "react";
import { lang, LANGS, setLang, t } from "./i18n.js";

export function Icon({ name }) {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: window.rastaIconPath(name) }} />;
}

// Joriy rang mavzusi: bir joyda almashtirilsa, sahifadagi hamma tugma yangilanadi.
function useTheme() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  useEffect(() => {
    const sync = () => setTheme(document.documentElement.dataset.theme);
    document.addEventListener("themechange", sync);
    return () => document.removeEventListener("themechange", sync);
  }, []);
  return theme;
}

export function ThemeButton() {
  const theme = useTheme();
  return <button className="iconbtn" type="button" id="theme" aria-label={t("Rang mavzusini almashtirish")}
    onClick={() => window.rastaSetTheme(theme === "dark" ? "light" : "dark")}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>;
}

export function ThemeSwitch() {
  const theme = useTheme();
  return <div className="theme-switch" role="group" aria-label={t("Rang mavzusi")}>
    {[["dark", t("Qorong‘i")], ["light", t("Yorug‘")]].map(([value, label]) => <button key={value} type="button"
      aria-pressed={theme === value} onClick={() => window.rastaSetTheme(value)}>{label}</button>)}
  </div>;
}

// Til: tor joyda (yuqori panel) — bitta tugma keyingi tilga o'tkazadi, menyuda — ikki tugmali tanlov.
export function LangButton({ className = "iconbtn lang-button" }) {
  const next = LANGS[(LANGS.findIndex(([code]) => code === lang) + 1) % LANGS.length];
  return <button className={className} type="button" lang={next[0]} title={next[1]}
    aria-label={t("Tilni almashtirish") + ": " + next[1]} onClick={() => setLang(next[0])}>{next[2]}</button>;
}

export function LangSwitch() {
  return <div className="theme-switch lang-switch" role="group" aria-label={t("Til")}>
    {LANGS.map(([code, label]) => <button key={code} type="button" lang={code}
      aria-pressed={lang === code} onClick={() => setLang(code)}>{label}</button>)}
  </div>;
}

export function useSession() {
  const [session, setSession] = useState(null);
  useEffect(() => {
    let mounted = true;
    window.rastaSession.then(value => { if (mounted) setSession(value); });
    return () => { mounted = false; };
  }, []);
  return session;
}
