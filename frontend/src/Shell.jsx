import { useRef, useState } from "react";
import { Icon, LangButton, LangSwitch, ThemeButton, ThemeSwitch } from "./shared.jsx";
import { t } from "./i18n.js";

const links = {
  analysis: ["/", "scan", t("Javon tahlili")],
  catalog: ["/admin", "box", t("Katalog")],
  team: ["/team", "users", t("Jamoa")],
  organizations: ["/organizations", "building", t("Korxonalar")],
  platform: ["/platform", "chart", t("Platforma statistikasi")],
  site: ["/site", "image", t("Landing sahifa")],
  dashboard: ["/dashboard", "home", t("Bosh panel")],
  field: ["/field", "route", t("Tashriflar")],
  reports: ["/reports", "report", t("Hisobotlar")],
  stores: ["/stores", "store", t("Do‘konlar")],
  members: ["/members", "users", t("Xodimlar")],
};
const workspaceMenus = {
  super_admin: ["platform", "organizations", "catalog", "site"],
  org_admin: ["dashboard", "field", "analysis", "reports", "catalog", "stores", "members"],
  operator: ["field", "analysis", "reports"],
};
// Telefondagi pastki menyu (v2): ikki sahifa, markazda asosiy amal, yana bir sahifa va «Menyu».
// [kalit, manzil, ikon, nom]; uchinchisi — markaziy tugma.
const mobileTabs = {
  org_admin: [["dashboard", "/dashboard", "home", t("Panel")], ["queue", "/reports?status=submitted", "check-circle", t("Navbat")],
    ["analysis", "/", "scan", t("Javon tahlili")], ["field", "/field", "route", t("Tashriflar")]],
  operator: [["field", "/field", "home", t("Bugun")], ["reports", "/reports", "report", t("Hisobotlar")],
    ["analysis", "/", "camera", t("Javonni suratga olish")], ["account", "/account", "user", t("Profil")]],
  super_admin: [["platform", "/platform", "chart", t("Panel")], ["organizations", "/organizations", "building", t("Korxonalar")],
    ["create", "/organizations?create=1", "plus", t("Korxona yaratish")], ["catalog", "/admin", "box", t("Katalog")]],
};
// Yon menyudagi bo'limlar (v2): sarlavha va unga kiradigan sahifalar. Menyuda yo'q sahifa ko'rsatilmaydi.
const groups = [
  [t("Asosiy"), ["dashboard", "platform", "analysis", "reports"]],
  [t("Savdo nuqtalari"), ["field", "stores", "organizations"]],
  [t("Boshqaruv"), ["catalog", "members", "team"]],
];

export function menuFor(session) {
  if (session.workspaces) {
    const menu = workspaceMenus[session.user?.role] || [];
    // agent: korxonaga "agentlar katalogga qo‘shadi" yoqilgan bo‘lsa katalogni ko‘radi (faqat o‘qish)
    return session.user?.role === "operator" && session.user.agent_catalog ? [...menu, "catalog"] : menu;
  }
  return session.user?.role === "super_admin" ? ["analysis", "catalog", "team"] : ["analysis", "catalog"];
}

export default function Shell({ page, session }) {
  const [loggingOut, setLoggingOut] = useState(false);
  const menuDialog = useRef(null);
  const { user, workspaces } = session;
  const role = user?.role;
  const menu = menuFor(session);
  const tabs = mobileTabs[role] || [];
  const queue = page === "reports" && new URLSearchParams(location.search).get("status") === "submitted";
  const tabCurrent = key => key === "queue" ? queue : key === page && !(key === "reports" && queue);
  const sections = (workspaces && role === "super_admin" ? [[t("Platforma"), menu]] : groups)
    .map(([label, keys]) => [label, keys.filter(key => menu.includes(key))]).filter(([, keys]) => keys.length);
  const organization = user?.organization || t("Platforma boshqaruvi");
  const navLink = key => {
    const [url, icon, label] = links[key];
    return <a key={key} href={url} title={label} aria-current={key === page ? "page" : undefined}><Icon name={icon} /><span>{label}</span></a>;
  };
  async function logout() {
    setLoggingOut(true);
    try {
      await window.rastaJson("/api/session/logout", "POST");
      location.replace("/login");
    } catch {
      setLoggingOut(false);
      window.toast(t("Hisobdan chiqishda xato yuz berdi."));
    }
  }
  const grouped = sections.map(([label, keys]) => <div className="shell-group" key={label}><p>{label}</p>{keys.map(key => navLink(key))}</div>);
  return <header data-shell data-role={role} className={workspaces ? "shell workspace-shell" : "shell"}>
    <a className="logo" href={workspaces ? window.rastaHome(user) : "/"}>
      <span className="mark"><Icon name="scan" /></span>
      <span>Rasta<span className="shell-brand-ai"> AI</span>{workspaces && <small className="mobile-organization">{organization}</small>}</span>
    </a>
    {workspaces && <div className="shell-context"><Icon name="building" />
      <span><small>{role === "super_admin" ? t("Platforma") : t("Korxona")}</small><strong>{organization}</strong></span></div>}
    <nav className="shell-links" aria-label={t("Asosiy menyu")}>{grouped}</nav>
    <div className="shell-account">
      <div className="shell-user">
        {user && <a className="profile" href="/account" aria-label={t("Mening hisobim")}><b className="avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</b>
          <span><strong>{user.username}</strong><small>{window.rastaRole(role)}</small></span></a>}
        <div className="shell-tools"><LangButton /><ThemeButton />
          {user && <button className="iconbtn" type="button" id="logout" aria-label={t("Hisobdan chiqish")} title={t("Chiqish")}
            disabled={loggingOut} onClick={logout}><Icon name="exit" /></button>}
        </div>
      </div>
      <LangSwitch />
      <ThemeSwitch />
    </div>
    {workspaces && tabs.length > 0 && <nav className="mobile-nav" aria-label={t("Mobil menyu")}>
      {tabs.map(([key, url, icon, label], i) => i === 2
        ? <a key={key} className="mobile-main" href={url} aria-label={label} title={label}><Icon name={icon} /></a>
        : <a key={key} href={url} aria-current={tabCurrent(key) ? "page" : undefined}><Icon name={icon} /><span>{label}</span></a>)}
      <button type="button" id="mobile-more" aria-haspopup="dialog"
        className={tabs.some(([key]) => tabCurrent(key)) ? undefined : "current"} onClick={() => menuDialog.current.showModal()}>
        <Icon name="menu" /><span>{t("Menyu")}</span></button>
    </nav>}
    {workspaces && <dialog className="mobile-menu" aria-label={t("Menyu")} ref={menuDialog}
      onClick={event => { if (event.target === menuDialog.current) menuDialog.current.close(); }}>
      <div className="panel-heading"><h2>{organization}</h2>
        <button type="button" className="iconbtn" aria-label={t("Yopish")} onClick={() => menuDialog.current.close()}><Icon name="x" /></button></div>
      <nav aria-label={t("Barcha sahifalar")}>{grouped}</nav>
      <div className="mobile-menu-foot">
        {user && <a className="profile" href="/account"><b className="avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</b>
          <span><strong>{user.username}</strong><small>{window.rastaRole(role)}</small></span></a>}
        <LangSwitch />
        <ThemeSwitch />
        {user && <button className="mobile-logout" type="button" disabled={loggingOut} onClick={logout}><Icon name="exit" />{t("Hisobdan chiqish")}</button>}
      </div>
    </dialog>}
  </header>;
}
