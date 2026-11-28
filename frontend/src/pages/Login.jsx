import { useEffect, useState } from "react";
import { Icon } from "../shared.jsx";
import { Shelf } from "../components/landing/Compare.jsx";

const SHELF = ["ooyyy_oo", "ggbbggrr", "yyoorr_b"];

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
  const message = error || (session?.unavailable ? "Serverga ulanib bo‘lmadi. Keyinroq urinib ko‘ring." : "");
  return <main className="login-v2">
    <section className="login-v2-hero">
      <a className="logo" href="/"><span className="mark"><Icon name="scan" /></span><span>Rasta AI<small>Savdo nuqtalari uchun AI</small></span></a>
      <p className="login-v2-badge">Javon tahlili sun’iy intellekt bilan</p>
      <h1>Savdo nuqtalari uchun aqlli yechim</h1>
      <p className="login-v2-lead">Javonni suratga oling — mahsulotlar, raqobatchilar ulushi va bo‘sh joylar bir necha soniyada tayyor.
        Savdo jamoangizni bitta panelda boshqaring.</p>
      <div className="login-v2-demo" aria-hidden="true">
        <div className="login-v2-shelf"><Shelf rows={SHELF} marked /></div>
        <ul className="login-v2-facts">
          <li style={{ "--tone": "var(--teal)" }}><span><Icon name="scan" /></span><div><b>Mahsulotni taniydi</b>katalogingiz bo‘yicha</div></li>
          <li style={{ "--tone": "var(--signal)" }}><span><Icon name="layers" /></span><div><b>Javondagi ulush</b>brendlar kesimida</div></li>
          <li style={{ "--tone": "var(--danger)" }}><span><Icon name="alert" /></span><div><b>Bo‘sh joylar</b>avtomatik aniqlanadi</div></li>
        </ul>
      </div>
      <ul className="login-v2-points">
        {["Javon tahlili", "Mahsulotni tanish", "Analitika", "Tashrif nazorati"].map(point => <li key={point}><Icon name="check-circle" />{point}</li>)}
      </ul>
      <p className="login-v2-copy">© 2026 Rasta AI</p>
    </section>
    <section className="login-v2-card" aria-labelledby="login-title">
      <h2 id="login-title">Tizimga kirish</h2>
      <p>Kompaniyangiz bergan login va parol bilan kiring.</p>
      <form id="login-form" method="post" onSubmit={submit}>
        <div className="login-field">
          <label htmlFor="login-name">Login</label>
          <div className="login-v2-input"><Icon name="user" />
            <input className="input" id="login-name" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
              placeholder="Foydalanuvchi nomi" required maxLength={64} aria-describedby="error" /></div>
        </div>
        <div className="login-field">
          <label htmlFor="login-password">Parol</label>
          <div className="login-v2-input"><Icon name="lock" />
            <input className="input" id="login-password" name="password" type={reveal ? "text" : "password"}
              autoComplete="current-password" placeholder="Parolingiz" required maxLength={128} aria-describedby="error" />
            <button className="iconbtn" id="toggle-password" type="button"
              aria-label={reveal ? "Parolni yashirish" : "Parolni ko‘rsatish"} aria-pressed={reveal} onClick={() => setReveal(value => !value)}>
              <Icon name={reveal ? "eye-off" : "eye"} />
            </button></div>
        </div>
        <div className="login-error" id="error" role="alert" hidden={!message}>{message}</div>
        <button className="login-submit" type="submit" disabled={pending || !session}>
          <Icon name="arrow-right" /><span id="submit-text">{pending ? "Kirilmoqda…" : "Kirish"}</span>
        </button>
      </form>
      <p className="login-v2-note"><Icon name="check-circle" />Har bir kompaniya ma’lumotlari alohida va himoyalangan holda saqlanadi.</p>
    </section>
  </main>;
}
