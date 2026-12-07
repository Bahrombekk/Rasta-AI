import { Icon } from "../shared.jsx";
import { t } from "../i18n.js";

export default function Field() {
  return (
    <>
      <main className="page workspace-page" data-view="field" id="field">
          <a className="back-link" id="field-back" hidden></a>
          <div className="work-heading"><div><h1 id="field-title">{t("Tashriflar")}</h1><p id="field-subtitle"></p></div>
            <div className="page-actions" id="field-actions"></div></div>
          <div className="work-error" id="field-error" role="alert" hidden></div>
          <div id="field-body" aria-busy="true"><p className="work-loading" role="status">{t("Yuklanmoqda…")}</p></div>
          <dialog className="edit-dialog" id="field-dialog" aria-labelledby="field-dialog-title">
            <form id="field-form">
              <div className="dialog-head"><h2 id="field-dialog-title"></h2><button className="iconbtn" type="button" aria-label={t("Yopish")} id="field-close"><Icon name="x" /></button></div>
              <div className="dialog-body"><div id="field-inputs"></div><div className="err" id="field-dialog-error" role="alert"></div></div>
              <div className="dialog-actions"><button className="btn primary" type="submit" id="field-save">{t("Saqlash")}</button></div>
            </form>
          </dialog>
        </main>
    </>
  );
}
