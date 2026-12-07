import LIcon from "./icons.jsx";
import { t } from "../../landingContent.js";
import { ShelfPhoto } from "./Compare.jsx";

// Mockuplar bezak: ekran o'quvchilardan yashiriladi, ma'nosi yonidagi matnda aytilgan.
const BRANDS = [["Dena", 46, "blue"], ["Bliss", 42, "signal"], [t("Boshqa"), 12, "violet"]];

function Phone({ className, children }) {
  return <div className={"l-phone " + className}>
    <div className="l-phone-screen">
      <div className="l-phone-status"><b>9:41</b><span><LIcon name="wifi" /><i className="l-battery" /></span></div>
      {children}
    </div>
  </div>;
}

export function Phones() {
  return <div className="l-phones" aria-hidden="true">
    <div className="l-phones-glow" />
    <Phone className="left">
      <div className="l-ph-head"><span className="l-ph-btn"><LIcon name="x" /></span>
        <b>{t("Javon rasmi")}</b><small>1 / 3</small></div>
      <div className="l-ph-camera">
        <ShelfPhoto />
        <i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" />
        <span className="l-ph-chip green"><LIcon name="check" />{t("Zona: butun javon")}</span>
      </div>
      <p className="l-ph-hint">{t("Javonni to‘liq kadrga oling")}</p>
      <div className="l-ph-shutter"><span className="l-ph-btn"><LIcon name="image" /></span>
        <span className="l-ph-shot" /><span className="l-ph-btn"><LIcon name="bolt" /></span></div>
    </Phone>

    <Phone className="middle">
      <div className="l-ph-head"><span className="l-ph-btn"><LIcon name="arrow-left" /></span>
        <b>{t("Tahlil natijasi")}<small>{t("Yunusobod do‘koni")}</small></b><span className="l-ph-btn"><LIcon name="download" /></span></div>
      <div className="l-ph-photo"><ShelfPhoto marked /></div>
      <div className="l-ph-stats">
        <span><b>152</b>{t("mahsulot")}</span><span className="signal"><b>30</b>{t("tur")}</span>
        <span><b>4</b>{t("qator")}</span><span className="red"><b>0</b>{t("bo‘sh joy")}</span>
      </div>
      <div className="l-ph-tabs"><b>{t("Brendlar")}</b><span>{t("Mahsulotlar")}</span><span>{t("Bo‘sh joylar")}</span></div>
      <div className="l-ph-bars">
        {BRANDS.map(([name, share, tone]) => <div key={name}>
          <span>{name}</span><i className={tone} style={{ "--w": share * 2 + "%" }} /><b>{share}%</b>
        </div>)}
      </div>
      <div className="l-ph-cta"><LIcon name="send" />{t("Auditni yuborish")}</div>
    </Phone>

    <Phone className="right">
      <div className="l-ph-head"><b>{t("Bugun")}<small>{t("Shanba, 28-noyabr")}</small></b>
</div>
      <div className="l-ph-note"><LIcon name="alert" /><span><b>{t("1 ta hisobot qaytarildi")}</b>{t("Admin izohini ko‘ring")}</span></div>
      <div className="l-ph-progress">
        <i className="l-ring" style={{ "--v": 60 }}><b>3/5</b></i>
        <span><b>{t("Bugungi do‘konlar")}</b>{t("5 tadan 3 tasi bajarildi")}</span>
      </div>
      <div className="l-ph-list">
        <div><i className="done"><LIcon name="check" /></i><span><b>{t("Chilonzor do‘koni")}</b>{t("09:20 · tasdiqlandi")}</span></div>
        <div><i className="done"><LIcon name="check" /></i><span><b>{t("Yunusobod do‘koni")}</b>{t("10:14 · yuborildi")}</span></div>
        <div><i><LIcon name="pin" /></i><span><b>{t("Sergeli do‘koni")}</b>{t("Navbatdagi · fotoaudit")}</span></div>
      </div>
      <div className="l-ph-cta"><LIcon name="camera" />{t("Tashrifni boshlash")}</div>
      <div className="l-ph-nav"><span className="on"><LIcon name="home" /></span><span><LIcon name="route" /></span>
        <span className="main"><LIcon name="camera" /></span><span><LIcon name="report" /></span><span><LIcon name="user" /></span></div>
    </Phone>

    <div className="l-toast"><span><LIcon name="check-circle" /></span>
      <p><b>{t("Audit yuborildi")}</b>{t("Yunusobod do‘koni · 3 s")}</p></div>
  </div>;
}

const KPIS = [
  ["report", "Auditlar", "128", "+12%", "green", "2,14 6,12 10,13 14,9 18,10 22,6 26,7 30,3"],
  ["box", "Mahsulotlar", "4 962", "+8%", "blue", "2,13 6,11 10,12 14,8 18,9 22,7 26,5 30,4"],
  ["target", "Tanish aniqligi", "97,4%", "+0,6", "teal", "2,10 6,9 10,10 14,8 18,8 22,6 26,6 30,5"],
  ["alert", "Bo‘sh joylar", "24", "−5", "amber", "2,4 6,6 10,5 14,8 18,9 22,11 26,12 30,13"],
  ["users", "Faol agentlar", "5 / 6", "bugun", "violet", "2,9 6,8 10,9 14,7 18,8 22,7 26,6 30,6"],
  ["refresh", "Qaytarilgan", "7", "−3", "red", "2,5 6,7 10,6 14,9 18,8 22,11 26,10 30,12"],
];
const MENU = [["chart", "Bosh panel"], ["scan", "Javon tahlili"], ["report", "Hisobotlar"], ["visit", "Tashriflar"],
  ["store", "Do‘konlar"], ["box", "Katalog"], ["users", "Xodimlar"]];
const BARS = [28, 34, 31, 40, 44, 41, 52, 57, 55, 66, 72, 70, 84, 96];
const LEGEND = [["Bliss", "31%", "signal"], ["Dena", "24%", "blue"], ["Micco", "18%", "violet"], ["Boshqalar", "27%", "muted"]];
const FOOT = [["store", "Diqqat talab do‘kon", "Sergeli do‘koni"], ["clock", "Tekshiruv navbati", "4 ta hisobot"],
  ["users", "Eng faol agent", "Aziz K."]];

export function Dashboard() {
  const line = BARS.map((value, i) => `${(i + .5) * 100 / BARS.length},${100 - value * .86 - 8}`).join(" ");
  return <div className="l-browser" aria-hidden="true">
    <div className="l-browser-bar"><i /><i /><i /><span>app.rasta.ai/dashboard</span></div>
    <div className="l-dash"><div className="l-dash-in">
      <aside className="l-dash-side">
        <div className="l-dash-logo"><span className="l-mark"><LIcon name="scan" /></span><b>Rasta AI</b></div>
        <div className="l-dash-org"><LIcon name="building" />{t("Demo korxona")}</div>
        {MENU.map(([icon, label], i) => <div className={i ? "l-dash-link" : "l-dash-link on"} key={label}>
          <LIcon name={icon} />{t(label)}</div>)}
      </aside>
      <div className="l-dash-main">
        <div className="l-dash-top"><span>{t("Bosh sahifa")} / <b>{t("Bosh panel")}</b></span>
          <span className="l-dash-search"><LIcon name="search" />{t("Do‘kon, agent yoki mahsulot")}</span>
          <i className="avatar">AK</i></div>
        <div className="l-dash-title"><div><small>{t("Xayrli tong")}</small><b>{t("Savdo nuqtalari bo‘yicha umumiy holat")}</b></div>
          <span className="l-dash-btn"><LIcon name="calendar" />{t("Oxirgi 30 kun")}</span>
          <span className="l-dash-btn"><LIcon name="download" />{t("Hisobot")}</span>
          <span className="l-dash-btn primary"><LIcon name="scan" />{t("Yangi tahlil")}</span></div>
        <div className="l-dash-kpis">
          {KPIS.map(([icon, label, value, delta, tone, points]) => <div className={"l-dash-kpi " + tone} key={label}>
            <span><i><LIcon name={icon} /></i>{t(label)}</span><b>{value}</b>
            <small>{t(delta)}</small>
            <svg viewBox="0 0 32 16" preserveAspectRatio="none"><polyline points={points} /></svg>
          </div>)}
        </div>
        <div className="l-dash-row">
          <div className="l-dash-card chart">
            <div className="l-dash-card-head"><b>{t("Auditlar dinamikasi")}</b><small>{t("Kunlik auditlar va tasdiqlangan ulush")}</small>
              <span className="l-dash-seg"><b>{t("Kun")}</b><i>{t("Hafta")}</i><i>{t("Oy")}</i></span></div>
            <div className="l-dash-bars">
              {BARS.map((value, i) => <i key={i} style={{ "--h": value + "%" }} />)}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points={line} vectorEffect="non-scaling-stroke" /></svg>
            </div>
          </div>
          <div className="l-dash-card brands">
            <div className="l-dash-card-head"><b>{t("Brendlar ulushi")}</b><small>{t("Javondagi joy bo‘yicha")}</small></div>
            <div className="l-dash-donut"><i><b>4 962</b>{t("mahsulot")}</i>
              <ul>{LEGEND.map(([name, share, tone]) => <li key={name}><i className={tone} />{t(name)}<b>{share}</b></li>)}</ul></div>
            <div className="l-dash-fill"><span>{t("Javon to‘liqligi")}<b>78,6%</b></span><i /></div>
          </div>
        </div>
        <div className="l-dash-row foot">
          {FOOT.map(([icon, label, value]) => <div className="l-dash-card" key={label}>
            <i><LIcon name={icon} /></i><span>{t(label)}<b>{t(value)}</b></span></div>)}
        </div>
      </div>
    </div></div>
  </div>;
}
