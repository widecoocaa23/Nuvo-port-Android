# Android port

Nuvo's Android app uses Capacitor to host the existing React interface. The native Android app starts the Rust server as a JNI library and connects to it through a loopback-only HTTP listener.

## Current status

- The Android core has been built for `arm64-v8a` and `x86_64`.
- Debug and release APK builds have succeeded. The debug APK is signed with the Android debug key; the release APK is unsigned.
- The debug APK has been installed successfully on the connected Android device.
- Capacitor's native HTTP fetch patch is enabled so Android catalog searches are not blocked by WebView CORS.
- Android artwork uses native HTTP for the existing allowlisted image CDNs, then displays the result through a local blob URL.
- Android plays media elements directly without Web Audio or cross-origin mode, avoiding WebView CORS failures on remote audio streams.
- Android support is not yet feature-complete; see [Known limitations](#known-limitations).

## Build on Windows

Required tools:

- Node.js 22+ and pnpm
- Stable Rust and `cargo-ndk`
- JDK 21
- Android SDK Platform 37, Build Tools 37, and the Android NDK
- MSYS2 with `perl`, `make`, and `sh` available in `usr\bin`

The core build helper uses `C:\msys64` by default. Set `MSYS2_ROOT` if MSYS2 is installed elsewhere. Set `ANDROID_SDK_ROOT` if the SDK is not under `%LOCALAPPDATA%\Android\Sdk`.

From the project root, run:

```powershell
pnpm install
pnpm android:core
pnpm android:sync
Push-Location android
.\gradlew.bat assembleDebug
Pop-Location
```

The debug APK is generated at:

```text
android\app\build\outputs\apk\debug\app-debug.apk
```

Alternatively, `pnpm android:run` builds the Android core and web assets, synchronizes Capacitor, and runs the app on a connected device or emulator.

## Install and launch on a device

Enable USB debugging, connect and unlock the phone, then check that ADB sees it:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
$apk = "$PWD\android\app\build\outputs\apk\debug\app-debug.apk"
& $adb devices
```

Install the debug APK and approve the installation prompt on the phone:

```powershell
& $adb install -r $apk
```

Only after ADB reports `Success`, launch the app:

```powershell
& $adb shell am start -n quest.nuvo.Nuvo/.MainActivity
```

On Xiaomi devices, if installation is blocked or canceled, check **Settings → Additional settings → Developer options** for **Install via USB** and, if present, **USB debugging (Security settings)**. Keep the phone unlocked and approve the installation prompt. Do not disable device security globally.

`INSTALL_FAILED_USER_RESTRICTED` means Android or the device vendor blocked or canceled the installation. An `Activity class ... does not exist` error after that is expected: the app was not installed, so there is no activity to launch.

## Known limitations

- Music import still needs Android document-picker (SAF) support.
- Background playback needs an Android foreground media service and lock-screen controls.
- The Android YouTube worker is not implemented.
- Android's direct playback path does not support Web Audio effects, spectrum analysis, or gapless/crossfade transitions.
- The master key is stored in app-private storage, not Android Keystore.

The Android host and core build are in place, but these gaps mean the port should not yet be considered feature-complete or production-ready.
