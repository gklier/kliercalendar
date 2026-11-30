<div align="center">

<img src="web/admin/favicon.svg" width="88" alt="">

# Family Dashboard

**A calendar-first screen for every TV in the house, with settings anyone can use from a phone.**

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![Raspberry Pi](https://img.shields.io/badge/Raspberry%20Pi-4-A22846?logo=raspberrypi&logoColor=white)
![Home Assistant](https://img.shields.io/badge/Home%20Assistant-optional-18BCF2?logo=homeassistant&logoColor=white)
![Dependencies](https://img.shields.io/badge/dependencies-3-brightgreen)
![Tests](https://img.shields.io/badge/tests-90%20passing-brightgreen)

<br>

<img src="docs/images/tv-dark.png" width="920" alt="The TV: clock, weather, drive times, a two-week calendar with each person's events in their own color, the next event with its drive time, and a scrolling stock bar">

<sub>Everything in these pictures is sample data for a made-up family.</sub>

</div>

<br>

## What it is

A small server in the house gathers the family's calendars, the weather, drive times, stock prices and Home Assistant, keeps every key private, and serves a full-screen page to any TV: a Raspberry Pi behind the living-room set, a Fire TV in an office, a tablet on the counter. Each screen can have its own layout. Settings are a web page that works on a phone, with a **Simple** mode for the family and an **Expert** mode for whoever looks after it.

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

## Features

### On the TV

| | |
|---|---|
| 📅 **Calendar** | One to four weeks from every calendar in a Google account (plus any iCal link). Starts **today** or on **Sunday** as a week. Each event's title is in its person's color; all-day events are filled, so the two read apart. An event on several calendars shows **once**, in each person's color. |
| 🗓 **Today panel** | The next event large, with its countdown, and the rest of the day below. Fits a tall column or a wide, short box. |
| 🚗 **When to leave** | Drive time, live traffic and a "Leave by" time for events with an address, plus always-on times to four places, inside a **monthly Google Maps budget** that paces itself. |
| 🌦 **Weather** | From a Tempest station, with four days ahead and a **sky** that follows the real weather and the time of day. |
| 📈 **Stock bar** | A continuous ticker of stocks, ETFs, funds, indexes and crypto, with no account or key. |
| 🔒 **Smart home** | Home Assistant locks, doors, garage, alarm and who's home in one strip ("All secure", or what needs a look), a camera tile, a **four-camera wall** at about two frames a second, and a pop-up when a camera sees motion. |
| 🖼 **Backgrounds** | The weather sky, family photos, one photo, gradients or a flat color. Light, dark, or automatic by sunrise and sunset. |
| 🌙 **Sleep schedules** | By day of the week. The screen, and the TV over HDMI-CEC, switch off and on by themselves. |

### More than one screen

- **Any browser can be a screen.** Make a key for it in Settings, open the address it gives you, and leave it up. A Fire TV or a tablet works as well as a Pi.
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
        TW["Tempest<br/>weather"]
        YF["Yahoo Finance<br/>quotes"]
    end
    HA["Home Assistant<br/>locks · doors · cameras"]
    S[("Dashboard server<br/>Python · one container<br/>/data = settings, photos")]
    A["Assistant (optional)<br/>Claude Code · own container"]
    TV["Pi TV<br/>cage + Chromium"]
    FT["Other screens<br/>Fire TV · tablet"]
    B["Settings<br/>any browser"]
    GC --> S
    GM --> S
    TW --> S
    YF --> S
    HA --> S
    S <-. "TV key" .-> TV
    S <-. "TV key" .-> FT
    S <-. "sign-in" .-> B
    S <-. "shared key" .-> A
```

- **The server** is one small Python process: the standard library plus three packages (two for calendars, one for stock prices). It holds every key and the only copy of the settings.
- **The screens** only show a web page. A Pi runs a launcher that opens it, follows the sleep schedule and recovers by itself from outages; any other screen just keeps the page open.

More detail, including the API and the data model, is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Quick start

You need a machine with Docker for the server (a NAS, a spare PC, a home server) and a screen: a Raspberry Pi 4, a Fire TV, or anything with a browser.

### 1 · Run the server

```bash
git clone https://github.com/gklier/kliercalendar.git
cd kliercalendar
mkdir data && sudo chown -R 1000:1000 data     # the container runs as user 1000
docker compose up -d --build
```

Open `http://<server>:8080/admin/` and create the settings password.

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
| **Weather** | Station ID and access token | [tempestwx.com](https://tempestwx.com) |
| **Drive times** | A Google Maps **Routes API** key and the addresses | [console.cloud.google.com](https://console.cloud.google.com) |
| **Smart home** | Home Assistant's address and a long-lived access token | In Home Assistant: your profile, Security, Long-lived access tokens. See [docs/home-assistant.md](docs/home-assistant.md) |
| **Stocks** | Just tickers: no key | Look them up by name on the page. Prices come from Yahoo Finance through the [yfinance](https://pypi.org/project/yfinance/) package |

Keys are stored on the server only and never shown again, in the browser or in the logs.

### 3 · Add a screen

In the settings, open **On the TV → More screens**, type a name and press **Make a TV key**. A pop-up gives you everything to copy (the key is shown only once).

<details open>
<summary><b>A Fire TV, a tablet, or any browser</b></summary>

Open the address from the pop-up (`http://<server>:8080/tv#k=<key>`) on the screen and leave it up. On a Fire TV, set the screensaver to **Never** and use the browser's full-screen mode.

</details>

<details>
<summary><b>A Raspberry Pi</b></summary>

Write **Raspberry Pi OS Lite (64-bit)** to a card with Raspberry Pi Imager (set a hostname, a user, Wi-Fi and SSH), then on the Pi:

```bash
git clone https://github.com/gklier/kliercalendar.git
cd kliercalendar
sudo DASHBOARD_SERVER=http://<server>:8080 DASHBOARD_TV_KEY=<the key> ./pi/install-display.sh
sudo reboot
```

The installer sets up a full-screen Chromium inside [cage](https://github.com/cage-kiosk/cage) (no desktop), starts it at boot, sets the video output to 1080p at 60 Hz (a Pi 4 animates far more smoothly than at 4K), turns off Wi-Fi power saving, installs the network watchdog, and hands the sleep schedule to the server. If the server can't be reached, the TV shows a waiting page and keeps trying.

To update an installed Pi later: `git pull && sudo ./pi/install-display.sh && sudo reboot` in the same folder. It keeps the address and key it has.

</details>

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
| *Layout* | Move and resize every box, for all screens or one |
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
| **The power goes out** | Everything starts again by itself. The TV waits for the network, then opens the dashboard. |
| **The router comes back after the Pi** | The Pi keeps retrying its Wi-Fi forever. A watchdog asks for the saved connection again, restarts the network service, and as a last resort restarts the Pi, at most once an hour and only when the *router* is unreachable. |
| **The Wi-Fi is up but the server isn't reachable** | The watchdog rejoins the network, tries the other saved networks, then restarts the network service. It never restarts the Pi for this. |
| **The browser was left on its "no internet" page** | The launcher reopens the dashboard as soon as the server answers again. |
| **The Pi has no clock after a power cut** | The TV page takes the time from the server. |

## Built-in assistant (optional)

**Settings → Assistant** (Expert) is a chat with Claude about the dashboard's own code.

- **One conversation and one memory for the whole house.** Both live on the server, so every phone and laptop sees the same history and the same knowledge of your setup.
- **It only proposes.** It edits a copy of the code and runs the tests; you see the change. **Apply** runs the tests again, commits, and builds a new image. Nothing reaches a screen until you update the stack.
- **Kept apart.** It runs in its own container with no Docker access, reachable only through the dashboard after you sign in. A small helper on the host builds the image from the exact commit you approved.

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

## Backups and recovery

The server's data folder is the only thing that can't be recreated. The **Backup** page downloads it as one file and shows how to automate that. A Pi is rebuilt in about ten minutes from a fresh card with the commands above, or restored from an image made with [`tools/backup-sd-card.sh`](tools/backup-sd-card.sh). Every server update keeps the previous image as `family-dashboard:previous` for a one-line rollback (see **Help**).

## Development

```bash
python3 -m venv venv && venv/bin/pip install -r server/requirements.txt

# Run the server locally
mkdir -p /tmp/fd/state
venv/bin/python server/server.py --config /tmp/fd/config.json --state-dir /tmp/fd/state --port 8080
#   TV: http://localhost:8080/?mode=demo        Settings: http://localhost:8080/admin/
```

The TV page also runs from any static file server (`cd web && python3 -m http.server`, then `?mode=demo`; add `&busy=1` for a crowded status strip).

<details>
<summary><b>Tests</b> (90 in all)</summary>

```bash
cd server && ../venv/bin/python -m unittest test_server test_chaos    # 68: the server, plus hostile input, lying services, damaged data
cd pi && python3 -m unittest test_resilience test_kiosk_setup          # 16: the TV launcher, outage recovery, the network watchdog
cd assistant && python3 -m unittest test_service                       # 6: the assistant, with a stand-in for Claude
```

</details>

```
server/      Python server and its tests, plus an example starting config
web/         The TV page; web/admin/ is the settings site
pi/          The Pi installer, TV launcher, screen sleep and network watchdog
assistant/   The optional built-in assistant and its host build helper
tools/       Helper scripts (SD-card image backup)
docs/        Screenshots, the Home Assistant guide and the roadmap
```

## What's next

See [docs/ROADMAP.md](docs/ROADMAP.md) for ideas, and the last section of [docs/home-assistant.md](docs/home-assistant.md) for smart-home ones.

<div align="center"><br><sub>A family project, shared as it is.</sub></div>
