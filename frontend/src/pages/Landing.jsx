import { useEffect, useRef, useState } from "react";
import "../styles/landing.css";
import LIcon from "../components/landing/icons.jsx";
import Compare from "../components/landing/Compare.jsx";
import { Dashboard, Phones } from "../components/landing/Mockups.jsx";
import { loadContent, localizeContent, mergeContent, safeHref, t } from "../landingContent.js";
import { tServer } from "../i18n.js";
import { LangButton } from "../shared.jsx";

// Matnlar landingContent.js da (standart) va serverda (super admin o'zgartirgani); bu yerda — faqat bezak qismlar.
const TRUST_ICONS = ["layers", "leaf", "drop", "flower", "cup", "sunrise"];
const PERK_ICONS = ["phone", "image", "box"];
const SIDE_LOOKS = [["user", "green"], ["chart", "blue"]];
const DAY_LOOKS = [["report", "blue"], ["store", "violet"], ["camera", "teal"], ["spark", "signal"], ["check-circle", "green"]];
const FEATURE_TILES = [["target", "green"], ["alert", "red"], ["visit", "violet"], ["check-circle", "amber"], ["layers", "teal"]];
const CHIPS = [["Bliss Apelsin 1L", "96%", "green"], ["Dena Multifrukt", "94%", "green"], ["Bliss Olma 0,5L", "97%", "green"],
  ["Noma’lum mahsulot", "—", "amber"], ["Bliss Shaftoli 1L", "95%", "green"], ["Bo‘sh joy", "2-qator", "red"], ["Dena Olma 1L", "92%", "green"]];

function Logo({ note }) {
  return <a className="l-logo" href="#top">
    <span className="l-mark"><LIcon name="scan" /></span>
    <span>Rasta AI{note && <small>{note}</small>}</span>
  </a>;
}

function Button({ href, icon, primary, small, arrow, children }) {
  const classes = ["l-btn", primary ? "primary" : "secondary", small && "sm"].filter(Boolean).join(" ");
  return <a className={classes} href={safeHref(href)}>
    {icon && <LIcon name={icon} />}{children}{arrow && <LIcon name="arrow-right" />}
  </a>;
}

function Heading({ eyebrow, title, lead, id }) {
  return <header className="l-heading">
    {eyebrow && <p className="l-eyebrow">{eyebrow}</p>}
    <h2 id={id}>{title}</h2>
    {lead && <p className="l-lead">{lead}</p>}
  </header>;
}

// Imkoniyat kartalarining tepasidagi kichik ko'rgazmalar (bezak): tartib bo'yicha beshta kartaga mos.
const VISUALS = [
  <div className="l-visual chips" aria-hidden="true">
    {CHIPS.map(([name, value, tone]) => <span className={"l-chip " + tone} key={name}><i />{t(name)}<b>{t(value)}</b></span>)}
  </div>,
  <div className="l-visual alerts" aria-hidden="true">
    <div><LIcon name="alert" /><span><b>{t("Bliss Apelsin 1L")}</b>{t("2-qator · tugagan")}</span></div>
    <div><LIcon name="alert" /><span><b>{t("Dena Shaftoli")}</b>{t("3-qator · 1 dona qoldi")}</span></div>
  </div>,
  <div className="l-visual alerts visits" aria-hidden="true">
    <div><LIcon name="check-circle" /><span><b>{t("Chilonzor do‘koni")}</b>{t("Fotoaudit tasdiqlandi · 40 dona topshirildi")}</span></div>
    <div><LIcon name="visit" /><span><b>{t("Yunusobod do‘koni")}</b>{t("Tashrif davom etmoqda · 1/2 topshiriq")}</span></div>
  </div>,
  <div className="l-visual approve" aria-hidden="true">
    <img className="thumb" src="/static/landing/shelf-800.webp" alt="" width="52" height="52" loading="lazy" />
    <span><b>{t("Yunusobod do‘koni")}</b>{t("152 mahsulot · 4 qator")}</span><i className="ok"><LIcon name="check" /></i>
  </div>,
  <div className="l-visual unknown" aria-hidden="true">
    <LIcon name="layers" /><span><b>{t("Noma’lum guruh · 6 ta o‘xshash")}</b>{t("Katalogga qo‘shish")}</span>
  </div>,
];

// "Demo so'rash": so'rov serverga yoziladi, super admin uni "Landing sahifa" bo'limida ko'radi.
function DemoForm({ submit }) {
  const [state, setState] = useState({ status: "idle", error: "" });
  async function send(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setState({ status: "sending", error: "" });
    try {
      const response = await fetch("/api/demo-requests", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Rasta-Request": "1" }, body: JSON.stringify(values),
      });
      if (!response.ok) {
        const detail = (await response.json().catch(() => ({}))).detail;
        throw new Error(response.status === 422 ? t("Ism va telefon raqamini to‘g‘ri kiriting.")
          : typeof detail === "string" ? tServer(detail) : t("So‘rov yuborilmadi. Birozdan keyin qayta urinib ko‘ring."));
      }
      form.reset();
      setState({ status: "sent", error: "" });
    } catch (error) {
      setState({ status: "idle", error: error.message === "Failed to fetch" ? t("Internet aloqasini tekshiring.") : error.message });
    }
  }
  if (state.status === "sent") return <div className="l-demo-done" role="status">
    <LIcon name="check-circle" /><div><b>{t("Rahmat! So‘rovingiz qabul qilindi.")}</b>{t("Tez orada siz bilan bog‘lanamiz.")}</div>
  </div>;
  return <form className="l-demo" onSubmit={send}>
    <label><span>{t("Ismingiz")}</span><input name="name" required minLength={2} maxLength={80} autoComplete="name" /></label>
    <label><span>{t("Telefon")}</span><input name="phone" type="tel" required minLength={7} maxLength={30} pattern="\+?[0-9 \(\)\-]{7,30}"
      placeholder="+998 90 123 45 67" autoComplete="tel" /></label>
    <label className="wide"><span>{t("Kompaniya")} <small>{t("(ixtiyoriy)")}</small></span><input name="company" maxLength={120} autoComplete="organization" /></label>
    <label className="wide"><span>{t("Izoh")} <small>{t("(ixtiyoriy)")}</small></span><textarea name="message" rows={3} maxLength={600}
      placeholder={t("Nechta do‘kon, qaysi mahsulotlar…")} /></label>
    <label className="l-demo-trap" aria-hidden="true">{t("Veb-sayt")}<input name="website" tabIndex={-1} autoComplete="off" /></label>
    {state.error && <p className="l-demo-error wide" role="alert">{state.error}</p>}
    <button className="l-btn primary wide" type="submit" disabled={state.status === "sending"}>
      {state.status === "sending" ? t("Yuborilmoqda…") : submit}<LIcon name="arrow-right" /></button>
  </form>;
}

export default function Landing() {
  const drawer = useRef(null);
  const [content, setContent] = useState(null);
  useEffect(() => {
    let active = true;
    loadContent().then(saved => { if (active) setContent(localizeContent(mergeContent(saved))); });
    document.title = t("Rasta AI — javoningizni soniyalarda tahlil qiling");
    document.body.classList.add("landing-page");
    return () => { active = false; document.body.classList.remove("landing-page"); };
  }, []);
  const closeDrawer = () => drawer.current?.close();
  if (!content) return <div className="landing" aria-busy="true" />;

  const { nav, hero, compare, trust, app, sides, panel, features, day, results, cta, contact, footer } = content;
  const mail = contact.email ? `mailto:${contact.email}?subject=${encodeURIComponent("Rasta AI demo")}` : "";
  const phone = contact.phone ? "tel:" + contact.phone.replace(/[^+\d]/g, "") : "";
  const telegram = /^[A-Za-z0-9_]{3,64}$/.test(contact.telegram) ? "https://t.me/" + contact.telegram : "";

  return <div className="landing" id="top">
    <a className="l-skip" href="#main">{t("Asosiy qismga o‘tish")}</a>
    <header className="l-nav">
      <div className="l-wrap">
        <Logo />
        <nav className="l-nav-links" aria-label={t("Asosiy menyu")}>
          {nav.links.map(({ label, href }, i) => <a key={label + i} href={safeHref(href)} aria-current={i ? undefined : "true"}>{label}</a>)}
        </nav>
        <div className="l-nav-actions">
          <LangButton className="l-lang" />
          <a className="l-nav-login" href="/login">{nav.login}</a>
          <Button href="#demo" primary small arrow><span className="l-wide">{nav.demo}</span><span className="l-narrow">{t("Demo")}</span></Button>
          <button className="l-burger" type="button" aria-label={t("Menyuni ochish")} aria-haspopup="dialog"
            onClick={() => drawer.current.showModal()}><LIcon name="menu" /></button>
        </div>
      </div>
    </header>
    <dialog className="l-drawer" ref={drawer} aria-label={t("Menyu")} onClick={event => { if (event.target === drawer.current) closeDrawer(); }}>
      <div className="l-drawer-head"><Logo />
        <button className="l-burger" type="button" aria-label={t("Menyuni yopish")} onClick={closeDrawer}><LIcon name="x" /></button></div>
      <nav aria-label={t("Mobil menyu")}>
        {nav.links.map(({ label, href }, i) => <a key={label + i} href={safeHref(href)} onClick={closeDrawer}>{label}</a>)}
        <a href="/login">{nav.login}</a>
      </nav>
      <Button href="#demo" primary arrow>{nav.demo}</Button>
    </dialog>

    <main id="main">
      <section className="l-hero" aria-labelledby="hero-title">
        <div className="l-wrap">
          <h1 id="hero-title">{hero.title} <span>{hero.accent}</span></h1>
          <p className="l-lead">{hero.lead}</p>
          <div className="l-actions">
            {hero.primary.label && <Button href={hero.primary.href} primary arrow>{hero.primary.label}</Button>}
            {hero.secondary.label && <Button href={hero.secondary.href} icon="eye">{hero.secondary.label}</Button>}
          </div>
          {hero.note && <p className="l-fine">{hero.note}</p>}
        </div>
      </section>

      {compare.show && <section className="l-section tight" id="mahsulot" aria-label={t("Oldin va keyin")}>
        <div className="l-wrap"><Compare text={compare} /></div>
      </section>}

      {trust.show && trust.names.length > 0 && <section className="l-trust" aria-label={t("Mijozlar")}>
        <div className="l-wrap">
          <p>{trust.title}</p>
          <ul>{trust.names.map((name, i) => {
            const [first, ...rest] = name.split(" ");
            return <li key={name + i}><LIcon name={TRUST_ICONS[i % TRUST_ICONS.length]} /><b>{first}</b> {rest.join(" ")}</li>;
          })}</ul>
        </div>
      </section>}

      {app.show && <section className="l-section l-app" id="ilova" aria-labelledby="app-title">
        <div className="l-wrap">
          <div className="l-app-text">
            {app.badge && <p className="l-badge"><i />{app.badge}</p>}
            <h2 id="app-title">{app.title} <span>{app.accent}</span></h2>
            <p className="l-lead">{app.lead}</p>
            <div className="l-actions">
              {app.primary.label && <Button href={app.primary.href} primary icon="phone">{app.primary.label}</Button>}
              {app.secondary.label && <Button href={app.secondary.href} icon="calendar">{app.secondary.label}</Button>}
            </div>
            <ul className="l-perks">{app.perks.map((label, i) => <li key={label + i}><LIcon name={PERK_ICONS[i % PERK_ICONS.length]} />{label}</li>)}</ul>
          </div>
          <Phones />
        </div>
      </section>}

      {sides.show && <section className="l-section" id="yechimlar" aria-labelledby="sides-title">
        <div className="l-wrap">
          <Heading id="sides-title" eyebrow={sides.eyebrow} title={sides.title} lead={sides.lead} />
          <div className="l-sides">
            {sides.cards.map(({ title, items }, i) => <article className="l-card" key={i}>
              <h3><span className={"l-tile " + SIDE_LOOKS[i][1]}><LIcon name={SIDE_LOOKS[i][0]} /></span>{title}</h3>
              <ul className="l-checks">{items.map((item, n) => <li key={item + n}><LIcon name="check-circle" />{item}</li>)}</ul>
            </article>)}
          </div>
        </div>
      </section>}

      {panel.show && <section className="l-section" id="panel" aria-labelledby="panel-title">
        <div className="l-wrap">
          <Heading id="panel-title" eyebrow={panel.eyebrow} title={panel.title} lead={panel.lead} />
          <Dashboard />
        </div>
      </section>}

      {features.show && <section className="l-section" id="imkoniyatlar" aria-labelledby="features-title">
        <div className="l-wrap">
          <Heading id="features-title" eyebrow={features.eyebrow} title={features.title} />
          <div className="l-bento">
            {features.cards.map(({ title, text }, i) => <article className={i ? "l-card" : "l-card wide"} key={i}>
              {VISUALS[i]}
              <span className={"l-tile " + FEATURE_TILES[i][1]}><LIcon name={FEATURE_TILES[i][0]} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>)}
          </div>
        </div>
      </section>}

      {day.show && <section className="l-section" id="kun" aria-labelledby="day-title">
        <div className="l-wrap">
          <Heading id="day-title" eyebrow={day.eyebrow} title={day.title} />
          <ol className="l-day">
            {day.steps.map(({ time, title, note }, i) => <li className={DAY_LOOKS[i][1]} key={i}>
              <span className="l-day-dot"><LIcon name={DAY_LOOKS[i][0]} /></span>
              <time>{time}</time><b>{title}</b><small>{note}</small>
            </li>)}
          </ol>
        </div>
      </section>}

      {results.show && <section className="l-section tight" id="natijalar" aria-label={t("Natijalar")}>
        <div className="l-wrap">
          <dl className="l-results">
            {results.items.map(({ value, name, note }, i) => <div key={i}>
              <dt>{name}{note && <small>{note}</small>}</dt><dd className={i % 2 ? undefined : "signal"}>{value}</dd>
            </div>)}
          </dl>
        </div>
      </section>}

      {/* Demo formasi doim bor: menyu va bosh qismdagi "Demo so'rash" tugmalari shu yerga olib keladi. */}
      <section className="l-section" id="demo" aria-labelledby="cta-title">
        <div className="l-wrap">
          <div className="l-cta">
            <h2 id="cta-title">{cta.title}</h2>
            <p className="l-lead">{cta.lead}</p>
            <DemoForm submit={cta.primary || t("Demo so‘rash")} />
            {(telegram || phone || mail) && <p className="l-cta-contacts">
              {t("Yoki to‘g‘ridan-to‘g‘ri:")}
              {telegram && <a href={telegram}><LIcon name="send" />{cta.secondary || "Telegram"}</a>}
              {phone && <a href={phone}><LIcon name="phone" />{contact.phone}</a>}
              {mail && <a href={mail}>{contact.email}</a>}
            </p>}
          </div>
        </div>
      </section>
    </main>

    <footer className="l-footer">
      <div className="l-wrap">
        <div className="l-footer-brand">
          <Logo note={footer.tagline} />
          <address>{contact.place}{contact.place && (contact.email || contact.phone) && <br />}
            {contact.email && <a href={"mailto:" + contact.email}>{contact.email}</a>}
            {contact.email && contact.phone && " · "}
            {contact.phone && <a href={phone}>{contact.phone}</a>}</address>
        </div>
        {footer.columns.map(({ title, links }, i) => <nav key={i} aria-label={title}>
          <h2>{title}</h2>
          {links.map(({ label, href }, n) => <a key={label + n} href={safeHref(href)}>{label}</a>)}
        </nav>)}
        <div className="l-footer-base">
          <p>{footer.copyright}</p>
        </div>
      </div>
    </footer>
  </div>;
}
