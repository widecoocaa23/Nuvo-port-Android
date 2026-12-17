import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const core = path.join(root, "core");
const output = path.join(root, "android", "app", "src", "main", "jniLibs");
const env = { ...process.env };

if (process.platform === "win32") {
  const msysRoot = env.MSYS2_ROOT || "C:\\msys64";
  const msysBin = path.join(msysRoot, "usr", "bin");
  const missingTools = ["perl.exe", "make.exe", "sh.exe"].filter((tool) => !existsSync(path.join(msysBin, tool)));
  if (missingTools.length) {
    console.error(`Android core builds on Windows require MSYS2 tools: ${missingTools.join(", ")}. Set MSYS2_ROOT if MSYS2 is not installed at ${msysRoot}.`);
    process.exit(1);
  }
  env.MSYSTEM ||= "MSYS";
  env.PATH = `${msysBin}${path.delimiter}${env.PATH || ""}`;

  const sdkRoot = env.ANDROID_SDK_ROOT || env.ANDROID_HOME || path.join(env.LOCALAPPDATA || "", "Android", "Sdk");
  if (!existsSync(path.join(sdkRoot, "ndk"))) {
    console.error(`Android NDK directory was not found under ${sdkRoot}. Set ANDROID_SDK_ROOT to the Android SDK.`);
    process.exit(1);
  }
  env.ANDROID_HOME ||= sdkRoot;
  env.ANDROID_SDK_ROOT ||= sdkRoot;
}

const result = spawnSync("cargo", ["ndk", "-t", "arm64-v8a", "-t", "x86_64", "-P", "26", "-o", output, "build", "--release", "-p", "nuvo-server", "--lib"], {
  cwd: core,
  env,
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
