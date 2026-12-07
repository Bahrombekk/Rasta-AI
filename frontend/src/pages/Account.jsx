import { Icon, LangSwitch, ThemeSwitch } from "../shared.jsx";
import { t } from "../i18n.js";

export default function Account() {
  return (
    <>
      <main className="page workspace-page">
          <section className="card profile-hero">
            <div className="profile-banner" aria-hidden="true"></div>
            <div className="profile-id">
              <b className="profile-avatar" id="account-avatar" aria-hidden="true"></b>
              <div><h1 id="account-name">{t("Mening hisobim")}</h1>
                <p><span className="work-tag approved" id="account-role"></span><span id="account-org"></span></p></div>
            </div>
          </section>
          <section className="card card-pad account-card account-settings">
            <h2>{t("Sozlamalar")}</h2>
            <div className="setting-row"><span><Icon name="moon" />{t("Rang mavzusi")}</span><ThemeSwitch /></div>
            <div className="setting-row"><span><Icon name="layers" />{t("Til")}</span><LangSwitch /></div>
            <button className="btn danger-soft" type="button" id="account-logout"><Icon name="exit" />{t("Hisobdan chiqish")}</button>
          </section>
          <section className="card card-pad account-card">
            <h2>{t("Parolni almashtirish")}</h2>
            <form id="password-form" method="post">
              <label className="field"><span>{t("Joriy parol")}</span><input className="input" name="current" type="password" autoComplete="current-password" required maxLength="128" /></label>
              <label className="field"><span>{t("Yangi parol")}</span><input className="input" name="password" type="password" autoComplete="new-password" required minLength="12" maxLength="128" /><small>{t("Kamida 12 ta belgi.")}</small></label>
              <div className="err" id="account-error" role="alert"></div>
              <button type="submit" className="btn primary" disabled>{t("Parolni almashtirish")}</button>
            </form>
          </section>
        </main>
    </>
  );
}
