# Dashboard Display (Android and Fire TV app)

A tiny full-screen app that shows the dashboard's screen page on a Fire TV, an Android TV or another Android device. It needs no libraries and the APK is about 150 KB.

To install the finished app on a TV, follow [the Fire TV guide](../docs/FIRE-TV.md). This page is for building it yourself.

## What it does

- Shows your dashboard full screen and keeps the screen and Wi-Fi awake.
- Opens at boot and after an update.
- Retries every 10 seconds when the server is unreachable.
- Brings the dashboard back if Home is pressed or something else takes over (Fire OS does not allow replacing Amazon's home screen, so a small background service does this).
- Passes the remote's arrow keys, OK and Back to the dashboard page, which handles them.
- Keeps the address in the app's private storage; nothing leaves the device except requests to your server.

## Build

You need a JDK 17 and the Android SDK (platform 34 and build-tools 34.0.0). Then:

```
cd android
export JAVA_HOME=/path/to/jdk17
export ANDROID_HOME=/path/to/android/sdk
./gradlew assembleRelease
```

The APK is written to `app/build/outputs/apk/release/app-release.apk`.

It targets Fire OS 5 and newer (`minSdk` 22). `targetSdk` is deliberately 30, because the app is installed directly and a lower target avoids background-start rules that don't help a wall display.

### Signing

Without any setup the build is signed with a local debug key. That is fine for your own devices. To sign with your own key, set these before building:

```
export FD_KEYSTORE=/path/to/your.keystore
export FD_KEYSTORE_PASSWORD=...
export FD_KEY_ALIAS=...
export FD_KEY_PASSWORD=...
```

Install every update with the same key. Android will not install an update signed with a different key over an existing install.

## Set an address without typing on the remote

```
adb shell am start -n app.familydashboard.display/.MainActivity --es url "http://your-server:8080/tv#k=your-key"
```

## Files

| File | Purpose |
| --- | --- |
| `MainActivity.java` | The full-screen web view, retries, Back and Menu handling |
| `SetupActivity.java` | Address entry and device information |
| `HomeKeyService.java` | Keeps the dashboard on top; restarts itself |
| `BootReceiver.java` | Opens the app after a restart or update |
| `Config.java` | Stores the address |
