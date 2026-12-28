/* Layout: move and resize everything on the TV.
   The preview is the real TV page in a frame; the boxes on top are what you drag. Every change is sent
   to the frame as you make it (postMessage), and nothing reaches the TV until you select Save. */
(function () {
  "use strict";
  const FD = (window.FD = window.FD || { pages: {} });
  const W = 1920, H = 1080, STEP = 10, MIN_W = 80, MIN_H = 40;
  const NAMES = { clock: "Clock", weather: "Weather", drive: "Drive times", calendar: "Calendar", focus: "Today panel", ticker: "Stock bar", home: "Home status", camera: "Camera", camwall: "4-camera wall", markets: "Stock tiles", remote: "Remote QR code" };
  const PAGE_LIST = [["home", "Home"], ["calendar", "Calendar"], ["weather", "Weather"], ["cameras", "Cameras"], ["photos", "Photos"], ["stocks", "Stocks"]];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const snap = (n) => Math.round(n / STEP) * STEP;

  // The built-in arrangement, written out as boxes so it can be nudged
  function builtIn(tickerOn) {
    const tall = tickerOn ? 766 : 832;
    return [
      { type: "clock", x: 32, y: 30, w: 340, h: 160, visible: true, scale: "auto" },
      { type: "weather", x: 396, y: 30, w: 660, h: 160, visible: true, scale: "auto" },
      { type: "drive", x: 1080, y: 30, w: 808, h: 160, visible: true, scale: "auto" },
      { type: "calendar", x: 32, y: 214, w: 1422, h: tall, visible: true, scale: 1, options: { days: 14 } },
      { type: "focus", x: 1478, y: 214, w: 410, h: tall, visible: true, scale: 1 },
      { type: "ticker", x: 32, y: 1004, w: 1856, h: 50, visible: true, scale: "auto", options: { speed: 90 } },
      // Home Assistant widgets start switched off: the Smart home page (or the box below) turns them on
      { type: "home", x: 32, y: 214, w: 1422, h: 64, visible: false, scale: "auto" },
      { type: "camera", x: 1478, y: 654, w: 410, h: 326, visible: false, scale: "auto", options: { camera: "" } },
      { type: "camwall", x: 1478, y: 614, w: 410, h: 366, visible: false, scale: "auto", options: { cameras: [] } },
      { type: "markets", x: 32, y: 214, w: 1422, h: 766, visible: false, scale: 1 },
      // The phone remote's QR code: shown unless a page hides it
      { type: "remote", x: 1824, y: 984, w: 84, h: 84, visible: true, scale: "auto" },
    ];
  }

  // Where a QR code covers the least: tries the corners and the middle of each edge, and counts what it would hide,
  // weighted by how much that matters (the end of the scrolling ticker or a camera corner is cheap; the calendar isn't)
  function qrSpot(widgets, size) {
    const m = 12;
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

  // Ready-made arrangements to start from. They only move boxes; nothing reaches a TV until Save.
  function cameraFocused(base, s) {
    const cams = (s.ha.cameras || []).slice(0, 4).map((c) => c.id);
    const homeOn = !!(s.ha.enabled && (s.ha.entities || []).length);
    const place = {
      // The top row and the stock bar keep their usual sizes, so their text is as easy to read as ever
      clock: [32, 30, 340, 160], weather: [396, 30, 660, 160], drive: [1080, 30, 808, 160],
      home: [32, 214, 900, 64], camwall: [32, homeOn ? 292 : 214, 900, homeOn ? 688 : 766],
      calendar: [956, 214, 932, 400], focus: [956, 638, 932, 342], ticker: [32, 1004, 1856, 50],
    };
    return base.map((b) => {
      const w = { ...b, options: b.options ? { ...b.options } : undefined };
      const at = place[b.type];
      if (at) Object.assign(w, { x: at[0], y: at[1], w: at[2], h: at[3], visible: true });
      if (b.type === "home") { w.visible = homeOn; w.scale = 1; }       // normal text size; the strip shows "+N more" if it runs out of room
      if (b.type === "camera") w.visible = false;                           // the wall replaces the single tile
      if (b.type === "camwall") { w.options = { cameras: cams }; w.scale = 1; }   // normal-size camera names, however big the wall is
      if (b.type === "calendar") w.options = { days: 7 };               // the calendar fits its columns to its width
      if (!w.options) delete w.options;
      return w;
    });
  }

  // Used by the Smart home page: switch a widget on in the saved layout, making room for it
  FD.addWidget = async function (type) {
    const s = FD.settings, saved = s.layout && s.layout.widgets;
    const base = builtIn(!!(s.stocks.enabled && s.stocks.symbols.length));
    const widgets = base.map((b) => { const f = saved && saved.find((w) => w.type === b.type); return f ? JSON.parse(JSON.stringify(f)) : { ...b, visible: !saved && b.visible !== false }; });
    const get = (t) => widgets.find((w) => w.type === t), me = get(type), cal = get("calendar"), foc = get("focus");
    if (me.visible) return "already";
    me.visible = true;
    if (type === "home") {
      if (cal.y === 214) { cal.y += 84; cal.h -= 84; }           // the strip sits above the calendar, which gives up a band
      Object.assign(me, { x: cal.x, y: 214, w: cal.w, h: 64 });
    } else if (type === "camera") {
      if (foc.y === 214 && foc.h > 500) foc.h = 416;             // the tile sits under the Today panel, which gives up its lower part
      const top = foc.y + foc.h + 24;
      Object.assign(me, { x: foc.x, y: top, w: foc.w, h: Math.max(cal.y + cal.h - top, 160) });
    }
    if (type === "camwall") {
      const one = get("camera"); if (one) one.visible = false;   // the wall replaces the single tile
      if (foc.y === 214 && foc.h > 420) foc.h = 366;             // under the Today panel, which gives up its lower part
      const top = foc.y + foc.h + 24;
      Object.assign(me, { x: foc.x, y: top, w: foc.w, h: Math.max(cal.y + cal.h - top, 240) });
    }
    const res = await FD.api("settings", { layout: { version: 1, widgets } });
    FD.settings = res.settings;
    return "added";
  };

  FD.pages.layout = function (page) {
    const { $, $$, esc, api, toast } = FD;
    // Which screen is being edited: "" is the shared layout, otherwise one TV key's own layout
    const devices = FD.settings.tv.devices || [];
    const device = devices.find((d) => d.id === FD.layoutTarget) || null;
    if (!device) FD.layoutTarget = "";
    // Which page: Home is the screen's ordinary layout; the others start from a ready-made arrangement
    const pageId = PAGE_LIST.some(([id]) => id === FD.layoutPage) ? FD.layoutPage : "home";
    FD.layoutPage = pageId;
    const isHome = pageId === "home";
    const sharedPage = (FD.settings.pages || {})[pageId] || {};
    const ownPage = device && !isHome ? ((device.pages || {})[pageId] || {}) : {};
    const ownLayout = isHome ? device && device.layout && device.layout.widgets : ownPage.layout && ownPage.layout.widgets;
    const sharedLayout = isHome ? FD.settings.layout : sharedPage.layout || (FD.settings.readyPages || {})[pageId];
    const saved = ownLayout || (sharedLayout && sharedLayout.widgets);   // a screen without its own starts from the shared one
    const pageShown = isHome || (device ? ownPage.visible !== undefined ? ownPage.visible : sharedPage.visible !== false : sharedPage.visible !== false);
    const pageName = (PAGE_LIST.find(([id]) => id === pageId) || [])[1];
    const tickerOn = !!(FD.settings.stocks.enabled && FD.settings.stocks.symbols.length);
    // Any widget missing from a saved layout starts at its built-in place, hidden
    const base = builtIn(tickerOn);
    let widgets = base.map((b) => {
      const s = saved && saved.find((w) => w.type === b.type);
      return s ? JSON.parse(JSON.stringify(s)) : { ...b, visible: (!saved || b.type === "remote") && b.visible !== false };
    });
    // A page that never placed the QR code shows it where it hides the least (the TV does the same)
    if (!(saved && saved.some((w) => w.type === "remote"))) {
      const q = widgets.find((w) => w.type === "remote"), spot = qrSpot(widgets, 84);
      Object.assign(q, { x: spot.x, y: spot.y, w: 84, h: 84 });
    }
    let selected = "calendar", sample = true, dirty = false, scale = 0.4, raf = 0;

    const get = (t) => widgets.find((w) => w.type === t);
    const current = () => ({ version: 1, widgets: widgets.map((w) => JSON.parse(JSON.stringify(w))) });

    function post() {                       // a short timer rather than an animation frame, so it also runs in a background tab
      clearTimeout(raf);
      raf = setTimeout(() => {
        const f = $("#lay-frame");
        if (f && f.contentWindow) f.contentWindow.postMessage({ type: "fd-layout", layout: current(), background: pageId === "photos" ? "photos" : null }, location.origin);
      }, 25);
    }

    function place(el, w) {
      el.style.cssText = `left:${w.x * scale}px;top:${w.y * scale}px;width:${w.w * scale}px;height:${w.h * scale}px`;
      el.classList.toggle("hidden", !w.visible);
    }
    function paint() {
      const cv = $("#canvas");
      scale = cv.clientWidth / W;
      $("#lay-frame").style.transform = `scale(${scale})`;
      $$(".lay-box", cv).forEach((el) => { place(el, get(el.dataset.type)); el.classList.toggle("sel", el.dataset.type === selected); });
    }

    function inspector() {
      const w = get(selected);
      const zooms = [["auto", "Automatic"], [0.7, "70%"], [0.85, "85%"], [1, "100%"], [1.15, "115%"], [1.3, "130%"], [1.5, "150%"], [2, "200%"]];
      const num = (id, label, v, min, max) => `<label class="tfield">${label}<input type="number" id="${id}" value="${v}" min="${min}" max="${max}" step="${STEP}"></label>`;
      $("#inspector").innerHTML = `
        <h3>${NAMES[selected]}${selected === "ticker" && !tickerOn ? ` <small class="warn">Only shows once the stock bar is on</small>` : ""}</h3>
        <div class="inline">${num("f-x", "Left", w.x, 0, W - MIN_W)}${num("f-y", "Top", w.y, 0, H - MIN_H)}${num("f-w", "Width", w.w, MIN_W, W)}${num("f-h", "Height", w.h, MIN_H, H)}</div>
        <div class="inline" style="margin-top:10px">
          <label class="tfield">Text size
            <select id="f-scale">${zooms.map(([v, l]) => `<option value="${v}" ${String(w.scale) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          ${selected === "calendar" ? `<label class="tfield">Shows
            <select id="f-days">${[[7, "1 week"], [14, "2 weeks"], [21, "3 weeks"], [28, "4 weeks"]].map(([v, l]) => `<option value="${v}" ${(w.options && w.options.days) === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
          ${selected === "camera" ? `<label class="tfield">Shows
            <select id="f-cam"><option value="">Each camera in turn</option>${(FD.settings.ha.cameras || []).map((c) => `<option value="${esc(c.id)}" ${(w.options && w.options.camera) === c.id ? "selected" : ""}>${esc(c.name || c.id)}</option>`).join("")}</select></label>` : ""}
          ${selected === "camwall" ? [0, 1, 2, 3].map((n) => `<label class="tfield">Camera ${n + 1}
            <select class="f-wall" data-n="${n}"><option value="">${n === 0 ? "First camera" : "None"}</option>${(FD.settings.ha.cameras || []).map((c) => `<option value="${esc(c.id)}" ${((w.options && w.options.cameras) || [])[n] === c.id ? "selected" : ""}>${esc(c.name || c.id)}</option>`).join("")}</select></label>`).join("") : ""}
          ${selected === "ticker" ? `<label class="tfield">Speed
            <select id="f-speed">${[[60, "Slow"], [90, "Normal"], [130, "Fast"]].map(([v, l]) => `<option value="${v}" ${(w.options && w.options.speed) === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
          <label class="show"><input type="checkbox" id="f-vis" ${w.visible ? "checked" : ""}> Show on the TV</label>
        </div>
        <p class="hint" style="margin-left:0">Automatic text size scales the widget's contents to fit its box. The calendar and Today panel keep their text size and fit more or fewer days instead.</p>`;
      const set = (patch) => { fit(selected, { ...get(selected), ...patch }); };
      const onNum = (id, key) => { $(id).onchange = (e) => set({ [key]: Number(e.target.value) }); };
      onNum("#f-x", "x"); onNum("#f-y", "y"); onNum("#f-w", "w"); onNum("#f-h", "h");
      $("#f-scale").onchange = (e) => { w.scale = e.target.value === "auto" ? "auto" : Number(e.target.value); changed(); };
      $("#f-vis").onchange = (e) => { w.visible = e.target.checked; changed(); drawList(); };
      const days = $("#f-days"); if (days) days.onchange = (e) => { w.options = { days: Number(e.target.value) }; changed(); };
      const speed = $("#f-speed"); if (speed) speed.onchange = (e) => { w.options = { speed: Number(e.target.value) }; changed(); };
      $$(".f-wall").forEach((sel) => { sel.onchange = () => { w.options = { cameras: $$(".f-wall").map((x) => x.value).filter(Boolean) }; changed(); }; });
      const cam = $("#f-cam"); if (cam) cam.onchange = (e) => { w.options = { camera: e.target.value }; changed(); };
    }

    function drawList() {
      const chip = (w) => `<button type="button" class="wchip${w.type === selected ? " sel" : ""}" data-type="${w.type}" aria-pressed="${w.type === selected}">${NAMES[w.type]}</button>`;
      const on = widgets.filter((w) => w.visible), off = widgets.filter((w) => !w.visible);
      $("#wlist").innerHTML = `<div class="wgroup"><span class="wlabel">On this page</span>${on.map(chip).join("") || `<span class="sub">Nothing yet</span>`}</div>
        ${off.length ? `<div class="wgroup"><span class="wlabel">Add to this page</span>${off.map((w) => `<button type="button" class="wchip add" data-add="${w.type}">+ ${NAMES[w.type]}</button>`).join("")}</div>` : ""}`;
    }

    function changed() { dirty = true; paint(); post(); $("#lay-state").textContent = "Not saved yet"; }

    // Keep a widget on the screen, on the grid, and at least a sensible size
    function fit(type, r, dir) {
      const w = get(type), right = w.x + w.w, bottom = w.y + w.h;
      let width = clamp(snap(r.w), MIN_W, W), height = clamp(snap(r.h), MIN_H, H);
      let x = snap(r.x), y = snap(r.y);
      if (dir && dir.includes("w")) x = right - width;       // dragging the left edge keeps the right edge still
      if (dir && dir.includes("n")) y = bottom - height;
      x = clamp(x, 0, W - MIN_W); y = clamp(y, 0, H - MIN_H);
      width = Math.min(width, W - x); height = Math.min(height, H - y);
      Object.assign(w, { x, y, w: width, h: height });
      changed();
      if (selected === type) { ["x", "y", "w", "h"].forEach((k) => { const el = $(`#f-${k}`); if (el) el.value = w[k]; }); }
    }

    function select(type) { selected = type; paint(); drawList(); inspector(); }

    function draw() {
      page.innerHTML = `
        <h1>Layout</h1>
        <div class="group"><div class="item" style="grid-template-columns:1fr">
          <div class="inline">
          ${devices.length ? `<label class="tfield">Screen
            <select id="lay-target">
              <option value="">Every screen (shared)</option>
              ${devices.map((d) => `<option value="${esc(d.id)}" ${device && d.id === device.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}
            </select></label>` : ""}
          <label class="tfield">Page
            <select id="lay-page">${PAGE_LIST.map(([id, name]) => `<option value="${id}" ${id === pageId ? "selected" : ""}>${name}</option>`).join("")}</select></label>
          ${isHome ? "" : `<label class="show" style="align-self:end;padding-bottom:6px"><input type="checkbox" id="lay-shown" ${pageShown ? "checked" : ""}> Show this page${device ? " on this screen" : ""}</label>`}
          </div>
          <span class="sub">${device ? (ownLayout ? `${esc(device.name)} has its own ${pageName} page. Changes here affect only that screen.` : `${esc(device.name)} follows the shared ${pageName} page. Saving here gives it one of its own.`)
            : isHome ? "Screens without a Home layout of their own show this one, such as a Fire TV or the Pi." : `Every screen shows this ${pageName} page unless it has its own. The phone remote switches between pages.`}</span>
        </div></div>
        <p class="lede">Move and resize anything on the TV. Drag a box to move it, drag its edges or corners to resize it, or use the arrow keys (hold Shift to resize). Everything snaps to a 10-pixel grid.</p>
        <div class="lay-stage" id="stage">
        <button type="button" class="secondary lay-full" id="lay-full" aria-label="Fullscreen" title="Fullscreen (Esc to leave)">⤢ Fullscreen</button>
        <div class="lay-canvas" id="canvas" tabindex="0" aria-label="Layout editor. Arrow keys move the selected widget; Shift with arrow keys resizes it.">
          <iframe id="lay-frame" title="Live preview of the TV" tabindex="-1" src="/?mode=${sample ? "demo" : "live"}"></iframe>
          <div class="lay-grid" aria-hidden="true"></div>
          ${widgets.map((w) => `<div class="lay-box" data-type="${w.type}"><span class="lay-name">${NAMES[w.type]}</span>${["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((d) => `<i class="hd ${d}" data-h="${d}"></i>`).join("")}</div>`).join("")}
        </div>
        </div>
        <div class="inline" style="margin:10px 2px 0">
          <label class="show"><input type="checkbox" id="sample" ${sample ? "checked" : ""}> Show sample data in the preview</label>
          <label class="show"><input type="checkbox" id="show-hidden"> Show hidden widgets</label>
          <span class="msg" id="lay-state" role="status">${device ? (ownLayout ? "Saved layout for this screen" : "Using the shared layout") : isHome ? (FD.settings.layout ? "Saved layout" : "The built-in arrangement") : (sharedPage.layout ? "Saved layout" : "The ready-made arrangement")}</span>
        </div>

        <div class="inline" style="margin:18px 2px 0">
          <label class="tfield">Start from a ready-made arrangement
            <select id="lay-preset">
              <option value="">Choose…</option>
              <option value="cameras">Cameras first (big 4-camera wall, calendar and stocks beside it)</option>
              <option value="builtin">The built-in arrangement</option>
            </select></label>
          <span class="sub">It only moves the boxes. Nothing changes on a TV until you press Save.</span>
        </div>
        <h2>Widgets</h2>
        <div id="wlist" class="wlist"></div>
        <div class="group" style="margin-top:10px"><div class="item" style="grid-template-columns:1fr" id="inspector"></div></div>

        <div class="savebar sticky">
          <button class="primary" id="lay-save" type="button">Save layout</button>
          <button class="secondary" id="lay-reset" type="button">${device ? "Use the shared layout again" : isHome ? "Back to the built-in arrangement" : "Back to the ready-made arrangement"}</button>
          <span class="msg" id="lay-msg" role="status"></span>
        </div>`;
      bind(); paint(); drawList(); inspector();
    }

    function bind() {
      const cv = $("#canvas");
      $("#lay-frame").addEventListener("load", post);
      $("#lay-preset").onchange = (e) => {
        const kind = e.target.value; e.target.value = "";
        if (!kind) return;
        if (dirty && !confirm("Replace the arrangement you're working on? Changes you haven't saved will be lost.")) return;
        const next = kind === "cameras" ? cameraFocused(builtIn(tickerOn), FD.settings) : builtIn(tickerOn);
        next.forEach((n) => { const w = get(n.type); if (!w) return; for (const k of ["x", "y", "w", "h", "visible", "scale"]) w[k] = n[k]; if (n.options) w.options = n.options; else delete w.options; });
        if (kind === "builtin") widgets.forEach((w) => { if (["home", "camera", "camwall"].includes(w.type)) w.visible = false; });
        changed(); drawList(); inspector();
      };
      $("#lay-page").onchange = (e) => {
        if (dirty && !confirm("Switch pages? Changes you haven't saved will be lost.")) { e.target.value = pageId; return; }
        FD.layoutPage = e.target.value;
        FD.rerender();
      };
      const shown = $("#lay-shown");
      if (shown) shown.onchange = async (e) => {
        try {
          const res = device ? await api("tv/page-visible", { id: device.id, page: pageId, visible: e.target.checked })
            : await api("settings", { pages: { [pageId]: { visible: e.target.checked } } });
          FD.settings = res.settings;
          toast(e.target.checked ? `The ${pageName} page is shown.` : `The ${pageName} page is hidden.`);
        } catch (err) { e.target.checked = !e.target.checked; toast(err.message); }
      };
      const target = $("#lay-target");
      if (target) target.onchange = () => {
        if (dirty && !confirm("Switch screens? Changes you haven't saved will be lost.")) { target.value = FD.layoutTarget; return; }
        FD.layoutTarget = target.value;
        FD.rerender();
      };
      $("#sample").onchange = (e) => { sample = e.target.checked; $("#lay-frame").src = `/?mode=${sample ? "demo" : "live"}`; };
      const stage = $("#stage");
      const onResize = () => (stage.isConnected ? paint() : removeEventListener("resize", onResize));   // stops once the page is gone
      addEventListener("resize", onResize);

      // Fullscreen: the browser's own if there is one (not on an iPhone), else the stage fills the window
      const fullBtn = $("#lay-full");
      const isFull = () => document.fullscreenElement === stage || stage.classList.contains("pseudo");
      const showFull = () => { if (!stage.isConnected) return; fullBtn.textContent = isFull() ? "✕ Leave fullscreen" : "⤢ Fullscreen"; paint(); };
      fullBtn.onclick = async () => {
        if (isFull()) {
          if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
          stage.classList.remove("pseudo");
        } else if (stage.requestFullscreen) {
          try { await stage.requestFullscreen(); } catch (_) { stage.classList.add("pseudo"); }
        } else stage.classList.add("pseudo");
        showFull();
        cv.focus();
      };
      // document listeners outlive the page, so each render replaces the last one's instead of adding more
      document.removeEventListener("fullscreenchange", FD.layFull || showFull);
      document.removeEventListener("keydown", FD.layEsc || showFull);
      FD.layFull = showFull;
      FD.layEsc = (e) => { if (e.key === "Escape" && stage.isConnected && stage.classList.contains("pseudo")) { stage.classList.remove("pseudo"); showFull(); } };
      document.addEventListener("fullscreenchange", FD.layFull);
      document.addEventListener("keydown", FD.layEsc);
      $("#wlist").onclick = (e) => {
        const d = e.target.dataset || {};
        if (d.add) { get(d.add).visible = true; changed(); select(d.add); return; }    // one click puts it on the page
        if (d.type) select(d.type);
      };
      $("#show-hidden").onchange = (e) => { $("#canvas").classList.toggle("show-hidden", e.target.checked); };

      cv.addEventListener("pointerdown", (e) => {
        const el = e.target.closest(".lay-box");
        if (!el) return;
        const type = el.dataset.type, dir = (e.target.dataset && e.target.dataset.h) || "move";
        select(type);
        const from = { x: e.clientX, y: e.clientY };                 // where the pointer went down
        const box = { x: get(type).x, y: get(type).y, w: get(type).w, h: get(type).h };   // and the box as it was
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* no live pointer to capture (a synthetic event) */ }
        el.classList.add("drag");
        const move = (ev) => {
          const dx = (ev.clientX - from.x) / scale, dy = (ev.clientY - from.y) / scale;
          let { x, y, w, h } = box;
          if (dir === "move") { x += dx; y += dy; }
          else {
            if (dir.includes("e")) w += dx;
            if (dir.includes("s")) h += dy;
            if (dir.includes("w")) { x += dx; w -= dx; }
            if (dir.includes("n")) { y += dy; h -= dy; }
          }
          fit(type, { x, y, w, h }, dir === "move" ? null : dir);
        };
        const up = () => {
          el.classList.remove("drag");
          el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
        };
        el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
        e.preventDefault();
      });

      cv.addEventListener("keydown", (e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        const w = get(selected);
        if (e.shiftKey) fit(selected, { x: w.x, y: w.y, w: w.w + d[0] * STEP, h: w.h + d[1] * STEP });
        else fit(selected, { x: w.x + d[0] * STEP, y: w.y + d[1] * STEP, w: w.w, h: w.h });
      });

      $("#lay-save").onclick = async () => {
        const msg = $("#lay-msg"); msg.className = "msg"; msg.textContent = "Saving…";
        try {
          const res = device ? await api("tv/layout", { id: device.id, page: pageId, layout: current() })
            : isHome ? await api("settings", { layout: current() }) : await api("settings", { pages: { [pageId]: { layout: current() } } });
          FD.settings = res.settings; dirty = false;
          msg.textContent = ""; $("#lay-state").textContent = device ? "Saved layout for this screen" : "Saved layout";
          toast("Saved. The TV updates within a minute.");
          if (device && !ownLayout) FD.rerender();           // the screen now has its own layout: refresh the labels
        } catch (err) { msg.className = "msg bad"; msg.textContent = err.message; }
      };
      $("#lay-reset").onclick = async () => {
        if (!confirm(device ? `Make ${device.name} follow the shared ${pageName} page again? Its own layout will be lost.` : `Go back to the ${isHome ? "built-in" : "ready-made"} arrangement? Your own layout will be lost.`)) return;
        try {
          const res = device ? await api("tv/layout", { id: device.id, page: pageId, layout: null })
            : isHome ? await api("settings", { layout: null }) : await api("settings", { pages: { [pageId]: { layout: null } } });
          FD.settings = res.settings;
          toast(device ? `${device.name} follows the shared ${pageName} page again.` : `Back to the ${isHome ? "built-in" : "ready-made"} arrangement.`);
          FD.rerender();
        } catch (err) { toast(err.message); }
      };
    }
    draw();
  };
})();
