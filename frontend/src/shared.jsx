import { useEffect, useState } from "react";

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
  return <button className="iconbtn" type="button" id="theme" aria-label="Rang mavzusini almashtirish"
    onClick={() => window.rastaSetTheme(theme === "dark" ? "light" : "dark")}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>;
}

export function ThemeSwitch() {
  const theme = useTheme();
  return <div className="theme-switch" role="group" aria-label="Rang mavzusi">
    {[["dark", "Qorong‘i"], ["light", "Yorug‘"]].map(([value, label]) => <button key={value} type="button"
      aria-pressed={theme === value} onClick={() => window.rastaSetTheme(value)}>{label}</button>)}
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
