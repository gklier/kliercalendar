# Fire TV and Android TV screens

Turn an old Fire TV stick or box into a dedicated Family Dashboard screen. The **Dashboard Display** app is a small full-screen app that shows the dashboard, comes back by itself after a restart, and brings the dashboard back when someone presses Home. It is about 150 KB and works on Fire OS 5 and newer.

- [What you need](#what-you-need)
- [Install](#install)
- [Using the remote](#using-the-remote)
- [Make it a dedicated screen](#make-it-a-dedicated-screen)
- [Install from a computer instead](#install-from-a-computer-instead)
- [Tested devices](#tested-devices)
- [Troubleshooting](#troubleshooting)
- [Updating and removing](#updating-and-removing)

## What you need

- A running Family Dashboard server on your network (see the main [README](../README.md)).
- A Fire TV stick, Fire TV box or Fire TV Cube, or an Android TV or Google TV device. See [Tested devices](#tested-devices) for what has actually been tried. The app was built on a Fire TV running Fire OS 5.2.9.5, the oldest software it supports.
- A screen key for this TV. In the dashboard's settings, open **On the TV**, add a screen, and choose the Fire TV address. The pop-up shows an address that looks like `http://your-server:8080/tv#k=your-key`. Keep it handy. You will paste it into the app once.

## Install

You install the app by sideloading it, which just means installing it from a file instead of from the Amazon Appstore. This takes about five minutes.

### 1. Allow apps from outside the Appstore

1. On the Fire TV, open **Settings → My Fire TV → Developer options**.
2. If you don't see Developer options, open **Settings → My Fire TV → About**, highlight the device name, and press **OK** seven times. Then go back.
3. Turn on **Apps from Unknown Sources** (older Fire OS) or, on newer Fire OS, allow **Install unknown apps** for **Downloader** in the next step.

Menu names vary a little between Fire OS versions.

### 2. Install Downloader

Open the Fire TV search and look for **Downloader** by AFTVnews. Install it and open it.

### 3. Download the app

In Downloader's address box, type this address and choose **Go**:

```
https://github.com/gklier/kliercalendar/releases/latest/download/family-dashboard-display.apk
```

If you'd rather browse, open the project's **Releases** page on GitHub and pick `family-dashboard-display.apk`.

When the download finishes, choose **Install**, then **Done** (not Open yet). Downloader will offer to delete the file. Choose **Delete**; you don't need it any more.

### 4. Connect it to your dashboard

1. Open **Dashboard Display** from the **Apps** row (called **Your Apps & Channels** on newer Fire OS). If it isn't there, go to **Settings → Applications → Manage Installed Applications → Dashboard Display → Launch application**.
2. The first time, the setup screen opens. Type or paste the screen address from the pop-up into the box and choose **Save and open**.
   - Typing with a Fire remote is slow. Hold the microphone button and speak the address, or use the **Fire TV app** on your phone, which has a keyboard.
   - A bare server address such as `server:8080` also works if you only want to try it, but the page will then ask for a key.
3. The dashboard appears. If you see "That TV key isn't right", the key in the address is wrong or was replaced. Make a new key in the dashboard's settings and try again.

To open setup again later, press the **Menu** button (three lines) on the remote, or press **Back** three times quickly.

## Using the remote

| Button | What it does |
| --- | --- |
| **Left / Right** | Go to the previous or next page |
| **Down** or **OK** | Start picking a camera. A blue frame shows the choice. |
| **Arrow keys** (while picking) | Move to another camera view |
| **OK** (while picking) | Open that camera full screen |
| **Left / Right** (camera open) | Step through the other cameras |
| **Up** | Open the dashboard's settings |
| **Back** | Close a camera, stop picking, or leave settings |
| **Menu** (three lines) | App setup: address, Fire TV settings, Amazon home |

Picking a camera shows a blue frame around it, with a reminder of the keys along the bottom:

![Picking a camera with the arrow keys](images/tv-remote-select.png)

Press **OK** and the camera opens full screen. **Left** and **Right** step through the other cameras, and **Back** closes it:

![A camera opened full screen](images/tv-remote-camera.png)

The reminder appears whenever you press a button and fades after a few seconds. The phone-remote QR code is hidden on a Fire TV, because the remote does the job. (These pictures use the built-in demo data.)

Settings opened with **Up** is the same page you use on your phone and it asks for the dashboard password. If nobody touches the remote for five minutes while Settings is open, the TV goes back to the dashboard by itself.

## Make it a dedicated screen

The app does these things on its own:

- Opens when the TV box starts, and after the app is updated.
- Keeps the screen on and Wi-Fi awake while the dashboard is showing.
- Retries every 10 seconds if the server is down or restarting, and shows what's wrong.
- Brings the dashboard back within a few seconds if someone presses **Home** or something else takes over the screen. Amazon's home screen may flash for a moment first.

Fire OS does not let any app replace Amazon's home screen, so the app puts itself back on top instead. That works without rooting or any special tools.

Two settings help a dedicated screen:

1. **Settings → Display & Sounds → Screensaver → Start time → Never.**
2. If the TV turns off the stick, check **Settings → Display & Sounds → HDMI CEC Device Control** and **Settings → Equipment Control**. Menu names vary.

### Getting to Amazon's menus when you need them

Press **Menu** on the remote to open the app's setup screen. It has two buttons for this:

- **Fire TV settings** opens the system settings.
- **Amazon home (10 min)** opens Amazon's home screen and stops the app from taking over for 10 minutes, then it resumes.

### Making an old stick faster

An old stick has very little memory, so a dedicated screen runs best when nothing else is installed.

1. **Settings → Applications → Manage Installed Applications.** Uninstall every app you don't use. Fire OS won't let you disable its built-in Amazon apps without root, but you can remove the ones you installed.
2. Keep **Downloader** until you've finished installing and updating, then remove it too if you like.
3. Optionally turn off the system animations from a computer (see below), which makes menus snappier.

## Install from a computer instead

If you have a computer on the same network, `adb` is quicker than typing on the remote.

1. On the Fire TV, turn on **ADB debugging** in **Developer options** and find its address under **Settings → My Fire TV → About → Network**.
2. On your computer, with [Android platform-tools](https://developer.android.com/tools/releases/platform-tools) installed:

```
adb connect FIRE-TV-ADDRESS:5555
adb install family-dashboard-display.apk
adb shell am start -n app.familydashboard.display/.MainActivity --es url "http://your-server:8080/tv#k=your-key"
```

3. Accept the **Allow USB debugging?** prompt on the TV the first time you connect.

To turn off animations:

```
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
```

## Tested devices

This list says what has really been tried. It is not a promise about anything else. If you try a device, please open an issue with the model, the software version and what happened.

| Device | Software | Status |
| --- | --- | --- |
| Amazon Fire TV (model code AFTT) | Fire OS 5.2.9.5 (Android 5.1) | **Tested.** Install with `adb`, setup screen, the dashboard page, start after an update and after a restart, Home button returning to the dashboard, Back and Menu keys, 10-minute escape to Amazon home. The arrow keys and OK are verified in a desktop browser, not yet confirmed with the physical remote. **Not yet tried:** installing through Downloader (the steps above follow Downloader's documented behavior). |
| Other Fire TV sticks, boxes and Cubes on Fire OS 5 and 6 | Fire OS 5 to 6 | Not tested. Expected to work like the device above. |
| Fire TV on Fire OS 7 and 8 | Android 9 and 11 | Not tested. Android limits apps that start themselves in the background on newer versions, so the Home button return may behave differently. |
| Fire TV Stick 4K, 4K Max and newer | Fire OS 6 and later | Not tested. |
| Android TV and Google TV (Chromecast with Google TV, Shield, TV sets) | Android 7 and later | Not tested. The app installs like any Android app. Its Home-button return is written for Fire OS and may not be needed. |
| Fire tablets | Fire OS 5 and later | Not tested. The Tablet companion page is the better fit. |

## Troubleshooting

**"That TV key isn't right."** The server answered but did not accept the key. Make a new key under **On the TV** in settings and set it again from the app's setup screen.

**"Can't reach the dashboard."** The Fire TV can't reach the server. Check that the server is running, that the address is right, and that the Fire TV is on the same network. The app tries again every 10 seconds.

**The Home button shows Amazon's home screen for a few seconds.** That's expected. The app brings the dashboard back on its own. If it never comes back, make sure you have saved an address (the app only takes over once one is set), and that you haven't used **Amazon home (10 min)** in the last ten minutes.

**I want to leave the dashboard.** Press **Menu** and choose **Fire TV settings** or **Amazon home (10 min)**.

**The page looks too big, too small or zoomed in.** Update to the latest server and app first. Fire TVs report a smaller page size than their screen resolution, and older versions could pick the wrong size while the page was loading. If it still looks wrong, open setup (Menu) and read the "Page sees" line at the bottom. A correct screen looks like `960x540 @2x, ... scale(0.5)`. Report that line with your device model.

**The stick is slow or the page stutters.** Remove other apps, turn off animations, and keep the stick cool. Fire TV sticks from 2014 to 2016 have very little memory.

**A screenshot taken with `adb` is black.** That is a Fire OS 5 limitation and not a problem with the app.

## Updating and removing

**Update:** repeat step 3 of the install with the new file. It installs over the old version and keeps your saved address. Releases are signed with the same key, so no uninstall is needed.

**Remove:** **Settings → Applications → Manage Installed Applications → Dashboard Display → Uninstall.** Amazon's home screen is never changed, so nothing else needs undoing.

## What the app does and doesn't do

- It talks only to your own server. It has no analytics, ads or accounts.
- It asks for network access, to keep the screen and Wi-Fi awake, to start at boot, and to run a small background service that keeps the dashboard on top.
- It does not read what is on other screens or what you press when it is not in front.
- The source code is in the [`android`](../android) folder. See its README to build your own copy.
