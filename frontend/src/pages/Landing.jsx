import { useEffect, useRef } from "react";
import "../styles/landing.css";
import LIcon from "../components/landing/icons.jsx";
import Compare from "../components/landing/Compare.jsx";
import { Dashboard, Phones } from "../components/landing/Mockups.jsx";

// NAMUNA ma'lumotlar: haqiqiy aloqa manzillari va mijozlar ro'yxati bilan almashtiriladi.
const CONTACT = { place: "Toshkent, O‘zbekiston", email: "hello@rasta.ai", phone: "+998 71 200 00 00", telegram: "" };
const DEMO = "#demo";
const demoMail = `mailto:${CONTACT.email}?subject=${encodeURIComponent("Rasta AI demo")}`;
const telegram = CONTACT.telegram ? "https://t.me/" + CONTACT.telegram : demoMail;

const NAV = [["Mahsulot", "#mahsulot"], ["Yechimlar", "#yechimlar"], ["Tariflar", DEMO], ["Blog", DEMO]];
const TRUST = [["layers", "Sharq", "Ichimliklari"], ["leaf", "Oltin", "Vodiy"], ["drop", "Toza", "Sut"],
  ["flower", "Yashil", "Bog‘"], ["cup", "Nur", "Konditer"], ["sunrise", "Bahor", "Foods"]];
const PERKS = [["wifi-off", "Internetsiz ishlaydi"], ["image", "Rasm sifatini tekshiradi"], ["pin", "GPS bilan tasdiqlaydi"]];
const SIDES = [
  ["user", "green", "Agent uchun", ["Kunlik marshrut va do‘konlar ro‘yxati", "Bir tugma bilan suratga olish — qolganini AI qiladi",
    "Internet bo‘lmasa ham ish to‘xtamaydi", "Admin izohi va qaytarilgan hisobotlar shu yerda"]],
  ["chart", "blue", "Menejer uchun", ["Har bir tashrif — rasm, vaqt va GPS bilan", "Javondagi ulush va bo‘sh joylar avtomatik",
    "Hisobotni bir bosishda tasdiqlash yoki qaytarish", "Agentlar reytingi va muddati o‘tgan topshiriqlar"]],
];
const CHIPS = [["Bliss Apelsin 1L", "96%", "green"], ["Dena Multifrukt", "94%", "green"], ["Bliss Olma 0,5L", "97%", "green"],
  ["Noma’lum mahsulot", "—", "amber"], ["Bliss Shaftoli 1L", "95%", "green"], ["Bo‘sh joy", "2-qator", "red"], ["Rooda Kivi", "92%", "green"]];
const DAY = [
  ["route", "blue", "09:00", "Marshrut tayyor", "5 ta do‘kon, 18 km"],
  ["pin", "violet", "10:12", "Do‘konga keldi", "GPS: 18 m"],
  ["camera", "teal", "10:14", "Javon suratga olindi", "sifat: yaxshi"],
  ["spark", "signal", "10:14", "AI natija", "65 mahsulot · 3 bo‘sh joy"],
  ["check-circle", "green", "10:31", "Menejer tasdiqladi", "izoh: “Bliss qo‘shilsin”"],
];
const RESULTS = [["5×", "tezroq audit", "qo‘lda tekshiruvga nisbatan", true], ["97%", "aniqlik", "mahsulotni tanishda", false],
  ["−40%", "bo‘sh joylar", "pilotning birinchi oyida", true], ["1 kun", "ishga tushirish", "katalog va agentlar bilan", false]];
const FOOTER = [
  ["Mahsulot", [["Javon tahlili", "#mahsulot"], ["Tashriflar", "#ilova"], ["Hisobotlar", "#panel"], ["Mobil ilova", "#ilova"]]],
  ["Kompaniya", [["Biz haqimizda", "#yechimlar"], ["Blog", DEMO], ["Vakansiyalar", DEMO], ["Aloqa", DEMO]]],
  ["Yordam", [["Hujjatlar", DEMO], ["Integratsiya", DEMO], ["Maxfiylik", DEMO], ["Shartlar", DEMO]]],
];

function Logo({ note }) {
  return <a className="l-logo" href="#top">
    <span className="l-mark"><LIcon name="scan" /></span>
    <span>Rasta AI{note && <small>{note}</small>}</span>
  </a>;
}

function Button({ href, icon, primary, small, arrow, children }) {
  const classes = ["l-btn", primary ? "primary" : "secondary", small && "sm"].filter(Boolean).join(" ");
  return <a className={classes} href={href}>
    {icon && <LIcon name={icon} />}{children}{arrow && <LIcon name="arrow-right" />}
  </a>;
}

function Heading({ eyebrow, title, lead, id }) {
  return <header className="l-heading">
    <p className="l-eyebrow">{eyebrow}</p>
    <h2 id={id}>{title}</h2>
    {lead && <p className="l-lead">{lead}</p>}
  </header>;
}

export default function Landing() {
  const drawer = useRef(null);
  useEffect(() => {
    document.title = "Rasta AI — javoningizni soniyalarda tahlil qiling";
    document.body.classList.add("landing-page");
    return () => document.body.classList.remove("landing-page");
  }, []);
  const closeDrawer = () => drawer.current?.close();

  return <div className="landing" id="top">
    <a className="l-skip" href="#main">Asosiy qismga o‘tish</a>
    <header className="l-nav">
      <div className="l-wrap">
        <Logo />
        <nav className="l-nav-links" aria-label="Asosiy menyu">
          {NAV.map(([label, href], i) => <a key={label} href={href} aria-current={i ? undefined : "true"}>{label}</a>)}
        </nav>
        <div className="l-nav-actions">
          <a className="l-nav-login" href="/login">Kirish</a>
          <Button href={DEMO} primary small arrow><span className="l-wide">Demo so‘rash</span><span className="l-narrow">Demo</span></Button>
          <button className="l-burger" type="button" aria-label="Menyuni ochish" aria-haspopup="dialog"
            onClick={() => drawer.current.showModal()}><LIcon name="menu" /></button>
        </div>
      </div>
    </header>
    <dialog className="l-drawer" ref={drawer} aria-label="Menyu" onClick={event => { if (event.target === drawer.current) closeDrawer(); }}>
      <div className="l-drawer-head"><Logo />
        <button className="l-burger" type="button" aria-label="Menyuni yopish" onClick={closeDrawer}><LIcon name="x" /></button></div>
      <nav aria-label="Mobil menyu">
        {NAV.map(([label, href]) => <a key={label} href={href} onClick={closeDrawer}>{label}</a>)}
        <a href="/login">Kirish</a>
      </nav>
      <Button href={DEMO} primary arrow>Demo so‘rash</Button>
    </dialog>

    <main id="main">
      <section className="l-hero" aria-labelledby="hero-title">
        <div className="l-wrap">
          <p className="l-announce"><span>Yangi: mobil ilova oflayn rejimda ishlaydi</span>
            <a href="#ilova">Batafsil<LIcon name="arrow-right" /></a></p>
          <h1 id="hero-title">Javoningizda nima bo‘layotganini <span>soniyalarda ko‘ring</span></h1>
          <p className="l-lead">Agent javonni suratga oladi — Rasta AI mahsulotlarni taniydi, raqobatchilar ulushini hisoblaydi
            va bo‘sh joylarni belgilaydi. Siz esa faqat qaror qabul qilasiz.</p>
          <div className="l-actions">
            <Button href={DEMO} primary arrow>Bepul sinab ko‘rish</Button>
            <Button href="#mahsulot" icon="eye">2 daqiqalik video</Button>
          </div>
          <p className="l-fine">Kredit karta talab qilinmaydi · 30 kun bepul · O‘rnatish 1 kunda</p>
        </div>
      </section>

      <section className="l-section tight" id="mahsulot" aria-label="Oldin va keyin">
        <div className="l-wrap"><Compare /></div>
      </section>

      <section className="l-trust" aria-label="Mijozlar">
        <div className="l-wrap">
          <p>Ichimlik, sut va konditer mahsulotlari ishlab chiqaruvchilari tanlovi</p>
          <ul>{TRUST.map(([icon, bold, rest]) => <li key={bold}><LIcon name={icon} /><b>{bold}</b> {rest}</li>)}</ul>
        </div>
      </section>

      <section className="l-section l-app" id="ilova" aria-labelledby="app-title">
        <div className="l-wrap">
          <div className="l-app-text">
            <p className="l-badge"><i />Savdo agentlari va merchandayzerlar uchun</p>
            <h2 id="app-title">Agent suratga oladi. <span>Menejer darhol ko‘radi.</span></h2>
            <p className="l-lead">Rasta AI mobil ilovasi agentning butun kunini bitta joyga yig‘adi: marshrut, tashriflar, javon rasmi
              va tovar topshirish. Hisobot esa o‘zi tayyor bo‘ladi.</p>
            <div className="l-actions">
              <Button href="/login" primary icon="phone">Ilovani sinab ko‘rish</Button>
              <Button href={DEMO} icon="calendar">Demo so‘rash</Button>
            </div>
            <ul className="l-perks">{PERKS.map(([icon, label]) => <li key={label}><LIcon name={icon} />{label}</li>)}</ul>
          </div>
          <Phones />
        </div>
      </section>

      <section className="l-section" id="yechimlar" aria-labelledby="sides-title">
        <div className="l-wrap">
          <Heading id="sides-title" eyebrow="Kimga nima beradi" title="Bir ilova — ikki tomon uchun foyda"
            lead="Agent ortiqcha qog‘ozbozlikdan qutuladi, menejer esa taxmin emas, aniq raqamlar bilan ishlaydi." />
          <div className="l-sides">
            {SIDES.map(([icon, tone, title, items]) => <article className="l-card" key={title}>
              <h3><span className={"l-tile " + tone}><LIcon name={icon} /></span>{title}</h3>
              <ul className="l-checks">{items.map(item => <li key={item}><LIcon name="check-circle" />{item}</li>)}</ul>
            </article>)}
          </div>
        </div>
      </section>

      <section className="l-section" id="panel" aria-labelledby="panel-title">
        <div className="l-wrap">
          <Heading id="panel-title" eyebrow="Menejer uchun" title="Bitta panel — barcha savdo nuqtalari"
            lead="Har kuni ertalab qaysi do‘konga e’tibor kerakligini, qaysi agent qayerda ekanini va brendingiz javonda qanday turganini biling." />
          <Dashboard />
        </div>
      </section>

      <section className="l-section" id="imkoniyatlar" aria-labelledby="features-title">
        <div className="l-wrap">
          <Heading id="features-title" eyebrow="Imkoniyatlar" title="Qo‘lda qilinadigan ishni AI bajaradi" />
          <div className="l-bento">
            <article className="l-card wide">
              <div className="l-visual chips" aria-hidden="true">
                {CHIPS.map(([name, value, tone]) => <span className={"l-chip " + tone} key={name}><i />{name}<b>{value}</b></span>)}
              </div>
              <span className="l-tile green"><LIcon name="target" /></span>
              <h3>Mahsulotni bir qarashda taniydi</h3>
              <p>Har bir mahsulot katalogingiz bilan solishtiriladi. Yangi mahsulot qo‘shish uchun bitta rasm kifoya — modelni
                qayta o‘rgatish yoki kutish shart emas.</p>
            </article>
            <article className="l-card">
              <div className="l-visual alerts" aria-hidden="true">
                <div><LIcon name="alert" /><span><b>Bliss Apelsin 1L</b>2-qator · tugagan</span></div>
                <div><LIcon name="alert" /><span><b>Dena Shaftoli</b>3-qator · 1 dona qoldi</span></div>
              </div>
              <span className="l-tile red"><LIcon name="alert" /></span>
              <h3>Bo‘sh joyni o‘z vaqtida</h3>
              <p>Tugagan mahsulot haqida darhol xabar oling — sotuv yo‘qolishidan oldin.</p>
            </article>
            <article className="l-card">
              <div className="l-visual map" aria-hidden="true">
                <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice">
                  <path d="M-10 86C60 70 90 96 150 74s96-44 180-30M-10 30c50 12 96-10 150 6s110 40 190 20M70-10c6 40-14 70 10 140M230-10c-14 50 14 80-4 140" />
                </svg>
                <i className="green" style={{ left: "22%", top: "30%" }} /><i className="violet" style={{ left: "48%", top: "22%" }} />
                <i className="amber" style={{ left: "36%", top: "62%" }} /><i className="teal" style={{ left: "70%", top: "50%" }} />
              </div>
              <span className="l-tile violet"><LIcon name="route" /></span>
              <h3>Agentlar qayerda</h3>
              <p>Tashrif, topshiriq va yetkazilgan tovar — xaritada, real vaqtda.</p>
            </article>
            <article className="l-card">
              <div className="l-visual approve" aria-hidden="true">
                <img className="thumb" src="/static/landing/shelf-800.webp" alt="" width="52" height="52" loading="lazy" /><span><b>Yunusobod do‘koni</b>152 mahsulot · 4 qator</span><i className="ok"><LIcon name="check" /></i>
              </div>
              <span className="l-tile amber"><LIcon name="check-circle" /></span>
              <h3>Bir bosishda tasdiqlash</h3>
              <p>Menejer hisobotni ko‘radi va tasdiqlaydi yoki izoh bilan qaytaradi.</p>
            </article>
            <article className="l-card">
              <div className="l-visual offline" aria-hidden="true">
                <LIcon name="wifi-off" /><span><b>Internet yo‘q</b>2 ta audit keyin yuboriladi</span>
              </div>
              <span className="l-tile teal"><LIcon name="phone" /></span>
              <h3>Internetsiz ham ishlaydi</h3>
              <p>Podvaldagi do‘konda ham agent ishini to‘xtatmaydi.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="l-section" id="kun" aria-labelledby="day-title">
        <div className="l-wrap">
          <Heading id="day-title" eyebrow="Real vaqt" title="Agentning bir kuni — Rasta bilan" />
          <ol className="l-day">
            {DAY.map(([icon, tone, time, title, note]) => <li className={tone} key={title}>
              <span className="l-day-dot"><LIcon name={icon} /></span>
              <time>{time}</time><b>{title}</b><small>{note}</small>
            </li>)}
          </ol>
        </div>
      </section>

      <section className="l-section tight" id="natijalar" aria-label="Natijalar">
        <div className="l-wrap">
          <dl className="l-results">
            {RESULTS.map(([value, name, note, signal]) => <div key={name}>
              <dt>{name}{note && <small>{note}</small>}</dt><dd className={signal ? "signal" : undefined}>{value}</dd>
            </div>)}
          </dl>
        </div>
      </section>

      <section className="l-section" id="demo" aria-labelledby="cta-title">
        <div className="l-wrap">
          <div className="l-cta">
            <h2 id="cta-title">Javoningizni bugun tahlil qiling</h2>
            <p className="l-lead">15 daqiqalik demo — o‘z rasmlaringiz bilan. Natijani shu yerning o‘zida ko‘rasiz.</p>
            <div className="l-actions">
              <Button href={demoMail} primary arrow>Demo so‘rash</Button>
              <Button href={telegram} icon="send">Telegram orqali yozish</Button>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer className="l-footer">
      <div className="l-wrap">
        <div className="l-footer-brand">
          <Logo note="Savdo nuqtalari uchun AI" />
          <address>{CONTACT.place}<br /><a href={"mailto:" + CONTACT.email}>{CONTACT.email}</a> ·{" "}
            <a href={"tel:" + CONTACT.phone.replace(/\s/g, "")}>{CONTACT.phone}</a></address>
        </div>
        {FOOTER.map(([title, links]) => <nav key={title} aria-label={title}>
          <h2>{title}</h2>
          {links.map(([label, href]) => <a key={label} href={href}>{label}</a>)}
        </nav>)}
        <div className="l-footer-base">
          <p>© 2026 Rasta AI. Barcha huquqlar himoyalangan.</p>
          <p className="l-langs"><b aria-current="true">O‘zbekcha</b> · <span lang="ru">Русский</span> · <span lang="en">English</span></p>
        </div>
      </div>
    </footer>
  </div>;
}
