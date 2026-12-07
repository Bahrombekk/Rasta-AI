import { useEffect, useState } from "react";
import { Icon, LangButton } from "../shared.jsx";
import { t } from "../i18n.js";
import { ShelfPhoto } from "../components/landing/Compare.jsx";

function target(session, routes) {
  const next = new URLSearchParams(location.search).get("next");
  if (next?.startsWith("/")) {
    try {
      const url = new URL(next, location.origin);
      if (url.origin === location.origin && Object.hasOwn(routes, url.pathname) && url.pathname !== "/login") {
        return url.pathname + url.search;
      }
    } catch { /* Use the role's entry page. */ }
  }
  return session.workspaces ? window.rastaHome(session.user) : "/";
}

export default function Login({ session, routes }) {
  const [reveal, setReveal] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    document.body.classList.add("login-page");
    return () => document.body.classList.remove("login-page");
  }, []);
  useEffect(() => {
    if (session?.user || session?.enabled === false) location.replace(target(session, routes));
  }, [session, routes]);
  async function submit(e) {
    e.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await window.rastaJson("/api/session/login", "POST", Object.fromEntries(new FormData(e.currentTarget)));
      location.replace(target(response, routes));
    } catch (failure) {
      setError(failure.message);
      setPending(false);
    }
  }
  const message = error || (session?.unavailable ? t("Serverga ulanib bo‘lmadi. Keyinroq urinib ko‘ring.") : "");
  return <main className="login-v2">
    <section className="login-v2-hero">
      <a className="logo" href="/"><span className="mark"><Icon name="scan" /></span><span>Rasta AI<small>{t("Savdo nuqtalari uchun AI")}</small></span></a>
      <p className="login-v2-badge">{t("Javon tahlili sun’iy intellekt bilan")}</p>
      <h1>{t("Savdo nuqtalari uchun aqlli yechim")}</h1>
      <p className="login-v2-lead">{t("Javonni suratga oling — mahsulotlar, raqobatchilar ulushi va bo‘sh joylar bir necha soniyada tayyor. Savdo jamoangizni bitta panelda boshqaring.")}</p>
      <div className="login-v2-demo" aria-hidden="true">
        <div className="login-v2-shelf"><ShelfPhoto marked eager /></div>
        <ul className="login-v2-facts">
          <li style={{ "--tone": "var(--teal)" }}><span><Icon name="scan" /></span><div><b>{t("Mahsulotni taniydi")}</b>{t("katalogingiz bo‘yicha")}</div></li>
          <li style={{ "--tone": "var(--signal)" }}><span><Icon name="layers" /></span><div><b>{t("Javondagi ulush")}</b>{t("brendlar kesimida")}</div></li>
          <li style={{ "--tone": "var(--danger)" }}><span><Icon name="alert" /></span><div><b>{t("Bo‘sh joylar")}</b>{t("avtomatik aniqlanadi")}</div></li>
        </ul>
      </div>
      <ul className="login-v2-points">
        {["Javon tahlili", "Mahsulotni tanish", "Analitika", "Tashrif nazorati"].map(point => <li key={point}><Icon name="check-circle" />{t(point)}</li>)}
      </ul>
      <p className="login-v2-copy">© 2026 Rasta AI</p>
    </section>
    <section className="login-v2-card" aria-labelledby="login-title">
      <div className="login-v2-head"><h2 id="login-title">{t("Tizimga kirish")}</h2><LangButton className="login-v2-lang" /></div>
      <p>{t("Kompaniyangiz bergan login va parol bilan kiring.")}</p>
      <form id="login-form" method="post" onSubmit={submit}>
        <div className="login-field">
          <label htmlFor="login-name">{t("Login")}</label>
          <div className="login-v2-input"><Icon name="user" />
            <input className="input" id="login-name" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
              placeholder={t("Foydalanuvchi nomi")} required maxLength={64} aria-describedby="error" /></div>
        </div>
        <div className="login-field">
          <label htmlFor="login-password">{t("Parol")}</label>
          <div className="login-v2-input"><Icon name="lock" />
            <input className="input" id="login-password" name="password" type={reveal ? "text" : "password"}
              autoComplete="current-password" placeholder={t("Parolingiz")} required maxLength={128} aria-describedby="error" />
            <button className="iconbtn" id="toggle-password" type="button"
              aria-label={reveal ? t("Parolni yashirish") : t("Parolni ko‘rsatish")} aria-pressed={reveal} onClick={() => setReveal(value => !value)}>
              <Icon name={reveal ? "eye-off" : "eye"} />
            </button></div>
        </div>
        <div className="login-error" id="error" role="alert" hidden={!message}>{message}</div>
        <button className="login-submit" type="submit" disabled={pending || !session}>
          <Icon name="arrow-right" /><span id="submit-text">{pending ? t("Kirilmoqda…") : t("Kirish")}</span>
        </button>
      </form>
      <p className="login-v2-note"><Icon name="check-circle" />{t("Har bir kompaniya ma’lumotlari alohida va himoyalangan holda saqlanadi.")}</p>
    </section>
  </main>;
}
