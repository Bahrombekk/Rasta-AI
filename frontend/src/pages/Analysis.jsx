import { Icon } from "../shared.jsx";
import { t } from "../i18n.js";

export default function Analysis() {
  const zoneHelp = t("Rasmda bir nechta javon bo‘lsa, keraklisini {zone} orqali tanlang.").split("{zone}");
  return (
    <>
      <main className="page workspace-page" data-view="analysis">
        <div className="work-heading">
          <div><h1>{t("Javon tahlili")}</h1><p>{t("Javon rasmini yuklang, natijani tekshiring va hisobotni yuboring.")}</p></div>
          <div className="page-actions"><a className="btn" href="/field" id="visitLink" hidden><Icon name="visit" />{t("Tashrif")}</a>
            <a className="btn" href="/reports" id="historyLink" hidden><Icon name="report" />{t("Hisobotlar")}</a></div>
        </div>
        <section className="card card-pad" id="visitPrompt" hidden>
          <h2 className="section-title">{t("Do‘konda tashrifni boshlang")}</h2>
          <p id="visitPromptText">{t("Biriktirilgan do‘konni tanlagach, shu tashrifga fotoaudit qo‘sha olasiz.")}</p>
          <a href="/field" className="btn primary"><Icon name="visit" />{t("Tashriflar")}</a>
        </section>
        <ol className="analysis-flow" aria-label={t("Javon tahlili bosqichlari")}>
          <li aria-current="step" data-phase="photo"><span className="flow-icon"><Icon name="image" /></span>{t("Rasm tanlash")}</li>
          <li data-phase="result"><span className="flow-icon"><Icon name="scan" /></span>{t("Natijani ko‘rish")}</li>
          <li data-phase="submit" id="submitPhase" hidden><span className="flow-icon"><Icon name="report" /></span>{t("Auditni yuborish")}</li>
        </ol>
        <section className="analysis-entry" id="start">
          <div className="card upload-panel">
            <div className="panel-heading"><span className="metric-icon"><Icon name="upload" /></span><div><h2>{t("Javon rasmi")}</h2><p>{t("Javon yoki muzlatgichning bitta suratini tanlang.")}</p></div></div>
            <div className="drop" id="drop">
              <div className="ico"><Icon name="upload" /></div>
              <strong className="drop-title"><span className="drop-desktop">{t("Rasmni shu yerga tashlang")}</span><span className="drop-touch">{t("Rasmni yuklang")}</span></strong>
              <p>{t("JPG, PNG yoki WebP · 20 MB gacha")}</p>
              <div className="upload-actions">
                <button className="btn primary lg" id="choose" type="button"><Icon name="image" />{t("Fayl tanlash")}</button>
                <button className="btn lg camera-action" id="cameraBtn" type="button"><Icon name="camera" />{t("Suratga olish")}</button>
              </div>
            </div>
          </div>
          <aside className="card capture-guide">
            <img src="/static/landing/shelf-800.webp" alt="" width="300" height="150" />
            <div><h2>{t("Suratga olish bo‘yicha tavsiyalar")}</h2><ul><li>{t("Javonni old tomondan suratga oling.")}</li><li>{t("Yorug‘lik aksini kamaytiring.")}</li><li>{t("Bir nechta javon bo‘lsa, keraklisini zona bilan belgilang.")}</li></ul></div>
          </aside>
        </section>
        <div className="err" id="fileErr" role="alert" hidden></div>
        <input id="file" type="file" accept="image/jpeg,image/png,image/webp" />
        <input id="cameraFile" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" />


        <div className="work" id="work" hidden>
          <section className="card result-bar" id="resultBar" hidden>
            <div className="result-head">
              <span className="d2-tile"><Icon name="scan" /></span>
              <div><h2>{t("Tahlil natijasi")}</h2><p id="resultMeta"></p></div>
              <span className="d2-badge calm">{t("Tayyor")}</span>
            </div>
            <div className="kpis" id="kpis"></div>
          </section>
          <section className="card viewer">
            <div className="viewer-heading">
              <span className="metric-icon"><Icon name="image" /></span>
              <div><strong id="photoName"></strong><small id="photoInfo"></small></div>
            </div>
            <div className="toolbar">
              <button className="btn" id="zoneBtn"><Icon name="poly" />{t("Zona belgilash")}</button>
              <button className="btn ghost" id="zoneClear" hidden><Icon name="x" />{t("Zonani olib tashlash")}</button>
              <span className="hint" id="zoneHint"></span>
              <span className="sp"></span>
              <button className="btn ghost on" id="boxesBtn" hidden><Icon name="eye" />{t("Belgilar")}</button>
              <button className="btn ghost" id="wideBtn" type="button" aria-pressed="false" hidden><Icon name="expand" /><span>{t("Kattalashtirish")}</span></button>
              <button className="btn ghost" id="newBtn"><Icon name="refresh" />{t("Boshqa rasm")}</button>
            </div>
            <div className="stage"><canvas id="cv" aria-label={t("Javon rasmi va tahlil belgilari")}></canvas></div>
            <ul className="gap-legend" id="gapLegend" aria-label={t("Bo‘sh joy belgilari")} hidden></ul>
          </section>

          <aside className="side">

            <section className="card card-pad scope-card" id="scopeCard" hidden>
              <div className="scope-head">
                <div><p className="section-title">{t("Qidiruv doirasi")}</p><p id="scopeSummary"></p></div>
                <button className="btn" id="scopeToggle" type="button" aria-expanded="false" aria-controls="scopeBody">{t("Tanlash")}</button>
              </div>
              <div id="scopeBody" hidden>
                <p className="analysis-help">{t("Javonda aynan qaysi mahsulotlar borligini bilsangiz, faqat shularni belgilang: tizim ular orasidan izlaydi va boshqa mahsulotlar bilan adashmaydi.")}</p>
                <input className="input" id="scopeSearch" type="search" placeholder={t("Mahsulot yoki brend qidirish")} autoComplete="off" />
                <div className="scope-actions">
                  <button className="btn ghost" id="scopeAll" type="button">{t("Hammasi")}</button>
                  <button className="btn ghost" id="scopeNone" type="button">{t("Hech biri")}</button>
                </div>
                <div className="scope-list" id="scopeList"></div>
              </div>
            </section>

            <section className="card card-pad" id="pre">
              <h2 className="section-title">{t("Rasm tayyor")}</h2>
              <p className="analysis-help">{zoneHelp[0]}<strong>{t("Zona belgilash")}</strong>{zoneHelp[1]}</p>
              <button className="btn primary lg block" id="go">{t("Tahlil qilish")}</button>
              <div className="analysis-busy" id="busy" hidden>
                <p className="analysis-tip"><Icon name="info" /><span><b>{t("Bilasizmi?")}</b> {t("Rasmda bir nechta javon bo‘lsa, “Zona” bilan keraklisini belgilang — tahlil tezroq va aniqroq bo‘ladi.")}</span></p>
                <button className="btn" id="cancelAnalysis" type="button"><Icon name="x" />{t("Bekor qilish")}</button>
              </div>
              <div className="err" id="err" role="alert"></div>
            </section>


            <div id="res" className="result-panel" hidden>
              <div className="result-tabs" role="tablist" aria-label={t("Natija bo‘limlari")}>
                <button type="button" role="tab" data-tab="overview" aria-selected="true"><Icon name="chart" />{t("Umumiy")}</button>
                <button type="button" role="tab" data-tab="unknown" aria-selected="false"><Icon name="box" />{t("Katalogda yo‘q")}<b id="unknownBadge" hidden></b></button>
                <button type="button" role="tab" data-tab="backrow" aria-selected="false"><Icon name="layers" />{t("Orqa qator")}</button>
                <button type="button" role="tab" data-tab="send" id="sendTab" aria-selected="false" hidden><Icon name="report" />{t("Yuborish")}</button>
              </div>
              <section className="card card-pad why-card" id="why" hidden>
                <p className="section-title">{t("Tanlangan mahsulot")}</p>
                <p id="whyText"></p>
              </section>
              <section className="card card-pad" id="teach" hidden>
                <p className="section-title" id="teachTitle">{t("Tanlangan")}</p>
                <div className="ai-ask" id="aiAsk" hidden>
                  <button className="btn" id="aiAskGo" type="button">{t("AI'dan so'rash")}</button>
                  <p className="ai-answer" id="aiAnswer" role="status" aria-live="polite"></p>
                </div>
                <label className="field"><span>{t("Bu qaysi mahsulot?")}</span>
                  <select className="input" id="teachSku"></select></label>
                <div id="teachNew" hidden>
                  <label className="field"><span>{t("Nomi")}</span><input className="input" id="teachName" placeholder={t("Masalan: Черноголовка Мохито 1.5L")} /></label>
                  <label className="field"><span>{t("Brend")}</span><input className="input" id="teachBrand" placeholder={t("Masalan: Черноголовка")} /></label>
                </div>
                <div style={{"display": "flex", "gap": "8px"}}>
                  <button className="btn ghost" id="teachCancel">{t("Bekor qilish")}</button>
                  <button className="btn primary" id="teachGo" style={{"flex": "1"}}>{t("Katalogga qo'shish")}</button>
                </div>
                <div className="err" id="teachErr"></div>
              </section>
              <div className="tab-panel" data-panel="overview" role="tabpanel">
                <section className="card card-pad" id="shareCard">
                  <p className="section-title">{t("Javondagi ulush")}</p>
                  <div className="share">
                    <svg className="donut" id="donut" viewbox="0 0 120 120"></svg>
                    <div className="plist" id="legend"></div>
                  </div>
                </section>
                <section className="card card-pad">
                  <p className="section-title" id="plTitle">{t("Mahsulotlar")}</p>
                  <div className="plist" id="plist"></div>
                </section>
                <div className="note-list" id="notes"></div>
              </div>
              <div className="tab-panel" data-panel="unknown" role="tabpanel" hidden>
                <section className="card card-pad" id="groupsCard" hidden>
                  <p className="section-title" id="groupsTitle">{t("Katalogda yo‘q")}</p>
                  <p className="analysis-help" id="groupsHelp"></p>
                  <div className="group-grid" id="groups"></div>
                </section>
                <section className="card card-pad" id="flavourCard" hidden>
                  <p className="section-title" id="flavourTitle">{t("Brend ta‘mlari")}</p>
                  <p className="analysis-help" id="flavourHelp"></p>
                  <div id="flavours"></div>
                </section>
                <section className="card card-pad tab-empty" id="unknownEmpty" hidden>
                  <span className="metric-icon"><Icon name="check" /></span>
                  <strong>{t("Guruhlar yo‘q")}</strong>
                  <p>{t("Katalogda yo‘q, bir-biriga o‘xshash mahsulotlar topilmadi. Yakka mahsulotni rasmda bosib tanlash mumkin.")}</p>
                </section>
              </div>
              <div className="tab-panel" data-panel="backrow" role="tabpanel" hidden>
                <section className="card card-pad" id="backrowCard">
                  <p className="section-title">{t("Orqa qator taxmini")}</p>
                  <p className="analysis-help">{t("Old qatordagi son aniq. Orqadagilar ko‘rinmaydi — ularni ikki usulda taxmin qilamiz va yonma-yon ko‘rsatamiz. Hisobotdagi sonlar o‘zgarmaydi.")}</p>
                  <div className="work-table-wrap"><table className="backrow-table" id="backrowTable"></table></div>
                  <ul className="backrow-legend">
                    <li><b>{t("Rasm bo‘yicha")}</b> — <span id="backrowGeoHelp"></span></li>
                    <li><b>{t("AI taxmini")}</b> — {t("butun rasm AI’ga yuboriladi; u qopqoq, bo‘yin va polka chuqurligiga qarab jami sonni taxmin qiladi.")}</li>
                  </ul>
                  <div className="backrow-ai" id="backrowAi" hidden>
                    <button className="btn" id="backrowAiGo" type="button">{t("AI bilan taxminlash")}</button>
                    <p className="analysis-help" id="backrowAiMeta" role="status" aria-live="polite"></p>
                  </div>
                  <div className="err" id="backrowErr" role="alert"></div>
                  <div id="backrowOther"></div>
                </section>
              </div>
              <div className="tab-panel" data-panel="send" role="tabpanel" hidden>
                <section className="card card-pad" id="sendPanel" hidden>
                  <h2 className="section-title">{t("Auditni yuborish")}</h2>
                  <form id="sendForm">
                    <label className="field"><span>{t("Do‘kon")}</span><select className="input" name="store" required></select></label>
                    <label className="field"><span>{t("Izoh (ixtiyoriy)")}</span><textarea className="input" name="note" rows="3" maxLength="1000"></textarea></label>
                    <button className="btn primary lg block" id="sendBtn" type="submit">{t("Hisobotni yuborish")}</button>
                    <div className="err" id="sendError" role="alert"></div>
                  </form>
                  <p id="sentMessage" hidden role="status">{t("Hisobot yuborildi.")} <a href="/reports">{t("Hisobotlarni ko‘rish")}</a></p>
                </section>
              </div>
              <div className="result-actions">
                <button className="btn" id="exportJson"><Icon name="download" />{t("JSON yuklash")}</button>
                <button className="btn" id="exportImage"><Icon name="image" />{t("Rasmni saqlash")}</button>
              </div>
              <div className="result-head-actions result-cta">
                <button className="btn" id="again" type="button"><Icon name="refresh" />{t("Qayta tahlil")}</button>
                <button className="btn primary" id="sendJump" type="button" hidden><Icon name="upload" />{t("Auditni yuborish")}</button>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
