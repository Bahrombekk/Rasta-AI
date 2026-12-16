import { t } from "../i18n.js";

export default function mountPage() {
  const $ = id => document.getElementById(id);
  const body = $("field-body"), dialog = $("field-dialog"), form = $("field-form");
  const targetId = Number(new URLSearchParams(location.search).get("id"));
  const labels = {audit: t("Fotoaudit"), delivery: t("Tovar topshirish"), other: t("Boshqa ish")};
  const statuses = {pending: t("Kutilmoqda"), done: t("Bajarilgan"), cancelled: t("Bekor qilingan")};
  const number = new Intl.NumberFormat("uz-UZ");
  const count = value => number.format(value ?? 0);
  const workload = item => t("{audits} audit · {units} dona", {audits: count(item.audits), units: count(item.units)});
  let manager = false, snapshot, stores, onSave;

  // Sana va vaqt: hammasi Toshkent vaqti (UTC+5) bo'yicha. Topshiriq muddati — "YYYY-MM-DD"
  // yoki soati bilan "YYYY-MM-DDTHH:MM" ko'rinishidagi matn.
  const MONTHS = [t("yanvar"), t("fevral"), t("mart"), t("aprel"), t("may"), t("iyun"), t("iyul"), t("avgust"), t("sentabr"), t("oktabr"), t("noyabr"), t("dekabr")];
  const MONTH_TITLES = [t("Yanvar"), t("Fevral"), t("Mart"), t("Aprel"), t("May"), t("Iyun"), t("Iyul"), t("Avgust"), t("Sentabr"), t("Oktabr"), t("Noyabr"), t("Dekabr")];
  const WEEKDAYS = [t("Yakshanba"), t("Dushanba"), t("Seshanba"), t("Chorshanba"), t("Payshanba"), t("Juma"), t("Shanba")];
  const WEEK_SHORT = [t("Du"), t("Se"), t("Ch"), t("Pa"), t("Ju"), t("Sh"), t("Ya")];
  const clock = () => new Date(Date.now() + 5 * 3600 * 1000).toISOString();
  const todayStr = () => clock().slice(0, 10), nowStr = () => clock().slice(0, 16);
  const stampDay = seconds => new Date((seconds + 5 * 3600) * 1000).toISOString().slice(0, 10);
  const utc = day => new Date(day + "T00:00:00Z");
  const addDays = (day, n) => new Date(utc(day).getTime() + n * 86400000).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((utc(a) - utc(b)) / 86400000);
  const weekStart = day => addDays(day, -((utc(day).getUTCDay() + 6) % 7));
  const shiftMonth = (month, step) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1 + step, 1)).toISOString().slice(0, 7);
  const dayText = day => t("{day}-{month}", {day: +day.slice(8, 10), month: MONTHS[+day.slice(5, 7) - 1]})
    + (day.slice(0, 4) === todayStr().slice(0, 4) ? "" : " " + day.slice(0, 4));
  const longDay = day => t("{weekday}, {day}-{month}", {weekday: WEEKDAYS[utc(day).getUTCDay()], day: +day.slice(8, 10), month: MONTHS[+day.slice(5, 7) - 1]})
    + (day.slice(0, 4) === todayStr().slice(0, 4) ? "" : " " + day.slice(0, 4));
  const nearDay = (day, gap) => gap === 0 ? t("Bugun") : gap === 1 ? t("Ertaga") : gap === -1 ? t("Kecha") : dayText(day);
  const isLate = task => task.status === "pending" && !!task.due && task.due < (task.due.length > 10 ? nowStr() : todayStr());
  const whenText = seconds => nearDay(stampDay(seconds), daysBetween(stampDay(seconds), todayStr())) + ", " + rastaDate(seconds).slice(12);
  function dueInfo(due, pending = true, short = false) {
    const [day, time = ""] = due.split("T");
    const gap = daysBetween(day, todayStr());
    const late = pending && due < (time ? nowStr() : todayStr());
    let text = nearDay(day, gap) + (time ? ", " + time : "");
    if (short) { /* doskada joy tor: rang o‘zi aytadi */ }
    else if (late) text += " · " + (gap < -1 ? t("{n} kun kechikdi", {n: -gap}) : t("kechikdi"));
    else if (pending && gap > 1 && gap <= 14) text += " · " + t("{n} kun qoldi", {n: gap});
    return {text, tone: !pending ? "" : late ? "late" : gap === 0 ? "today" : gap === 1 ? "soon" : ""};
  }
  // Muddat yorlig'i; admin uchun bosiladigan tugma — bosilsa sana tanlagich ochiladi.
  function dueChip(task, editable = false, short = false) {
    const pending = task.status === "pending";
    if (!task.due) return editable && pending
      ? `<button type="button" class="kb-due add" data-due="${task.id}">${icon("calendar")}${t("Muddat qo‘yish")}</button>` : "";
    const info = dueInfo(task.due, pending, short);
    const inner = icon(info.tone === "late" ? "alert" : "clock") + esc(info.text);
    return editable && pending
      ? `<button type="button" class="kb-due ${info.tone}" data-due="${task.id}" title="${t("Muddatni o‘zgartirish")}">${inner}</button>`
      : `<span class="kb-due ${info.tone}">${inner}</span>`;
  }
  const duePicker = (value, label = t("Muddat")) => `<div class="dp" data-value="${esc(value || "")}">
    <b class="dp-label">${label}</b><input type="hidden" name="due"><p class="dp-summary" aria-live="polite"></p>
    <div class="chip-row dp-quick"></div>
    <div class="dp-cal"><div class="dp-nav"><button type="button" class="iconbtn" data-step="-1" aria-label="${t("Oldingi oy")}">${icon("arrow-left")}</button>
      <strong></strong><button type="button" class="iconbtn" data-step="1" aria-label="${t("Keyingi oy")}">${icon("arrow-right")}</button></div>
      <div class="dp-grid"></div></div>
    <div class="dp-time"><b class="dp-label">${t("Vaqt")}</b><div class="chip-row dp-times"></div>
      <input type="time" class="input" aria-label="${t("Boshqa vaqt")}"></div></div>`;
  function wirePicker() {
    const root = form.querySelector(".dp");
    if (!root) return;
    const q = selector => root.querySelector(selector);
    const today = todayStr(), timeInput = q("input[type=time]");
    let [day = "", time = ""] = root.dataset.value.split("T");
    let month = (day || today).slice(0, 7);
    q(".dp-quick").innerHTML = [[t("Bugun"), today], [t("Ertaga"), addDays(today, 1)], [t("Keyingi hafta"), addDays(weekStart(today), 7)], [t("Muddatsiz"), ""]]
      .map(([label, value]) => `<button type="button" class="v2chip" data-pick="${value}">${label}</button>`).join("");
    q(".dp-times").innerHTML = [["", t("Vaqtsiz")], ...["09:00", "12:00", "15:00", "18:00"].map(value => [value, value])]
      .map(([value, label]) => `<button type="button" class="v2chip" data-time="${value}">${label}</button>`).join("");
    function sync(focus = false) {
      q("[name=due]").value = day ? day + (time ? "T" + time : "") : "";
      const gap = day ? daysBetween(day, today) : 0;
      q(".dp-summary").innerHTML = day ? `${icon("calendar")}${esc(longDay(day))}${time ? " · " + time : ""}<small>${
        gap === 0 ? t("Bugun") : gap === 1 ? t("Ertaga") : gap > 1 ? t("{n} kun qoldi", {n: gap}) : t("{n} kun oldin", {n: -gap})}</small>`
        : `${icon("calendar")}${t("Muddat qo‘yilmagan")}`;
      root.querySelectorAll("[data-pick]").forEach(chip => chip.setAttribute("aria-pressed", String(chip.dataset.pick === day)));
      root.querySelectorAll("[data-time]").forEach(chip => chip.setAttribute("aria-pressed", String(!!day && chip.dataset.time === time)));
      timeInput.value = time;
      q(".dp-nav strong").textContent = MONTH_TITLES[+month.slice(5, 7) - 1] + " " + month.slice(0, 4);
      const start = weekStart(month + "-01");
      const cells = 7 * Math.ceil(daysBetween(shiftMonth(month, 1) + "-01", start) / 7);
      q(".dp-grid").innerHTML = WEEK_SHORT.map(name => `<em>${name}</em>`).join("") + Array.from({length: cells}, (_, index) => {
        const cell = addDays(start, index);
        return `<button type="button" class="dp-day${cell.slice(0, 7) !== month ? " out" : ""}${cell === today ? " today" : ""}${cell < today ? " past" : ""}"
          data-day="${cell}" aria-pressed="${cell === day}" aria-label="${esc(longDay(cell))}">${+cell.slice(8, 10)}</button>`;
      }).join("");
      if (focus) q(`[data-day="${day}"]`)?.focus();
    }
    root.onclick = event => {
      const data = event.target.closest("button")?.dataset;
      if (!data) return;
      if ("pick" in data) { day = data.pick; if (day) month = day.slice(0, 7); else time = ""; }
      else if ("day" in data) { day = data.day; month = day.slice(0, 7); }
      else if ("time" in data) { time = data.time; if (time && !day) day = today; }
      else if ("step" in data) month = shiftMonth(month, +data.step);
      else return;
      sync("day" in data);
    };
    timeInput.onchange = () => { time = timeInput.value; if (time && !day) day = today; sync(); };
    sync();
  }

  const fieldButton = (id, text, iconName, primary = false) => `<button class="btn${primary ? " primary" : ""}"
    type="button" id="${id}">${icon(iconName)}${text}</button>`;
  const link = (path, text, iconName, primary = false) => `<a class="btn${primary ? " primary" : ""}" href="${path}">${icon(iconName)}${text}</a>`;
  const note = (text, name = "note") => `<label class="field"><span>${text}</span><textarea class="input" name="${name}" maxlength="1000" rows="3"></textarea></label>`;
  const options = (rows, name = "name", key = "id") => rows.map(row => `<option value="${esc(row[key])}">${esc(row[name])}</option>`).join("");
  const panel = (title, content, actions = "") => `<section class="card work-section"><div class="panel-heading"><h2>${title}</h2>${actions}</div>${content}</section>`;
  const empty = (title, message, glyph = "visit") => `<div class="work-empty"><span class="metric-icon">${icon(glyph)}</span><strong>${title}</strong><p>${message}</p></div>`;
  const status = (text, state) => `<span class="work-tag ${state}">${text}</span>`;
  const summary = (label, value, glyph) => `<div class="field-stat"><span class="metric-icon">${icon(glyph)}</span><strong>${count(value)}</strong><small>${label}</small></div>`;

  function heading(title, description, actions = "", back = []) {
    $("field-title").textContent = title;
    $("field-subtitle").textContent = description;
    $("field-actions").innerHTML = actions;
    rastaBack("field-back", ...back);
    document.title = title + " · Rasta AI";
  }
  function error(message = "") {
    $("field-error").textContent = message;
    $("field-error").hidden = !message;
  }
  function open(title, fields, save, label = t("Saqlash")) {
    $("field-dialog-title").textContent = title;
    $("field-inputs").innerHTML = fields;
    $("field-dialog-error").textContent = "";
    $("field-save").textContent = label;
    $("field-save").disabled = false;
    onSave = save;
    dialog.showModal();
  }
  $("field-close").onclick = () => dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    $("field-save").disabled = true;
    $("field-dialog-error").textContent = "";
    try {
      await onSave(new FormData(form));
      dialog.close();
      await load();
    } catch (e) {
      $("field-dialog-error").textContent = e.message;
    } finally {
      $("field-save").disabled = false;
    }
  };

  function visitRows(visits) {
    if (!visits.length) return empty(t("Tashriflar hali yo‘q"), t("Agent do‘konda tashrifni boshlaganda shu yerda ko‘rinadi."));
    return `<div class="field-list">${visits.map(visit => `<a class="field-row" href="/field?id=${visit.id}">
      <span class="metric-icon">${icon("store")}</span><span class="field-row-text"><strong>${esc(visit.store)}</strong>
      <small>${manager ? esc(visit.agent) + " · " : ""}${esc(rastaDate(visit.started))}</small>
      <small>${workload(visit)}</small></span>
      ${visit.finished ? status(t("Yakunlangan"),"approved") : status(t("Ochiq"),"submitted")}${icon("arrow-right")}
    </a>`).join("")}</div>`;
  }

  function taskRows(tasks, visit = null) {
    if (!tasks.length) return empty(t("Topshiriqlar yo‘q"), t("Do‘kon bo‘yicha topshiriqlar shu yerda ko‘rinadi."), "report");
    return `<div class="field-list">${tasks.map(task => `<article class="field-row task-row">
      <span class="metric-icon">${icon(task.kind === "delivery" ? "box" : "report")}</span>
      <span class="field-row-text"><strong>${esc(task.title)}</strong><small>${esc(task.store)}${manager ? " · " + esc(task.agent) : ""}</small>
        <small>${labels[task.kind]}</small>${task.status === "pending" ? dueChip(task) : ""}</span>
      ${status(statuses[task.status], task.status === "pending" ? "submitted" : task.status === "done" ? "approved" : "returned")}
      ${task.status === "pending" && manager ? `<button class="btn" type="button" data-cancel="${task.id}">${t("Bekor qilish")}</button>` : ""}
      ${task.status === "pending" && visit?.store_id === task.store_id && !visit.finished
        ? `<button class="btn" type="button" data-complete="${task.id}">${t("Bajarildi")}</button>` : ""}
    </article>`).join("")}</div>`;
  }

  function wireTasks(visit) {
    body.querySelectorAll("[data-cancel]").forEach(button => button.onclick = () => {
      open(t("Topshiriqni bekor qilish"), `<p>${t("Bu topshiriq agentning ochiq ishlari ro‘yxatidan olinadi.")}</p>`,
        () => rastaJson(`/api/field/tasks/${button.dataset.cancel}/cancel`, "POST"), t("Bekor qilish"));
    });
    body.querySelectorAll("[data-due]").forEach(button => button.onclick = () => {
      const task = snapshot.tasks.find(item => item.id === Number(button.dataset.due));
      open(t("Muddatni o‘zgartirish"), `<p class="dp-task"><strong>${esc(task.title)}</strong><small>${esc(task.store)} · ${esc(task.agent)}</small></p>`
        + duePicker(task.due), values => rastaJson(`/api/field/tasks/${task.id}/due`, "PUT", {due: values.get("due") || null}));
      wirePicker();
    });
    body.querySelectorAll("[data-complete]").forEach(button => button.onclick = () => {
      open(t("Topshiriqni yakunlash"), note(t("Izoh (ixtiyoriy)")), values =>
        rastaJson(`/api/field/tasks/${button.dataset.complete}/complete`, "POST", {
          visit_id: visit.id, note: values.get("note")
        }));
    });
  }

  function agentHome() {
    const current = snapshot.visits.find(visit => !visit.finished);
    const pending = snapshot.tasks.filter(task => task.status === "pending" && stores.some(store => store.id === task.store_id));
    const tashkent = stampDay, today = todayStr();
    const visited = new Set(snapshot.visits.filter(visit => tashkent(visit.started) === today).map(visit => visit.store_id));
    const done = snapshot.visits.filter(visit => visit.finished && tashkent(visit.started) === today).length;
    const left = stores.filter(store => !visited.has(store.id));
    const day = longDay(today);
    heading(t("Bugun"), day);
    const progress = stores.length ? Math.round(100 * visited.size / stores.length) : 0;
    body.innerHTML = `<div class="field-home agent-today">
      <section class="d2-card today-route"><div class="d2-head"><div><h2>${t("Bugungi marshrut")}</h2><p>${t("{stores} ta do‘kon · {tasks} ta ochiq topshiriq", {stores: count(stores.length), tasks: count(pending.length)})}</p></div>
          <i class="today-ring" style="--value:${progress}"><b>${count(visited.size)}/${count(stores.length)}</b></i></div>
        <div class="d2-stats"><div><strong class="good">${count(done)}</strong><span>${t("Bajarildi")}</span></div>
          <div><strong class="busy">${current ? 1 : 0}</strong><span>${t("Jarayonda")}</span></div>
          <div><strong>${count(left.length)}</strong><span>${t("Qoldi")}</span></div></div></section>
      ${current ? `<section class="d2-card today-current"><span class="work-tag submitted">${t("Jarayonda")}</span>
        <h2>${esc(current.store)}</h2><p>${t("Boshlandi · {date} · {audits} audit · {units} dona", {date: esc(rastaDate(current.started)), audits: count(current.audits), units: count(current.units)})}</p>
        ${link(`/field?id=${current.id}`, t("Tashrifni davom ettirish"), "arrow-right", true)}</section>` : ""}
      ${panel(current ? t("Keyingi do‘konlar") : t("Biriktirilgan do‘konlar"), stores.length ? `<div class="field-stores">${stores.map(store => `<article class="field-store">
        <span class="metric-icon">${icon("store")}</span><div><h3>${esc(store.name)}</h3>
        ${store.address ? `<p>${esc(store.address)}</p>` : ""}</div>
        ${current?.store_id === store.id ? link(`/field?id=${current.id}`, t("Ochish"), "arrow-right") :
          `<button class="btn primary" type="button" data-start="${store.id}" ${current ? "disabled" : ""}>${visited.has(store.id) ? t("Yana tashrif") : t("Tashrifni boshlash")}</button>`}</article>`).join("")}</div>`
        : empty(t("Do‘kon biriktirilmagan"), t("Korxona admini do‘kon biriktirgach, tashrifni boshlashingiz mumkin."), "store"))}
      ${panel(t("Ochiq topshiriqlar"), taskRows(pending))}
      ${panel(t("So‘nggi tashriflar"), visitRows(snapshot.visits.filter(visit => visit.finished)))}</div>`;
    body.querySelectorAll("[data-start]").forEach(button => button.onclick = async () => {
      button.disabled = true;
      try {
        const result = await rastaJson("/api/field/visits", "POST", {store_id: Number(button.dataset.start)});
        location.assign(`/field?id=${result.id}`);
      } catch (e) { error(e.message); button.disabled = false; }
    });
  }

  async function assign(agent) {
    const { store_ids } = await rastaJson(`/api/field/agents/${agent.id}/stores`);
    open(t("{name} · do‘konlar", {name: agent.username}), stores.length ? `<fieldset class="assignment-list"><legend>${t("Biriktirilgan do‘konlar")}</legend>
      ${stores.map(store => `<label><input type="checkbox" name="stores" value="${store.id}" ${store_ids.includes(store.id) ? "checked" : ""}>
        <span>${esc(store.name)}<small>${esc(store.address)}</small></span></label>`).join("")}</fieldset>`
      : `<p>${t("Avval do‘kon qo‘shing.")}</p>`, values =>
      rastaJson(`/api/field/agents/${agent.id}/stores`, "PUT", {store_ids: values.getAll("stores").map(Number)}));
  }

  function createTask(due = "", agentId = 0) {
    const active = snapshot.agents.filter(agent => agent.active && agent.stores > 0);
    if (!active.length) { error(t("Avval faol agentga do‘kon biriktiring.")); return; }
    open(t("Topshiriq berish"), `
      <label class="field"><span>${t("Agent")}</span><select name="agent_id" class="input" required><option value="">${t("Agentni tanlang")}</option>${options(active, "username")}</select></label>
      <label class="field"><span>${t("Do‘kon")}</span><select name="store_id" class="input" required><option value="">${t("Avval agentni tanlang")}</option></select></label>
      <label class="field"><span>${t("Topshiriq")}</span><input name="title" class="input" required maxlength="160"></label>
      <label class="field"><span>${t("Ish turi")}</span><select name="kind" class="input">${Object.entries(labels).map(([value,label]) => `<option value="${value}">${label}</option>`).join("")}</select></label>
      ${duePicker(due, t("Muddat (ixtiyoriy)"))}`, values =>
      rastaJson("/api/field/tasks", "POST", {agent_id: Number(values.get("agent_id")), store_id: Number(values.get("store_id")),
        title: values.get("title"), kind: values.get("kind"), due: values.get("due") || null}));
    wirePicker();
    const agent = form.elements.agent_id, store = form.elements.store_id;
    agent.onchange = async () => {
      const selected = agent.value;
      store.replaceChildren(new Option(t("Do‘konni tanlang"), ""));
      if (!selected) return;
      try {
        const { store_ids } = await rastaJson(`/api/field/agents/${selected}/stores`);
        if (agent.value === selected) store.insertAdjacentHTML("beforeend", options(stores.filter(item => store_ids.includes(item.id))));
      } catch (e) { $("field-dialog-error").textContent = e.message; }
    };
    if (active.some(item => item.id === agentId)) { agent.value = String(agentId); agent.onchange(); }
  }

  // Admin doskasi holati: sahifa qayta yuklanganda (saqlashdan keyin) ko'rinish va filtrlar joyida qoladi.
  const ui = {view: "", group: "status", col: "", agent: "", kind: "", when: "all", from: "", to: "", month: "", day: "", closed: false, visitsOpen: false};
  try { ui.view = localStorage.getItem("rasta-field-view") || ""; } catch { /* brauzer xotirasi yopiq */ }
  try { ui.group = localStorage.getItem("rasta-field-group") || "status"; } catch { /* brauzer xotirasi yopiq */ }
  if (!["board", "list", "calendar", "team"].includes(ui.view)) ui.view = matchMedia("(max-width: 700px)").matches ? "list" : "board";
  if (!["status", "due", "agent"].includes(ui.group)) ui.group = "status";

  function adminHome() {
    heading(t("Tashriflar"), t("Savdo agentlari, tashriflar va topshiriqlar."),
      link("/members", t("Xodimlar"), "users") + fieldButton("new-task", t("Topshiriq berish"), "plus", true));
    const today = todayStr(), week = weekStart(today);
    ui.month ||= today.slice(0, 7);
    ui.day ||= today;
    const kinds = {audit: ["blue", "camera"], delivery: ["amber", "box"], other: ["teal", "tag"]};
    const kind = task => `<span class="kb-kind ${kinds[task.kind][0]}">${icon(kinds[task.kind][1])}${labels[task.kind]}</span>`;
    const visitKind = `<span class="kb-kind violet">${icon("visit")}${t("Tashrif")}</span>`;
    const who = name => `<span class="kb-who"><b aria-hidden="true">${esc(name.slice(0, 1).toUpperCase())}</b>${esc(name)}</span>`;
    const closedState = task => status(statuses[task.status], task.status === "done" ? "approved" : "returned");
    const taskDay = task => task.due ? task.due.slice(0, 10) : task.completed ? stampDay(task.completed) : "";
    const stat = (tone, glyph, label, value) => `<div><span class="d2-tile ${tone}">${icon(glyph)}</span><span>${label}<strong>${count(value)}</strong></span></div>`;
    const option = (value, label) => `<option value="${esc(value)}">${esc(label)}</option>`;

    const allPending = snapshot.tasks.filter(task => task.status === "pending");
    body.innerHTML = `<div class="kb-stats">
        ${stat("blue", "calendar", t("Rejalashtirilgan"), allPending.length)}
        ${stat("violet", "route", t("Jarayonda"), snapshot.visits.filter(visit => !visit.finished).length)}
        ${stat("green", "check-circle", t("Bajarilgan topshiriqlar"), snapshot.tasks.filter(task => task.status === "done").length)}
        ${stat("red", "clock", t("Muddati o‘tgan"), allPending.filter(isLate).length)}
        ${stat("amber", "box", t("Topshirilgan tovar"), snapshot.visits.reduce((sum, visit) => sum + (visit.units || 0), 0))}</div>
      <div class="kb-toolbar">
        <div class="kb-views" role="group" aria-label="${t("Ko‘rinish")}">${[["board", t("Doska"), "layers"], ["list", t("Ro‘yxat"), "menu"], ["calendar", t("Kalendar"), "calendar"], ["team", t("Jamoa"), "users"]]
          .map(([key, label, glyph]) => `<button type="button" data-view="${key}">${icon(glyph)}${label}</button>`).join("")}</div>
        <div class="kb-filters">
          <select class="input" data-filter="group" aria-label="${t("Guruhlash")}">${option("status", t("Guruh: Holat"))}${option("due", t("Guruh: Muddat"))}${option("agent", t("Guruh: Agent"))}</select>
          <select class="input" data-filter="agent" aria-label="${t("Agent")}">${option("", t("Barcha agentlar"))}${snapshot.agents.map(agent => option(agent.username, agent.username)).join("")}</select>
          <select class="input" data-filter="kind" aria-label="${t("Ish turi")}">${option("", t("Barcha turlar"))}${Object.entries(labels).map(([value, label]) => option(value, label)).join("")}${option("visit", t("Tashrif"))}</select>
          <select class="input" data-filter="when" aria-label="${t("Sana")}">${[["all", t("Barcha sanalar")], ["late", t("Muddati o‘tgan")], ["today", t("Bugun")],
            ["week", t("Shu hafta")], ["month", t("Shu oy")], ["none", t("Muddatsiz")], ["range", t("Sana oralig‘i…")]].map(([value, label]) => option(value, label)).join("")}</select>
          <span class="kb-range" hidden><input type="date" class="input" data-filter="from" aria-label="${t("Boshlanish sanasi")}">–<input type="date" class="input" data-filter="to" aria-label="${t("Tugash sanasi")}"></span>
          <button type="button" class="btn kb-reset" hidden>${icon("x")}${t("Tozalash")}</button>
        </div>
      </div>
      <div id="kb-view"></div>`;
    const view = $("kb-view"), filters = body.querySelectorAll("[data-filter]");
    if (ui.agent && !snapshot.agents.some(agent => agent.username === ui.agent)) ui.agent = "";

    function draw() {
      const dated = ui.view !== "calendar";               // kalendarning o'zi sana bo'yicha — sana filtri unga qo'llanmaydi
      const inWhen = day => !dated || ui.when === "all" ? true
        : ui.when === "today" ? day === today
        : ui.when === "week" ? day >= week && day <= addDays(week, 6)
        : ui.when === "month" ? day.slice(0, 7) === today.slice(0, 7)
        : ui.when === "range" ? !!day && (!ui.from || day >= ui.from) && (!ui.to || day <= ui.to) : false;
      const tasks = snapshot.tasks.filter(task => (!ui.agent || task.agent === ui.agent) && (!ui.kind || task.kind === ui.kind)
        && (!dated ? true : ui.when === "late" ? isLate(task) : ui.when === "none" ? !task.due : inWhen(taskDay(task))));
      const visits = snapshot.visits.filter(visit => (!ui.agent || visit.agent === ui.agent) && (!ui.kind || ui.kind === "visit")
        && inWhen(stampDay(visit.started)));
      const pending = tasks.filter(task => task.status === "pending"), closed = tasks.filter(task => task.status !== "pending");
      const ongoing = visits.filter(visit => !visit.finished), finished = visits.filter(visit => visit.finished);

      filters.forEach(control => {
        control.value = ui[control.dataset.filter];
        if (control.dataset.filter === "when") control.disabled = !dated;
        if (control.dataset.filter === "group") control.hidden = ui.view !== "board";
      });
      body.querySelector(".kb-filters").hidden = ui.view === "team";
      body.querySelector(".kb-range").hidden = !dated || ui.when !== "range";
      body.querySelector(".kb-reset").hidden = !(ui.agent || ui.kind || ui.when !== "all");
      body.querySelectorAll(".kb-views [data-view]").forEach(item => item.setAttribute("aria-pressed", String(item.dataset.view === ui.view)));

      const taskRow = task => `<article class="kb-row${isLate(task) ? " late" : ""}">${kind(task)}
        <div class="kb-row-main"><strong>${esc(task.title)}</strong><small>${esc(task.store)}</small></div>${who(task.agent)}
        ${task.status === "pending" ? dueChip(task, true) + `<button class="iconbtn kb-row-x" type="button" data-cancel="${task.id}"
          aria-label="${t("Bekor qilish")}" title="${t("Bekor qilish")}">${icon("x")}</button>` : closedState(task)}</article>`;
      const visitRow = visit => `<a class="kb-row" href="/field?id=${visit.id}">${visitKind}
        <div class="kb-row-main"><strong>${esc(visit.store)}</strong><small>${workload(visit)}</small></div>${who(visit.agent)}
        <span class="kb-due${visit.finished ? "" : " soon"}">${icon("clock")}${esc(whenText(visit.started))}</span>${icon("chevron")}</a>`;

      // Muddat bo'yicha guruhlar: doska (muddat bo'yicha) va ro'yxat bir xil bo'linadi.
      const bucket = task => {
        if (!task.due) return "none";
        if (isLate(task)) return "late";
        const gap = daysBetween(task.due.slice(0, 10), today);
        return gap <= 0 ? "today" : gap === 1 ? "tomorrow" : gap <= 7 ? "week" : "later";
      };
      const groups = [["late", t("Muddati o‘tgan"), "red", ""], ["today", t("Bugun"), "amber", longDay(today)], ["tomorrow", t("Ertaga"), "blue", longDay(addDays(today, 1))],
        ["week", t("Keyingi 7 kun"), "violet", dayText(addDays(today, 2)) + " – " + dayText(addDays(today, 7))], ["later", t("Keyinroq"), "green", ""], ["none", t("Muddatsiz"), "gray", ""]];

      if (ui.view === "team") {
        view.innerHTML = snapshot.agents.length ? `<div class="kb-team">${snapshot.agents.map(agent => {
          const open = allPending.filter(task => task.agent === agent.username);
          return `<article class="kb-card"><footer>${who(agent.username)}${status(agent.active ? t("Faol") : t("To‘xtatilgan"), agent.active ? "approved" : "returned")}</footer>
            <small>${t("{n} ta do‘kon biriktirilgan", {n: count(agent.stores)})} · ${t("{n} ta topshiriq", {n: count(open.length)})}${
              open.some(isLate) ? ` · <span class="kb-late-text">${t("{n} tasi kechikkan", {n: count(open.filter(isLate).length)})}</span>` : ""}</small>
            <button class="btn" type="button" data-assign="${agent.id}">${icon("store")}${t("Do‘kon biriktirish")}</button></article>`;
        }).join("")}</div>` : `<p class="kb-empty kb-group">${t("Xodimlar sahifasida agent hisobini yarating.")}</p>`;
        view.querySelectorAll("[data-assign]").forEach(button => button.onclick = () =>
          assign(snapshot.agents.find(agent => agent.id === Number(button.dataset.assign))).catch(e => error(e.message)));
      } else if (ui.view === "board") {
        const byDue = ui.group === "due";
        const taskCard = task => `<article class="kb-card${isLate(task) ? " late" : ""}"${byDue ? ` draggable="true" data-task="${task.id}"` : ""}>
          <strong>${esc(task.title)}</strong><small class="kb-store">${icon("store")}${esc(task.store)}</small>
          <div class="kb-meta">${who(task.agent)}${task.status === "pending" ? dueChip(task, true, true)
            : (task.completed ? `<span class="kb-due">${icon("check")}${esc(whenText(task.completed))}</span>` : "") + closedState(task)}${kind(task)}</div>
          ${task.status === "pending" ? `<button class="kb-x" type="button" data-cancel="${task.id}" aria-label="${t("Bekor qilish")}" title="${t("Bekor qilish")}">${icon("x")}</button>` : ""}</article>`;
        const visitCard = visit => `<a class="kb-card" href="/field?id=${visit.id}"><strong>${esc(visit.store)}</strong>
          <small>${workload(visit)}</small><div class="kb-meta">${who(visit.agent)}
          <span class="kb-due${visit.finished ? "" : " soon"}">${icon("clock")}${esc(whenText(visit.started))}</span>${visitKind}</div></a>`;
        const canTake = agent => agent.active && agent.stores > 0;
        const dropDay = {today, tomorrow: addDays(today, 1), week: addDays(today, 7), later: addDays(today, 14), none: ""};
        const columns = byDue ? groups.map(([key, title, tone]) => ({key, title, tone, cards: pending.filter(task => bucket(task) === key).map(taskCard),
            hint: key === "late" ? t("Kechikkan topshiriq yo‘q.") : t("Topshiriq yo‘q."), add: key in dropDay ? {due: dropDay[key]} : null, drop: dropDay[key]}))
          : ui.group === "agent" ? snapshot.agents.filter(agent => !ui.agent || agent.username === ui.agent).map((agent, index) => ({
            key: "a" + agent.id, title: agent.username, tone: ["blue", "violet", "amber", "green", "teal", "red"][index % 6],
            cards: [...ongoing.filter(visit => visit.agent === agent.username).map(visitCard), ...pending.filter(task => task.agent === agent.username).map(taskCard)],
            hint: t("Ochiq ish yo‘q."), add: canTake(agent) ? {agent: agent.id} : null}))
          : [{key: "plan", title: t("Rejalashtirilgan"), tone: "blue", cards: pending.map(taskCard), hint: t("Kutilayotgan topshiriq yo‘q."), add: {}},
            {key: "open", title: t("Jarayonda"), tone: "violet", cards: ongoing.map(visitCard), hint: t("Hozir ochiq tashrif yo‘q.")},
            {key: "done", title: t("Bajarilgan"), tone: "green", cards: closed.filter(task => task.status === "done").map(taskCard), hint: t("Bajarilgan topshiriqlar shu yerda.")},
            {key: "cancelled", title: t("Bekor qilingan"), tone: "gray", cards: closed.filter(task => task.status !== "done").map(taskCard), hint: t("Bekor qilingan topshiriqlar shu yerda.")},
            {key: "visits", title: t("Yakunlangan tashriflar"), tone: "teal", cards: finished.map(visitCard), hint: t("Yakunlangan tashriflar shu yerda.")}];
        if (!columns.some(item => item.key === ui.col)) ui.col = (columns.find(item => item.cards.length) || columns[0])?.key || "";
        view.innerHTML = columns.length ? `<div class="chip-row kb-tabs" role="group" aria-label="${t("Ustunni tanlash")}">${columns.map(item =>
            `<button type="button" class="v2chip" data-show="${item.key}" aria-pressed="${item.key === ui.col}">${esc(item.title)}<small>${count(item.cards.length)}</small></button>`).join("")}</div>
          <div class="kb-board">${columns.map((item, index) => `<section class="kb-column ${item.tone}${item.key === ui.col ? " shown" : ""}" data-col="${item.key}"${item.drop !== undefined ? ` data-drop="${item.drop}"` : ""}>
            <h2><span class="kb-status">${esc(item.title)}</span><small>${count(item.cards.length)}</small>
              ${item.add ? `<button type="button" class="kb-plus" data-add="${index}" aria-label="${t("Topshiriq qo‘shish")}" title="${t("Topshiriq qo‘shish")}">${icon("plus")}</button>` : ""}</h2>
            <div class="kb-cards">${item.cards.length ? item.cards.join("") : `<p class="kb-empty">${item.hint}</p>`}</div>
            ${item.add ? `<button type="button" class="kb-add" data-add="${index}">${icon("plus")}${t("Topshiriq qo‘shish")}</button>` : ""}</section>`).join("")}</div>
          ${byDue ? `<p class="kb-hint">${icon("info")}${t("Kartani boshqa ustunga sudrab, muddatini o‘zgartirishingiz mumkin.")}</p>` : ""}`
          : `<p class="kb-empty kb-group">${t("Xodimlar sahifasida agent hisobini yarating.")}</p>`;
        view.querySelectorAll(".kb-tabs [data-show]").forEach(control => control.onclick = () => {
          ui.col = control.dataset.show;
          view.querySelectorAll(".kb-column").forEach(item => item.classList.toggle("shown", item.dataset.col === ui.col));
          view.querySelectorAll(".kb-tabs [data-show]").forEach(item => item.setAttribute("aria-pressed", String(item === control)));
        });
        view.querySelectorAll("[data-add]").forEach(button => button.onclick = () => {
          const add = columns[+button.dataset.add].add;
          createTask(add.due || "", add.agent || 0);
        });
        // Sudrab tashlash: faqat muddat bo'yicha guruhlashda — karta tashlangan ustun sanasini oladi, soati saqlanadi.
        let dragged = 0;
        view.querySelectorAll("[draggable]").forEach(card => {
          card.ondragstart = event => {
            dragged = Number(card.dataset.task);
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", card.dataset.task);
            card.classList.add("dragging");
          };
          card.ondragend = () => {
            dragged = 0;
            card.classList.remove("dragging");
            view.querySelectorAll(".kb-column.over").forEach(item => item.classList.remove("over"));
          };
        });
        view.querySelectorAll("[data-drop]").forEach(target => {
          target.ondragover = event => { if (dragged) { event.preventDefault(); target.classList.add("over"); } };
          target.ondragleave = event => { if (!target.contains(event.relatedTarget)) target.classList.remove("over"); };
          target.ondrop = async event => {
            event.preventDefault();
            target.classList.remove("over");
            const task = snapshot.tasks.find(item => item.id === dragged), day = target.dataset.drop;
            if (!task || bucket(task) === target.dataset.col) return;
            let due = day ? day + (task.due || "").slice(10) : null;
            if (due && due.length > 10 && due < nowStr()) due = day;       // o'tib ketgan soat bilan yana "kechikkan" bo'lib qolmasin
            try { await rastaJson(`/api/field/tasks/${task.id}/due`, "PUT", {due}); await load(); } catch (e) { error(e.message); }
          };
        });
      } else if (ui.view === "list") {
        const group = (title, tone, rows, hint = "") => rows.length ? `<section class="kb-group ${tone}"><h2><i class="kb-dot"></i>${title}<small>${count(rows.length)}</small>
          ${hint ? `<em>${esc(hint)}</em>` : ""}</h2>${rows.join("")}</section>` : "";
        view.innerHTML = `<div class="kb-list">${group(t("Jarayondagi tashriflar"), "violet", ongoing.map(visitRow))}
          ${groups.map(([key, title, tone, hint]) => group(title, tone, pending.filter(task => bucket(task) === key).map(taskRow), hint)).join("")}
          ${pending.length || ongoing.length ? "" : `<p class="kb-empty kb-group">${t("Bu filtr bo‘yicha ochiq topshiriq yo‘q.")}</p>`}
          ${closed.length ? `<details class="kb-group gray"${ui.closed ? " open" : ""}><summary><i class="kb-dot"></i>${t("Yopilgan topshiriqlar")}<small>${count(closed.length)}</small></summary>
            ${closed.map(taskRow).join("")}</details>` : ""}
          ${finished.length ? `<details class="kb-group green"${ui.visitsOpen ? " open" : ""} data-keep="visitsOpen"><summary><i class="kb-dot"></i>${t("Yakunlangan tashriflar")}<small>${count(finished.length)}</small></summary>
            ${finished.map(visitRow).join("")}</details>` : ""}</div>`;
        view.querySelectorAll("details").forEach(details => details.ontoggle = () => { ui[details.dataset.keep || "closed"] = details.open; });
      } else {
        const byDay = {};
        const cell = day => byDay[day] ||= {tasks: [], visits: []};
        tasks.forEach(task => { if (task.status !== "cancelled" && taskDay(task)) cell(taskDay(task)).tasks.push(task); });
        visits.forEach(visit => cell(stampDay(visit.started)).visits.push(visit));
        const start = weekStart(ui.month + "-01");
        const weeks = Math.ceil((daysBetween(shiftMonth(ui.month, 1) + "-01", start)) / 7);
        const undated = pending.filter(task => !task.due).length;
        const chosen = byDay[ui.day] || {tasks: [], visits: []};
        const gap = daysBetween(ui.day, today);
        view.innerHTML = `<div class="kb-cal"><section class="kb-cal-main">
            <header class="kb-cal-head"><h2>${MONTH_TITLES[+ui.month.slice(5, 7) - 1]} ${ui.month.slice(0, 4)}</h2>
              <button type="button" class="btn" data-month="0">${t("Bugun")}</button>
              <button type="button" class="iconbtn" data-month="-1" aria-label="${t("Oldingi oy")}">${icon("arrow-left")}</button>
              <button type="button" class="iconbtn" data-month="1" aria-label="${t("Keyingi oy")}">${icon("arrow-right")}</button></header>
            <div class="kb-cal-grid">${WEEK_SHORT.map(name => `<em>${name}</em>`).join("")}${Array.from({length: weeks * 7}, (_, index) => {
              const day = addDays(start, index), items = byDay[day] || {tasks: [], visits: []};
              const shown = items.tasks.slice(0, items.visits.length ? 2 : 3), more = items.tasks.length - shown.length;
              return `<button type="button" class="kb-day${day.slice(0, 7) !== ui.month ? " out" : ""}${day === today ? " today" : ""}" data-day="${day}" aria-pressed="${day === ui.day}"
                aria-label="${esc(longDay(day))} · ${t("{n} ta topshiriq", {n: items.tasks.length})}"><b>${+day.slice(8, 10)}</b>
                ${shown.map(task => `<span class="kb-pill ${kinds[task.kind][0]}${isLate(task) ? " late" : ""}${task.status === "done" ? " done" : ""}">${
                  task.due?.length > 10 ? task.due.slice(11) + " " : ""}${esc(task.title)}</span>`).join("")}
                ${more > 0 ? `<span class="kb-more">${t("yana {n} ta", {n: more})}</span>` : ""}
                ${items.visits.length ? `<span class="kb-pill violet">${t("{n} ta tashrif", {n: items.visits.length})}</span>` : ""}
                <span class="kb-dots">${items.tasks.slice(0, 4).map(task => `<i class="${isLate(task) ? "late" : kinds[task.kind][0]}"></i>`).join("")}${items.visits.length ? `<i class="violet"></i>` : ""}</span></button>`;
            }).join("")}</div>
            ${undated ? `<button type="button" class="kb-undated" id="kb-undated">${icon("info")}${t("Muddatsiz topshiriqlar: {n} ta", {n: undated})}</button>` : ""}</section>
          <section class="kb-day-panel"><header><div><h2>${esc(longDay(ui.day))}</h2>
              <small>${gap === 0 ? t("Bugun") : gap === 1 ? t("Ertaga") : gap === -1 ? t("Kecha") : gap > 0 ? t("{n} kun qoldi", {n: gap}) : t("{n} kun oldin", {n: -gap})}</small></div>
              <button type="button" class="btn" id="kb-day-new">${icon("plus")}${t("Topshiriq")}</button></header>
            ${chosen.tasks.length || chosen.visits.length ? chosen.tasks.map(taskRow).join("") + chosen.visits.map(visitRow).join("")
              : `<p class="kb-empty">${t("Bu kunga topshiriq yoki tashrif yo‘q.")}</p>`}</section></div>`;
        view.querySelectorAll("[data-month]").forEach(button => button.onclick = () => {
          const step = +button.dataset.month;
          ui.month = step ? shiftMonth(ui.month, step) : today.slice(0, 7);
          if (!step) ui.day = today;
          draw();
        });
        view.querySelectorAll(".kb-day").forEach(button => button.onclick = () => {
          ui.day = button.dataset.day;
          ui.month = ui.day.slice(0, 7);
          draw();
          view.querySelector(`.kb-day[data-day="${ui.day}"]`)?.focus();
        });
        $("kb-day-new").onclick = () => createTask(ui.day);
        if ($("kb-undated")) $("kb-undated").onclick = () => { ui.view = "list"; ui.when = "none"; draw(); };
      }
      wireTasks();
    }

    filters.forEach(control => control.onchange = () => {
      ui[control.dataset.filter] = control.value;
      if (control.dataset.filter === "group") try { localStorage.setItem("rasta-field-group", ui.group); } catch { /* brauzer xotirasi yopiq */ }
      draw();
    });
    body.querySelector(".kb-reset").onclick = () => { Object.assign(ui, {agent: "", kind: "", when: "all", from: "", to: ""}); draw(); };
    body.querySelectorAll(".kb-views [data-view]").forEach(control => control.onclick = () => {
      ui.view = control.dataset.view;
      try { localStorage.setItem("rasta-field-view", ui.view); } catch { /* brauzer xotirasi yopiq */ }
      draw();
    });
    $("new-task").onclick = () => createTask();
    draw();
  }

  async function addDelivery(visit) {
    try {
      const { products } = await rastaJson(`/api/field/visits/${visit.id}/products`);
      if (!products.length) { error(t("Tovarni qayd etish uchun korxona admini katalogga SKU qo‘shishi kerak.")); return; }
      const key = crypto.randomUUID();
      open(t("Tovar topshirish"), `<label class="field"><span>${t("Mahsulot qidirish")}</span>
        <input id="delivery-query" type="search" class="input" placeholder="${t("Nom, SKU yoki shtrix-kod")}"></label>
        <label class="field"><span>${t("Mahsulot (SKU)")}</span><select name="sku_id" class="input" required></select></label>
        <label class="field"><span>${t("Miqdor (dona)")}</span><input name="quantity" type="number" inputmode="numeric" required class="input" min="1" max="1000000"></label>`, values =>
        rastaJson(`/api/field/visits/${visit.id}/deliveries`, "POST", {
          request_key: key, sku_id: values.get("sku_id"), quantity: Number(values.get("quantity"))
        }));
      const query = $("delivery-query");
      const select = form.elements.namedItem("sku_id");
      function filterProducts() {
        const text = query.value.trim().toLowerCase();
        const found = products.filter(p => [p.name, p.brand, p.sku_id, p.barcode].join(" ").toLowerCase().includes(text));
        const selected = select.value;
        select.replaceChildren(new Option(found.length ? t("Mahsulotni tanlang") : t("Mahsulot topilmadi"), ""),
          ...found.map(p => new Option(`${p.name} · ${p.sku_id}`, p.sku_id)));
        if (found.some(p => p.sku_id === selected)) select.value = selected;
      }
      query.oninput = filterProducts;
      filterProducts();
    } catch (e) { error(e.message); }
  }

  async function visitDetail() {
    const visit = await rastaJson(`/api/field/visits/${targetId}`);
    const canWork = !manager && !visit.finished && stores.some(store => store.id === visit.store_id);
    heading(visit.store, `${visit.agent} · ${rastaDate(visit.started)}`, "", ["/field", t("Tashriflar")]);
    const visitTasks = snapshot.tasks.filter(task => task.store_id === visit.store_id && task.status === "pending");
    body.innerHTML = `<div class="field-home">
      <section class="field-current">
        <span class="field-current-state">${visit.finished ? t("Yakunlangan tashrif") : t("Ochiq tashrif")}</span>
        <h2>${esc(visit.store)}</h2><p>${visit.finished ? t("Yakunlandi") : t("Boshlandi")} · ${esc(rastaDate(visit.finished || visit.started))}</p>
        <div class="page-actions">${canWork ? link(`/?visit=${visit.id}`, t("Fotoaudit"), "camera", true) + fieldButton("delivery", t("Tovar topshirish"), "box") : ""}
        ${!manager && !visit.finished ? fieldButton("finish", t("Tashrifni yakunlash"), "check") : ""}</div>
      </section>
      <div class="field-summary">${summary(t("Fotoauditlar"), visit.audits.length, "report")}${summary(t("Topshirilgan tovar"), visit.deliveries.reduce((n,line)=>n+line.quantity,0), "box")}</div>
      ${visit.note ? panel(t("Tashrif izohi"), `<p class="audit-note">${esc(visit.note)}</p>`) : ""}
      ${panel(t("Fotoauditlar"), visit.audits.length ? `<div class="field-list">${visit.audits.map(audit => `<a class="field-row" href="/reports?id=${encodeURIComponent(audit.id)}">
        <span class="metric-icon">${icon("report")}</span><span class="field-row-text"><strong>${t("Javon auditi")}</strong>
        <small>${t("{products} mahsulot · {gaps} bo‘sh joy", {products: count(audit.products), gaps: count(audit.gaps)})}</small></span>${icon("arrow-right")}</a>`).join("")}</div>`
        : empty(t("Audit yuborilmagan"), t("Yuborilgan fotoauditlar shu yerda ko‘rinadi."), "report"))}
      ${panel(t("Topshirilgan tovarlar"), visit.deliveries.length ? `<div class="field-list">${visit.deliveries.map(line => `<div class="field-row">
        <span class="metric-icon">${icon("box")}</span><span class="field-row-text"><strong>${esc(line.product)}</strong><small>${esc(rastaDate(line.created))}</small></span>
        <strong>${t("{n} dona", {n: count(line.quantity)})}</strong></div>`).join("")}</div>`
        : empty(t("Tovar qayd etilmagan"), t("Topshirilgan mahsulotlar va miqdori shu yerda ko‘rinadi."), "box"))}
      ${canWork ? panel(t("Do‘kon topshiriqlari"), taskRows(visitTasks, visit)) : ""}
      </div>`;
    if (canWork) $("delivery").onclick = () => addDelivery(visit);
    if ($("finish")) $("finish").onclick = () => open(t("Tashrifni yakunlash"), note(t("Tashrif haqida izoh")), values =>
      rastaJson(`/api/field/visits/${visit.id}/finish`, "POST", {note: values.get("note")}), t("Yakunlash"));
    wireTasks(visit);
  }

  async function load() {
    error();
    body.setAttribute("aria-busy", "true");
    try {
      const [data, rows] = await Promise.all([rastaJson("/api/field"), rastaJson("/api/stores")]);
      snapshot = data;
      stores = rows.stores;
      if (targetId) await visitDetail();
      else if (manager) adminHome();
      else agentHome();
    } catch (e) { body.innerHTML = ""; error(e.message); }
    finally { body.setAttribute("aria-busy", "false"); }
  }
  rastaSession.then(session => {
    if (!session.user || !["org_admin", "operator"].includes(session.user.role)) return;
    manager = session.user.role === "org_admin";
    load();
  });
}
