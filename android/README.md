# Android

The Android project wraps the existing React renderer with Capacitor. The native entry point is `app/src/main/java/quest/nuvo/Nuvo/MainActivity.java`; native-to-web runtime capabilities belong in `NuvoRuntimePlugin`.

## Build and run

Requirements: Node.js 22+, pnpm, stable Rust, `cargo-ndk`, JDK 21, Android SDK Platform 37, and the Android NDK.

On Windows, also install MSYS2 with its `perl`, `make`, and `sh` packages. The Android core build configures `cargo-ndk` for MSYS2 automatically; set `MSYS2_ROOT` if MSYS2 is not installed at `C:\msys64`.

The Capacitor packages are MIT-licensed: `@capacitor/core` provides the web/native bridge, `@capacitor/android` supplies the Android runtime, and `@capacitor/cli` generates and synchronizes the native project. The Android-only `jni` Rust crate is dual-licensed MIT/Apache-2.0 and exposes the core startup entry point.

    pnpm install
    pnpm android:core
    pnpm android:sync
    pnpm android:open

Run the `app` configuration from Android Studio, or use `pnpm android:run` with an attached device or emulator. The Android core build currently targets arm64 and x86_64.

## Current scope

The host starts the Rust core as an Android shared library and exposes it on a loopback-only HTTP listener. Android requests use a random per-install token in the URL path, and the Android build's content security policy only permits that fixed loopback port. The token is stored in app-private preferences; app backups are disabled.

The core currently stores its master key in app-private storage; this is not equivalent to Android Keystore protection. This is not yet a feature-complete Android port: the UI still needs Android document-picker support for music imports, a foreground media service and lock-screen controls, and an Android YouTube worker. The core library build and APK still need validation on a machine with the Android toolchain.
