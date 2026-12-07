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
        <small>${labels[task.kind]}${task.due ? " · " + esc(task.due.split("-").reverse().join(".")) : ""}</small></span>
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
    const tashkent = seconds => new Date((seconds + 5 * 3600) * 1000).toISOString().slice(0, 10);
    const today = tashkent(Date.now() / 1000);
    const visited = new Set(snapshot.visits.filter(visit => tashkent(visit.started) === today).map(visit => visit.store_id));
    const done = snapshot.visits.filter(visit => visit.finished && tashkent(visit.started) === today).length;
    const left = stores.filter(store => !visited.has(store.id));
    const now = new Date(Date.now() + 5 * 3600 * 1000);                    // Toshkent vaqti
    const day = t("{weekday}, {day}-{month}", {
      weekday: [t("Yakshanba"), t("Dushanba"), t("Seshanba"), t("Chorshanba"), t("Payshanba"), t("Juma"), t("Shanba")][now.getUTCDay()],
      day: now.getUTCDate(),
      month: [t("yanvar"), t("fevral"), t("mart"), t("aprel"), t("may"), t("iyun"), t("iyul"), t("avgust"), t("sentabr"), t("oktabr"), t("noyabr"), t("dekabr")][now.getUTCMonth()],
    });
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

  function createTask() {
    const active = snapshot.agents.filter(agent => agent.active && agent.stores > 0);
    if (!active.length) { error(t("Avval faol agentga do‘kon biriktiring.")); return; }
    open(t("Topshiriq berish"), `
      <label class="field"><span>${t("Agent")}</span><select name="agent_id" class="input" required><option value="">${t("Agentni tanlang")}</option>${options(active, "username")}</select></label>
      <label class="field"><span>${t("Do‘kon")}</span><select name="store_id" class="input" required><option value="">${t("Avval agentni tanlang")}</option></select></label>
      <label class="field"><span>${t("Topshiriq")}</span><input name="title" class="input" required maxlength="160"></label>
      <label class="field"><span>${t("Ish turi")}</span><select name="kind" class="input">${Object.entries(labels).map(([value,label]) => `<option value="${value}">${label}</option>`).join("")}</select></label>
      <label class="field"><span>${t("Muddat (ixtiyoriy)")}</span><input type="date" name="due" class="input"></label>`, values =>
      rastaJson("/api/field/tasks", "POST", {agent_id: Number(values.get("agent_id")), store_id: Number(values.get("store_id")),
        title: values.get("title"), kind: values.get("kind"), due: values.get("due") || null}));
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
  }

  function adminHome() {
    heading(t("Tashriflar"), t("Savdo agentlari, tashriflar va topshiriqlar."),
      link("/members", t("Xodimlar"), "users") + fieldButton("new-task", t("Topshiriq berish"), "plus", true));
    const today = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);       // Toshkent sanasi
    const late = task => task.status === "pending" && task.due && task.due < today;
    const date = day => day.split("-").reverse().slice(0, 2).join(".");
    const kinds = {audit: ["blue", "camera"], delivery: ["amber", "box"], other: ["teal", "tag"]};
    const who = name => `<span class="kb-who"><b aria-hidden="true">${esc(name.slice(0, 1).toUpperCase())}</b>${esc(name)}</span>`;
    const taskCard = task => `<article class="kb-card${late(task) ? " late" : ""}">
      <span class="kb-kind ${kinds[task.kind][0]}">${icon(kinds[task.kind][1])}${labels[task.kind]}</span>
      <strong>${esc(task.title)}</strong><small>${esc(task.store)}</small>
      <footer>${who(task.agent)}${task.status !== "pending" ? status(statuses[task.status], task.status === "done" ? "approved" : "returned")
        : task.due ? `<span class="kb-due${late(task) ? " late" : ""}">${icon("clock")}${date(task.due)}</span>` : ""}</footer>
      ${task.status === "pending" ? `<button class="btn" type="button" data-cancel="${task.id}">${t("Bekor qilish")}</button>` : ""}</article>`;
    const visitCard = visit => `<a class="kb-card" href="/field?id=${visit.id}">
      <span class="kb-kind violet">${icon("visit")}${t("Tashrif")}</span><strong>${esc(visit.store)}</strong>
      <small>${workload(visit)}</small>
      <footer>${who(visit.agent)}<span class="kb-due">${icon("clock")}${esc(rastaDate(visit.started).slice(0, 5) + rastaDate(visit.started).slice(11))}</span></footer></a>`;
    const pending = snapshot.tasks.filter(task => task.status === "pending"), closed = snapshot.tasks.filter(task => task.status !== "pending");
    const ongoing = snapshot.visits.filter(visit => !visit.finished), finished = snapshot.visits.filter(visit => visit.finished);
    const column = (title, tone, cards, hint, key) => `<section class="kb-column ${tone}" data-col="${key}"><h2>${title}<small>${count(cards.length)}</small></h2>
      ${cards.length ? cards.join("") : `<p class="kb-empty">${hint}</p>`}</section>`;
    const stat = (tone, glyph, label, value) => `<div><span class="d2-tile ${tone}">${icon(glyph)}</span><span>${label}<strong>${count(value)}</strong></span></div>`;
    body.innerHTML = `<div class="kb-stats">
        ${stat("blue", "calendar", t("Rejalashtirilgan"), pending.length)}${stat("violet", "route", t("Jarayonda"), ongoing.length)}
        ${stat("green", "check-circle", t("Bajarilgan topshiriqlar"), closed.filter(task => task.status === "done").length)}
        ${stat("red", "clock", t("Muddati o‘tgan"), pending.filter(late).length)}
        ${stat("amber", "box", t("Topshirilgan tovar"), snapshot.visits.reduce((sum, visit) => sum + (visit.units || 0), 0))}</div>
      <div class="chip-row kb-tabs" role="group" aria-label="${t("Ustunni tanlash")}">${[["team", t("Jamoa"), snapshot.agents.length], ["plan", t("Reja"), pending.length],
          ["open", t("Jarayonda"), ongoing.length], ["done", t("Bajarilgan"), closed.length], ["visits", t("Yakunlangan"), finished.length]].map(([key, label, total]) =>
          `<button type="button" class="v2chip" data-show="${key}" aria-pressed="${key === "plan"}">${label}<small>${count(total)}</small></button>`).join("")}</div>
      <div class="kb-board" data-show="plan">
        <section class="kb-column team" data-col="team"><h2>${t("Jamoa")}<small>${count(snapshot.agents.length)}</small></h2>
          ${snapshot.agents.length ? snapshot.agents.map(agent => `<article class="kb-card">
            <footer>${who(agent.username)}${status(agent.active ? t("Faol") : t("To‘xtatilgan"), agent.active ? "approved" : "returned")}</footer>
            <small>${t("{n} ta do‘kon biriktirilgan", {n: count(agent.stores)})}</small>
            <button class="btn" type="button" data-assign="${agent.id}">${t("Do‘kon biriktirish")}</button></article>`).join("")
            : `<p class="kb-empty">${t("Xodimlar sahifasida agent hisobini yarating.")}</p>`}</section>
        ${column(t("Rejalashtirilgan"), "blue", pending.map(taskCard), t("Kutilayotgan topshiriq yo‘q."), "plan")}
        ${column(t("Jarayonda"), "violet", ongoing.map(visitCard), t("Hozir ochiq tashrif yo‘q."), "open")}
        ${column(t("Bajarilgan"), "amber", closed.map(taskCard), t("Yopilgan topshiriqlar shu yerda."), "done")}
        ${column(t("Yakunlangan tashriflar"), "green", finished.map(visitCard), t("Yakunlangan tashriflar shu yerda."), "visits")}
      </div>`;
    body.querySelectorAll(".kb-tabs [data-show]").forEach(control => control.onclick = () => {
      body.querySelector(".kb-board").dataset.show = control.dataset.show;
      body.querySelectorAll(".kb-tabs [data-show]").forEach(item => item.setAttribute("aria-pressed", String(item === control)));
    });
    $("new-task").onclick = createTask;
    body.querySelectorAll("[data-assign]").forEach(button => button.onclick = () =>
      assign(snapshot.agents.find(agent => agent.id === Number(button.dataset.assign))).catch(e => error(e.message)));
    wireTasks();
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
