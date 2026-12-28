/* Family Dashboard — TV runtime.
   Live data comes from the Pi server (/api/*); demo mode uses demo.js.
   Everything renders into a fixed 1920×1080 stage scaled to the screen. */
(function () {
  "use strict";

  const params = new URLSearchParams(location.search);
  const cfg = Object.assign({}, window.DASHBOARD_CONFIG || {});
  const $ = (id) => document.getElementById(id);

  const state = {
    mode: "demo",
    weather: null,
    calendar: null,
    drive: null,
    home: null,          // Home Assistant status tiles
    cameras: null,       // chosen cameras and which have motion
    events: [],          // parsed calendar events
    routes: {},          // "location|start" -> { data, error, at, pending }
    photos: { list: [], i: 0, timer: null },
    errors: {},          // source -> { since, message }
    version: null,
    shift: { x: 0, y: 0 },
  };

  // ---------- Utilities ----------

  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const parseYMD = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const deg = (n) => (n == null || isNaN(n) ? "--" : `${Math.round(n)}°`);
  const is12h = () => cfg.timeFormat !== "24h";
  const hhmmToMin = (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + (m || 0); };

  function fmtTime(d, compact) {
    if (!is12h()) return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const h = d.getHours() % 12 || 12, m = d.getMinutes();
    const ap = d.getHours() < 12 ? "AM" : "PM";
    const mm = m ? `:${String(m).padStart(2, "0")}` : "";
    return compact ? `${h}${mm}${ap === "AM" ? "a" : "p"}` : `${h}${mm} ${ap}`;
  }

  function fmtDuration(mins) {
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60), m = mins % 60;
    return m ? `${h} hr ${m} min` : `${h} hr`;
  }

  function ago(sec) {
    if (!sec) return "";
    const m = Math.round((Date.now() / 1000 - sec) / 60);
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} hr ago`;
  }

  function isLight(hex) {
    const n = parseInt(String(hex).replace("#", ""), 16);
    if (isNaN(n)) return false;
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2] > 0.45;
  }

  // An event on several calendars shows every calendar's color, in stripes
  function paint(ev, dir) {
    const cs = (ev.colors && ev.colors.length ? ev.colors : [ev.color || "#0A84FF"]).slice(0, 4).map(esc);
    if (cs.length === 1) return `--c:${cs[0]}`;
    const step = 100 / cs.length;
    const stops = cs.map((c, i) => `${c} ${(i * step).toFixed(1)}% ${((i + 1) * step).toFixed(1)}%`).join(", ");
    return `--c:${cs[0]};--paint:linear-gradient(${dir || "180deg"}, ${stops})`;
  }
  // Text in the person's color: returns class and style attributes. Several people: their colors run across
  // the letters. On a light background the color is darkened so it stays readable (styles.css, .tint).
  function tint(ev) {
    const cs = (ev.colors && ev.colors.length ? ev.colors : [ev.color || "#0A84FF"]).slice(0, 4).map(esc);
    if (cs.length === 1) return `class="tint" style="--t:${cs[0]}"`;
    return `class="tint multi" style="--t:${cs[0]};--tg:linear-gradient(90deg, ${cs.join(", ")})"`;
  }
  const who = (ev) => (ev.calendars && ev.calendars.length ? ev.calendars : [ev.calendar]).join(", ");

  // ---------- Stage ----------

  function fit() {
    // The document's own client area, not the window: some TV web views (Fire TV) change innerWidth
    // while a page loads and again when content overflows. The viewport meta tag now stops that,
    // and this stays correct if one still does.
    const de = document.documentElement;
    const w = de.clientWidth || innerWidth, h = de.clientHeight || innerHeight;
    const s = Math.min(w / 1920, h / 1080);
    $("stage").style.transform = `translate(${state.shift.x}px, ${state.shift.y}px) scale(${s}) translate(-50%, -50%)`;
    $("stage").style.transformOrigin = "0 0";
  }

  function choosePerf() {
    const forced = params.get("perf") || cfg.perf;
    if (forced === "lite" || forced === "full") return forced;
    // A Pi 4 draws the glass fine; only boards with 1 GB or less (Pi Zero 2 W, Pi 3) need lite
    const lowMem = typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 1;
    return lowMem ? "lite" : "full";
  }

  // ---------- Free layout ----------

  // Settings → Layout can put every widget anywhere on the 1920 x 1080 screen. Widgets with a
  // fixed design (clock, weather, drive times, ticker) scale their content to the box they get;
  // the calendar and the day panel reflow instead.
  const WIDGETS = {
    clock: { el: () => document.querySelector(".clock"), base: [340, 160] },
    weather: { el: () => $("weather"), base: [660, 160] },
    drive: { el: () => $("drive"), base: [808, 160] },
    calendar: { el: () => document.querySelector(".calendar") },
    focus: { el: () => $("focus") },
    ticker: { el: () => $("ticker"), base: [1854, 50] },
    home: { el: () => $("home"), base: [1422, 64], display: "flex" },        // Home Assistant status tiles
    camera: { el: () => $("camera"), base: [410, 250], display: "block" },   // one camera, or all in turn
    camwall: { el: () => $("camwall"), base: [410, 250], display: "grid" },  // up to four cameras, all at once
    markets: { el: () => $("markets"), display: "grid" },                     // the Stocks page: a tile per ticker
    remote: { el: () => $("remote-qr"), display: "flex" },                    // the phone remote's QR code
  };
  const layoutOf = (type) => (cfg.layout && cfg.layout.widgets && cfg.layout.widgets.find((w) => w.type === type)) || null;
  const widgetOpt = (type, key, fallback) => { const w = layoutOf(type); return w && w.options && w.options[key] != null ? w.options[key] : fallback; };

  function widgetZoom(type) {
    const w = layoutOf(type), spec = WIDGETS[type];
    if (!w) return 1;
    if (w.scale != null && w.scale !== "auto") return Number(w.scale) || 1;
    if (!spec.base) return 1;
    return Math.max(0.5, Math.min(2.5, Math.min(w.w / spec.base[0], w.h / spec.base[1])));
  }

  function applyLayout() {
    const free = !!(cfg.layout && Array.isArray(cfg.layout.widgets));
    document.body.classList.toggle("free", free);
    for (const [type, spec] of Object.entries(WIDGETS)) {
      const el = spec.el();
      if (!el) continue;
      el.style.cssText = "";
      if (!free) continue;
      const w = layoutOf(type);
      if (!w || w.visible === false) { el.style.display = "none"; continue; }
      const k = widgetZoom(type);   // CSS zoom scales positions too, so divide them by it
      el.style.cssText = `position:absolute;left:${w.x / k}px;top:${w.y / k}px;width:${w.w / k}px;height:${w.h / k}px;zoom:${k};${spec.display ? `display:${spec.display};` : ""}`;
    }
  }

  // ---------- Background ----------

  // A page can show the photo slideshow whatever the screen's own background is (the Photos page)
  const bgMode = () => state.pageBg || cfg.background;
  const customBg = () => bgMode() === "gradient" || bgMode() === "color";

  function applyBackground() {
    document.body.classList.toggle("bg-custom", customBg());
    const root = document.documentElement.style;
    root.setProperty("--photo-dim", String((cfg.photoDim == null ? 30 : cfg.photoDim) / 100));
    if (bgMode() === "gradient") {
      const g = cfg.bgGradient || {};
      root.setProperty("--sky", `linear-gradient(${g.angle == null ? 160 : g.angle}deg, ${g.a || "#1B2A49"}, ${g.b || "#4B2E6F"})`);
    } else if (bgMode() === "color") {
      root.setProperty("--sky", cfg.bgColor || "#0B1626");
    }
  }

  // ---------- Frame rate ----------

  // Counts frames in 5-second windows. With "Automatic" quality, if the glass
  // can't keep 30 fps (the ticker shows it most), the blur comes off.
  const fps = { value: null, low: 0 };
  function meterFrames() {
    let frames = 0, start = performance.now();
    const step = (t) => {
      frames++;
      if (t - start >= 5000) {
        fps.value = Math.round(frames * 1000 / (t - start));
        frames = 0; start = t;
        const auto = !(params.get("perf") || (cfg.perf && cfg.perf !== "auto"));
        if (auto && !document.body.classList.contains("lite") && !document.hidden) {
          fps.low = fps.value < 30 ? fps.low + 1 : 0;
          if (fps.low >= 2) { fps.glass = fps.value; document.body.classList.add("lite"); console.info(`[dashboard] ${fps.value} fps with glass; switching to lite`); }
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- Sky ----------

  // Dark skies at night, light ones between sunrise and sunset. Flat colors only.
  const SKY = {
    night: { sky: "#0B1626", a: "#1A3259", b: "#132A47", c: "#33496E" },
    dawn: { sky: "#36456E", a: "#8E5F86", b: "#4E5E91", c: "#E39A62" },
    dusk: { sky: "#33285A", a: "#8A4775", b: "#4E3A7C", c: "#DB7A45" },
    overcastNight: { sky: "#121A24", a: "#26313F", b: "#1A2430", c: "#2C3848" },
    day: { sky: "#CFE2F6", a: "#A9CBEF", b: "#E4EFFA", c: "#F6CF72" },
    overcast: { sky: "#DADFE5", a: "#C3CAD3", b: "#E9ECF0", c: "#B7C0CB" },
    rain: { sky: "#CBD5DF", a: "#AEBDCC", b: "#DCE3EA", c: "#9FB0C2" },
  };

  function sunTimes(now) {
    const w = state.weather;
    const t = w && w.daily && w.daily.find((d) => sameDay(parseYMD(d.date), now));
    // Without a forecast yet, assume 7 AM to 5:30 PM
    return t && t.sunrise && t.sunset
      ? { rise: t.sunrise * 1000, set: t.sunset * 1000 }
      : { rise: new Date(now).setHours(7, 0, 0, 0), set: new Date(now).setHours(17, 30, 0, 0) };
  }

  function paintSky(now) {
    const w = state.weather;
    const { rise, set } = sunTimes(now);
    const H = 3600000, ms = now.getTime();
    const sunUp = ms >= rise && ms < set;
    const ap = cfg.appearance || "auto";
    const light = ap === "auto" ? sunUp : ap === "light";      // Settings can pin the look to light or dark
    const kind = w && w.current ? window.Icons.classify(w.current.icon).kind : "clear";
    const wet = ["rain", "thunder", "sleet", "snow"].includes(kind), gray = ["cloudy", "fog"].includes(kind);
    let phase;
    if (light) phase = wet ? "rain" : gray ? "overcast" : "day";
    else if (wet || gray) phase = "overcastNight";
    else phase = ms < rise && ms >= rise - H ? "dawn" : ms >= set && ms < set + H ? "dusk" : "night";
    document.body.classList.toggle("light", light);
    if (customBg()) return;                                    // a chosen color or gradient replaces the sky
    const p = SKY[phase], root = document.documentElement.style;
    root.setProperty("--sky", p.sky);
    root.setProperty("--orb-a", p.a);
    root.setProperty("--orb-b", p.b);
    root.setProperty("--orb-c", p.c);
  }

  // ---------- Family photos ----------

  async function loadPhotos() {
    if (bgMode() !== "photos" && bgMode() !== "photo") return;
    try {
      let list;
      if (bgMode() === "photo") {
        list = cfg.bgPhoto ? [cfg.bgPhoto] : [];
      } else {
        list = state.mode === "demo" ? (window.Demo.photos || []) : (await getJSON("api/photos")).photos;
        // Shuffle so the photos come round in a different order each time
        for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      }
      state.photos.list = list;
      state.photos.i = 0;
    } catch (_) { /* keep the current list */ }
    document.body.classList.toggle("photos", state.photos.list.length > 0);
    if (state.photos.list.length && !state.photos.timer) nextPhoto();
  }

  function nextPhoto() {
    const ph = state.photos;
    clearTimeout(ph.timer);
    ph.timer = setTimeout(nextPhoto, Math.max(cfg.photoMinutes || 10, 1) * 60000);
    if (!ph.list.length) return;
    const name = ph.list[ph.i++ % ph.list.length];
    const img = new Image();
    img.onload = () => {
      const layers = [...document.querySelectorAll(".photo")];
      const back = layers.find((l) => !l.classList.contains("on")) || layers[0];
      back.style.backgroundImage = `url("${img.src}")`;
      back.firstElementChild.style.backgroundImage = `url("${img.src}")`;
      layers.forEach((l) => l.classList.toggle("on", l === back));
    };
    img.src = /^(data:|https?:)/.test(name) ? name : `photos/${encodeURIComponent(name)}`;
  }

  // ---------- Clock + timers ----------

  function renderClock() {
    const now = new Date();
    $("clock-date").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    if (is12h()) {
      $("clock-time").innerHTML = `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}<span class="ampm">${now.getHours() < 12 ? "AM" : "PM"}</span>`;
    } else {
      $("clock-time").textContent = fmtTime(now);
    }
  }

  function applyNightDim(now) {
    const n = cfg.nightDim;
    const m = now.getHours() * 60 + now.getMinutes();
    let on = false;
    if (n && n.enabled) {
      const s = hhmmToMin(n.start), e = hhmmToMin(n.end);
      on = s > e ? m >= s || m < e : m >= s && m < e;
      document.documentElement.style.setProperty("--night-dim", n.level == null ? 0.6 : n.level);
    }
    document.body.classList.toggle("night", on);
  }

  function tickMinute() {
    const now = new Date();
    renderClock();
    paintSky(now);
    applyNightDim(now);
    renderFocus();          // countdowns and "leave by" move every minute
    if (now.getMinutes() % 10 === 0) { renderCalendar(); renderStatus(); }
    const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    if (cfg.dailyReload && hm === cfg.dailyReload) return location.reload();
    setTimeout(tickMinute, 60000 - (Date.now() % 60000) + 50);
  }

  // ---------- Weather ----------

  function renderWeather() {
    const el = $("weather");
    const w = state.weather;
    if (!w || !w.current) { el.innerHTML = `<p class="note">${waiting("weather", "Waiting for the weather station.")}</p>`; return; }
    const c = w.current, u = w.units || cfg.units || {};
    const today = (w.daily || []).find((d) => sameDay(parseYMD(d.date), new Date())) || {};
    const next = (w.daily || []).filter((d) => parseYMD(d.date) > startOfDay(new Date())).slice(0, 4);
    el.innerHTML = `
      <div class="now">
        <div class="now-temp">${deg(c.temp)}</div>
        ${window.Icons.weatherSVG(c.icon, { label: c.conditions })}
        <div class="now-text">
          <div class="now-cond">${esc(c.conditions)}</div>
          <div class="now-sub">Feels ${deg(c.feelsLike)}&ensp;H ${deg(today.high)}&ensp;L ${deg(today.low)}&ensp;Wind ${c.windAvg == null ? "--" : Math.round(c.windAvg)} ${esc(u.wind || "")} ${esc(c.windDir || "")}</div>
        </div>
      </div>
      <div class="days">${next.map((d) => `
        <div class="fday">
          <div class="fday-name">${parseYMD(d.date).toLocaleDateString([], { weekday: "short" })}</div>
          ${window.Icons.weatherSVG(d.icon, { label: d.conditions })}
          <div class="fday-pop">${d.pop >= 20 ? `${Math.round(d.pop / 10) * 10}%` : ""}</div>
          <div class="fday-t">${deg(d.high)}<span>${deg(d.low)}</span></div>
        </div>`).join("")}
      </div>`;
  }

  // ---------- Drive ----------

  function trafficNote(minutes, typical) {
    const delay = Math.max(minutes - (typical || minutes), 0);
    const ratio = minutes / Math.max(typical || minutes, 1);
    if (delay < 2 || ratio <= 1.1) return { dot: "var(--green)", text: "Light traffic" };
    return { dot: ratio <= 1.3 ? "var(--yellow)" : "var(--red)", text: `+${delay} min traffic` };
  }

  function renderDrive() {
    const el = $("drive");
    const d = state.drive;
    if (!d || !d.places || !d.places.length) { el.innerHTML = `<p class="note">${waiting("drive", "Add places in Settings to see drive times here.")}</p>`; return; }
    el.innerHTML = d.places.slice(0, 4).map((p) => {
      let mins = `--`, note = { dot: "var(--ink-3)", text: "No route found" };
      if (p.status === "ok" && p.minutes != null) {
        const h = Math.floor(p.minutes / 60), m = p.minutes % 60;
        mins = h ? `${h}<small>hr</small> ${m}<small>min</small>` : `${p.minutes}<small>min</small>`;
        note = trafficNote(p.minutes, p.typicalMinutes);
      }
      return `<div class="tile">
        <div class="tile-head"><span class="tile-icon">${window.Icons.placeSVG(p.icon)}</span><span class="tile-name">${esc(p.name)}</span></div>
        <div class="tile-mins">${mins}</div>
        <div class="tile-delay" style="--dot:${note.dot}">${note.text}</div>
      </div>`;
    }).join("");
  }

  // ---------- Calendar ----------

  function parseEvents(cal) {
    return (cal && cal.events ? cal.events : []).map((ev) => {
      const s = ev.allDay ? parseYMD(ev.start) : new Date(ev.start);
      let e = ev.allDay ? (ev.end ? parseYMD(ev.end) : addDays(s, 1)) : ev.end ? new Date(ev.end) : new Date(s.getTime() + 3600000);
      if (!(e > s)) e = new Date(s.getTime() + (ev.allDay ? 86400000 : 0));
      return { ...ev, s, e };
    }).filter((ev) => !isNaN(ev.s) && !isNaN(ev.e));
  }

  function eventsOn(day) {
    const ds = startOfDay(day), de = addDays(ds, 1);
    return state.events
      .filter((ev) => (ev.s < de && ev.e > ds) || (!ev.allDay && ev.s >= ds && ev.s < de))
      .sort((a, b) => (b.allDay - a.allDay) || (a.s - b.s) || a.title.localeCompare(b.title));
  }

  function evHTML(ev, day, now) {
    const light = isLight(ev.color) ? " light" : "";
    if (ev.allDay) return `<div class="ev allday${light}" style="${paint(ev, "90deg")}">${esc(ev.title)}</div>`;
    const startsHere = sameDay(ev.s, day);
    const done = ev.e < now ? " done" : "";
    // The title in its person's color; all-day events are the filled ones, so the two read apart
    return `<div class="ev plain${done}"><span class="txt"><span class="tm">${startsHere ? fmtTime(ev.s, true) : "cont."}</span><span ${tint(ev)}><span class="ti">${esc(ev.title)}</span></span></span></div>`;
  }

  // Remove events from the bottom until the box fits, then say how many are hidden
  function trimToFit(box, itemSel, moreClass) {
    const items = [...box.querySelectorAll(itemSel)];
    let hidden = 0;
    while (box.scrollHeight > box.clientHeight + 1 && items.length) {
      items.pop().remove();
      hidden++;
      let more = box.querySelector(`.${moreClass}`);
      if (!more) { more = document.createElement("div"); more.className = moreClass; box.appendChild(more); }
      more.textContent = `${hidden} more`;
    }
  }

  function renderCalendar() {
    const now = new Date(), today = startOfDay(now);
    const grid = $("cal-grid");
    const days = [7, 14, 21, 28].includes(widgetOpt("calendar", "days", 14)) ? widgetOpt("calendar", "days", 14) : 14;
    // The first day shown: today, or this week's Sunday (then the days already gone this week show too, dimmed)
    const weekly = cfg.calStart === "sunday";
    const first = weekly ? addDays(today, -today.getDay()) : today;
    // A narrow calendar box uses fewer, wider columns (about 175px a day or more) so the text stays readable
    const fit = Math.max(2, Math.min(7, Math.floor((grid.clientWidth || 1400) / 175)));
    const rows = Math.ceil(days / fit), cols = Math.ceil(days / rows);
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    const title = weekly
      ? (days === 7 ? "This week" : days === 14 ? "This week and next" : days === 21 ? "Three weeks" : "Four weeks")
      : (days === 7 ? "Next week" : days === 14 ? "Next two weeks" : days === 21 ? "Next three weeks" : "Next four weeks");
    const h = document.querySelector(".cal-top h2");
    if (h && h.textContent !== title) { h.textContent = title; h.closest("section").setAttribute("aria-label", title); }
    let html = "";
    for (let i = 0; i < days; i++) {
      const d = addDays(first, i);
      const rel = Math.round((d - today) / 86400000);
      const weekend = d.getDay() === 0 || d.getDay() === 6;
      const mo = i === 0 || d.getDate() === 1 ? `<span class="mo">${d.toLocaleDateString([], { month: "short" })}</span>` : "";
      const dow = rel === 0 ? "Today" : rel === 1 ? "Tomorrow" : d.toLocaleDateString([], { weekday: "short" });
      html += `<div class="day${rel === 0 ? " today" : ""}${rel < 0 ? " gone" : ""}${weekend ? " weekend" : ""}">
        <div class="day-head"><span class="dow">${dow}</span><span class="n">${d.getDate()}</span>${mo}</div>
        ${eventsOn(d).map((ev) => evHTML(ev, d, now)).join("")}
      </div>`;
    }
    grid.innerHTML = html;
    grid.querySelectorAll(".day").forEach((cell) => trimToFit(cell, ".ev", "more"));

    const cals = (state.calendar && state.calendar.calendars) || [];
    $("legend").innerHTML = cals.map((c) => `<span><i style="--c:${esc(c.color)}"></i>${esc(c.name)}</span>`).join("");
  }

  // ---------- Day focus ----------

  function focusDay(now) {
    const today = startOfDay(now);
    const left = eventsOn(today).some((ev) => !ev.allDay && ev.e > now);
    return left ? today : addDays(today, 1);
  }

  function countdown(ms) {
    const mins = Math.round(ms / 60000);
    if (mins <= 0) return "now";
    return `in ${fmtDuration(mins)}`;
  }

  function leaveHTML(ev, now) {
    if (!ev.location) return "";
    const r = state.routes[routeKey(ev)];
    if (!r || (!r.data && !r.error)) return "";
    if (r.error) return `<div class="leave"><div class="leave-info" style="grid-column:1/-1">Drive time isn't available right now.</div></div>`;
    const d = r.data;
    if (!d || d.status !== "ok") return "";
    const leaveBy = d.leaveBy ? new Date(d.leaveBy) : null;
    const late = leaveBy && leaveBy <= now;
    const delay = Math.max(d.minutes - (d.typicalMinutes || d.minutes), 0);
    let traffic = { dot: "var(--green)", text: "Traffic is light" };
    if (d.approximate) {                                   // Google only knew the town, not the street
      return `<div class="leave approx"><div class="leave-info" style="grid-column:1/-1">
        <div><strong>About ${fmtDuration(d.minutes)}</strong>, a guess: Google can't find this address.</div>
        <div class="traffic" style="--dot:var(--yellow)">Fix it once in Settings → Drive times</div></div></div>`;
    }
    if (d.jam > 0) traffic = { dot: "var(--red)", text: `Stopped traffic for ${d.jam} ${d.unit}${delay ? `, +${delay} min` : ""}` };
    else if (d.slow > 0) traffic = { dot: "var(--yellow)", text: `Slow for ${d.slow} ${d.unit}${delay ? `, +${delay} min` : ""}` };
    else if (delay >= 2) traffic = { dot: "var(--yellow)", text: `+${delay} min from traffic` };
    return `<div class="leave">
      <div class="leave-by${late ? " now" : ""}">${late ? "Running late" : "Leave by"}<b>${late ? "Leave now" : leaveBy ? fmtTime(leaveBy) : "--"}</b></div>
      <div class="leave-info">
        <div><strong>${fmtDuration(d.minutes)}</strong> drive, ${d.distance} ${esc(d.unit)}${d.via ? ` via ${esc(d.via)}` : ""}</div>
        <div class="traffic" style="--dot:${traffic.dot}">${traffic.text}</div>
      </div>
    </div>`;
  }

  const routeKey = (ev) => `${ev.location}|${ev.start}`;

  function renderFocus() {
    const el = $("focus");
    if (!state.calendar) { el.innerHTML = `<p class="note">${waiting("calendar", "Waiting for the calendar.")}</p>`; return; }
    const now = new Date();
    const day = focusDay(now);
    const isToday = sameDay(day, now);
    const all = eventsOn(day);
    const allDay = all.filter((ev) => ev.allDay);
    const timed = all.filter((ev) => !ev.allDay);
    const upcoming = timed.filter((ev) => ev.s > now);
    const featured = upcoming[0] || timed.find((ev) => ev.e > now) || null;

    const chips = allDay.length ? `<div class="chips">${allDay.map((ev) => `<span class="chip-ev${isLight(ev.color) ? " light" : ""}" style="${paint(ev, "90deg")}">${esc(ev.title)}</span>`).join("")}</div>` : "";

    let next = "";
    if (featured) {
      const started = featured.s <= now;
      next = `<div class="next" style="${paint(featured)}">
        <div class="next-when"><span class="next-time">${fmtTime(featured.s)}</span><span class="next-in">${started ? `now, until ${fmtTime(featured.e)}` : countdown(featured.s - now)}</span></div>
        <div class="next-title"><span ${tint(featured)}>${esc(featured.title)}</span></div>
        <div class="next-who">${esc(who(featured))}</div>
        ${featured.location ? `<div class="next-where">${esc(featured.location)}</div>` : ""}
        ${started ? "" : leaveHTML(featured, now)}
      </div>`;
    }

    const rest = timed.filter((ev) => ev !== featured);
    const rows = rest.map((ev) => {
      const cls = ev.e <= now ? " past" : ev.s <= now ? " now" : "";
      return `<div class="row${cls}" style="${paint(ev)}">
        <div class="t">${ev.s <= now && ev.e > now ? "Now" : sameDay(ev.s, day) ? fmtTime(ev.s) : "cont."}</div>
        <div class="bar"></div>
        <div><div class="ti"><span ${tint(ev)}>${esc(ev.title)}</span></div><div class="meta">${esc(who(ev))}</div></div>
        ${ev.s > now ? rowLeave(ev, now) : ""}
      </div>`;
    }).join("");

    const empty = !timed.length ? `<div class="empty">${allDay.length ? "No timed plans." : `Nothing on the calendar${isToday ? " today" : " tomorrow"}.`}</div>` : "";

    el.innerHTML = `
      <div class="focus-head"><h2>${isToday ? "Today" : "Tomorrow"}</h2><span class="sub">${day.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}</span></div>
      <div class="focus-main">${chips}${next}${empty}</div>
      <div class="agenda" id="agenda">${rows}</div>`;
    el.classList.toggle("wide", el.clientWidth > 640 && el.clientWidth > el.clientHeight * 1.5);
    trimToFit($("agenda"), ".row", "more");
    for (const ev of timed) if (ev.s > now) ensureRoute(ev, now);
  }

  // Right-hand "Leave 3:22 / 18 min" on an agenda row
  function rowLeave(ev, now) {
    const r = ev.location && state.routes[routeKey(ev)];
    const d = r && r.data;
    if (!d || d.status !== "ok" || !d.leaveBy) return "";
    if (d.approximate) return `<div class="lv"><b>Address?</b><span class="traffic" style="--dot:var(--yellow)">not found</span></div>`;
    const leave = new Date(d.leaveBy);
    const late = leave <= now;
    const delay = Math.max(d.minutes - (d.typicalMinutes || d.minutes), 0);
    const dot = d.jam > 0 ? "var(--red)" : d.slow > 0 || delay >= 2 ? "var(--yellow)" : "var(--green)";
    return `<div class="lv${late ? " late" : ""}"><b>${late ? "Leave now" : `Leave ${fmtTime(leave)}`}</b><span class="traffic" style="--dot:${dot}">${fmtDuration(d.minutes)}</span></div>`;
  }

  async function ensureRoute(ev, now) {
    const key = routeKey(ev);
    const r = state.routes[key] || (state.routes[key] = { data: null, error: null, at: 0, pending: false });
    // Only plan trips that start in the next 16 hours; the server keeps its own cache too
    if (!ev.location || r.pending || Date.now() - r.at < 5 * 60000 || ev.s - now > 16 * 3600000) return;
    r.pending = true;
    await null;  // let the current render finish before this one re-renders
    try {
      r.data = state.mode === "demo"
        ? window.Demo.route(ev.location, ev.start, now)
        : await getJSON(`api/route?to=${encodeURIComponent(ev.location)}&arrive=${encodeURIComponent(ev.start)}`);
      r.error = null;
    } catch (err) {
      r.data = null;
      r.error = String(err.message || err);
    } finally {
      r.at = Date.now();
      r.pending = false;
    }
    // Forget trips for events that have passed
    for (const k of Object.keys(state.routes)) if (new Date(k.split("|").pop()) < now) delete state.routes[k];
    renderFocus();
  }

  // ---------- Stock ticker ----------

  // One strip of quotes, drawn twice end to end and slid left forever. Prices
  // update in place, so the scroll never jumps when new numbers arrive.
  function tickerItem(q) {
    const up = q.change > 0, down = q.change < 0;
    const cls = up ? "up" : down ? "down" : "flat";
    const arrow = up ? "\u25B2" : down ? "\u25BC" : "\u2022";
    const price = q.price >= 1000 ? q.price.toLocaleString([], { maximumFractionDigits: 2, minimumFractionDigits: 2 }) : q.price.toFixed(2);
    return `<span class="tk ${cls}" data-sym="${esc(q.symbol)}"><b>${esc(q.label || q.symbol)}</b><span class="px">${price}</span>`
      + `<span class="pc">${arrow} ${Math.abs(q.percent).toFixed(2)}%</span></span>`;
  }

  function renderTicker() {
    const on = !!(cfg.stocks && cfg.stocks.enabled);
    document.body.classList.toggle("has-ticker", on);
    const el = $("ticker");
    if (!on || !el) return;
    const s = state.stocks;
    const quotes = (s && s.quotes) || [];
    if (!quotes.length) {
      el.innerHTML = `<div class="tk-note">${waiting("stocks", "Waiting for stock prices.")}</div>`;
      el.dataset.syms = "";
      return;
    }
    const syms = quotes.map((q) => q.symbol).join(",");
    const track = el.querySelector(".tk-track");
    if (track && el.dataset.syms === syms) {
      // Same tickers: swap the numbers in both copies without restarting the slide
      for (const q of quotes) el.querySelectorAll(`.tk[data-sym="${CSS.escape(q.symbol)}"]`).forEach((n) => { n.outerHTML = tickerItem(q); });
      return;
    }
    const strip = quotes.map(tickerItem).join("");
    el.innerHTML = `<div class="tk-track"><div class="tk-strip">${strip}</div><div class="tk-strip" aria-hidden="true">${strip}</div></div>`;
    el.dataset.syms = syms;
    // Each copy is at least as wide as the bar, so a short list scrolls past once
    // with room after it (never two copies on screen), and the loop has no seam.
    // Same reading speed however many tickers there are: about 90 px a second.
    const strips = el.querySelectorAll(".tk-strip");
    strips.forEach((st) => { st.style.minWidth = `${el.clientWidth}px`; });
    const w = strips[0].offsetWidth * widgetZoom("ticker");   // layout pixels on the 1920-wide stage
    el.querySelector(".tk-track").style.animationDuration = `${Math.max(w / widgetOpt("ticker", "speed", 90), 10).toFixed(2)}s`;
  }

  async function scheduleStocks() {
    if (!(cfg.stocks && cfg.stocks.enabled)) return;
    await load("stocks");
    const secs = (state.stocks && state.stocks.refresh) || 15;
    setTimeout(scheduleStocks, Math.max(secs, 5) * 1000);
  }

  // ---------- Home Assistant: status tiles, camera tile, motion pop-up ----------

  const HI = {
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-1.8"/>',
    door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M4 21h16"/><circle cx="14.5" cy="12.5" r=".8"/>',
    garage: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-7h10v7"/><path d="M7 17.5h10"/>',
    window: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16M4 12h16"/>',
    shield: '<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    motion: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    dot: '<circle cx="12" cy="12" r="4"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.7.6 1 1.3 1 2.1h5c0-.8.3-1.5 1-2.1A6 6 0 0 0 12 3z"/>',
    plug: '<path d="M9 3v5M15 3v5"/><path d="M6 8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17v4"/>',
    thermo: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/>',
    tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/>',
    gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>',
    drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".6"/>',
  };
  const hicon = (name) => `<svg class="hi" viewBox="0 0 24 24" aria-hidden="true">${HI[name] || HI.dot}</svg>`;

  function renderHome() {
    const el = $("home");
    if (!el) return;
    const h = state.home;
    if (!h || !h.items) { el.innerHTML = `<p class="note">${waiting("home", "Choose what to show in Settings → Smart home.")}</p>`; return; }
    const sum = h.summary && h.summary.text ? `<div class="hsum ${esc(h.summary.tone)}">${h.summary.tone === "good" ? hicon("check") : ""}<span class="t">${esc(h.summary.text.split(":")[0])}</span></div>` : "";
    // Problems first, so a long list can never push a warning out of sight
    const rank = { bad: 0, warn: 1, neutral: 2, good: 3 };
    const items = h.items.map((i, n) => [i, n]).sort((x, y) => (rank[x[0].tone] ?? 2) - (rank[y[0].tone] ?? 2) || x[1] - y[1]).map((x) => x[0]);
    const tiles = items.map((i) => `<div class="hs ${esc(i.tone)}">${hicon(i.icon)}<b>${esc(i.name)}</b><span>${esc(i.text)}</span></div>`);
    const draw = (shown) => { el.innerHTML = sum + tiles.slice(0, shown).join("") + (shown < tiles.length ? `<div class="hs more">+${tiles.length - shown} more</div>` : ""); };
    // One row only: show as many as fit, then "+N more". Nothing ever wraps onto a second line.
    let shown = tiles.length;
    draw(shown);
    while (shown > 1 && el.scrollWidth > el.clientWidth + 1) draw(--shown);
  }

  const camList = () => (state.cameras && state.cameras.cameras) || [];
  // `w` asks the server for a picture that wide: a 4K camera's full snapshot is far more than a tile needs
  const camURL = (id, w) => (state.mode === "demo" ? window.Demo.cameraImage(id) : `api/ha/camera/${encodeURIComponent(id)}.jpg?w=${w || 640}&t=${Date.now()}`);

  // Show a picture in an <img> only once it has loaded, so the tile never flashes blank between refreshes
  function showPicture(img, id, done, w) {
    const probe = new Image();
    const show = () => { img.src = probe.src; img.classList.remove("broken"); if (done) done(true); };
    probe.onload = () => { if (probe.decode) probe.decode().then(show, show); else show(); };   // decoded before it is swapped in, so the picture can't make the screen hitch
    probe.onerror = () => { img.classList.add("broken"); if (done) done(false); };
    probe.src = camURL(id, w);
  }

  // Live-ish pictures: each one asks for the next as soon as it is on screen, but no faster than `ms`
  // apart. A slow camera or a busy TV simply gets fewer frames; nothing piles up. `gen` stops old loops.
  function cameraLoop(state, img, id, ms, width) {
    const gen = state.gen;
    const next = () => {
      if (gen !== state.gen || document.hidden) return;
      const t0 = performance.now();
      showPicture(img, id, () => setTimeout(next, Math.max(120, ms - (performance.now() - t0))), width);
    };
    return next;
  }

  // The camera tile: the camera chosen for it in Layout, or every camera in turn
  const tile = { i: 0, timer: 0, last: 0, gen: 0, cam: null };
  function tickCamera() {
    clearTimeout(tile.timer);
    const el = $("camera"), w = layoutOf("camera");
    if (!el || !w || w.visible === false || !(cfg.ha && cfg.ha.cameras)) { tile.gen++; tile.cam = null; return; }
    tile.timer = setTimeout(tickCamera, 2000);
    const cams = camList();
    if (!cams.length) { el.querySelector(".cam-name").textContent = "No camera chosen"; return; }
    const want = widgetOpt("camera", "camera", "");
    let cam = cams.find((c) => c.id === want);
    if (!cam) {                                              // not pinned to one: step through them every 10 seconds
      if (Date.now() - tile.last > 10000) { tile.i = (tile.i + 1) % cams.length; tile.last = Date.now(); }
      cam = cams[tile.i % cams.length];
    }
    el.querySelector(".cam-name").textContent = cam.name;
    el.dataset.cam = cam.id;                                 // so the TV remote knows which camera this tile shows
    if (tile.cam !== cam.id) {                               // a new camera: start its picture loop
      tile.cam = cam.id; tile.gen++;
      cameraLoop(tile, el.querySelector("img"), cam.id, 400)();
    }
  }

  // The camera wall: up to four cameras at once (the ones picked in Layout, else the first four)
  const wall = { timer: 0, gen: 0, key: "" };
  function tickWall() {
    clearTimeout(wall.timer);
    const el = $("camwall"), w = layoutOf("camwall");
    if (!el || !w || w.visible === false || !(cfg.ha && cfg.ha.cameras)) { wall.gen++; wall.key = ""; return; }
    wall.timer = setTimeout(tickWall, 2000);                 // names, picks and motion outlines; the pictures run on their own
    const all = camList(), picked = widgetOpt("camwall", "cameras", []);
    const cams = (picked.length ? picked.map((id) => all.find((c) => c.id === id)).filter(Boolean) : all).slice(0, 4);
    const cells = [...el.querySelectorAll(".wall-cell")];
    const widths = cells.map((cell) => Math.min(1280, Math.max(480, Math.ceil(cell.offsetWidth / 160) * 160)));   // a big wall asks for sharper pictures
    const key = cams.map((c) => c.id).join(",") + "|" + widths.join(",");
    cells.forEach((cell, n) => {
      const cam = cams[n];
      cell.classList.toggle("empty", !cam);
      if (!cam) { delete cell.dataset.cam; return; }
      cell.dataset.cam = cam.id;                             // so the TV remote knows which camera this cell shows
      cell.querySelector(".cam-name").textContent = cam.name;
      cell.classList.toggle("moving", !!cam.active);
    });
    if (key === wall.key) return;
    wall.key = key; wall.gen++;
    // About two frames a second each, started a little apart so the four don't arrive at the same moment
    cells.forEach((cell, n) => { const cam = cams[n]; if (cam) setTimeout(cameraLoop(wall, cell.querySelector("img"), cam.id, 500, widths[n]), n * 120); });
  }

  // The motion pop-up: a big picture that closes itself a while after the motion stops
  const pop = { id: null, timer: 0, gen: 0 };
  function tickPopup() {
    pop.gen++;
    if (!pop.id) return;
    cameraLoop(pop, $("cam-popup").querySelector("img"), pop.id, 330, 1280)();   // the pop-up is the one to watch: about three a second
  }
  function renderCameras() {
    const c = state.cameras, el = $("cam-popup");
    const live = c && c.popup ? c.cameras.filter((x) => x.active && x.popup) : [];
    if (!el) return;
    if (remoteCam.id) {
      // a camera opened from the phone stays until Back, another action, or two minutes
    } else if (live.length) {
      $("cam-popup").querySelector(".pop-name").textContent = live[0].name;
      if (pop.id !== live[0].id) { pop.id = live[0].id; el.hidden = false; tickPopup(); }
    } else if (pop.id) {
      pop.id = null; pop.gen++; el.hidden = true;
    }
    if (!tile.timer) tickCamera();
    if (!wall.timer) tickWall();
  }

  // ---------- Status ----------

  function waiting(source, fallback) {
    const e = state.errors[source];
    return e ? `Can't load this yet: ${esc(e.message)}` : fallback;
  }

  function renderStatus() {
    const chips = [];
    if (state.mode === "demo") chips.push(`<span class="chip">Demo data</span>`);
    const names = { weather: "Weather", calendar: "Calendar", drive: "Drive times", stocks: "Stocks", home: "Home status", cameras: "Cameras" };
    for (const [k, v] of Object.entries(state.errors)) chips.push(`<span class="chip warn">${names[k]} offline since ${fmtTime(v.since)}</span>`);
    $("status").innerHTML = chips.join("");
  }

  // ---------- Data ----------

  // A Pi has no clock of its own: after a power cut with no internet it wakes up thinking it is the time it was
  // switched off. The server's clock is right, so the page follows it whenever the two disagree by over a minute.
  const RealDate = Date;
  let skew = 0;
  class SkewDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(RealDate.now() + skew); else super(...a); }
    static now() { return RealDate.now() + skew; }
  }
  window.Date = SkewDate;
  function learnClock(r) {
    const h = r.headers && r.headers.get("Date"), t = h ? RealDate.parse(h) : NaN;
    if (!isNaN(t)) {
      const off = t - RealDate.now();
      if (Math.abs(off) > 60000 || skew) skew = Math.abs(off) > 5000 ? off : 0;    // a small drift isn't worth chasing
    }
  }

  async function getJSON(url, timeoutMs) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs || 20000);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: "no-store" });
      learnClock(r);
      if (!r.ok) {
        let msg = `HTTP ${r.status}`;
        try { const j = await r.json(); if (j && j.error) msg = j.error; } catch (_) { /* keep status */ }
        throw new Error(msg);
      }
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  async function load(source) {
    try {
      const now = new Date();
      const data = state.mode === "demo"
        ? window.Demo[source](now)
        : await getJSON(`api/${source}`);
      state[source] = data;
      if (data && data.stale) {
        if (!state.errors[source]) state.errors[source] = { since: new Date(), message: data.error || "Upstream unavailable" };
      } else {
        delete state.errors[source];
      }
    } catch (err) {
      if (!state.errors[source]) state.errors[source] = { since: new Date(), message: String(err.message || err) };
      console.warn(`[dashboard] ${source} refresh failed:`, err);
    }
    if (source === "weather") {
      renderWeather();
      paintSky(new Date());
      if (document.body.classList.contains("booting")) requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove("booting")));
    }
    if (source === "calendar") { state.events = parseEvents(state.calendar); renderCalendar(); renderFocus(); }
    if (source === "drive") renderDrive();
    if (source === "stocks") { renderTicker(); renderMarkets(); }
    if (source === "home") renderHome();
    if (source === "cameras") renderCameras();
    renderStatus();
  }

  function schedule(source, secs) {
    load(source).finally(() => setTimeout(() => schedule(source, secs), secs * 1000));
  }

  // Settings saved in the admin page bump the version; the TV reloads to pick them up.
  async function watchVersion() {
    try {
      const q = fps.value == null ? "" : `?fps=${fps.value}&perf=${document.body.classList.contains("lite") ? "lite" : "full"}${fps.glass ? `&glass=${fps.glass}` : ""}`;
      const { version } = await getJSON(`api/version${q}`, 8000);
      if (state.version && version !== state.version) return location.reload();
      state.version = version;
    } catch (_) { /* server restarting; try again next round */ }
    setTimeout(watchVersion, 30000);
  }

  async function chooseMode() {
    const forced = params.get("mode") || cfg.mode;
    const demo = () => { cfg.stocks = cfg.stocks && cfg.stocks.enabled !== undefined ? cfg.stocks : { enabled: params.get("stocks") !== "0" }; return "demo"; };
    if (forced === "demo") {
      // Demo data, but the look (layout, background, clock style) still comes from the server when there is one
      try { Object.assign(cfg, await getJSON("api/config", 3000)); } catch (_) { /* a static preview has no server */ }
      cfg.ha = { status: true, cameras: true, popup: params.get("popup") === "1" };   // sample tiles and cameras
      return demo();
    }
    try {
      Object.assign(cfg, await getJSON("api/config", 4000));
      return "live";
    } catch (err) {
      if (forced === "live") {
        // Live was asked for: never substitute demo data.
        for (const k of ["weather", "calendar", "drive"]) state.errors[k] = { since: new Date(), message: "The dashboard server isn't answering" };
        return "live";
      }
      return demo();
    }
  }

  async function boot() {
    document.body.classList.toggle("lite", choosePerf() === "lite");
    fit();
    addEventListener("resize", () => { fit(); renderCalendar(); renderFocus(); });
    // Some TV web views settle their size after the page is up and send no resize event: look again a few times
    [400, 1500, 4000, 10000].forEach((ms) => setTimeout(() => { fit(); renderCalendar(); renderFocus(); }, ms));
    if (window.visualViewport) visualViewport.addEventListener("resize", () => { fit(); renderCalendar(); renderFocus(); });
    let cursorTimer;
    addEventListener("mousemove", () => {
      document.body.classList.add("show-cursor");
      clearTimeout(cursorTimer);
      cursorTimer = setTimeout(() => document.body.classList.remove("show-cursor"), 2500);
    });
    setTimeout(() => document.body.classList.remove("booting"), 5000);
    setTimeout(meterFrames, 6000);   // after the boot fade

    state.mode = await chooseMode();
    document.body.classList.toggle("lite", choosePerf() === "lite");
    applyLayout();
    applyBackground();
    renderClock();
    renderTicker(); renderHome();
    renderWeather(); renderDrive(); renderCalendar(); renderFocus(); renderStatus();
    tickMinute();
    const r = cfg.refresh || {};
    schedule("weather", r.weather || 120);
    schedule("calendar", r.calendar || 300);
    schedule("drive", r.drive || 300);
    scheduleStocks();
    if (cfg.ha && cfg.ha.status) schedule("home", 15);
    if (cfg.ha && cfg.ha.cameras) schedule("cameras", 3);
    loadPhotos();
    setInterval(loadPhotos, 30 * 60000);
    if (state.mode === "live") watchVersion();
    showPage(pageList()[0].id, true);
    setInterval(pageTimers, 5000);
    listenRemote();
    if (cfg.burnInShift !== false) {
      setInterval(() => { state.shift = { x: Math.round(Math.random() * 8 - 4), y: Math.round(Math.random() * 8 - 4) }; fit(); }, 15 * 60000);
    }
  }

  // ---------- Pages ----------

  const pages = { id: "home", shownAt: 0, lastAction: 0 };
  const pageList = () => (Array.isArray(cfg.pages) && cfg.pages.length ? cfg.pages : [{ id: "home", name: "Home", layout: cfg.layout }]);
  const currentPage = () => pages.id;

  function resetBackground() {
    const ph = state.photos;
    clearTimeout(ph.timer);
    ph.timer = null; ph.list = []; ph.i = 0;
    document.body.classList.remove("photos");
    applyBackground();
    loadPhotos();
  }

  function showPage(id, quiet) {
    const list = pageList();
    const page = list.find((p) => p.id === id) || list[0];
    const before = bgMode();
    const changed = page.id !== pages.id;
    pages.id = page.id;
    pages.shownAt = Date.now();
    navSet(null);
    cfg.layout = page.layout || null;
    state.pageBg = page.background || null;
    const fade = changed && !document.body.classList.contains("lite") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (fade) { document.body.classList.add("page-fade"); setTimeout(() => document.body.classList.remove("page-fade"), 320); }
    applyLayout();
    if (bgMode() !== before) resetBackground();
    const t = $("ticker"); if (t) t.dataset.syms = "";
    renderCalendar(); renderFocus(); renderTicker(); renderHome(); renderMarkets(); renderRemote(); tickCamera(); tickWall();
    renderDots();
    if (!quiet) reportPage();
  }

  function renderDots() {
    const el = $("page-dots"), list = pageList();
    if (!el) return;
    el.hidden = list.length < 2;
    el.innerHTML = list.map((p) => `<i class="${p.id === pages.id ? "on" : ""}"></i>`).join("");
  }

  function reportPage() {
    if (state.mode !== "live") return;
    fetch("api/remote/state", { method: "POST", headers: { "Content-Type": "application/json", "X-Dashboard": "1" },
      body: JSON.stringify({ page: pages.id }), cache: "no-store" }).catch(() => { /* the next action reports again */ });
  }

  // Back to the first page after a while without the remote; optional rotation once nobody is using it
  function pageTimers() {
    const r = cfg.remote || {}, list = pageList(), now = Date.now();
    const idle = (r.idle_minutes || 0) * 60000, quiet = now - pages.lastAction > idle;
    if (remoteCam.id && now - remoteCam.at > 120000) closeCamera();
    if (r.rotate_minutes > 0 && list.length > 1) {
      if (quiet && now - pages.shownAt > r.rotate_minutes * 60000) {
        const i = list.findIndex((p) => p.id === pages.id);
        showPage(list[(i + 1) % list.length].id);
      }
    } else if (idle && quiet && pages.id !== list[0].id) {
      showPage(list[0].id);
    }
  }

  // ---------- The phone remote ----------

  const remoteCam = { id: null, at: 0 };
  function openCamera(id) {
    const cam = camList().find((c) => c.id === id);
    const el = $("cam-popup");
    if (!cam || !el) return;
    remoteCam.id = id; remoteCam.at = Date.now();
    el.querySelector(".pop-name").textContent = cam.name;
    el.hidden = false;
    pop.id = id;
    tickPopup();
  }
  function closeCamera() {
    if (!remoteCam.id) return;
    remoteCam.id = null;
    pop.id = null; pop.gen++;
    const el = $("cam-popup"); if (el) el.hidden = true;
    renderCameras();                         // a real motion event can take the screen again
  }

  function onRemote(ev) {
    if (ev.t && Date.now() - ev.t > 5000) return;      // a tap delayed by a network blip: too late to act on
    pages.lastAction = Date.now();
    if (ev.action === "camera") { openCamera(ev.camera); return; }
    closeCamera();
    if (ev.page && ev.page !== pages.id) showPage(ev.page, true);
    renderDots();
  }

  // One held-open connection per screen; the dashboard never waits on it
  function listenRemote() {
    if (state.mode !== "live" || !window.EventSource) return;
    let wait = 1000, es = null, heard = Date.now();
    const open = () => {
      heard = Date.now();
      es = new EventSource("api/remote/stream");
      es.onopen = () => { wait = 1000; heard = Date.now(); reportPage(); };   // the server may have restarted and forgotten our page
      es.addEventListener("ping", () => { heard = Date.now(); });
      es.onmessage = (e) => { heard = Date.now(); try { onRemote(JSON.parse(e.data)); } catch (_) { /* ignore a garbled event */ } };
      es.onerror = () => { es.close(); setTimeout(open, wait); wait = Math.min(wait * 2, 30000); };
    };
    open();
    // A connection that silently died (the server restarted while this screen was offline) gets no error: start again
    setInterval(() => { if (es && es.readyState === 1 && Date.now() - heard > 30000) { es.close(); open(); } }, 10000);
    // The QR code's daily code changes after midnight: pick up the new one
    setInterval(async () => {
      try { const c = await getJSON("api/config", 5000); if (c && c.remote) { cfg.remote = c.remote; renderRemote(); } } catch (_) { /* next time */ }
    }, 15 * 60000);
  }

  // Where a QR code covers the least: tries the corners and the middle of each edge, and counts what it would hide,
  // weighted by how much that matters (the end of the scrolling ticker or a camera corner is cheap; the calendar isn't)
  function qrSpot(widgets, size) {
    const W = 1920, H = 1080, m = 12;
    const weight = { calendar: 3, focus: 3, home: 2, clock: 2, weather: 2, drive: 2, markets: 1.5, camera: 0.6, camwall: 0.6, ticker: 0.3 };
    const boxes = (widgets || []).filter((w) => w.visible !== false && w.type !== "remote");
    const spots = [[W - size - m, H - size - m], [m, H - size - m], [W - size - m, m], [m, m],
      [(W - size) / 2, H - size - m], [(W - size) / 2, m], [W - size - m, (H - size) / 2], [m, (H - size) / 2]];
    let best = null;
    for (const [x, y] of spots) {
      let cost = 0;
      for (const b of boxes) {
        const ox = Math.max(0, Math.min(x + size, b.x + b.w) - Math.max(x, b.x));
        const oy = Math.max(0, Math.min(y + size, b.y + b.h) - Math.max(y, b.y));
        cost += ox * oy * (weight[b.type] == null ? 1 : weight[b.type]);
      }
      if (!best || cost < best.cost) best = { x: Math.round(x), y: Math.round(y), cost };
    }
    return best;
  }

  // The QR code: where the layout puts it, else small, wherever it hides the least
  let qrDrawn = "";
  function renderRemote() {
    const el = $("remote-qr"), r = cfg.remote;
    if (!el) return;
    const placed = layoutOf("remote");
    const show = state.mode === "live" && r && r.qr && r.url && window.qrcode && !TV_REMOTE && !(placed && placed.visible === false);
    el.hidden = !show;
    if (!show) { el.style.display = "none"; return; }
    if (!placed) {
      const free = cfg.layout && Array.isArray(cfg.layout.widgets);
      const spot = free ? qrSpot(cfg.layout.widgets, 84) : { x: 1824, y: 984 };
      el.style.cssText = `position:absolute;left:${spot.x}px;top:${spot.y}px;width:84px;height:84px;display:flex;`;
    }
    // The caption only where the box is tall enough for it
    el.classList.toggle("labeled", !!placed && placed.h > placed.w * 1.12);
    const url = r.url.startsWith("/") ? location.origin + r.url : r.url;
    if (qrDrawn !== url) {
      const qr = window.qrcode(0, "M");
      qr.addData(url);
      qr.make();
      el.querySelector(".qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
      qrDrawn = url;
    }
  }

  // ---------- The TV remote: arrows, OK and Back ----------
  // Left and Right change the page. Down (or OK) picks a camera, the arrows move between cameras and OK opens
  // the one picked; Left and Right inside an open camera step through the others. Up opens Settings.
  // Back closes a camera or leaves the picking. The Android app sends its Back button to window.fdBack().

  // A Fire TV (or the app made for it) has a remote, so the phone-remote QR code is only clutter there
  const TV_REMOTE = /FamilyDashboardTV|\bAFT[A-Z0-9]+\b/.test(navigator.userAgent || "");
  const nav = { on: false, el: null, at: 0 };

  function navTargets() {
    const out = [];
    [$("camera")].concat([...document.querySelectorAll("#camwall .wall-cell")]).forEach((el) => {
      if (!el || !el.dataset.cam || el.classList.contains("empty")) return;
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;           // hidden in this page's layout
      out.push({ el, id: el.dataset.cam, x: r.left + r.width / 2, y: r.top + r.height / 2 });
    });
    return out;
  }

  function navSet(t) {
    document.querySelectorAll(".nav-focus").forEach((el) => el.classList.remove("nav-focus"));
    nav.el = t ? t.el : null;
    nav.on = !!t;
    if (t) t.el.classList.add("nav-focus");
  }

  function navEnter() {
    const list = navTargets().sort((a, b) => a.y - b.y || a.x - b.x);
    if (!list.length) return false;
    navSet(list[0]);
    return true;
  }

  // The nearest camera in the direction pressed, preferring the one most in line
  function navMove(dir) {
    const list = navTargets(), cur = list.find((t) => t.el === nav.el);
    if (!cur) { navSet(list[0] || null); return true; }
    let best = null, bestScore = Infinity;
    list.forEach((t) => {
      if (t === cur) return;
      const dx = t.x - cur.x, dy = t.y - cur.y;
      const main = dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
      if (main < 4) return;
      const cross = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
      const score = main + cross * 2;
      if (score < bestScore) { best = t; bestScore = score; }
    });
    if (best) { navSet(best); return true; }
    return false;
  }

  function stepCamera(dir) {
    const cams = camList();
    if (cams.length < 2) return;
    const i = cams.findIndex((c) => c.id === remoteCam.id);
    openCamera(cams[(i + dir + cams.length) % cams.length].id);
  }

  function stepPage(dir) {
    const list = pageList();
    if (list.length < 2) return;
    const i = list.findIndex((p) => p.id === pages.id);
    showPage(list[(i + dir + list.length) % list.length].id);
  }

  // Settings is its own page; Back in the app returns here
  function openSettings() {
    if (state.mode === "live") location.href = "/admin/";
  }

  // True when Back was used up here (closed a camera, left the picking); false lets the app handle it
  window.fdBack = function () {
    if (remoteCam.id) { closeCamera(); return true; }
    if (nav.on) { navSet(null); return true; }
    return false;
  };

  let hintEl = null, hintTimer = 0;
  function showHint() {
    if (!hintEl) {
      hintEl = document.createElement("div");
      hintEl.className = "nav-hint";
      hintEl.setAttribute("aria-hidden", "true");
      hintEl.innerHTML = "<span>\u25C0 \u25B6 Pages</span><span>\u25B2 Settings</span><span>\u25BC Cameras</span><span>OK Open</span>";
      document.body.appendChild(hintEl);
    }
    hintEl.classList.add("on");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hintEl.classList.remove("on"), 5000);
  }

  addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const k = e.key, c = e.keyCode;
    const dir = (k === "ArrowLeft" || c === 37) ? "left" : (k === "ArrowRight" || c === 39) ? "right"
      : (k === "ArrowUp" || c === 38) ? "up" : (k === "ArrowDown" || c === 40) ? "down" : "";
    const ok = k === "Enter" || c === 13 || c === 23 || k === " ";
    const back = k === "Escape" || c === 27;
    if (!dir && !ok && !back) return;
    e.preventDefault();
    pages.lastAction = nav.at = Date.now();
    showHint();
    if (back) { window.fdBack(); return; }
    if (remoteCam.id) {                                    // a camera is open
      if (dir === "left") stepCamera(-1);
      else if (dir === "right") stepCamera(1);
      else if (ok) closeCamera();
      return;
    }
    if (nav.on) {                                          // picking a camera
      if (ok) {
        const t = navTargets().find((x) => x.el === nav.el);
        if (t) openCamera(t.id); else navSet(null);
      } else if (!navMove(dir) && dir === "up") navSet(null);
      return;
    }
    if (dir === "left") stepPage(-1);
    else if (dir === "right") stepPage(1);
    else if (dir === "down" || ok) navEnter();
    else if (dir === "up") openSettings();
  });

  // Picking a camera gives up by itself when nobody is pressing anything
  setInterval(() => { if (nav.on && Date.now() - nav.at > 20000) navSet(null); }, 2000);

  // ---------- Stocks page ----------

  function sparkSVG(points, up) {
    if (!points || points.length < 2) return "";
    const lo = Math.min(...points), hi = Math.max(...points), span = hi - lo || 1;
    const d = points.map((v, i) => `${(i / (points.length - 1) * 100).toFixed(2)},${(36 - (v - lo) / span * 32 - 2).toFixed(2)}`).join(" ");
    return `<svg class="spark" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true"><polyline points="${d}" style="stroke:${up ? "var(--green)" : "var(--red)"}"/></svg>`;
  }

  function renderMarkets() {
    const el = $("markets"), w = layoutOf("markets");
    if (!el || !w || w.visible === false) return;
    const quotes = (state.stocks && state.stocks.quotes) || [];
    if (!quotes.length) { el.innerHTML = `<p class="note">${waiting("stocks", "Waiting for stock prices.")}</p>`; return; }
    el.innerHTML = quotes.map((q) => {
      const up = q.change >= 0;
      return `<div class="mk"><div class="mk-top"><b>${esc(q.symbol)}</b><span>${esc(q.label || "")}</span></div>
        <div class="mk-price">${Number(q.price).toLocaleString([], { maximumFractionDigits: 2, minimumFractionDigits: 2 })}</div>
        <div class="mk-chg ${up ? "up" : "down"}">${up ? "▲" : "▼"} ${Math.abs(q.change).toFixed(2)} (${Math.abs(q.percent).toFixed(2)}%)</div>
        ${sparkSVG(q.spark, up)}</div>`;
    }).join("");
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    tile.cam = null; wall.key = ""; tickCamera(); tickWall(); if (pop.id) tickPopup();
  });

  // The Layout editor in Settings shows this page in a frame and sends it the layout being edited
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== "fd-layout") return;
    cfg.layout = e.data.layout;
    const before = bgMode();
    state.pageBg = e.data.background || null;
    applyLayout();
    if (bgMode() !== before) resetBackground();
    const t = $("ticker"); if (t) t.dataset.syms = "";
    renderCalendar(); renderFocus(); renderTicker(); renderHome(); renderMarkets(); renderRemote(); tickCamera(); tickWall();
  });

  boot();
})();
