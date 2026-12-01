import { mergeContent, safeHref } from "../landingContent.js";

export default function mountPage() {
  const $ = id => document.getElementById(id);
  const body = $("work-body"), actions = $("work-actions"), errorBox = $("work-error");
  const editor = $("editor"), editorForm = $("editor-form"), editorError = $("editor-error");
  const path = location.pathname;
  const queries = new URLSearchParams(location.search);
  const statusNames = {draft: "Qoralama", submitted: "Tekshiruvda", approved: "Tasdiqlangan", returned: "Qaytarilgan"};
  const format = new Intl.NumberFormat("uz-UZ");
  const count = value => format.format(value ?? 0);
  const tag = (text, tone = "") => `<span class="work-tag ${tone}">${esc(text)}</span>`;
  const reportTag = status => tag(statusNames[status], status);
  const reportFilterKeys = ["status", "store_id", "author_id", "from", "to"];
  function reportFilters(source = queries) {
    const params = new URLSearchParams();
    for (const key of reportFilterKeys) if (source.get(key)) params.set(key, source.get(key));
    return params;
  }
  function reportsUrl(params = new URLSearchParams()) {
    const query = params.toString();
    return query ? `/reports?${query}` : "/reports";
  }
  function reportUrl(id, filters = new URLSearchParams()) {
    const params = new URLSearchParams(filters);
    params.set("id", id);
    return reportsUrl(params);
  }
  const empty = (title, message, glyph = "report") =>
    `<div class="work-empty"><span class="metric-icon">${icon(glyph)}</span><strong>${esc(title)}</strong><p>${esc(message)}</p></div>`;
  let session, editorSubmit;

  function heading(title, subtitle, buttons = "", back = [], { eyebrow = "", page = title } = {}) {
    $("work-title").textContent = title;
    $("work-subtitle").textContent = subtitle;
    $("work-eyebrow").innerHTML = eyebrow;
    $("work-eyebrow").hidden = !eyebrow;
    actions.innerHTML = buttons;
    rastaBack("work-back", ...back);
    $("workspace").dataset.view = path.slice(1);
    document.title = page + " · Rasta AI";
  }
  function showError(error) {
    errorBox.textContent = error?.message || "";
    errorBox.hidden = !errorBox.textContent;
  }
  async function render(handler) {
    showError();
    body.setAttribute("aria-busy", "true");
    try { await handler(); }
    catch (error) { body.innerHTML = ""; showError(error); }
    finally { body.setAttribute("aria-busy", "false"); }
  }
  function openEditor(title, fields, submit, values = {}) {
    editorForm.reset();
    editorError.textContent = "";
    $("editor-title").textContent = title;
    $("editor-fields").innerHTML = fields;
    for (const [key, value] of Object.entries(values)) {
      const input = editorForm.elements.namedItem(key);
      if (!input) continue;
      if (input.type === "checkbox") input.checked = Boolean(value);
      else input.value = value ?? "";
    }
    editorSubmit = submit;
    editor.showModal();
  }
  $("editor-close").onclick = () => editor.close();
  editorForm.onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter || editorForm.querySelector('[type="submit"]');
    button.disabled = true;
    editorError.textContent = "";
    try {
      await editorSubmit(Object.fromEntries(new FormData(editorForm)));
      editor.close();
    } catch (error) { editorError.textContent = error.message; }
    finally { button.disabled = false; }
  };
  const field = (label, name, attributes) => `<label class="field"><span>${label}</span><input class="input" name="${name}" ${attributes}></label>`;
  const activeField = '<label class="check-field field"><input type="checkbox" name="active"><span>Faol</span></label>';
  const nameField = label => field(label, "name", 'required maxlength="100"');
  const usernameField = field("Login", "username", 'required minlength="3" maxlength="48" autocomplete="off"');
  const passwordField = (required = true) => field(required ? "Parol" : "Yangi parol (ixtiyoriy)", "password",
    `type="password" minlength="12" maxlength="128" autocomplete="new-password" ${required ? "required" : ""}`);
  const noteField = (label, name, required = false) => `<label class="field"><span>${label}</span><textarea name="${name}" class="input" rows="3" maxlength="1000" ${required ? "required" : ""}></textarea></label>`;
  const link = (href, label, primary = false, glyph = "") =>
    `<a class="btn${primary ? " primary" : ""}" href="${href}">${glyph ? icon(glyph) : ""}${label}</a>`;
  const button = (id, label, glyph = "plus", primary = true) =>
    `<button class="btn${primary ? " primary" : ""}" id="${id}" type="button">${icon(glyph)}${label}</button>`;
  const metric = (label, value, glyph, tone = "green", detail = "") => `<article class="card work-metric">
    <span class="metric-icon ${tone}">${icon(glyph)}</span><span class="metric-label">${label}</span>
    <strong>${value}</strong>${detail ? `<small class="metric-detail">${detail}</small>` : ""}</article>`;
  const periodLabel = '<label class="period-control"><span>Davr</span><select class="input" id="days"><option value="7">7 kun</option><option value="30">30 kun</option><option value="90">90 kun</option><option value="365">1 yil</option></select></label>';
  function bindPeriod(days, refresh) {
    $("days").value = days;
    $("days").onchange = event => {
      const next = event.target.value;
      const url = new URL(location.href);
      url.searchParams.set("days", next);
      history.replaceState(null, "", url);
      render(() => refresh(next));
    };
  }
  // Audit faolligi: kunlik ma'lumot kun / hafta / oy bo'yicha guruhlab ko'rsatiladi.
  const trendUnits = { day: ["Kun", "kuniga"], week: ["Hafta", "haftasiga"], month: ["Oy", "oyiga"] };
  const trendMetrics = { count: "Auditlar", gaps: "Bo‘sh joylar", rate: "SKU tanish" };
  let trendState = { trend: [], total: 0, unit: null, metric: "count" };
  const shortDate = day => day.split("-").slice(1).reverse().join(".");
  function trendBuckets(trend, unit) {
    const buckets = [];
    for (const item of trend) {
      const date = new Date(item.day + "T00:00:00Z");
      let key = item.day;
      if (unit === "month") key = item.day.slice(0, 7);                 // oy: YYYY-MM
      if (unit === "week") {                                            // hafta: dushanbadan
        date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
        key = date.toISOString().slice(0, 10);
      }
      let bucket = buckets.at(-1);
      if (!bucket || bucket.key !== key) buckets.push(bucket = { key, first: item.day, last: item.day, count: 0, gaps: 0, products: 0, recognized: 0 });
      bucket.last = item.day;
      for (const name of ["count", "gaps", "products", "recognized"]) bucket[name] += item[name] || 0;
    }
    return buckets.map(bucket => ({ ...bucket,
      label: unit === "day" ? shortDate(bucket.first) : unit === "month" ? bucket.key.split("-").reverse().join(".")
        : `${shortDate(bucket.first)}–${shortDate(bucket.last)}`,
    }));
  }
  function trendBody() {
    const { trend, total, unit, metric } = trendState;
    if (!total) return empty("Faollik hali yo‘q", "Yuborilgan auditlar shu yerda paydo bo‘ladi.", "chart");
    const buckets = trendBuckets(trend, unit);
    const rate = metric === "rate";
    const value = bucket => rate ? (bucket.products ? 100 * bucket.recognized / bucket.products : null) : bucket[metric];
    const show = number => rate ? `${Math.round(number)}%` : count(number);
    const known = buckets.filter(bucket => value(bucket) != null);
    const max = rate ? 100 : Math.ceil(Math.max(1, ...known.map(value)) / 4) * 4;
    const peak = known.reduce((best, item) => value(item) > value(best) ? item : best, known[0]);
    const sum = name => buckets.reduce((all, bucket) => all + bucket[name], 0);
    let summary;
    if (rate) {
      const products = sum("products");
      summary = `<span>Davr bo‘yicha <strong>${products ? show(100 * sum("recognized") / products) : "—"}</strong></span>
        ${peak ? `<span>Eng yuqori: <strong>${show(value(peak))}</strong> (${peak.label})</span>` : ""}
        <span>Tanildi: <strong>${count(sum("recognized"))}</strong> / ${count(products)} mahsulot</span>`;
    } else {
      const whole = sum(metric), average = whole / buckets.length;
      summary = `<span>O‘rtacha <strong>${average < 10 ? average.toFixed(1) : count(Math.round(average))}</strong> ta ${trendUnits[unit][1]}</span>
        <span>Eng ko‘p: <strong>${count(value(peak))}</strong> ta (${peak.label})</span><span>Jami: <strong>${count(whole)}</strong></span>`;
    }
    return `<div class="chart-frame">
        <div class="chart-ticks" aria-hidden="true">${[max, max*0.75, max*0.5, max*0.25, 0].map(tick => `<span>${show(tick)}</span>`).join("")}</div>
        <div class="trend-chart" data-metric="${metric}" role="img" aria-label="${trendMetrics[metric]}: davr ichida ${count(total)} ta audit yuborilgan">${buckets.map(item => {
          const height = value(item);
          return `<div class="trend-col" title="${item.label} · ${height == null ? "audit yo‘q" : show(height)}"><i style="--value:${height == null ? 0 : 100 * height / max}%"></i></div>`;
        }).join("")}</div>
        <div class="trend-axis"><span>${buckets[0].label}</span><span>${buckets.at(-1).label}</span></div></div>
      <p class="trend-summary">${summary}</p>`;
  }
  const segmented = (label, name, options, current) => `<div class="segmented" role="group" aria-label="${label}">${options.map(([value, text]) =>
    `<button type="button" data-trend-${name}="${value}" aria-pressed="${value === current}">${text}</button>`).join("")}</div>`;
  function trendPanel(trend, total, action = "") {
    // davrga mos standart: qisqa davr — kunlik, 90 kun — haftalik, 1 yil — oylik
    const fallback = trend.length > 120 ? "month" : trend.length > 45 ? "week" : "day";
    const detailed = trend.length > 0 && trend[0].gaps !== undefined;       // bo'sh joy va tanish ham kunlar bo'yicha kelgan
    trendState = { trend, total, unit: trendState.unit && trendState.length === trend.length ? trendState.unit : fallback,
      metric: detailed ? trendState.metric || "count" : "count", length: trend.length, body: trendBody };
    return `<section class="card dashboard-panel trend-panel"><div class="panel-heading"><div><h2>Audit faolligi</h2>
      <p>Yuborilgan hisobotlar · Toshkent vaqti</p></div>
      <div class="trend-tools">${detailed ? segmented("Ko‘rsatkich", "metric", Object.entries(trendMetrics), trendState.metric) : ""}
        ${segmented("Guruhlash", "unit", Object.entries(trendUnits).map(([unit, [label]]) => [unit, label]), trendState.unit)}${action}</div></div>
      <div class="trend-body">${trendBody()}</div></section>`;
  }
  body.addEventListener("click", event => {
    const button = event.target.closest("[data-trend-unit],[data-trend-metric]");
    if (!button) return;
    const name = button.dataset.trendUnit ? "unit" : "metric";
    trendState[name] = button.dataset.trendUnit || button.dataset.trendMetric;
    button.parentElement.querySelectorAll("button").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    button.closest(".trend-panel").querySelector(".trend-body").innerHTML = (trendState.body || trendBody)();
  });
  // Oldingi davrga nisbatan o'zgarish: foiz (yoki foiz punkti). inverse — o'sish yomon (bo'sh joylar).
  function delta(current, previous, { inverse = false, points = false } = {}) {
    if (current == null || previous == null) return "";
    if (!points && !previous) return current ? `<span class="delta ${inverse ? "bad" : "good"}">yangi</span>` : "";
    const change = points ? current - previous : 100 * (current - previous) / previous;
    if (Math.abs(change) < 0.5) return '<span class="delta flat">o‘zgarishsiz</span>';
    return `<span class="delta ${(change > 0) !== inverse ? "good" : "bad"}">${change > 0 ? "▲" : "▼"} ${count(Math.round(Math.abs(change)))}${points ? " p." : "%"}</span>`;
  }
  const share = (part, whole) => whole ? Math.round(100 * part / whole) : null;
  const percent = value => value == null ? "—" : `${value}%`;
  const barList = (rows, row) => `<ol class="bar-list">${rows.map(row).join("")}</ol>`;
  const bar = (title, value, width, note) => `<li><div class="bar-head"><span>${title}</span><strong>${value}</strong></div>
    <div class="bar-track"><i style="--value:${Math.max(2, Math.min(100, width))}%"></i></div><small>${note}</small></li>`;
  const table = (labels, rows) => `<div class="work-table-wrap"><table class="work-table">
    <thead><tr>${labels.map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const reportRows = (rows, filters) => {
    const desktop = table(["Do‘kon / xodim", "Holat", "Mahsulot", "Bo‘sh joy", "Vaqt", ""],
      rows.map(row => `<tr><td><div class="store-cell"><span class="store-icon">${icon("store")}</span>
        <span><strong>${esc(row.store || "Do‘kon belgilanmagan")}</strong><small>${esc(row.author)}</small></span></div></td>
        <td>${reportTag(row.status)}</td><td>${count(row.products)}</td><td>${count(row.gaps)}</td>
        <td>${esc(rastaDate(row.submitted || row.created))}</td><td><a class="iconbtn" href="${reportUrl(row.id, filters)}" aria-label="Hisobotni ochish" title="Ochish">${icon("eye")}</a></td></tr>`).join(""));
    const mobile = rows.map(row => `<a class="mobile-audit" href="${reportUrl(row.id, filters)}">
      <div><strong>${esc(row.store || "Do‘kon belgilanmagan")}</strong><small>${esc(row.author)} · ${esc(rastaDate(row.submitted || row.created))}</small></div>
      ${reportTag(row.status)}
      <div class="mobile-audit-metrics"><span>${count(row.products)} mahsulot</span><span>${count(row.gaps)} bo‘sh joy</span>${icon("arrow-right")}</div>
    </a>`).join("");
    return `<div class="desktop-audits">${desktop}</div><div class="mobile-audits">${mobile}</div>`;
  };

  // ---------- Bosh panel (v2 dizayn) ----------
  const short = value => value >= 10000 ? `${Math.round(value / 1000)}k`
    : value >= 1000 ? `${(value / 1000).toFixed(1).replace(".0", "")}k` : count(Math.round(value));
  const cardHead = (glyph, title, note = "", action = "", tone = "") => `<div class="d2-head"><span class="d2-tile ${tone}">${icon(glyph)}</span>
    <div><h2>${title}</h2>${note ? `<p>${note}</p>` : ""}</div>${action}</div>`;
  const more = (href, label = "Barchasi") => `<a class="d2-more" href="${href}">${label}${icon("arrow-right")}</a>`;
  // Kichik chiziqli grafik: qiymatlar o'zgarmagan yoki bitta bo'lsa chizilmaydi.
  function spark(values) {
    const known = values.filter(value => value != null);
    if (known.length < 2 || new Set(known).size < 2) return "";
    const max = Math.max(...known), min = Math.min(...known);
    const points = values.map((value, i) => value == null ? "" :
      `${(80 * i / (values.length - 1)).toFixed(1)},${(31 - 28 * (value - min) / (max - min)).toFixed(1)}`).filter(Boolean).join(" ");
    return `<svg class="d2-spark" viewBox="0 0 80 34" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points}" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const kpi = (tone, glyph, label, value, note, line = "") => `<article class="d2-kpi ${tone}">
    <div class="d2-kpi-head"><span class="d2-tile">${icon(glyph)}</span><span>${label}</span></div>
    <div class="d2-kpi-body"><div><strong>${value}</strong><small class="d2-kpi-note">${note}</small></div>${line}</div></article>`;
  // Ustunlar — auditlar (chap o'q), chiziq — topilgan mahsulotlar (o'ng o'q).
  function comboBody() {
    const { trend, total, unit } = trendState;
    if (!total) return empty("Faollik hali yo‘q", "Yuborilgan auditlar shu yerda paydo bo‘ladi.", "chart");
    const buckets = trendBuckets(trend, unit), size = buckets.length;
    const top = name => Math.ceil(Math.max(1, ...buckets.map(bucket => bucket[name])) / 4) * 4;
    const audits = top("count"), products = top("products");
    const ticks = max => [1, .75, .5, .25, 0].map(part => `<span>${short(max * part)}</span>`).join("");
    const at = (bucket, i) => [(i + .5) * 100 / size, 100 - 100 * bucket.products / products].map(value => value.toFixed(2));
    const step = Math.ceil(size / (matchMedia("(max-width: 700px)").matches ? 6 : 12));
    return `<div class="d2-combo">
      <div class="d2-ticks" aria-hidden="true">${ticks(audits)}</div>
      <div class="d2-plot" role="img" aria-label="Davr ichida ${count(total)} ta audit yuborilgan">
        <div class="d2-bars">${buckets.map(item => `<div title="${item.label} · ${count(item.count)} ta audit · ${count(item.products)} ta mahsulot"><i style="--value:${100 * item.count / audits}%"></i></div>`).join("")}</div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${buckets.map((item, i) => at(item, i).join(",")).join(" ")}" vector-effect="non-scaling-stroke"/></svg>
        ${size <= 31 ? buckets.map((item, i) => { const [x, y] = at(item, i); return `<b style="left:${x}%;top:${y}%"></b>`; }).join("") : ""}
      </div>
      <div class="d2-ticks right" aria-hidden="true">${ticks(products)}</div>
      <div class="d2-axis" aria-hidden="true">${buckets.map((item, i) => `<span>${i % step ? "" : item.label.split("–")[0]}</span>`).join("")}</div>
    </div>`;
  }
  function comboPanel(trend, total) {
    const fallback = trend.length > 120 ? "month" : trend.length > 45 ? "week" : "day";
    trendState = { trend, total, unit: trendState.unit && trendState.length === trend.length ? trendState.unit : fallback,
      metric: "count", length: trend.length, body: comboBody };
    const tools = `<div class="d2-chart-tools"><div class="d2-legend"><span><i></i>Auditlar</span><span><i class="line"></i>Mahsulotlar</span></div>
      ${segmented("Guruhlash", "unit", [["day", "Kunlik"], ["week", "Haftalik"], ["month", "Oylik"]], trendState.unit)}</div>`;
    return `<section class="d2-card trend-panel">${cardHead("chart", "Auditlar dinamikasi", "Auditlar va topilgan mahsulotlar soni · Toshkent vaqti", tools)}
      <div class="trend-body d2-chart-body">${comboBody()}</div></section>`;
  }
  // Brendlar ulushi: eng yirik uchta brend va qolganlari.
  function brandPanel(shelf, unresolved, href) {
    const palette = ["var(--signal)", "var(--blue)", "var(--amber)", "var(--violet)"];
    let content;
    if (shelf.brands.length) {
      const whole = Math.max(Math.round(100 * shelf.brands[0].facings / shelf.brands[0].share_pct), shelf.brands.reduce((sum, row) => sum + row.facings, 0));
      const rows = shelf.brands.slice(0, 3).map(row => [row.brand, row.facings]);
      const rest = whole - rows.reduce((sum, row) => sum + row[1], 0);
      if (rest > 0) rows.push(["Boshqalar", rest]);
      let angle = 0;
      const arcs = rows.map(([, value], i) => `${palette[i]} ${angle.toFixed(2)}% ${(angle += 100 * value / whole).toFixed(2)}%`).join(", ");
      content = `<div class="d2-donut"><i style="--arcs:conic-gradient(${arcs})"><b>${count(whole)}</b>mahsulot</i>
        <ul>${rows.map(([name, value], i) => `<li style="--dot:${palette[i]}"><i></i><span title="${esc(name)}">${esc(name)}</span>
          <strong>${Math.round(100 * value / whole)}%</strong><small>${count(value)}</small></li>`).join("")}</ul></div>`;
    } else content = empty("Brendlar hali tanilmadi", "Katalogga mahsulot qo‘shilgach, javondagi brendlar ulushi shu yerda ko‘rinadi.", "box");
    const filled = shelf.fill_pct == null ? null : Math.round(shelf.fill_pct * 10) / 10;
    const fill = filled == null
      ? `<div class="d2-fill"><div><span>Tanilgan brendlar</span><strong>${count(shelf.brand_count)}</strong></div>
          <div class="d2-fill-note"><span>${count(shelf.product_count)} xil mahsulot</span><span>${count(unresolved)} ta mahsulot aniqlanmagan</span></div></div>`
      : `<div class="d2-fill"><div><span>Javon to‘liqligi</span><strong>${filled}%</strong></div><i style="--value:${filled}%"></i>
          <div class="d2-fill-note"><span>To‘ldirilgan ${filled}%</span><span>Taxminan ${count(shelf.missing_facings)} dona yetishmaydi</span></div></div>`;
    return `<section class="d2-card">${cardHead("tag", "Brendlar ulushi", `Tanilgan mahsulotlar bo‘yicha · ${count(shelf.audits)} ta audit`, more(href, "Batafsil"))}${content}${fill}</section>`;
  }

  async function dashboard(days = requestedDays()) {
    heading("Savdo nuqtalari bo‘yicha umumiy holat", "Javonlar, mahsulotlar va savdo jamoasi natijalari.",
      periodLabel + link("/reports", "Hisobotlar", false, "report") + link("/", "Yangi tahlil", true, "scan"), [],
      { eyebrow: `Xush kelibsiz, ${esc(session.user.username)} 👋`, page: "Bosh panel" });
    bindPeriod(days, dashboard);
    const [stats, latest, field, waiting] = await Promise.all([
      rastaJson(`/api/overview?days=${days}`), rastaJson("/api/reports"), rastaJson(`/api/field/overview?days=${days}`),
      rastaJson("/api/reports?status=submitted"),
    ]);
    if ($("days").value !== days) return;
    const before = stats.previous, shelf = stats.shelf, queue = stats.queue;
    const recognition = share(stats.recognized, stats.products);
    const range = {from: stats.trend[0].day, to: stats.trend.at(-1).day};
    const drill = filter => reportsUrl(new URLSearchParams({...range, ...filter}));
    const unresolved = stats.products - stats.recognized;        // SKU'si aniqlanmagan (katalogda yo'q yoki faqat brendi ma'lum)
    const versus = change => change ? `<span title="Oldingi ${days} kunga nisbatan">${change}</span>` : `Oxirgi ${days} kun`;
    const series = trendBuckets(stats.trend, stats.trend.length > 120 ? "month" : stats.trend.length > 45 ? "week" : "day");
    const line = pick => spark(series.map(pick));

    // Diqqat talab qiladigan holatlar: kechikkan navbat, qaytarilgan auditlar, auditsiz do'konlar...
    const alerts = [];
    if (queue.stale) alerts.push(["red", "clock", `${count(queue.stale)} ta audit 24 soatdan ortiq tekshirilmagan`, "Tekshiruv navbatida kutmoqda", reportsUrl(new URLSearchParams({status: "submitted"}))]);
    if (stats.returned) alerts.push(["red", "refresh", `${count(stats.returned)} ta audit qaytarilgan`, "Hali qayta yuborilmagan", drill({status: "returned"})]);
    if (field.backlog.overdue) alerts.push(["amber", "calendar", `${count(field.backlog.overdue)} ta topshiriq muddati o‘tgan`, `${count(field.backlog.pending)} ta topshiriq kutmoqda`, "/field"]);
    const silent = field.stores.filter(store => !store.audits);
    if (silent.length) alerts.push(["violet", "store", `${count(silent.length)} ta do‘konda bu davrda audit yo‘q`,
      esc(silent.slice(0, 2).map(store => store.name).join(", ")) + (silent.length > 2 ? ` +${silent.length - 2}` : ""), "/stores"]);
    const worst = stats.store_activity.filter(row => row.gaps).sort((a, b) => b.gaps / b.reports - a.gaps / a.reports)[0];
    if (worst && worst.gaps / worst.reports >= 1) alerts.push(["amber", "empty", `${esc(worst.name)}: bo‘sh joylar ko‘p`,
      `Har auditda o‘rtacha ${(worst.gaps / worst.reports).toFixed(1)} ta bo‘sh joy`, drill({store_id: worst.id})]);
    if (recognition != null && recognition < 70 && unresolved) alerts.push(["blue", "box", `Mahsulotlarning ${100 - recognition}% i tanilmadi`,
      "Katalogni to‘ldirish aniqlikni oshiradi", "/admin"]);
    const item = (tone, glyph, title, note, href) => `<li><a class="d2-item" href="${href}"><span class="d2-tile ${tone}">${icon(glyph)}</span>
      <span><b>${title}</b><small>${note}</small></span>${icon("chevron")}</a></li>`;
    const team = stats.operator_activity, busiest = Math.max(1, ...team.map(row => row.reports));

    body.innerHTML = `<div class="d2">
      <div class="d2-kpis">
        ${kpi("green", "report", "Jami auditlar", count(stats.reports), versus(delta(stats.reports, before.reports)), line(bucket => bucket.count))}
        ${kpi("blue", "box", "Mahsulotlar", count(stats.products), versus(delta(stats.products, before.products)), line(bucket => bucket.products))}
        ${kpi("teal", "scan", "Tanish aniqligi", percent(recognition),
          before.products && recognition != null ? versus(delta(recognition, share(before.recognized, before.products), {points: true})) : `${count(stats.recognized)} ta tanildi`,
          line(bucket => bucket.products ? 100 * bucket.recognized / bucket.products : null))}
        ${kpi("amber", "store", "Do‘konlar", `${count(stats.stores)}<small> / ${count(field.stores.length)}</small>`, versus(delta(stats.stores, before.stores)))}
        ${kpi("violet", "route", "Tashriflar", count(field.totals.visits), `${count(field.visited_stores)} ta do‘konda`)}
        ${kpi("red", "alert", "Bo‘sh joylar", count(stats.gaps),
          before.reports ? versus(delta(stats.gaps, before.gaps, {inverse: true})) : (stats.reports ? `Auditga o‘rtacha ${(stats.gaps / stats.reports).toFixed(1)} ta` : ""),
          line(bucket => bucket.gaps))}
      </div>
      <div class="d2-row">${comboPanel(stats.trend, stats.reports)}${brandPanel(shelf, unresolved, drill({}))}</div>
      <div class="d2-row three">
        <section class="d2-card">${cardHead("alert", "Diqqat talab qiladi", "Kechikishlar va xavfli holatlar",
            alerts.length ? `<span class="d2-badge">${count(alerts.length)} ta</span>` : '<span class="d2-badge calm">Joyida</span>', "amber")}
          ${alerts.length ? `<ul class="d2-list">${alerts.slice(0, 4).map(alert => item(...alert)).join("")}</ul>`
            : empty("Hammasi joyida", "Kechikkan audit, muddati o‘tgan topshiriq yoki auditsiz do‘kon yo‘q.", "check")}</section>
        <section class="d2-card">${cardHead("check-circle", "Tekshiruv navbati",
            queue.open ? `${count(queue.open)} ta audit qaror kutmoqda${stats.review_seconds == null ? "" : ` · o‘rtacha ${reviewTime(stats.review_seconds)}`}` : "Qaror kutayotgan audit yo‘q",
            more(reportsUrl(new URLSearchParams({status: "submitted"}))))}
          ${waiting.reports.length ? `<ul class="d2-list">${waiting.reports.slice(0, 4).map(row => item("", "store", esc(row.store || "Do‘kon belgilanmagan"),
              `${esc(row.author)} · ${count(row.products)} mahsulot · ${esc(rastaDate(row.submitted || row.created))}`, reportUrl(row.id, new URLSearchParams({status: "submitted"})))).join("")}</ul>`
            : empty("Navbat bo‘sh", "Yuborilgan auditlarning hammasi ko‘rib chiqilgan.", "check")}</section>
        <section class="d2-card">${cardHead("route", "Agentlar ishi", "Tanlangan davrdagi tashrif va topshirishlar", more("/field", "Tashriflar"), "violet")}
          <div class="d2-stats">
            <div><span>Tashriflar</span><strong>${count(field.totals.visits)}</strong><span>${count(field.totals.finished)} ta yakunlangan</span></div>
            <div><span>Qamrov</span><strong>${count(field.visited_stores)} / ${count(field.stores.length)}</strong><span>${percent(share(field.visited_stores, field.stores.length))} do‘kon</span></div>
            <div><span>Topshirilgan tovar</span><strong>${count(field.totals.units)}</strong><span>dona</span></div>
            <div><span>Bajarilgan topshiriqlar</span><strong>${count(field.totals.tasks_done)}</strong><span>${count(field.backlog.pending)} ta kutmoqda</span></div>
          </div></section>
      </div>
      <div class="d2-row">
        <section class="d2-card">${cardHead("report", "So‘nggi auditlar", "", more("/reports"))}
          ${latest.reports.length ? reportRows(latest.reports.slice(0, 5)) : empty("Hisobotlar hali yo‘q", "Jamoa birinchi auditni yuborgach, uni shu yerda ko‘rasiz.")}</section>
        <section class="d2-card">${cardHead("trophy", "Agentlar reytingi", "Auditlar va tasdiqlash ulushi", more("/members"))}
          ${team.length ? `<ol class="d2-rank">${team.slice(0, 5).map((row, i) => {
              const decided = row.approved + row.returned;
              return `<li><i>${i + 1}</i><b aria-hidden="true">${esc(row.username.slice(0, 1).toUpperCase())}</b>
                <div><span><a href="${drill({author_id: row.id})}">${esc(row.username)}</a><span>${count(row.reports)} audit${decided ? ` · ${share(row.approved, decided)}%` : ""}</span></span>
                <i style="--value:${Math.max(4, 100 * row.reports / busiest)}%"></i></div></li>`;
            }).join("")}</ol>` : empty("Faollik hali yo‘q", "Agentlar audit yuborgach, reyting shu yerda ko‘rinadi.", "users")}</section>
      </div>
      ${stats.reports ? `<div class="d2-row">
        <section class="d2-card">${cardHead("store", "Do‘konlar kesimida", "Audit, bo‘sh joy va tanish ulushi", more("/stores", "Do‘konlar"))}
          ${table(["Do‘kon", "Audit", "Bo‘sh joy", "Tanish", "So‘nggi audit"], stats.store_activity.map(row => `<tr><td><a class="table-drill" href="${drill({store_id: row.id})}">${esc(row.name)}</a></td>
            <td>${count(row.reports)}</td><td>${count(row.gaps)}</td><td>${percent(share(row.recognized, row.products))}</td><td>${esc(rastaDate(row.last_submission))}</td></tr>`).join(""))}</section>
        <section class="d2-card">${cardHead("box", "Eng ko‘p uchragan mahsulotlar", "Javondagi soni bo‘yicha", more("/admin", "Katalog"), "blue")}
          ${shelf.products.length ? barList(shelf.products.slice(0, 5), row => bar(esc(row.name), `${count(row.facings)} ta`, 100 * row.facings / shelf.products[0].facings,
              `${row.brand ? esc(row.brand) + " · " : ""}${count(row.audits)} ta auditda`))
            : empty("Mahsulotlar hali tanilmadi", "Tanilgan mahsulotlar reytingi shu yerda ko‘rinadi.", "box")}</section>
      </div>` : ""}
    </div>`;
  }

  function requestedDays() {
    const days = new URLSearchParams(location.search).get("days");
    return ["7", "30", "90", "365"].includes(days) ? days : "30";
  }
  function reviewTime(seconds) {
    if (seconds == null) return "—";
    const minutes = Math.round(seconds / 60);
    if (minutes <= 0) return "1 daqiqadan kam";
    if (minutes < 60) return `${count(minutes)} daq`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${count(hours)} soat ${count(minutes % 60)} daq` : `${count(Math.floor(hours / 24))} kun ${count(hours % 24)} soat`;
  }
  function platformAuditPanels(stats) {
    const audit = stats.audits;
    const recognized = audit.products ? `${Math.round(100 * audit.recognized / audit.products)}%` : "—";
    return `<div class="dashboard-grid">
      ${trendPanel(stats.trend, audit.total)}
      <section class="card dashboard-panel"><div class="panel-heading"><div><h2>Audit holati</h2><p>Tanlangan davr</p></div></div>
        ${[["submitted",audit.pending],["approved",audit.approved],["returned",audit.returned]].map(([status,value]) =>
          `<div class="state-line">${reportTag(status)}<strong>${count(value)}</strong></div>`).join("")}
        <div class="state-line"><span>O‘rtacha tekshiruv vaqti</span><strong>${reviewTime(audit.review_seconds)}</strong></div>
        <div class="state-line"><span>Jami ochiq navbat</span><strong>${count(audit.open_queue)}</strong></div>
        <div class="state-line"><span>SKU tanish</span><strong>${recognized}</strong></div>
        <div class="state-line"><span>Topilgan bo‘sh joylar</span><strong>${count(audit.gaps)}</strong></div>
      </section></div>`;
  }
  function platformEvents(events, scoped = false) {
    const labels = {
      organization_created: "Korxona yaratildi",
      organization_activated: "Korxona faollashtirildi",
      organization_suspended: "Korxona to‘xtatildi",
      organization_renamed: "Korxona nomi yangilandi",
      admin_created: "Admin yaratildi",
      admin_activated: "Admin faollashtirildi",
      admin_suspended: "Admin to‘xtatildi",
      admin_password_reset: "Admin paroli tiklandi",
    };
    return `<section class="card work-section platform-events"><div class="panel-heading">
        <div><h2>Boshqaruv tarixi</h2><p>So‘nggi 12 ta amal</p></div></div>
        ${events.length ? `<ol class="audit-events platform-timeline">${events.map(event => `<li>
          <span class="metric-icon">${icon(event.action.startsWith("admin_") ? "user" : "building")}</span>
          <div><strong>${esc(labels[event.action] || event.action)}</strong>
            <small>${scoped ? "" : `<a href="/organizations?id=${event.org_id}">${esc(event.organization)}</a> · `}
            ${esc(event.actor)}${event.subject ? ` · ${esc(event.subject)}` : ""}</small></div>
          <time>${esc(rastaDate(event.created))}</time>
        </li>`).join("")}</ol>`
        : empty("Amallar hali yo‘q", "Korxona va admin hisobidagi o‘zgarishlar shu yerda ko‘rinadi.", "report")}</section>`;
  }
  // Korxonaning holati: [teg rangi, nomi, saralash kaliti]
  const orgState = org => !org.active ? ["returned", "To‘xtatilgan", "off"] : !org.audits ? ["", "Auditsiz", "silent"]
    : org.stale || (org.products && share(org.recognized, org.products) < 60) ? ["submitted", "E’tibor kerak", "watch"] : ["approved", "Faol", "ok"];
  const orgCell = org => `<div class="member-cell"><b aria-hidden="true">${esc(org.name.slice(0, 1).toUpperCase())}</b>
    <span><strong>${esc(org.name)}</strong><small>${count(org.members)} xodim · ${count(org.stores)} do‘kon</small></span></div>`;

  async function platform(days = requestedDays()) {
    heading("Platforma statistikasi", "Barcha korxonalar, auditlar va tizim holati — bitta ko‘rinishda.",
      periodLabel + link("/site", "Landing sahifa", false, "image") + link("/organizations?create=1", "Korxona yaratish", true, "plus"));
    bindPeriod(days, platform);
    const [stats, system] = await Promise.all([rastaJson(`/api/platform/overview?days=${days}`), rastaJson("/api/health").catch(() => null)]);
    if ($("days").value !== days) return;
    const audit = stats.audits, before = stats.previous, orgs = stats.health, field = stats.field;
    const recognition = share(audit.recognized, audit.products);
    const versus = change => change ? `<span title="Oldingi ${days} kunga nisbatan">${change}</span>` : `Oxirgi ${days} kun`;
    const series = trendBuckets(stats.trend, stats.trend.length > 120 ? "month" : stats.trend.length > 45 ? "week" : "day");
    const line = pick => spark(series.map(pick));
    const names = rows => esc(rows.slice(0, 2).map(row => row.name).join(", ")) + (rows.length > 2 ? ` +${rows.length - 2}` : "");
    const manage = org => `/organizations?id=${org.id}&days=${days}`;

    // Diqqat talab qiladigan holatlar: kechikkan navbat, auditsiz yoki to'xtatilgan korxonalar, past aniqlik, tizim
    const alerts = [];
    const late = orgs.filter(org => org.stale).sort((x, y) => y.stale - x.stale);
    if (late.length) alerts.push(["red", "clock", `${count(audit.stale_queue)} ta audit 24 soatdan ortiq tekshirilmagan`, names(late), manage(late[0])]);
    const silent = orgs.filter(org => org.active && !org.audits);
    if (silent.length) alerts.push(["violet", "building", `${count(silent.length)} ta faol korxonadan audit kelmagan`, names(silent), manage(silent[0])]);
    const weak = orgs.filter(org => org.products && share(org.recognized, org.products) < 60).sort((x, y) => x.recognized / x.products - y.recognized / y.products);
    if (weak.length) alerts.push(["amber", "scan", `${esc(weak[0].name)}: tanish aniqligi ${share(weak[0].recognized, weak[0].products)}%`,
      "Katalogni to‘ldirish aniqlikni oshiradi", `/admin?organization=${weak[0].id}`]);
    const empty_ = orgs.filter(org => org.active && !org.stores);
    if (empty_.length) alerts.push(["blue", "store", `${count(empty_.length)} ta korxonada do‘kon qo‘shilmagan`, names(empty_), manage(empty_[0])]);
    const off = orgs.filter(org => !org.active);
    if (off.length) alerts.push(["", "x", `${count(off.length)} ta korxona to‘xtatilgan`, names(off), manage(off[0])]);
    if (system?.catalog_stale) alerts.push(["amber", "refresh", "Katalog indeksi eskirgan", "Katalog sahifasida «Qayta o‘rganish»ni bosing", "/admin"]);
    const item = (tone, glyph, title, note, href) => `<li><a class="d2-item" href="${href}"><span class="d2-tile ${tone}">${icon(glyph)}</span>
      <span><b>${title}</b><small>${note}</small></span>${icon("chevron")}</a></li>`;

    const busiest = Math.max(1, ...orgs.map(org => org.audits));
    const groups = [["all", "Barchasi", () => true], ["watch", "E’tibor kerak", org => orgState(org)[2] === "watch"],
      ["silent", "Auditsiz", org => orgState(org)[2] === "silent"], ["off", "To‘xtatilgan", org => !org.active]];
    const sys = (ok, label, value) => `<div class="sys-line ${ok ? "ok" : "warn"}"><i></i><span>${label}</span><strong>${value}</strong></div>`;
    const healthy = system && system.ok && system.loaded && system.database_ready && !system.catalog_stale;
    const statuses = [["submitted", audit.pending], ["approved", audit.approved], ["returned", audit.returned]];
    const decided = audit.approved + audit.returned;

    body.innerHTML = `<div class="d2">
      <div class="d2-kpis">
        ${kpi("green", "building", "Korxonalar", `${count(stats.organizations.active)}<small> / ${count(stats.organizations.total)}</small>`,
          stats.growth.organizations ? `+${count(stats.growth.organizations)} ta yangi` : `${count(audit.reporting_orgs)} tasidan audit keldi`)}
        ${kpi("blue", "report", "Auditlar", count(audit.total), versus(delta(audit.total, before.total)), line(bucket => bucket.count))}
        ${kpi("amber", "clock", "Navbat", count(audit.open_queue), audit.stale_queue ? `${count(audit.stale_queue)} tasi 24 soatdan ortiq` : "Kechikkan audit yo‘q")}
        ${kpi("teal", "scan", "Tanish aniqligi", percent(recognition),
          before.products && recognition != null ? versus(delta(recognition, share(before.recognized, before.products), {points: true})) : `${count(audit.products)} ta mahsulot`,
          line(bucket => bucket.products ? 100 * bucket.recognized / bucket.products : null))}
        ${kpi("violet", "users", "Xodimlar", `${count(audit.authors)}<small> / ${count(stats.members.active)}</small>`,
          stats.growth.members ? `+${count(stats.growth.members)} ta yangi hisob` : "audit yuborganlar")}
        ${kpi("red", "store", "Do‘konlar", `${count(audit.active_stores)}<small> / ${count(stats.stores)}</small>`, `${count(field.visits)} ta tashrif`)}
      </div>
      <div class="d2-row">${comboPanel(stats.trend, audit.total)}
        <section class="d2-card">${cardHead("check-circle", "Tizim holati", "Xizmatlar va ma’lumotlar bazasi",
            system ? `<span class="d2-badge${healthy ? " calm" : ""}">${healthy ? "Ishlayapti" : "E’tibor kerak"}</span>` : "", "teal")}
          ${system ? `<div class="sys-list">
            ${sys(system.loaded, "Tahlil xizmati", system.loaded ? "Ishlayapti" : "Yuklanmoqda")}
            ${sys(system.database_ready, "Ma’lumotlar bazasi", system.database_ready ? "Ulangan" : "Javob bermayapti")}
            ${sys(!system.catalog_stale, "Katalog indeksi", system.catalog_stale ? "Qayta o‘rganish kerak" : "Yangi")}
            ${sys(system.ocr, "Yozuvni o‘qish", system.ocr ? "Yoqilgan" : "O‘chirilgan")}</div>`
            : empty("Holat olinmadi", "Tizim holatini hozir o‘qib bo‘lmadi.", "info")}
          <div class="d2-fill"><div><span>O‘rtacha tekshiruv vaqti</span><strong>${reviewTime(audit.review_seconds)}</strong></div>
            <div class="d2-fill-note"><span>Tasdiqlash ulushi ${percent(share(audit.approved, decided))}</span><span>${count(audit.gaps)} ta bo‘sh joy topildi</span></div></div>
        </section></div>
      <section class="d2-card">${cardHead("building", "Korxonalar holati", `Auditlar, navbat va tanish aniqligi · oxirgi ${days} kun`, more("/organizations", "Barchasi"))}
          ${orgs.length ? `<div class="chip-row" role="group" aria-label="Korxonalarni saralash">${groups.map(([key, label, test], i) =>
              `<button type="button" class="v2chip" data-org-filter="${key}" aria-pressed="${!i}">${label}<small>${count(orgs.filter(test).length)}</small></button>`).join("")}</div>
            ${table(["Korxona", "Auditlar", "Navbat", "Tanish", "So‘nggi audit", "Holat", ""], orgs.map(org => {
              const [kind, label, key] = orgState(org);
              return `<tr data-org-state="${key}"><td>${orgCell(org)}</td>
                <td><div class="org-bar"><i style="--value:${100 * org.audits / busiest}%"></i><b>${count(org.audits)}</b>${delta(org.audits, org.previous_audits)}</div></td>
                <td>${org.stale ? `<strong class="late">${count(org.pending)}</strong>` : count(org.pending)}</td>
                <td>${percent(share(org.recognized, org.products))}</td><td>${esc(rastaDate(org.last_submission))}</td><td>${tag(label, kind)}</td>
                <td><a class="iconbtn" href="${manage(org)}" aria-label="${esc(org.name)} — boshqarish" title="Boshqarish">${icon("chevron")}</a></td></tr>`;
            }).join(""))}` : empty("Korxonalar hali yo‘q", "Birinchi korxonani yaratish uchun yuqoridagi tugmani bosing.", "building")}
        </section>
      <div class="d2-row three">
        <section class="d2-card">${cardHead("alert", "Diqqat talab qiladi", "Platforma bo‘yicha kechikish va xavflar",
            alerts.length ? `<span class="d2-badge">${count(alerts.length)} ta</span>` : '<span class="d2-badge calm">Joyida</span>', "amber")}
          ${alerts.length ? `<ul class="d2-list">${alerts.slice(0, 5).map(alert => item(...alert)).join("")}</ul>`
            : empty("Hammasi joyida", "Kechikkan navbat, auditsiz yoki to‘xtatilgan korxona yo‘q.", "check")}</section>
        <section class="d2-card">${cardHead("report", "Audit holati", "Tanlangan davr")}
          ${audit.total ? `<div class="status-track" aria-hidden="true">${statuses.map(([status, value]) =>
            `<i class="${status}" style="flex:${value}"${value ? "" : " hidden"}></i>`).join("")}</div>` : ""}
          ${statuses.map(([status, value]) => `<div class="state-line">${reportTag(status)}<strong>${count(value)}</strong></div>`).join("")}
          <div class="state-line"><span>Topilgan mahsulotlar</span><strong>${count(audit.products)}</strong></div>
          <div class="state-line"><span>Tanilgan mahsulotlar</span><strong>${count(audit.recognized)}</strong></div></section>
        <section class="d2-card">${cardHead("route", "Dala ishlari", "Agentlar tashrifi va topshirishlari", "", "violet")}
          <div class="d2-stats">
            <div><span>Tashriflar</span><strong>${count(field.visits)}</strong><span>${count(field.finished)} ta yakunlangan</span></div>
            <div><span>Topshirilgan tovar</span><strong>${count(field.units)}</strong><span>dona</span></div>
            <div><span>Jami hisoblar</span><strong>${count(stats.members.total)}</strong><span>${count(stats.members.admins)} admin · ${count(stats.members.operators)} agent</span></div>
            <div><span>Do‘konlar</span><strong>${count(stats.stores)}</strong><span>${count(audit.active_stores)} tasida audit bo‘lgan</span></div>
          </div></section>
      </div>
      ${platformEvents(stats.events)}</div>`;
    body.querySelectorAll("[data-org-filter]").forEach(control => control.onclick = () => {
      body.querySelectorAll("[data-org-filter]").forEach(other => other.setAttribute("aria-pressed", String(other === control)));
      body.querySelectorAll("[data-org-state]").forEach(row => {
        const key = control.dataset.orgFilter;
        row.hidden = key !== "all" && row.dataset.orgState !== key;
      });
    });
  }

  async function reports() {
    const id = queries.get("id");
    if (id) { await reportDetails(id); return; }
    const manager = session.user.role === "org_admin";
    const filters = reportFilters();
    const offset = Number(queries.get("offset")) || 0;
    const canExport = manager && filters.get("status") !== "draft";
    heading(manager ? "Hisobotlar" : "Mening hisobotlarim", "Auditlarni oching, filtrlang va tekshiruv holatini kuzating.",
      (canExport ? button("csv-export", "CSV yuklash", "download", false) : "") + link("/", "Yangi tahlil", true, "plus"));
    const params = new URLSearchParams(filters);
    params.set("offset", String(offset));
    const [data, {stores}, {users}] = await Promise.all([
      rastaJson("/api/reports?" + params), rastaJson("/api/stores"),
      manager ? rastaJson("/api/members") : Promise.resolve({users: []})
    ]);
    const select = (label, name, defaultLabel, items) => `<label class="field"><span>${label}</span>
      <select class="input" name="${name}"><option value="">${defaultLabel}</option>
      ${items.map(([value,text]) => `<option value="${esc(value)}">${esc(text)}</option>`).join("")}</select></label>`;
    const dateField = (label, name) => `<label class="field"><span>${label}</span><input class="input" name="${name}" type="date"></label>`;
    const paged = nextOffset => reportsUrl(new URLSearchParams({...Object.fromEntries(filters), offset: nextOffset}));
    const current = filters.get("status") || "";
    const tab = (status, label) => {
      const next = new URLSearchParams(filters);
      if (status) next.set("status", status); else next.delete("status");
      return `<a class="v2chip" href="${reportsUrl(next)}"${status === current ? ' aria-current="true"' : ""}>${label}${status === current ? `<small>${count(data.total)}</small>` : ""}</a>`;
    };
    body.innerHTML = `<nav class="chip-row" aria-label="Holat bo‘yicha">${tab("", "Barchasi")}${tab("submitted", "Tekshiruvda")}
        ${tab("approved", "Tasdiqlangan")}${tab("returned", "Qaytarilgan")}${tab("draft", "Qoralama")}</nav>
      <section class="card work-section report-list">
      <div class="panel-heading"><div><h2>Auditlar ro‘yxati</h2><p>${count(data.total)} ta natija</p></div>
      <div class="page-actions">
        <button class="btn filter-toggle" id="filter-toggle" type="button" aria-controls="report-filters" aria-expanded="false">${icon("search")}
          Filtrlar${filters.size ? ` (${filters.size})` : ""}</button></div></div>
      <form class="report-filters" id="report-filters" data-collapsed="true">
        <input type="hidden" name="status">
        ${select("Do‘kon", "store_id", "Barcha do‘konlar", stores.map(store => [store.id, store.name]))}
        ${manager ? select("Yuborgan", "author_id", "Barcha xodimlar", users.map(user => [user.id, user.username])) : ""}
        ${dateField("Boshlanish", "from")}${dateField("Tugash", "to")}
        <div class="filter-actions"><button class="btn primary" type="submit">${icon("search")} Filtrlash</button>
          ${filters.size ? `<a class="btn ghost" href="${current ? reportsUrl(new URLSearchParams({status: current})) : "/reports"}">Tozalash</a>` : ""}</div>
      </form>
      <div class="err" id="report-error" role="alert"></div>
      ${data.reports.length ? reportRows(data.reports, filters) : empty("Hisobotlar topilmadi", "Filtrlarni o‘zgartiring yoki yangi tahlil yarating.")}
      ${data.has_more || offset ? `<div class="pager">${offset ? link(paged(Math.max(0, offset-50)), "Oldingi") : ""}
        ${data.has_more ? link(paged(offset+50), "Keyingi") : ""}</div>` : ""}</section>`;
    const form = $("report-filters");
    $("filter-toggle").onclick = event => {
      const open = form.dataset.collapsed === "true";
      form.dataset.collapsed = String(!open);
      event.currentTarget.setAttribute("aria-expanded", String(open));
    };
    for (const [key,value] of filters) {
      const control = form.elements.namedItem(key);
      if (control) control.value = value;
    }
    form.onsubmit = event => {
      event.preventDefault();
      const values = reportFilters(new FormData(form));
      if (values.has("from") && values.has("to") && values.get("from") > values.get("to")) {
        $("report-error").textContent = "Boshlanish sanasi tugash sanasidan keyin bo‘lishi mumkin emas.";
        return;
      }
      location.assign(reportsUrl(values));
    };
    if (canExport) $("csv-export").onclick = () => exportReports(filters);
  }
  async function exportReports(filters) {
    const control = $("csv-export");
    control.disabled = true;
    $("report-error").textContent = "";
    try {
      const response = await rastaFetch("/api/reports/export.csv?" + filters);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(typeof error.detail === "string" ? error.detail : "CSV yuklanmadi.");
      }
      const url = URL.createObjectURL(await response.blob());
      const anchor = Object.assign(document.createElement("a"), {href: url, download: "rasta-auditlar.csv"});
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      $("report-error").textContent = error.message;
    } finally { control.disabled = false; }
  }
  async function reportDetails(id) {
    const endpoint = "/api/reports/" + encodeURIComponent(id);
    const report = await rastaJson(endpoint);
    const result = report.result, summary = result.summary;
    const showReview = session.user.role === "org_admin" && report.status === "submitted";
    const canSend = report.author === session.user.username && ["draft", "returned"].includes(report.status);
    heading(`${report.store || "Javon auditi"} — javon auditi`, `Yuborgan: ${report.author} · ${rastaDate(report.submitted || report.created)}`,
      canSend ? button("resubmit", "Hisobotni yuborish", "upload") : "", [reportsUrl(reportFilters()), "Hisobotlar"],
      { eyebrow: reportTag(report.status), page: report.store || "Javon auditi" });
    const found = summary.num_products, known = summary.num_known;
    const missing = summary.num_unknown ?? found - known;
    const dots = ["var(--signal)", "var(--blue)", "var(--amber)", "var(--violet)", "var(--teal)", "var(--danger)"];
    const eventNames = { submitted: "Agent yubordi", approved: "Tasdiqlandi", returned: "Qaytarildi", draft: "Qoralama saqlandi" };
    const eventIcons = { submitted: "upload", approved: "check", returned: "refresh", draft: "report" };
    body.innerHTML = `<div class="d2">
      <div class="d2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        ${kpi("blue", "box", "Aniqlangan", count(found), "mahsulot")}
        ${kpi("teal", "scan", "Tanish aniqligi", percent(share(known, found)), `${count(known)} ta tanildi`)}
        ${kpi(summary.oos_gaps ? "red" : "green", "check-circle", "Bo‘sh joylar", count(summary.oos_gaps), summary.oos_facings ? `taxminan ${count(summary.oos_facings)} dona` : "")}
        ${kpi("green", "layers", "Javon to‘liqligi", summary.fill_pct == null ? "—" : `${Math.round(summary.fill_pct)}%`, summary.fill_pct == null ? "zona belgilanmagan" : "")}
        ${kpi("amber", "alert", "Katalogda yo‘q", count(missing), "mahsulot")}
      </div>
      <div class="review-grid">
        <div>
          <section class="d2-card">${cardHead("image", "Javon rasmi", `${count(result.detections.length)} ta belgi · ${count(result.gaps.length)} ta bo‘sh joy`,
              `<div class="segmented" role="group" aria-label="Rasm ko‘rinishi"><button type="button" data-marks="1" aria-pressed="true">Belgilar bilan</button><button type="button" data-marks="" aria-pressed="false">Asl rasm</button></div>`)}
            <div class="audit-image" id="audit-image"><img src="${endpoint}/photo" alt="Hisobotdagi javon rasmi"><div id="audit-overlay" aria-hidden="true"></div></div>
          </section>
          <section class="d2-card">${cardHead("box", "Tanilgan mahsulotlar", `${count(summary.products.length)} xil mahsulot`)}
            ${summary.products.length ? table(["Mahsulot", "Brend", "Soni", "Ulush"], summary.products.map((product, i) => `<tr>
                <td><i class="product-dot" style="--dot:${dots[i % dots.length]}"></i><strong>${esc(product.name)}</strong></td><td>${esc(product.brand || "—")}</td>
                <td>${count(product.facings)}</td><td>${percent(share(product.facings, found))}</td></tr>`).join(""))
              : empty("Mahsulot tanilmadi", "Katalogga mahsulot qo‘shilgach, ular shu yerda ko‘rinadi.", "box")}</section>
        </div>
        <div>
          ${showReview ? `<form class="d2-card decision" id="decision">${cardHead("check-circle", "Qaror qabul qilish", "Tasdiqlash yoki izoh bilan qaytarish")}
            <div class="decision-choice" role="group" aria-label="Qaror">
              <button type="button" data-choice="approved" aria-pressed="true">${icon("check")}Tasdiqlash</button>
              <button type="button" data-choice="returned" aria-pressed="false">${icon("refresh")}Qaytarish</button></div>
            <label class="field"><span>Admin izohi</span><textarea class="input" name="feedback" rows="4" maxlength="1000"></textarea></label>
            <div class="chip-row" aria-label="Tayyor izohlar">${["Rasm xira", "Zona noto‘g‘ri", "Narx yorlig‘i yo‘q", "Javon to‘liq emas"].map(text =>
              `<button type="button" class="v2chip" data-reason="${text}">${text}</button>`).join("")}</div>
            <div class="err" id="decision-error" role="alert"></div>
            <button class="btn primary" type="submit">${icon("upload")}Qarorni yuborish</button></form>` : ""}
          ${report.note || report.feedback ? `<section class="d2-card">${cardHead("info", "Izohlar")}
            ${report.note ? `<p class="review-note"><b>Agent izohi</b>${esc(report.note)}</p>` : ""}
            ${report.feedback ? `<p class="review-note"><b>Admin izohi</b>${esc(report.feedback)}</p>` : ""}</section>` : ""}
          ${report.events.length ? `<section class="d2-card">${cardHead("clock", "Audit tarixi")}
            <ol class="timeline">${report.events.map(event => `<li class="${event.status}"><i>${icon(eventIcons[event.status] || "report")}</i>
              <div><b>${eventNames[event.status] || statusNames[event.status]}</b>${esc(event.username)} · ${esc(rastaDate(event.created))}
              ${event.note ? `<p>${esc(event.note)}</p>` : ""}</div></li>`).join("")}</ol></section>` : ""}
        </div>
      </div></div>`;
    const [width, height] = result.size;
    const box = (coords, kind) => {
      const [x1,y1,x2,y2] = coords;
      return `<i class="audit-mark ${kind}" style="left:${100*x1/width}%;top:${100*y1/height}%;width:${100*(x2-x1)/width}%;height:${100*(y2-y1)/height}%"></i>`;
    };
    $("audit-overlay").innerHTML = result.detections.map(item => box(item.b, item.s ? "known" : "unknown")).join("")
      + result.gaps.map(item => box(item, "gap")).join("");
    body.querySelectorAll("[data-marks]").forEach(control => control.onclick = () => {
      $("audit-overlay").hidden = !control.dataset.marks;
      body.querySelectorAll("[data-marks]").forEach(item => item.setAttribute("aria-pressed", String(item === control)));
    });
    if (showReview) {
      const form = $("decision"), note = form.elements.feedback;
      let choice = "approved";
      form.querySelectorAll("[data-choice]").forEach(control => control.onclick = () => {
        choice = control.dataset.choice;
        form.querySelectorAll("[data-choice]").forEach(item => item.setAttribute("aria-pressed", String(item === control)));
      });
      form.querySelectorAll("[data-reason]").forEach(control => control.onclick = () => {
        note.value = (note.value.trim() ? note.value.trim() + ". " : "") + control.dataset.reason;
        note.focus();
      });
      form.onsubmit = async event => {
        event.preventDefault();
        const send = event.submitter;
        $("decision-error").textContent = "";
        if (choice === "returned" && !note.value.trim()) { $("decision-error").textContent = "Qaytarish uchun izoh yozing."; note.focus(); return; }
        send.disabled = true;
        try {
          await rastaJson(endpoint + "/review", "POST", {status: choice, feedback: note.value});
          await render(() => reportDetails(id));
        } catch (error) { $("decision-error").textContent = error.message; send.disabled = false; }
      };
    }
    if (canSend) $("resubmit").onclick = async () => {
      try {
        const { stores } = await rastaJson("/api/stores");
        if (!stores.length) throw new Error("Korxona admini avval do‘kon qo‘shishi kerak.");
        const legal = report.visit_id && report.store_id ? stores.filter(store => store.id === report.store_id) : stores;
        if (!legal.length) throw new Error("Bu do‘kon sizga biriktirilmagan.");
        const options = legal.map(store => `<option value="${store.id}">${esc(store.name)}</option>`).join("");
        openEditor("Hisobotni yuborish", `<label class="field"><span>Do‘kon</span><select class="input" name="store_id" required><option value="">Do‘konni tanlang</option>${options}</select></label>`
          + noteField("Izoh", "note"), async values => {
          await rastaJson(endpoint + "/submit", "POST", {store_id: Number(values.store_id), note: values.note});
          await render(() => reportDetails(id));
        }, {store_id: report.store_id || "", note: report.note});
      } catch (error) { showError(error); }
    };
  }

  async function organizations() {
    const orgId = Number(queries.get("id"));
    const { organizations: rows } = await rastaJson("/api/organizations");
    const selected = rows.find(row => row.id === orgId);
    if (selected) { await organizationDetails(selected); return; }
    heading("Korxonalar", "Platformadagi korxonalar va ularning ish maydonlari.", button("add-org", "Korxona yaratish"));
    const totals = rows.reduce((acc,row) => ({active: acc.active + row.active, members: acc.members + row.members,
      reports: acc.reports + row.reports}), {active:0,members:0,reports:0});
    body.innerHTML = `<div class="work-metrics">${metric("Korxonalar", count(rows.length), "building")}
      ${metric("Faol korxonalar", count(totals.active), "check")}
      ${metric("Hisoblar", count(totals.members), "users","blue")}
      ${metric("Yuborilgan auditlar", count(totals.reports), "report","amber")}</div>
      <section class="card work-section"><div class="panel-heading"><h2>Korxonalar ro‘yxati</h2>
          <input class="input org-search" id="org-search" type="search" placeholder="Korxona qidirish" aria-label="Korxona qidirish"></div>
        <div class="chip-row" role="group" aria-label="Holat bo‘yicha">${[["all", "Barchasi", rows.length], ["active", "Faol", totals.active],
          ["off", "To‘xtatilgan", rows.length - totals.active]].map(([key, label, total], i) =>
          `<button type="button" class="v2chip" data-org-list="${key}" aria-pressed="${!i}">${label}<small>${count(total)}</small></button>`).join("")}</div>
        ${table(["Korxona","Holat","Hisoblar","Do‘konlar","Auditlar",""], rows.map(row => `<tr data-org-row="${row.active ? "active" : "off"}" data-name="${esc(row.name.toLowerCase())}">
          <td><div class="member-cell"><b aria-hidden="true">${esc(row.name.slice(0, 1).toUpperCase())}</b><strong>${esc(row.name)}</strong></div></td>
          <td>${tag(row.active ? "Faol" : "To‘xtatilgan",row.active ? "approved" : "returned")}</td>
          <td>${count(row.members)}</td><td>${count(row.stores)}</td><td>${count(row.reports)}</td>
          <td><div class="page-actions">${link(`/admin?organization=${row.id}`,"Katalog")}
            ${link(`/organizations?id=${row.id}`,"Boshqarish")}</div></td></tr>`).join(""))}
        <p class="work-loading" id="org-none" hidden>Mos korxona topilmadi.</p></section>`;
    let orgFilter = "all";
    const applyOrgFilter = () => {
      const query = $("org-search").value.trim().toLowerCase();
      let shown = 0;
      body.querySelectorAll("[data-org-row]").forEach(row => {
        row.hidden = (orgFilter !== "all" && row.dataset.orgRow !== orgFilter) || !row.dataset.name.includes(query);
        shown += !row.hidden;
      });
      $("org-none").hidden = shown > 0;
    };
    $("org-search").oninput = applyOrgFilter;
    body.querySelectorAll("[data-org-list]").forEach(control => control.onclick = () => {
      orgFilter = control.dataset.orgList;
      body.querySelectorAll("[data-org-list]").forEach(other => other.setAttribute("aria-pressed", String(other === control)));
      applyOrgFilter();
    });
    $("add-org").onclick = () => openEditor("Korxona va birinchi admin", nameField("Korxona nomi") + usernameField + passwordField(), async values => {
      const org = await rastaJson("/api/organizations", "POST", values);
      location.assign(`/organizations?id=${org.id}`);
    });
    if (queries.get("create") === "1") {
      queries.delete("create");
      history.replaceState(null, "", queries.size ? "/organizations?" + queries : "/organizations");
      $("add-org").onclick();
    }
  }
  async function organizationDetails(org, days = requestedDays()) {
    heading(org.name, org.active ? "Faol ish maydoni" : "To‘xtatilgan korxona",
      link(`/admin?organization=${org.id}`, "Mahsulot katalogi", false, "box")
      + periodLabel + button("edit-org", "Sozlamalar", "building", false) + button("add-member", "Admin yaratish"),
      ["/organizations", "Korxonalar"]);
    bindPeriod(days, next => organizationDetails(org, next));
    $("edit-org").onclick = () => openEditor("Korxona sozlamalari", nameField("Korxona nomi") + activeField, async values => {
      await rastaJson(`/api/organizations/${org.id}`, "PATCH", {name:values.name, active: Boolean(values.active)});
      await render(organizations);
    }, org);
    const stats = await rastaJson(`/api/organizations/${org.id}/overview?days=${days}`);
    if ($("days").value !== days) return;
    body.innerHTML = `<div class="work-metrics">
      ${metric("Korxona hisoblari", count(stats.members.total), "users", "green", `${count(stats.members.active)} ta faol`)}
      ${metric("Operatorlar", count(stats.members.operators), "user", "blue", `${count(stats.members.admins)} ta admin`)}
      ${metric("Ro‘yxatdagi do‘konlar", count(stats.stores), "store", "violet")}
      ${metric("Kelgan auditlar", count(stats.audits.total), "report", "amber", `Oxirgi ${days} kun`)}
      </div>${platformAuditPanels(stats)}
      <div class="card organization-activity-note">${icon("calendar")}<span>So‘nggi audit</span>
        <strong>${esc(rastaDate(stats.audits.last_submission))}</strong></div>
      <div id="organization-admins"></div>${platformEvents(stats.events, true)}`;
    await memberList(`/api/organizations/${org.id}/members`, "Korxona adminlari", "Admin", () => render(organizations),
      "org_admin", $("organization-admins"));
  }
  async function members() {
    heading("Xodimlar", `${session.user.organization} jamoasining foydalanuvchi hisoblari.`,
      link("/field", "Do‘kon biriktirish", false, "visit") + button("add-member", "Agent yaratish"));
    await memberList("/api/members", "Jamoa hisoblari", "Agent", () => render(members), "operator");
    const yes = `<td>${icon("check-circle")}</td>`, no = `<td class="no">${icon("x")}</td>`;
    body.insertAdjacentHTML("beforeend", `<section class="d2-card" style="margin-top:20px">${cardHead("check-circle", "Rollar va ruxsatlar", "Kim nimani ko‘ra va o‘zgartira oladi")}
      <div class="work-table-wrap"><table class="work-table rights"><thead><tr><th scope="col">Imkoniyat</th><th scope="col">Super admin</th><th scope="col">Korxona admini</th><th scope="col">Agent</th></tr></thead>
      <tbody>${[["Korxonalarni boshqarish", 1, 0, 0], ["Katalog va mahsulotlar", 1, 1, 0], ["Do‘kon va agent biriktirish", 0, 1, 0],
        ["Auditni tasdiqlash / qaytarish", 0, 1, 0], ["Fotoaudit yuborish", 0, 1, 1], ["Tashrif va tovar topshirish", 0, 0, 1]]
        .map(([name, ...cells]) => `<tr><td>${name}</td>${cells.map(cell => cell ? yes : no).join("")}</tr>`).join("")}</tbody></table></div></section>`);
  }
  async function memberList(endpoint, title, label, refresh, editableRole, target = body) {
    const { users } = await rastaJson(endpoint);
    const active = users.filter(user => user.active).length, agents = users.filter(user => user.role === "operator").length;
    const summary = target === body ? `<div class="work-metrics">
      ${metric("Jami xodimlar", count(users.length), "users", "blue", `${count(active)} ta faol`)}
      ${metric("Agentlar", count(agents), "route", "green")}
      ${metric("Adminlar", count(users.length - agents), "check-circle", "violet")}
      ${metric("To‘xtatilgan", count(users.length - active), "clock", "amber")}</div>` : "";
    target.innerHTML = `${summary}<section class="card work-section"><div class="panel-heading"><h2>${title}</h2></div>${users.length
      ? table(["Foydalanuvchi","Rol","Holat",""], users.map(user => `<tr><td><div class="member-cell"><b aria-hidden="true">${esc(user.username.slice(0, 1).toUpperCase())}</b>
        <strong>${esc(user.username)}</strong></div></td>
        <td><span class="role-tag${user.role === "operator" ? "" : " admin"}">${icon(user.role === "operator" ? "user" : "check-circle")}${rastaRole(user.role)}</span></td>
        <td>${tag(user.active ? "Faol" : "To‘xtatilgan", user.active ? "approved" : "returned")}</td>
        <td>${user.role === editableRole ? `<button class="btn" data-member="${user.id}">Tahrirlash</button>` : ""}</td></tr>`).join(""))
      : empty("Hisoblar hali yo‘q", "Yangi hisob yaratish uchun yuqoridagi tugmani bosing.", "users")}</section>`;
    $("add-member").onclick = () => openEditor(`${label} yaratish`, usernameField + passwordField(), async values => {
      await rastaJson(endpoint, "POST", values);
      await refresh();
    });
    target.querySelectorAll("[data-member]").forEach(button => button.onclick = () => {
      const user = users.find(item => item.id === Number(button.dataset.member));
      openEditor(user.username, activeField + passwordField(false), async values => {
        await rastaJson(`${endpoint}/${user.id}`, "PATCH", {active: Boolean(values.active), password: values.password || null});
        await refresh();
      }, user);
    });
  }
  async function stores(days = requestedDays()) {
    const id = Number(queries.get("id"));
    const stats = await rastaJson(`/api/field/overview?days=${days}${id ? "&store_id=" + id : ""}`);
    const rows = stats.stores;
    const fields = nameField("Do‘kon nomi") + field("Manzil", "address", 'maxlength="200"');
    if (id) {
      const store = rows[0];
      heading(store.name, store.address || "Do‘kon statistikasi", periodLabel
        + button("edit-store", "Tahrirlash", "store", false), [`/stores?days=${days}`, "Do‘konlar"]);
      bindPeriod(days, stores);
      const reports = new URLSearchParams({store_id: store.id, from: stats.from, to: stats.to});
      body.innerHTML = `<div class="work-metrics">
        ${metric("Tashriflar", count(store.visits), "visit", "green", `${count(store.finished)} ta yakunlangan`)}
        ${metric("Fotoauditlar", count(store.audits), "report", "blue", `${count(store.gaps)} ta bo‘sh joy`)}
        ${metric("Topshirilgan tovar", count(store.units), "box", "violet", "dona")}
        ${metric("Faol agentlar", count(store.agents), "users", "amber", `${count(store.tasks_done)} ta topshiriq bajarilgan`)}
        </div>
        <div class="dashboard-grid">
          <section class="card dashboard-panel"><div class="panel-heading"><h2>So‘nggi tashriflar</h2>${link(reportsUrl(reports), "Fotoauditlar")}</div>
            ${stats.recent_visits.length ? stats.recent_visits.map(visit => `<a class="state-line drill-link" href="/field?id=${visit.id}">
              <span><strong>${esc(visit.agent)}</strong><br>${esc(rastaDate(visit.started))}</span>
              ${tag(visit.finished ? "Yakunlangan" : "Ochiq", visit.finished ? "approved" : "submitted")}</a>`).join("")
              : empty("Tashriflar hali yo‘q", "Tanlangan davrda qayd etilgan tashriflar shu yerda ko‘rinadi.", "visit")}
          </section>
          <section class="card dashboard-panel"><div class="panel-heading"><h2>Biriktirilgan agentlar</h2>${link("/field", "Biriktirish")}</div>
            ${stats.agents.length ? stats.agents.map(agent => `<div class="state-line"><strong>${esc(agent.username)}</strong>
              ${tag(agent.active ? "Faol" : "To‘xtatilgan", agent.active ? "approved" : "returned")}</div>`).join("")
              : empty("Agent biriktirilmagan", "Tashriflar sahifasida agentga do‘kon biriktiring.", "users")}
          </section>
        </div>
        <section class="card work-section"><div class="panel-heading"><h2>Topshirilgan mahsulotlar</h2></div>
          ${stats.delivery_items.length ? table(["Mahsulot","SKU","Dona"], stats.delivery_items.map(item => `<tr>
            <td>${esc(item.product)}</td><td>${esc(item.sku_id)}</td><td>${count(item.units)}</td></tr>`).join(""))
          : empty("Topshirishlar qayd etilmagan", "Agent qayd qilgan mahsulotlar shu yerda ko‘rinadi.", "box")}
        </section>`;
      $("edit-store").onclick = () => openEditor("Do‘konni tahrirlash", fields, async values => {
        await rastaJson(`/api/stores/${store.id}`, "PATCH", values);
        await render(() => stores(days));
      }, store);
      return;
    }
    heading("Do‘konlar", "Tashrif, fotoaudit va tovar topshirish natijalari — do‘kon kesimida.", periodLabel + button("add-store", "Do‘kon qo‘shish"));
    bindPeriod(days, stores);
    const state = store => !store.agents ? ["", "Agent yo‘q"] : !store.audits ? ["returned", "Auditsiz"]
      : store.gaps ? ["submitted", `Bo‘sh joy ${count(store.gaps)}`] : ["approved", "Faol"];
    const groups = [["all", "Barchasi", () => true], ["silent", "Auditsiz", store => !store.audits],
      ["gaps", "Bo‘sh joy bor", store => store.gaps > 0], ["free", "Agent yo‘q", store => !store.agents]];
    const card = store => {
      const rate = share(store.recognized, store.products);
      const tone = rate == null ? "var(--faint)" : rate >= 75 ? "var(--green)" : rate >= 50 ? "var(--amber)" : "var(--danger)";
      const [kind, label] = state(store);
      return `<a class="card store-v2" href="/stores?id=${store.id}&days=${days}" data-groups="${groups.filter(group => group[2](store)).map(group => group[0]).join(" ")}">
        <header><span class="d2-tile">${icon("store")}</span><div><h2>${esc(store.name)}</h2><small>${esc(store.address || "Manzil kiritilmagan")}</small></div></header>
        <div class="store-v2-stats"><span><strong>${count(store.visits)}</strong>Tashrif</span><span><strong>${count(store.audits)}</strong>Audit</span>
          <span><strong>${count(store.units)}</strong>Tovar</span></div>
        <div class="store-v2-share" style="--tone:${tone};--value:${rate ?? 0}%"><div><span>Tanish ulushi</span><b>${percent(rate)}</b></div><i></i></div>
        <footer><span>${count(store.agents)} ta agent${store.last_visit ? ` · ${esc(rastaDate(store.last_visit))}` : ""}</span>${tag(label, kind)}</footer></a>`;
    };
    body.innerHTML = rows.length ? `<div class="chip-row" role="group" aria-label="Do‘konlarni saralash">${groups.map(([key, label, test], i) =>
        `<button type="button" class="v2chip" data-group="${key}" aria-pressed="${!i}">${label}<small>${count(rows.filter(test).length)}</small></button>`).join("")}</div>
      <div class="store-grid">${rows.map(card).join("")}</div>`
      : `<section class="card work-section">${empty("Do‘konlar hali yo‘q", "Jamoa audit yuborishi uchun birinchi do‘konni qo‘shing.", "store")}</section>`;
    body.querySelectorAll("[data-group]").forEach(control => control.onclick = () => {
      body.querySelectorAll("[data-group]").forEach(item => item.setAttribute("aria-pressed", String(item === control)));
      body.querySelectorAll(".store-v2").forEach(item => { item.hidden = !item.dataset.groups.split(" ").includes(control.dataset.group); });
    });
    $("add-store").onclick = () => openEditor("Yangi do‘kon", fields, async values => {
      await rastaJson("/api/stores", "POST", values);
      await render(() => stores(days));
    });
  }
  // ---------- Landing sahifa (super admin): tashqi sahifadagi hamma matn shu yerdan boshqariladi ----------
  // Bo'lim: [id, nomi, izohi, ko'rsatish yo'li (yoki ""), maydonlar]. Maydon: [yo'l, turi, nomi, yordamchi matn].
  // Turlar: text, area, lines (har qatorda bitta), links (Nom + manzil qatorlari); ["group", nomi, maydonlar] — karta.
  const many = (path, count, label, fields) => Array.from({length: count}, (_, i) =>
    ["group", `${i + 1}-${label}`, fields.map(([key, type, name]) => [`${path}.${i}.${key}`, type, name])]);
  const button2 = (path, label) => [[`${path}.label`, "text", `${label} — matni`], [`${path}.href`, "text", `${label} — manzili`, "#bo‘lim, /sahifa yoki https://…"]];
  const siteForm = [
    ["menu", "Menyu", "Yuqoridagi havolalar va tugmalar", "", [["nav.links", "links", "Menyu havolalari"],
      ["nav.login", "text", "Kirish havolasi"], ["nav.demo", "text", "Demo tugmasi"]]],
    ["hero", "Bosh qism", "Sarlavha, izoh va ikki tugma", "", [["hero.title", "text", "Sarlavha"], ["hero.accent", "text", "Sarlavhaning rangli qismi"],
      ["hero.lead", "area", "Izoh"], ...button2("hero.primary", "Asosiy tugma"), ...button2("hero.secondary", "Ikkinchi tugma"),
      ["hero.note", "text", "Tugmalar ostidagi yozuv"]]],
    ["compare", "Oldin / Keyin", "Surat ustidagi yozuvlar va uchta raqam", "compare.show", [
      ["compare.beforeTitle", "text", "Chap yorliq"], ["compare.beforeNote", "text", "Chap yorliq izohi"],
      ["compare.afterTitle", "text", "O‘ng yorliq"], ["compare.afterNote", "text", "O‘ng yorliq izohi"],
      ...many("compare.stats", 3, "raqam", [["value", "text", "Raqam"], ["label", "text", "Nomi"]])]],
    ["trust", "Mijozlar qatori", "Faqat haqiqiy mijozlar nomini yozing", "trust.show", [["trust.title", "text", "Sarlavha"],
      ["trust.names", "lines", "Kompaniyalar", "Har qatorda bitta kompaniya"]]],
    ["app", "Mobil ilova", "Telefonlar yonidagi matn", "app.show", [["app.badge", "text", "Yorliq"],
      ["app.title", "text", "Sarlavha"], ["app.accent", "text", "Sarlavhaning rangli qismi"], ["app.lead", "area", "Izoh"],
      ...button2("app.primary", "Asosiy tugma"), ...button2("app.secondary", "Ikkinchi tugma"),
      ["app.perks", "lines", "Afzalliklar", "Har qatorda bitta afzallik"]]],
    ["sides", "Ikki tomon", "Agent va menejer kartalari", "sides.show", [["sides.eyebrow", "text", "Kichik sarlavha"],
      ["sides.title", "text", "Sarlavha"], ["sides.lead", "area", "Izoh"],
      ...[0, 1].map(i => ["group", `${i + 1}-karta`, [[`sides.cards.${i}.title`, "text", "Karta nomi"],
        [`sides.cards.${i}.items`, "lines", "Bandlar", "Har qatorda bitta band"]]])]],
    ["panel", "Bosh panel ko‘rinishi", "Panel rasmi ustidagi matn", "panel.show", [["panel.eyebrow", "text", "Kichik sarlavha"],
      ["panel.title", "text", "Sarlavha"], ["panel.lead", "area", "Izoh"]]],
    ["features", "Imkoniyatlar", "Beshta karta", "features.show", [["features.eyebrow", "text", "Kichik sarlavha"],
      ["features.title", "text", "Sarlavha"], ...many("features.cards", 5, "karta", [["title", "text", "Nomi"], ["text", "area", "Matni"]])]],
    ["day", "Agentning bir kuni", "Besh qadamli vaqt chizig‘i", "day.show", [["day.eyebrow", "text", "Kichik sarlavha"],
      ["day.title", "text", "Sarlavha"], ...many("day.steps", 5, "qadam", [["time", "text", "Vaqt"], ["title", "text", "Nomi"], ["note", "text", "Izoh"]])]],
    ["results", "Natijalar", "To‘rtta katta raqam — faqat o‘lchangan natijalar", "results.show", [
      ...many("results.items", 4, "raqam", [["value", "text", "Raqam"], ["name", "text", "Nomi"], ["note", "text", "Izoh"]])]],
    ["cta", "Demo formasi", "Sahifa oxiridagi so‘rov formasi — doim ko‘rinadi", "", [["cta.title", "text", "Sarlavha"], ["cta.lead", "area", "Izoh"],
      ["cta.primary", "text", "Yuborish tugmasi"], ["cta.secondary", "text", "Telegram havolasi matni", "Aloqa bo‘limida Telegram kiritilganda chiqadi"]]],
    ["contact", "Aloqa", "Footer va tugmalar shu manzillarni ishlatadi", "", [["contact.place", "text", "Manzil"], ["contact.email", "text", "Email"],
      ["contact.phone", "text", "Telefon"], ["contact.telegram", "text", "Telegram", "@ belgisisiz, masalan rasta_ai"]]],
    ["footer", "Footer", "Pastki qism", "", [["footer.tagline", "text", "Logo ostidagi yozuv"], ["footer.copyright", "text", "Mualliflik yozuvi"],
      ...[0, 1, 2].map(i => ["group", `${i + 1}-ustun`, [[`footer.columns.${i}.title`, "text", "Ustun nomi"],
        [`footer.columns.${i}.links`, "links", "Havolalar"]]])]],
  ];
  const at = (source, path) => path.split(".").reduce((value, key) => value?.[key], source);
  function place(target, path, value) {
    const keys = path.split(".");
    keys.slice(0, -1).reduce((node, key, i) => node[key] ??= /^\d+$/.test(keys[i + 1]) ? [] : {}, target)[keys.at(-1)] = value;
  }
  const LINK_LIMIT = 12;
  const linkRow = (item = {label: "", href: ""}) => `<div class="site-link-row">
    <input class="input" data-key="label" maxlength="80" placeholder="Nomi" aria-label="Havola nomi" value="${esc(item.label)}">
    <input class="input" data-key="href" maxlength="300" placeholder="#bo‘lim, /sahifa yoki https://…" aria-label="Havola manzili" value="${esc(item.href)}">
    <button class="iconbtn" type="button" data-remove-link aria-label="Havolani o‘chirish" title="O‘chirish">${icon("trash")}</button></div>`;
  const hint = text => text ? `<small class="site-hint">${text}</small>` : "";
  const siteInput = (content, item) => {
    if (item[0] === "group") return `<fieldset class="site-group"><legend>${item[1]}</legend>
      <div class="site-fields">${item[2].map(child => siteInput(content, child)).join("")}</div></fieldset>`;
    const [path, type, label, note = ""] = item;
    const value = at(content, path);
    if (type === "text") return `<label class="field"><span>${label}</span><input class="input" data-path="${path}" data-type="text" maxlength="600" value="${esc(value)}">${hint(note)}</label>`;
    if (type === "links") return `<div class="field site-wide site-links" data-path="${path}" data-type="links"><span>${label}</span>
      <div class="site-link-rows">${value.map(linkRow).join("")}</div>
      <button class="btn ghost site-add" type="button" data-add-link>${icon("plus")}Havola qo‘shish</button>
      ${hint("Manzil # (sahifa bo‘limi), / (ichki sahifa), https://, mailto: yoki tel: bilan boshlanadi.")}</div>`;
    const text = type === "lines" ? value.join("\n") : value;
    return `<label class="field site-wide"><span>${label}</span><textarea class="input" data-path="${path}" data-type="${type}" rows="${type === "area" ? 3 : Math.max(3, text.split("\n").length + 1)}" maxlength="${type === "area" ? 600 : 6000}">${esc(text)}</textarea>${hint(note)}</label>`;
  };
  const showSwitch = (content, path) => path ? `<label class="site-switch" title="Bo‘limni tashqi sahifada ko‘rsatish">
    <input type="checkbox" data-path="${path}" data-type="bool"${at(content, path) ? " checked" : ""}><i aria-hidden="true"></i>
    <em data-on="Ko‘rinadi" data-off="Yashirin"></em></label>` : "";
  // Landingdagi formadan kelgan demo so'rovlari: yangilari tepada ajralib turadi.
  const demoRequests = ({ requests, new: fresh }) => `<section class="card site-demo" aria-labelledby="demo-title">
    <header><span class="metric-icon ${fresh ? "amber" : "green"}">${icon("users")}</span>
      <div><h2 id="demo-title">Demo so‘rovlari</h2><p>${fresh ? `${count(fresh)} ta yangi so‘rov` : "Yangi so‘rov yo‘q"} · landingdagi formadan</p></div></header>
    ${requests.length ? `<ul class="site-demo-list">${requests.map(item => `<li class="${item.handled ? "done" : "new"}">
      <div><strong>${esc(item.name)}${item.company ? ` <small>· ${esc(item.company)}</small>` : ""}</strong>
        <a href="tel:${esc(item.phone.replace(/[^+\d]/g, ""))}">${esc(item.phone)}</a>
        ${item.message ? `<p>${esc(item.message)}</p>` : ""}</div>
      <time>${rastaDate(item.created)}</time>
      <button class="btn${item.handled ? " ghost" : ""}" type="button" data-demo="${item.id}" data-handled="${item.handled ? 1 : 0}">
        ${icon(item.handled ? "refresh" : "check")}${item.handled ? "Yangi deb belgilash" : "Bog‘lanildi"}</button></li>`).join("")}</ul>`
      : `<p class="site-demo-empty">Hali so‘rov kelmagan. Mehmon landingdagi “Demo so‘rash” formasini to‘ldirsa, shu yerda ko‘rinadi.</p>`}
  </section>`;
  async function site() {
    heading("Landing sahifa", "Tashqi sahifadagi matnlar, tugmalar, mijozlar ro‘yxati va aloqa ma’lumotlari.",
      `<a class="btn" href="/landing" target="_blank" rel="noopener">${icon("eye")}Sahifani ko‘rish</a>`
      + button("site-reset", "Standart holat", "refresh", false) + button("site-save", "Saqlash", "check"));
    const [{ content: saved }, demo] = await Promise.all([rastaJson("/api/landing"), rastaJson("/api/demo-requests")]);
    const content = mergeContent(saved);
    body.innerHTML = demoRequests(demo) + `<p class="site-state">${saved ? "Sahifada siz saqlagan matnlar ko‘rsatilmoqda." : "Hozir standart matnlar ko‘rsatilmoqda — hali hech narsa o‘zgartirilmagan."}
        Bo‘sh qoldirilgan tugma yoki yozuv sahifada chiqmaydi.</p>
      <div class="site-layout">
        <nav class="card site-nav" aria-label="Bo‘limlar">${siteForm.map(([id, title, , show]) =>
          `<a href="#site-${id}" data-section="${id}"><i class="site-dot${show && !at(content, show) ? " off" : ""}" aria-hidden="true"></i>
            <span>${title}</span><b class="site-changed" hidden>o‘zgargan</b></a>`).join("")}</nav>
        <form id="site-form" class="site-form" novalidate>${siteForm.map(([id, title, note, show, fields], i) =>
          `<details class="card site-section${show && !at(content, show) ? " is-hidden" : ""}" id="site-${id}"${i < 2 ? " open" : ""}>
          <summary><span><strong>${title}</strong><small>${note}</small></span>${showSwitch(content, show)}${icon("chevron")}</summary>
          <div class="site-fields">${fields.map(item => siteInput(content, item)).join("")}</div></details>`).join("")}
          <div class="err" id="site-error" role="alert"></div></form>
      </div>
      <div class="site-bar" id="site-bar" hidden><span>${icon("info")}Saqlanmagan o‘zgarishlar bor</span>
        <button class="btn" type="button" id="site-undo">Bekor qilish</button>
        <button class="btn primary" type="button" id="site-save-bar">${icon("check")}Saqlash</button></div>`;

    const form = $("site-form");
    const linkValue = box => [...box.querySelectorAll(".site-link-row")].map(row => ({
      label: row.querySelector('[data-key="label"]').value.trim(), href: row.querySelector('[data-key="href"]').value.trim()}))
      .filter(item => item.label || item.href);
    const valueOf = input => {
      const type = input.dataset.type;
      if (type === "bool") return input.checked;
      if (type === "links") return linkValue(input).map(item => ({label: item.label, href: item.href || "#"}));
      if (type === "lines") return input.value.split("\n").map(line => line.trim()).filter(Boolean);
      return input.value.trim();
    };
    const collect = () => {
      const next = {};
      form.querySelectorAll("[data-path]").forEach(input => place(next, input.dataset.path, valueOf(input)));
      return next;
    };
    const snapshot = section => JSON.stringify([...section.querySelectorAll("[data-path]")].map(valueOf));
    const initial = new Map([...form.querySelectorAll(".site-section")].map(section => [section.id, snapshot(section)]));
    let dirty = false;
    // Bo'limlar ro'yxatidagi belgilar va pastki panel: nima o'zgargani doim ko'rinib turadi.
    const refresh = () => {
      dirty = false;
      form.querySelectorAll(".site-section").forEach(section => {
        const changed = snapshot(section) !== initial.get(section.id);
        dirty ||= changed;
        const entry = body.querySelector(`[data-section="${section.id.slice(5)}"]`);
        entry.querySelector(".site-changed").hidden = !changed;
        const toggle = section.querySelector(".site-switch input");
        if (toggle) {
          section.classList.toggle("is-hidden", !toggle.checked);
          entry.querySelector(".site-dot").classList.toggle("off", !toggle.checked);
        }
      });
      $("site-bar").hidden = !dirty;
      $("site-save").disabled = !dirty;
    };
    // Havola manzillari tashqi sahifadagi bilan bir xil qoida bo'yicha tekshiriladi.
    const checkLinks = () => {
      let bad = 0;
      form.querySelectorAll('.site-link-row [data-key="href"]').forEach(input => {
        const wrong = Boolean(input.value.trim()) && safeHref(input.value.trim()) === "#";
        input.toggleAttribute("aria-invalid", wrong);
        bad += wrong;
      });
      return bad;
    };
    form.addEventListener("input", () => { checkLinks(); refresh(); });
    form.addEventListener("change", refresh);
    form.addEventListener("click", event => {
      const toggle = event.target.closest(".site-switch");
      if (toggle) {
        // Kalit sarlavha ichida: bosilganda bo'lim ochilib-yopilmasin, faqat kalit o'zgarsin.
        event.preventDefault();
        const input = toggle.querySelector("input");
        input.checked = !input.checked;
        refresh();
        return;
      }
      const add = event.target.closest("[data-add-link]");
      if (add) {
        const rows = add.parentElement.querySelector(".site-link-rows");
        if (rows.children.length >= LINK_LIMIT) return toast(`Ko‘pi bilan ${LINK_LIMIT} ta havola.`);
        rows.insertAdjacentHTML("beforeend", linkRow());
        rows.lastElementChild.querySelector("input").focus();
        refresh();
      }
      const remove = event.target.closest("[data-remove-link]");
      if (remove) { remove.parentElement.remove(); checkLinks(); refresh(); }
    });
    body.querySelector(".site-nav").addEventListener("click", event => {
      const entry = event.target.closest("[data-section]");
      if (!entry) return;
      event.preventDefault();
      const section = $("site-" + entry.dataset.section);
      section.open = true;
      section.scrollIntoView({behavior: "smooth", block: "start"});
    });
    window.onbeforeunload = event => { if (dirty) event.preventDefault(); };

    const save = async event => {
      const control = event.currentTarget;
      $("site-error").textContent = "";
      if (checkLinks()) {
        $("site-error").textContent = "Ba’zi havola manzillari noto‘g‘ri — ular qizil bilan belgilangan.";
        form.querySelector("[aria-invalid]").closest(".site-section").open = true;
        form.querySelector("[aria-invalid]").focus();
        return;
      }
      control.disabled = true;
      try {
        await rastaJson("/api/landing", "PUT", collect());
        dirty = false;
        toast("Saqlandi. Tashqi sahifa yangilandi.");
        await render(site);
      } catch (error) { $("site-error").textContent = error.message; control.disabled = false; }
    };
    const bindDemo = () => body.querySelector(".site-demo").onclick = async event => {
      const control = event.target.closest("[data-demo]");
      if (!control) return;
      control.disabled = true;
      try {
        await rastaJson(`/api/demo-requests/${control.dataset.demo}`, "PATCH", { handled: control.dataset.handled !== "1" });
        body.querySelector(".site-demo").outerHTML = demoRequests(await rastaJson("/api/demo-requests"));
        bindDemo();
      } catch (error) { toast(error.message); control.disabled = false; }
    };
    bindDemo();
    $("site-save").onclick = save;
    $("site-save-bar").onclick = save;
    $("site-undo").onclick = () => { dirty = false; render(site); };
    $("site-reset").onclick = () => openEditor("Standart holatga qaytarish",
      "<p>Siz saqlagan hamma matn o‘chiriladi va tashqi sahifa boshlang‘ich matnlarga qaytadi.</p>", async () => {
        await rastaJson("/api/landing", "DELETE");
        dirty = false;
        await render(site);
      });
    refresh();
  }

  rastaSession.then(value => {
    session = value;
    if (!value.workspaces || !value.user) {
      if (value.enabled !== undefined && !value.workspaces) location.replace("/");
      else if (value.unavailable) showError(new Error("Ish maydoni yuklanmadi. Server bilan bog‘lanishni tekshiring."));
      return;
    }
    const page = ({"/platform": platform, "/dashboard": dashboard, "/reports": reports, "/organizations": organizations,
      "/members": members, "/stores": stores, "/site": site})[path];
    if (page) render(page);
  });
}
