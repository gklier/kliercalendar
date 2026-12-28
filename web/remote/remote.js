/* The phone remote: names and buttons only. The screen and the day's code come from the QR code's address,
   after the #, so they never reach a server log. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const hash = new URLSearchParams(location.hash.slice(1));
  const screen = hash.get("s") || "", code = hash.get("c") || "";
  let info = null;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function say(text, bad) {
    const el = $("status");
    el.textContent = text;
    el.classList.toggle("bad", !!bad);
  }

  async function call(method, path, body) {
    let r;
    try {
      r = await fetch(path, {
        method, cache: "no-store",
        headers: body ? { "Content-Type": "application/json", "X-Dashboard": "1" } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (_) {
      throw new Error("Can't reach the dashboard. Are you on the home Wi-Fi?");
    }
    const data = await r.json().catch(() => ({}));
    if (r.status === 429) throw new Error("Slow down a little.");
    if (!r.ok) throw new Error(data.error || "Something went wrong. Try again.");
    return data;
  }

  function draw() {
    $("screen").textContent = info.screen;
    const pages = info.pages || [];
    const cur = pages.find((p) => p.id === info.page) || pages[0] || { name: "Home" };
    $("page-name").textContent = cur.name;
    $("dots").innerHTML = pages.map((p) => `<i class="${p.id === cur.id ? "on" : ""}"></i>`).join("");
    $("pages").innerHTML = pages.map((p) => `<button type="button" class="tile${p.id === cur.id ? " on" : ""}" data-page="${esc(p.id)}">${esc(p.name)}</button>`).join("");
    const cams = info.cameras || [];
    $("cam-section").hidden = !cams.length;
    $("cameras").innerHTML = cams.map((c) => `<button type="button" class="tile" data-camera="${esc(c.id)}">${esc(c.name)}</button>`).join("");
    $("wake").hidden = !info.asleep;
    const single = pages.length < 2;
    $("prev").disabled = single; $("next").disabled = single;
  }

  async function load() {
    if (!screen || !code) { say("Scan the code on the TV to use this remote.", true); return; }
    try {
      info = await call("GET", `/api/remote/info?s=${encodeURIComponent(screen)}&c=${encodeURIComponent(code)}`);
      draw();
      say("Connected");
    } catch (e) {
      say(e.message, true);
    }
  }

  async function send(action, button) {
    if (!info) return load();
    if (button) { button.classList.add("pressed"); setTimeout(() => button.classList.remove("pressed"), 180); }
    if (navigator.vibrate) navigator.vibrate(10);
    try {
      const r = await call("POST", "/api/remote", { s: screen, c: code, action });
      if (r.page) info.page = r.page;
      if (action === "wake") info.asleep = false;
      draw();
      say(action.startsWith("camera:") ? "Showing the camera on the TV" : "Connected");
    } catch (e) {
      say(e.message, true);
    }
  }

  $("prev").onclick = (e) => send("prev", e.currentTarget);
  $("next").onclick = (e) => send("next", e.currentTarget);
  $("back").onclick = (e) => send("back", e.currentTarget);
  $("wake").onclick = (e) => send("wake", e.currentTarget);
  $("pages").onclick = (e) => { const b = e.target.closest("[data-page]"); if (b) send(`page:${b.dataset.page}`, b); };
  $("cameras").onclick = (e) => { const b = e.target.closest("[data-camera]"); if (b) send(`camera:${b.dataset.camera}`, b); };

  // Swipe left or right on the pad to change pages
  const pad = $("pad");
  let x0 = null;
  pad.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
  pad.addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 50) send(dx < 0 ? "next" : "prev", null);
  });
  pad.addEventListener("pointercancel", () => { x0 = null; });

  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });   // back from the lock screen
  setInterval(() => { if (!document.hidden) load(); }, 30000);
  load();
})();
