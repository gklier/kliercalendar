/* The tablet companion: at a glance, plus the TVs, the cameras and the day's agenda.
   Written for old tablets too (Safari 12 and up): plain functions, no newer syntax. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var state = { cfg: {}, weather: null, events: [], home: null, screens: [], cameras: [], asleep: false, wakeUntil: 0, routes: {} };
  var camTimer = 0, bigTimer = 0;
  // ?demo shows sample data (for previews); demo.js is loaded only then, so old tablets never have to read it
  var demo = /[?&]demo(=|&|$)/.test(location.search);

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function demoJSON(url) {
    var D = window.Demo, now = new Date();
    if (url.indexOf("/api/weather") === 0) { return D.weather(now); }
    if (url.indexOf("/api/calendar") === 0) { return D.calendar(now); }
    if (url.indexOf("/api/home") === 0) { return D.home(now); }
    if (url.indexOf("/api/route") === 0) { var q = new URLSearchParams(url.split("?")[1]); return D.route(q.get("to"), q.get("arrive"), now); }
    if (url.indexOf("/api/remote/screens") === 0) {
      var pages = [["home", "Home"], ["calendar", "Calendar"], ["cameras", "Cameras"], ["stocks", "Stocks"]].map(function (p) { return { id: p[0], name: p[1] }; });
      return { screens: [{ id: "a", name: "Living room", pages: pages, page: "home" }, { id: "b", name: "Office", pages: pages, page: "cameras" }],
        cameras: D.cameras(now).cameras.map(function (c) { return { id: c.id, name: c.name }; }), asleep: false };
    }
    return { timeFormat: "12h" };
  }
  function getJSON(url) {
    if (demo) { return new Promise(function (ok) { ok(demoJSON(url)); }); }
    return fetch(url, { cache: "no-store", credentials: "same-origin" }).then(function (r) {
      if (r.status === 401) { throw new Error("This tablet isn't signed in. Open the tablet address from On the TV again."); }
      if (!r.ok) { throw new Error("The dashboard answered " + r.status); }
      return r.json();
    });
  }
  function postJSON(url, body) {
    return fetch(url, { method: "POST", cache: "no-store", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Dashboard": "1" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { throw new Error(j.error || "Didn't work. Try again."); } return j; }); });
  }
  function say(text, bad) { var el = $("status"); el.textContent = text || ""; el.className = "status" + (bad ? " bad" : ""); }

  var is12h = function () { return state.cfg.timeFormat !== "24h"; };
  function fmtTime(d) {
    var h = d.getHours(), m = ("0" + d.getMinutes()).slice(-2);
    if (!is12h()) { return ("0" + h).slice(-2) + ":" + m; }
    return (h % 12 || 12) + ":" + m + (h < 12 ? " AM" : " PM");
  }
  function parseWhen(text, allDay) {
    var m = allDay && /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(text);     // "2026-12-26" is that day here, not UTC midnight
  }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function color(ev) { return (ev.colors && ev.colors[0]) || ev.color || "#4DA3FF"; }

  // ---------- At a glance ----------

  function renderClock() {
    var now = new Date();
    var time = fmtTime(now), date = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    $("time").textContent = time; $("date").textContent = date;
    $("night-time").textContent = time; $("night-date").textContent = date;
  }

  function renderWeather() {
    var w = state.weather, el = $("weather");
    if (!w || !w.current) { el.innerHTML = ""; return; }
    var c = w.current, d = (w.daily || [])[0] || {};
    var icon = window.Icons ? window.Icons.weatherSVG(c.icon, { label: c.conditions }) : "";
    el.innerHTML = '<div class="w-icon">' + icon + '</div><div><div class="w-temp">' + Math.round(c.temp) + "°</div>" +
      '<div class="w-sub">' + esc(c.conditions) + (d.high != null ? " · H " + Math.round(d.high) + "° L " + Math.round(d.low) + "°" : "") + "</div></div>";
  }

  function upcoming() {
    var now = new Date();
    return state.events.filter(function (e) { return e.e > now; }).sort(function (a, b) { return a.s - b.s; });
  }

  function leaveText(ev) {
    var r = state.routes[ev.location + "|" + ev.start];
    if (!r || r.status !== "ok") { return ""; }
    if (r.approximate) { return '<span class="leave warn">Address not found</span>'; }
    if (!r.leaveBy) { return ""; }
    var lb = new Date(r.leaveBy), late = lb <= new Date();
    return '<span class="leave' + (late ? " late" : "") + '">' + (late ? "Leave now" : "Leave " + fmtTime(lb)) + " · " + r.minutes + " min</span>";
  }

  function renderEvents() {
    var list = upcoming().slice(0, 3), now = new Date(), el = $("events");
    if (!list.length) {
      el.innerHTML = '<h2>Coming up</h2><p class="empty">' + (state.calendarDown ? "The calendar isn't available right now." : "Nothing coming up on the calendar.") + "</p>";
      return;
    }
    el.innerHTML = '<h2>Coming up</h2>' + list.map(function (ev) {
      var started = ev.s <= now;
      var when = ev.allDay ? (started || sameDay(ev.s, now) ? "Today" : ev.s.toLocaleDateString([], { weekday: "short" }))
        : started ? "Now" : (sameDay(ev.s, now) ? fmtTime(ev.s) : ev.s.toLocaleDateString([], { weekday: "short" }) + " " + fmtTime(ev.s));
      return '<div class="ev"><div class="when">' + esc(when) + '</div><div class="what"><div class="title" style="color:' + esc(color(ev)) + '">' +
        esc(ev.title) + '</div><div class="who">' + esc((ev.calendars || [ev.calendar]).join(", ")) + "</div></div>" + (started ? "" : leaveText(ev)) + "</div>";
    }).join("");
  }

  function renderHome() {
    var h = state.home;
    if (h && h.summary && h.summary.text) { say(h.summary.text, h.summary.tone === "bad" || h.summary.tone === "warn"); }
  }

  // Leave-by for the next event with an address, as the TV does (within 16 hours)
  function checkRoute() {
    var now = new Date();
    var ev = upcoming().filter(function (e) { return e.location && !e.allDay && e.s - now < 16 * 3600000; })[0];
    if (!ev) { return; }
    var key = ev.location + "|" + ev.start, r = state.routes[key];
    if (r && Date.now() - r.at < 10 * 60000) { return; }
    getJSON("/api/route?to=" + encodeURIComponent(ev.location) + "&arrive=" + encodeURIComponent(ev.start))
      .then(function (d) { d.at = Date.now(); state.routes[key] = d; renderEvents(); })
      .catch(function () { state.routes[key] = { status: "none", at: Date.now() }; });
  }

  // ---------- Loading ----------

  function loadAll() {
    getJSON("/api/config").then(function (c) { state.cfg = c; renderClock(); }).catch(function (e) { say(e.message, true); });
    getJSON("/api/weather").then(function (w) { state.weather = w; renderWeather(); }).catch(function () {});
    getJSON("/api/calendar").then(function (c) {
      state.events = (c.events || []).map(function (e) { e.s = parseWhen(e.start, e.allDay); e.e = parseWhen(e.end, e.allDay); return e; });
      state.calendarDown = false;
      renderEvents(); checkRoute(); if (!$("panel-today").hidden) { renderAgenda(); }
    }).catch(function () { state.calendarDown = true; renderEvents(); });
    getJSON("/api/home").then(function (h) { state.home = h; renderHome(); }).catch(function () {});
    loadScreens();

  }

  function loadScreens() {
    return getJSON("/api/remote/screens").then(function (d) {
      state.screens = d.screens || []; state.cameras = d.cameras || []; state.asleep = !!d.asleep;
      renderNight();
      if (!$("panel-tvs").hidden) { renderTVs(); }
      if (!$("panel-cams").hidden && !$("cams").querySelector("img")) { renderCams(); }
    }).catch(function () {});
  }

  // ---------- Panels ----------

  function open(name) {
    closePanels();
    $("panel-" + name).hidden = false;
    if (name === "tvs") { renderTVs(); loadScreens(); }
    if (name === "cams") { renderCams(); }
    if (name === "today") { renderAgenda(); }
  }
  function closePanels() {
    ["tvs", "cams", "today"].forEach(function (n) { $("panel-" + n).hidden = true; });
    clearInterval(camTimer); camTimer = 0;
  }

  function renderTVs() {
    var el = $("tvs");
    if (!state.screens.length) { el.innerHTML = '<p class="empty">No other screens yet. Add one under On the TV in the settings.</p>'; return; }
    el.innerHTML = state.screens.map(function (s) {
      return '<div class="card tv" data-screen="' + esc(s.id) + '"><h3>' + esc(s.name) + '</h3><div class="row">' +
        s.pages.map(function (p) { return '<button type="button" class="chip' + (p.id === s.page ? " on" : "") + '" data-page="' + esc(p.id) + '">' + esc(p.name) + "</button>"; }).join("") +
        "</div>" + (state.cameras.length ? '<div class="row">' + state.cameras.map(function (c) {
          return '<button type="button" class="chip cam" data-camera="' + esc(c.id) + '">Show ' + esc(c.name) + "</button>";
        }).join("") + "</div>" : "") +
        '<div class="row"><button type="button" class="chip" data-action="back">Back</button></div></div>';
    }).join("");
  }

  function control(screen, action, button) {
    if (button) { button.className += " pressed"; setTimeout(function () { button.className = button.className.replace(" pressed", ""); }, 200); }
    var send = demo ? new Promise(function (ok) { ok({ page: action.indexOf("page:") === 0 ? action.slice(5) : null }); })
      : postJSON("/api/remote/control", { screen: screen, action: action });
    send.then(function (r) {
      state.screens.forEach(function (s) { if (s.id === screen && r.page) { s.page = r.page; } });
      renderTVs();
    }).catch(function (e) { say(e.message, true); });
  }

  function camURL(id, w) { if (demo) { return window.Demo.cameraImage(id); } return "/api/ha/camera/" + encodeURIComponent(id) + ".jpg?w=" + w + "&t=" + Date.now(); }
  function showPicture(img, id, w) {
    if (img.getAttribute("data-busy")) { return; }                     // the last picture is still on its way
    img.setAttribute("data-busy", "1");
    var probe = new Image();
    probe.onload = function () { img.src = probe.src; img.removeAttribute("data-busy"); };
    probe.onerror = function () { img.removeAttribute("data-busy"); };
    probe.src = camURL(id, w);
  }
  function renderCams() {
    var el = $("cams");
    if (!state.cameras.length) { el.innerHTML = '<p class="empty">No cameras are chosen in the settings.</p>'; return; }
    el.innerHTML = state.cameras.map(function (c) {
      return '<button type="button" class="camtile" data-big="' + esc(c.id) + '"><img alt=""><span>' + esc(c.name) + "</span></button>";
    }).join("");
    var tick = function () {
      if (document.hidden || $("panel-cams").hidden) { return; }
      var imgs = el.querySelectorAll("img");
      state.cameras.forEach(function (c, i) { if (imgs[i]) { showPicture(imgs[i], c.id, 480); } });
    };
    tick();
    clearInterval(camTimer);
    camTimer = setInterval(tick, 2500);
  }
  function openBig(id) {
    var cam = state.cameras.filter(function (c) { return c.id === id; })[0];
    if (!cam) { return; }
    var box = $("bigcam");
    box.querySelector(".name").textContent = cam.name;
    box.hidden = false;
    var tick = function () { if (!box.hidden && !document.hidden) { showPicture(box.querySelector("img"), id, 1280); } };
    tick();
    clearInterval(bigTimer);
    bigTimer = setInterval(tick, 1000);
  }
  function closeBig() { $("bigcam").hidden = true; clearInterval(bigTimer); bigTimer = 0; }

  function renderAgenda() {
    var now = new Date(), today = new Date(now); today.setHours(0, 0, 0, 0);
    var end = new Date(today.getTime() + 2 * 86400000);
    var list = state.events.filter(function (e) { return e.e > today && e.s < end; }).sort(function (a, b) { return a.s - b.s; });
    var groups = [["Today", today], ["Tomorrow", new Date(today.getTime() + 86400000)]];
    $("agenda").innerHTML = groups.map(function (g) {
      var items = list.filter(function (e) { return sameDay(e.allDay ? e.s : e.s, g[1]) || (e.s < g[1] && e.e > g[1]); });
      return '<h3>' + g[0] + "</h3>" + (items.length ? items.map(function (ev) {
        return '<div class="ev' + (ev.e < now ? " past" : "") + '"><div class="when">' + (ev.allDay ? "All day" : esc(fmtTime(ev.s))) +
          '</div><div class="what"><div class="title" style="color:' + esc(color(ev)) + '">' + esc(ev.title) + '</div><div class="who">' +
          esc((ev.calendars || [ev.calendar]).join(", ")) + (ev.location ? " · " + esc(ev.location) : "") + "</div></div></div>";
      }).join("") : '<p class="empty">Nothing planned.</p>');
    }).join("");
  }

  // ---------- Night ----------

  function renderNight() {
    var night = state.asleep && Date.now() > state.wakeUntil;
    if (night && $("night").hidden) { closeBig(); closePanels(); }     // nothing keeps refreshing behind the clock
    $("night").hidden = !night;
  }

  // ---------- Wiring ----------

  document.addEventListener("click", function (e) {
    if (state.asleep) { state.wakeUntil = Date.now() + 60000; }       // someone is using it: stay awake a while longer
    var t = e.target;
    while (t && t !== document.body && !t.getAttribute("data-open") && !t.hasAttribute("data-close") && !t.getAttribute("data-page") &&
      !t.getAttribute("data-camera") && !t.getAttribute("data-action") && !t.getAttribute("data-big") && !t.hasAttribute("data-closecam") && t.id !== "night") {
      t = t.parentNode;
    }
    if (!t || t === document.body) { return; }
    if (t.id === "night") { state.wakeUntil = Date.now() + 60000; renderNight(); return; }
    if (t.getAttribute("data-open")) { open(t.getAttribute("data-open")); return; }
    if (t.hasAttribute("data-close")) { closePanels(); return; }
    if (t.hasAttribute("data-closecam")) { closeBig(); return; }
    if (t.getAttribute("data-big")) { openBig(t.getAttribute("data-big")); return; }
    var card = t; while (card && !card.getAttribute("data-screen")) { card = card.parentNode; if (card === document.body) { return; } }
    var screen = card.getAttribute("data-screen");
    if (t.getAttribute("data-page")) { control(screen, "page:" + t.getAttribute("data-page"), t); }
    else if (t.getAttribute("data-camera")) { control(screen, "camera:" + t.getAttribute("data-camera"), t); }
    else if (t.getAttribute("data-action")) { control(screen, t.getAttribute("data-action"), t); }
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { loadAll(); } });

  function start() { renderClock(); renderEvents(); loadAll(); }
  if (demo) {
    var sc = document.createElement("script");
    sc.src = "/demo.js";
    sc.onload = start;
    document.head.appendChild(sc);
  } else {
    start();
  }
  setInterval(renderClock, 15000);
  setInterval(renderEvents, 60000);
  setInterval(renderNight, 10000);
  setInterval(loadAll, 2 * 60000);
  setInterval(loadScreens, 10000);                                       // the TVs' pages, and whether it's night
})();
