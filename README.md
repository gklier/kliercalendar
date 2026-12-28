<div align="center">

<img src="docs/images/banner.png" width="920" alt="Family Dashboard: a calendar-first screen for every TV in the house">

<br>

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![Fire TV](https://img.shields.io/badge/Fire%20TV-Fire%20OS%205%2B-FF9900?logo=amazon&logoColor=white)
![Raspberry Pi](https://img.shields.io/badge/Raspberry%20Pi-4-A22846?logo=raspberrypi&logoColor=white)
![Home Assistant](https://img.shields.io/badge/Home%20Assistant-optional-18BCF2?logo=homeassistant&logoColor=white)
![Dependencies](https://img.shields.io/badge/dependencies-3-brightgreen)
![Tests](https://img.shields.io/badge/tests-127%20passing-brightgreen)

<br>

<img src="docs/images/tv-dark.png" width="920" alt="The TV: clock, weather, drive times, a two-week calendar with each person's events in their own color, the next event with its drive time, and a scrolling stock bar">

<sub>Everything in these pictures is sample data for a made-up family.</sub>

<br>

**[Quick start](#quick-start)** &nbsp;·&nbsp; **[Fire TV guide](#put-it-on-a-fire-tv)** &nbsp;·&nbsp; **[Raspberry Pi](#put-it-on-a-raspberry-pi)** &nbsp;·&nbsp; **[Features](#features)** &nbsp;·&nbsp; **[Help](#when-something-goes-wrong)**

</div>

<br>

## What it is

A small server in the house gathers the family's calendars, the weather, drive times, stock prices and Home Assistant, keeps every key private, and serves a full-screen page to any TV. Turn an **old Fire TV stick** into a dedicated screen with the included app, put a Raspberry Pi behind the living-room set, or leave a tablet on the counter. Each screen can have its own layout, and a plain TV remote can change pages and open cameras. Settings are a web page that works on a phone, with a **Simple** mode for the family and an **Expert** mode for whoever looks after it.

<table>
<tr>
<td width="50%"><img src="docs/images/tv-light.png" alt="The light look, the calendar starting on Sunday as a week, with the days already gone dimmed"></td>
<td width="50%"><img src="docs/images/tv-cameras.png" alt="The cameras-first layout: a large four-camera wall, a status strip, the week, today's plan and the stock bar"></td>
</tr>
<tr>
<td align="center"><sub>Light by day, dark by night. Here the week starts on Sunday</sub></td>
<td align="center"><sub>"Cameras first": a big camera wall that keeps the calendar and stocks</sub></td>
</tr>
</table>

### Contents

[Choose a screen](#choose-a-screen) · [Quick start](#quick-start) · [Put it on a Fire TV](#put-it-on-a-fire-tv) · [Put it on a Raspberry Pi](#put-it-on-a-raspberry-pi) · [Features](#features) · [How it fits together](#how-it-fits-together) · [Using it](#using-it) · [Power cuts and outages](#power-cuts-and-internet-outages) · [Built-in assistant](#built-in-assistant-optional) · [Security](#security-and-privacy) · [Backups](#backups-and-recovery) · [Development](#development)

## Choose a screen

| Screen | Best for | Remote | Start here |
|---|---|:---:|---|
| 🔥 **Fire TV** stick, box or Cube | Giving an old stick a second life as an always-on screen. The app starts by itself and takes the screen back after Home. | TV remote | [Fire TV guide](#put-it-on-a-fire-tv) |
| 🍓 **Raspberry Pi 4** | A permanent screen with its own watchdog, sleep schedule and HDMI-CEC control. | Phone | [Pi guide](#put-it-on-a-raspberry-pi) |
| 📱 **Tablet** (old iPad or Android) | A Nest Hub-style companion on the counter. | Touch | [Tablet companion](#a-tablet-companion) |
| 🌐 **Any browser** | Trying it out, or a TV that already has a browser. | Phone | [Quick start, step 4](#4--add-a-screen) |

## Quick start

You need two things: a machine with Docker for the server (a NAS, a spare PC, a home server) and a screen from the table above.

### 1 · Run the server

```bash
git clone https://github.com/gklier/kliercalendar.git
cd kliercalendar
mkdir data && sudo chown -R 1000:1000 data     # the server runs as user 1000
docker compose up -d --build
```

Open `http://<server>:8080/admin/` in a browser and create the settings password. You should see the dashboard's settings page.

<details>
<summary><b>Using Portainer</b></summary>

**Stacks → Add stack → Repository.** Point it at this repository, set the compose path to `compose.yaml`, and add the environment variables `DATA_DIR` (a folder on the host, owned by user 1000) and `TZ`. **Pull and redeploy** updates it later. An update never touches the data folder.

If you build the image on the host yourself instead (`docker build -t family-dashboard:latest .`) and use a stack written in Portainer's editor, update with **Re-pull image turned off**: the image only exists on that machine, so pulling it fails.

</details>

### 2 · Connect your accounts

In the settings, with **Expert settings** switched on:

| Page | What to add | Where to get it |
|---|---|---|
| **Calendars** | The Google account's email and an **app password** | [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) (the account needs 2-Step Verification) |
| **Weather** | **Open-Meteo**: just type your town (free, no account or key). **Tempest**: station ID and access token | [open-meteo.com](https://open-meteo.com) · [tempestwx.com](https://tempestwx.com) |
| **Drive times** | A Google Maps **Routes API** key and the addresses | [console.cloud.google.com](https://console.cloud.google.com) |
| **Smart home** | Home Assistant's address and a long-lived access token | In Home Assistant: your profile, Security, Long-lived access tokens. See [docs/home-assistant.md](docs/home-assistant.md) |
| **Stocks** | Just tickers: no key | Look them up by name on the page. Prices come from Yahoo Finance through the [yfinance](https://pypi.org/project/yfinance/) package |

Keys are stored on the server only and never shown again, in the browser or in the logs. Every source is optional. The dashboard shows what you have connected. The weather works without any account: choose **Open-Meteo** and pick your town. Open-Meteo only learns the coordinates of the town you chose. Weather data by [Open-Meteo.com](https://open-meteo.com), licensed CC BY 4.0.

### 3 · Make a key for the screen

Each screen gets its own key, so you can stop one without touching the others. In the settings, open **On the TV → More screens**, type a name and press **Make a TV key**. A pop-up gives you everything to copy, including a ready-to-use address such as `http://<server>:8080/tv#k=<key>`. **The key is shown only once**, so keep that pop-up open until the screen is set up.

### 4 · Add a screen

Pick one:

- **Fire TV:** continue with [Put it on a Fire TV](#put-it-on-a-fire-tv) below.
- **Raspberry Pi:** continue with [Put it on a Raspberry Pi](#put-it-on-a-raspberry-pi).
- **A tablet or any browser:** open the address from the pop-up on that device and leave the page up. On a TV browser, set the screensaver to **Never** and use full-screen mode.

---

## Put it on a Fire TV

<table>
<tr>
<td width="340"><img src="docs/images/fire-tv-banner.png" width="320" alt="The Family Dashboard app's banner for the Fire TV app list"></td>
<td>

The **Dashboard Display** app is a tiny full-screen app (about 150 KB) that works on **Fire OS 5 and newer**, so it suits sticks that are too old for anything else. It opens by itself at boot, keeps the screen awake, reconnects when the server restarts, and brings the dashboard back a few seconds after someone presses Home. You control it with the normal Fire TV remote.

</td>
</tr>
</table>

> **Time needed:** about 10 minutes. **You need:** the key address from step 3 above, and the Fire TV connected to the same network as the server.

### Step 1 · Allow apps from outside the Appstore

1. On the Fire TV, open **Settings → My Fire TV → Developer options**. On older Fire OS it is **Settings → System → Developer options**.
2. If you don't see Developer options, open **About**, highlight the device name and press **OK** seven times. Go back and it appears.
3. Turn on **Apps from Unknown Sources** (older Fire OS). On newer Fire OS you allow **Downloader** to install apps in step 3 instead.

### Step 2 · Install Downloader

Search for **Downloader** (by AFTVnews) in the Fire TV's search, install it and open it. Downloader is a free app for fetching a file by its web address.

### Step 3 · Download and install the app

1. In Downloader's address box, enter:
   ```
   https://github.com/gklier/kliercalendar/releases/latest/download/family-dashboard-display.apk
   ```
2. Choose **Go**. When the download finishes, choose **Install**.
3. If Fire OS asks, allow Downloader to install unknown apps, then choose **Install** again.
4. Choose **Done** (not Open yet), then **Delete** to remove the file you no longer need.

### Step 4 · Pair it with your dashboard

1. Open **Dashboard Display** from the **Apps** row (called **Your Apps & Channels** on newer Fire OS). If it isn't there, go to **Settings → Applications → Manage Installed Applications → Dashboard Display → Launch application**. The setup screen appears the first time.
2. Type or paste the address from step 3 of the quick start, then choose **Save and open**.
   - *Typing with a remote is slow.* Hold the microphone button and speak the address, or use the **Fire TV app** on your phone, which has a keyboard.
3. The dashboard appears.

If you see **"That TV key isn't right"**, the key was copied wrongly or replaced. Make a new key and set it again. Press **Menu** (the three-line button) any time to reopen setup.

### Step 5 · Learn the remote

| Button | What it does |
|---|---|
| **◀ Left / Right ▶** | Previous or next page |
| **Down** or **OK** | Start picking a camera (a blue frame shows the choice) |
| **Arrow keys** while picking | Move between camera views |
| **OK** while picking | Open that camera full screen |
| **◀ Left / Right ▶** with a camera open | Step through the other cameras |
| **Up** | Open the dashboard's settings |
| **Back** | Close a camera, stop picking, or leave settings |
| **Menu** (three lines) | App setup: address, Fire TV settings, Amazon home |

<table>
<tr>
<td width="50%"><img src="docs/images/tv-remote-select.png" alt="Picking a camera with the arrow keys: a blue frame around the Front door camera and a reminder of the keys along the bottom"></td>
<td width="50%"><img src="docs/images/tv-remote-camera.png" alt="A camera opened full screen with the other cameras behind it"></td>
</tr>
<tr>
<td align="center"><sub>Down, then the arrows: pick a camera</sub></td>
<td align="center"><sub>OK: open it. Back: close it</sub></td>
</tr>
</table>

### Step 6 · Make it a dedicated screen

The app already starts at boot and returns after Home. Two small settings finish the job:

1. **Settings → Display & Sounds → Screensaver → Start time → Never.**
2. **Settings → Applications → Manage Installed Applications.** Remove apps you don't use. An old stick has little memory, and the dashboard runs best with nothing else installed. (Fire OS doesn't let you disable its built-in Amazon apps without rooting.)

Expect two to three minutes from power-on to the dashboard on an old stick. Most of that is Fire OS starting up.

> **Need Amazon's menus?** Press **Menu** and choose **Fire TV settings**, or **Amazon home (10 min)**, which pauses the app's take-over for ten minutes.

### Tested devices

| Device | Status |
|---|---|
| Fire TV, model code AFTT, Fire OS 5.2.9.5 | **Tested** on the device: install with `adb`, pairing, start after a restart, Home return, the setup screen, Menu and Back. The arrow keys and OK are verified in a desktop browser and not yet confirmed with the physical remote. Installing through Downloader (steps 2 and 3) has not been tried yet. |
| Other Fire TV sticks, boxes and Cubes | Not tested yet. Expected to work. |
| Fire OS 7 and 8, Android TV, Google TV | Not tested. |

The full guide has an `adb` install route for computers, troubleshooting and what the app does and doesn't do: **[docs/FIRE-TV.md](docs/FIRE-TV.md)**. To build the app yourself, see [android/README.md](android/README.md).

---

## Put it on a Raspberry Pi

A Pi gives you a permanent screen with a network watchdog, a sleep schedule and HDMI-CEC control.

1. Write **Raspberry Pi OS Lite (64-bit)** to a card with Raspberry Pi Imager (set a hostname, a user, Wi-Fi and SSH).
2. Make a TV key as in step 3 of the quick start.
3. On the Pi:

```bash
git clone https://github.com/gklier/kliercalendar.git
cd kliercalendar
sudo DASHBOARD_SERVER=http://<server>:8080 DASHBOARD_TV_KEY=<the key> ./pi/install-display.sh
sudo reboot
```

The installer sets up a full-screen Chromium inside [cage](https://github.com/cage-kiosk/cage) (no desktop), starts it at boot, sets the video output to 1080p at 60 Hz (a Pi 4 animates far more smoothly than at 4K), turns off Wi-Fi power saving, installs the network watchdog, and hands the sleep schedule to the server. If the server can't be reached, the TV shows a waiting page and keeps trying.

To update an installed Pi later: `git pull && sudo ./pi/install-display.sh && sudo reboot` in the same folder. It keeps the address and key it has.

---

## Features

### On the TV

| | |
|---|---|
| 📅 **Calendar** | One to four weeks from every calendar in a Google account (plus any iCal link). Starts **today** or on **Sunday** as a week. Each event's title is in its person's color; all-day events are filled, so the two read apart. An event on several calendars shows **once**, in each person's color. |
| 🗓 **Today panel** | The next event large, with its countdown, and the rest of the day below. Fits a tall column or a wide, short box. |
| 🚗 **When to leave** | Drive time, live traffic and a "Leave by" time for events with an address, plus always-on times to four places, inside a **monthly Google Maps budget** that paces itself. |
| 🌦 **Weather** | From **Open-Meteo** (free, no account: pick your town) or your own **Tempest** station. The week ahead, and a **sky** that follows the real weather and the time of day. |
| 📈 **Stock bar** | A continuous ticker of stocks, ETFs, funds, indexes and crypto, with no account or key. |
| 🔒 **Smart home** | Home Assistant locks, doors, garage, alarm and who's home in one strip ("All secure", or what needs a look), a camera tile, a **four-camera wall** at about two frames a second, and a pop-up when a camera sees motion. |
| 🖼 **Backgrounds** | The weather sky, family photos, one photo, gradients or a flat color. Light, dark, or automatic by sunrise and sunset. |
| 🌙 **Sleep schedules** | By day of the week. The screen, and the TV over HDMI-CEC, switch off and on by themselves. |

### Pages and remotes

- **Pages:** Home (the screen's usual layout), a full-screen **Calendar**, **Cameras**, **Photos** (a shuffled slideshow from any folder, NAS shares and subfolders included) and **Stocks** (a tile per ticker with today's price line). Each is editable in the layout editor, shared or per screen, and can be hidden. Pages with nothing to show are skipped.
- **A TV remote, nothing to set up:** on a Fire TV, the arrow keys change pages, pick a camera and open it, and **Up** opens settings. See the [remote table](#step-5--learn-the-remote).
- **A phone remote, no app or password:** scan the small QR code on the screen with a phone on the home Wi-Fi. Swipe to change pages, tap a camera to show it full screen, wake a sleeping screen. The TV reacts in about a tenth of a second over a connection it keeps open, the code changes daily, and the phone only ever sees names and buttons. (The QR code is hidden on a Fire TV, which has a remote.)
- The screen returns to its first page after a couple of minutes, or rotates through the pages on a timer if you like.

### A tablet companion

An old iPad or Android tablet becomes a Nest Hub-style companion: the time, weather, what's next with leave-by times and the lock summary at a glance, plus a **TVs** panel to switch any screen's page or put a camera on it, a **Cameras** grid, and the day's agenda. It dims to a clock at night. It's written to run in old tablet browsers too (Safari 12 and up). Add it like any screen: make a key under On the TV and open the "A tablet" address from the pop-up.

### More than one screen

- **Any browser can be a screen.** Make a key for it in Settings, open the address it gives you, and leave it up.
- **One key per screen.** Stop one without touching the others.
- **A layout per screen.** The living room can keep the big calendar while the office gets the camera wall. Start from a ready-made arrangement or move every box yourself in the layout editor, with a live preview and a fullscreen mode.

### In the settings (`/admin/`)

- **Simple and Expert modes.** Simple covers what the family needs day to day; Expert adds keys, layout, backups and the technical pages.
- **Colors that are easy to tell apart**, picked in one click and kept per person.
- **Help** for every situation in plain steps: a dinosaur on the screen, a black TV, power and internet outages, a server that won't update, a forgotten password.
- A **built-in assistant** (optional): ask Claude for a change, see what it would do, and apply it when you're happy. [More below](#built-in-assistant-optional).
- Designed to feel like a native app: system type, grouped panels, light and dark modes, and it honors reduced motion and transparency.

<table>
<tr>
<td width="50%"><img src="docs/images/admin-layout.jpg" alt="The layout editor: pick a screen, drag and resize boxes over a live preview"></td>
<td width="50%"><img src="docs/images/admin-calendars.jpg" alt="The calendars page in dark mode: the Google account, the first day shown, and the one-click distinct colors"></td>
</tr>
<tr>
<td align="center"><sub>A layout for each screen, with a live preview</sub></td>
<td align="center"><sub>Calendars, the first day shown, and colors</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/admin-schedule.jpg" alt="The schedule page: sleep times by weekday and a picture of the week"></td>
<td width="50%"><img src="docs/images/admin-help.jpg" alt="The help page in dark mode: each problem with a 'do this first' line and the steps"></td>
</tr>
<tr>
<td align="center"><sub>When the screen sleeps, by day</sub></td>
<td align="center"><sub>Help for every situation, in plain steps</sub></td>
</tr>
</table>

## How it fits together

```mermaid
flowchart LR
    subgraph outside["Outside services · HTTPS"]
        GC["Google Calendar<br/>CalDAV"]
        GM["Google Maps<br/>Routes API"]
        TW["Open-Meteo or Tempest<br/>weather"]
        YF["Yahoo Finance<br/>quotes"]
    end
    HA["Home Assistant<br/>locks · doors · cameras"]
    S[("Dashboard server<br/>Python · one small server<br/>/data = settings, photos")]
    A["Assistant (optional)<br/>Claude Code · its own small server"]
    FT["Fire TV<br/>Dashboard Display app"]
    PI["Raspberry Pi<br/>cage + Chromium"]
    TB["Tablet · any browser"]
    B["Settings<br/>any browser"]
    GC --> S
    GM --> S
    TW --> S
    YF --> S
    HA --> S
    S <-. "TV key" .-> FT
    S <-. "TV key" .-> PI
    S <-. "TV key" .-> TB
    S <-. "sign-in" .-> B
    S <-. "shared key" .-> A
```

- **The server** is one small Python process: the standard library plus three packages (two for calendars, one for stock prices). It holds every key and the only copy of the settings.
- **The screens** only show a web page. The Fire TV app and the Pi launcher open it, follow the schedule and recover by themselves from outages; any other screen just keeps the page open.

More detail, including the API and the data model, is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Using it

| Page | For |
|---|---|
| **On the TV** | A live preview, reload the TV; *keys for more screens* |
| **Calendars** | Rename, recolor and switch calendars; the first day shown; distinct colors |
| **Stocks** | Look companies up by name and build the bar |
| **Smart home** | Status tiles, cameras, the camera wall and the motion pop-up |
| **Look** | Background, light or dark, clock style, overnight dimming |
| **Schedule** | When the screen sleeps, by day; sleep now or keep awake |
| **Help** | What to do when something goes wrong |
| **On the TV → Phone remote** | The QR code, back-to-first-page and page rotation, per screen or for all |
| *Layout* | Move and resize every box, on every page, for all screens or one |
| *Drive times, Weather* | Addresses, keys and the Maps budget |
| *Backup* | Download the server's data; rebuild the TV if its card dies |
| *Assistant* | Ask Claude for changes and apply them |
| *How it works* | The technical picture, live from the running server |

*Italic items appear when Expert settings is on.*

## Power cuts and internet outages

Built to ride them out without anyone touching it.

| What happens | What the dashboard does |
|---|---|
| **The internet goes out** | Nothing changes on screen: the TV needs only the home network. Each source keeps its last good data with a small "offline since" note and refreshes by itself when the internet is back. |
| **The power goes out** | Everything starts again by itself. The Fire TV app or the Pi waits for the network, then opens the dashboard. |
| **The server restarts** | A Fire TV shows what's wrong and retries every 10 seconds. The dashboard returns by itself. |
| **The router comes back after the Pi** | The Pi keeps retrying its Wi-Fi forever. A watchdog asks for the saved connection again, restarts the network service, and as a last resort restarts the Pi, at most once an hour and only when the *router* is unreachable. |
| **The Wi-Fi is up but the server isn't reachable** | The watchdog rejoins the network, tries the other saved networks, then restarts the network service. It never restarts the Pi for this. |
| **The browser was left on its "no internet" page** | The launcher reopens the dashboard as soon as the server answers again. |
| **The Pi has no clock after a power cut** | The TV page takes the time from the server. |

## When something goes wrong

The settings have a **Help** page with a plain "do this first" line for each problem. The short list:

| You see | Try |
|---|---|
| **"That TV key isn't right"** | Make a new key under **On the TV** and set it again on that screen. |
| **"Can't reach the dashboard"** | Check the server is running and the screen is on the same network. It retries by itself. |
| **A Fire TV shows Amazon's home screen** | Wait a few seconds: the app takes the screen back. Press **Menu** to open setup. |
| **The page is zoomed in or too small (Fire TV)** | Update the server and the app. Open setup (Menu) and read the "Page sees" line, then see [docs/FIRE-TV.md](docs/FIRE-TV.md#troubleshooting). |
| **A black screen** | See the Help page: it walks through power, HDMI and the sleep schedule. |

## Built-in assistant (optional)

**Settings → Assistant** (Expert) is a chat with Claude about the dashboard's own code.

- **One conversation and one memory for the whole house.** Both live on the server, so every phone and laptop sees the same history and the same knowledge of your setup.
- **It only proposes.** It edits a copy of the code and runs the tests; you see the change. **Apply** runs the tests again, commits, and builds a new image. Nothing reaches a screen until you update the stack.
- **Kept apart.** It runs as its own small server with no Docker access, reachable only through the dashboard after you sign in. A small helper on the host builds the image from the exact commit you approved.

<details>
<summary><b>Set it up</b></summary>

1. On the Docker host, from the project folder:
   ```bash
   docker build -t family-dashboard-assistant:latest -f assistant/Dockerfile .
   sudo DATA_DIR=/path/to/dashboard-data ASSISTANT_DIR=/path/to/assistant-home ./assistant/host/install-host.sh
   ```
2. Add the service in [`assistant/compose.snippet.yaml`](assistant/compose.snippet.yaml) to the stack, with your folder, and redeploy.
3. Sign in once with your Claude account: `docker exec -it family-dashboard-assistant claude`, then `/login`. Requests use that account's plan.
4. Optional: describe your setup in `ASSISTANT_DIR/.claude/CLAUDE.md`. That is the assistant's memory; it stays on the server.

</details>

## Security and privacy

- One settings password, stored as a salted PBKDF2-SHA256 hash. Sessions are `HttpOnly`, `SameSite=Strict` cookies; repeated wrong passwords lock sign-in for five minutes.
- Changes need a custom header a page on another site can't send.
- The data feeds are open only to a signed-in settings session, a screen carrying its **TV key**, or (if you switch it on) the home network. Lock states and camera pictures are never offered to the home network.
- Secrets never leave the server, and the settings file is readable only by its owner.
- It speaks plain HTTP, meant for a trusted home network. Put any reverse proxy in front for HTTPS; cookies turn `Secure` by themselves.
- Use a dedicated Google account, or share the calendars read-only with one. An app password can reach more than calendars; revoke it from the Google account page to cut the dashboard off at once.
- The Fire TV app talks only to your own server. It has no analytics, ads or accounts, and it keeps the screen's address in its own private storage.

## Backups and recovery

The server's data folder is the only thing that can't be recreated. The **Backup** page downloads it as one file and shows how to automate that. A Pi is rebuilt in about ten minutes from a fresh card with the commands above, or restored from an image made with [`tools/backup-sd-card.sh`](tools/backup-sd-card.sh). A Fire TV is set up again in a few minutes with the steps above. Every server update keeps the previous image as `family-dashboard:previous` for a one-line rollback (see **Help**).

## Development

```bash
python3 -m venv venv && venv/bin/pip install -r server/requirements.txt

# Run the server locally
mkdir -p /tmp/fd/state
venv/bin/python server/server.py --config /tmp/fd/config.json --state-dir /tmp/fd/state --port 8080
#   TV: http://localhost:8080/?mode=demo        Settings: http://localhost:8080/admin/
```

The TV page also runs from any static file server (`cd web && python3 -m http.server`, then `?mode=demo`; add `&busy=1` for a crowded status strip). In a desktop browser the arrow keys, Enter and Escape do what the Fire TV remote does.

<details>
<summary><b>Tests</b> (127 in all)</summary>

```bash
cd server && ../venv/bin/python -m unittest test_server test_chaos    # 105: the server, plus Open-Meteo, hostile input, lying services, damaged data
cd pi && python3 -m unittest test_resilience test_kiosk_setup          # 16: the TV launcher, outage recovery, the network watchdog
cd assistant && python3 -m unittest test_service                       # 6: the assistant, with a stand-in for Claude
```

</details>

<details>
<summary><b>Build the Fire TV app</b></summary>

```bash
cd android
export JAVA_HOME=/path/to/jdk17 ANDROID_HOME=/path/to/android/sdk
./gradlew assembleRelease
```

The APK is written to `android/app/build/outputs/apk/release/`. See [android/README.md](android/README.md) for signing and the files.

</details>

```
server/      Python server and its tests, plus an example starting config
web/         The TV page; web/admin/ the settings site; web/remote/ the phone remote; web/tablet/ the tablet companion
android/     The Fire TV and Android TV app (Dashboard Display)
pi/          The Pi installer, TV launcher, screen sleep and network watchdog
assistant/   The optional built-in assistant and its host build helper
tools/       Helper scripts (SD-card image backup)
docs/        Screenshots, the Fire TV and Home Assistant guides and the roadmap
```

## What's next

See [docs/ROADMAP.md](docs/ROADMAP.md) for ideas, and the last section of [docs/home-assistant.md](docs/home-assistant.md) for smart-home ones.

<div align="center"><br><sub>A family project, shared as it is.</sub></div>
