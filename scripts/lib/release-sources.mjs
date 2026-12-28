import { readFile } from "node:fs/promises";
import { join } from "node:path";

export function releaseChannel(version, tag = `v${version}`) {
  const parsed = /^(\d+\.\d+\.\d+)(-preview\.[1-9]\d*)?$/.exec(version);
  if (!parsed || tag !== `v${version}`) throw Error("发布标签与应用版本不一致");
  return { preview: !!parsed[2], base: parsed[1] };
}

export async function readReleaseSources(root = process.cwd()) {
  const read = (path) => readFile(join(root, path), "utf8");
  const [
    packageSource,
    packageLockSource,
    tauriSource,
    cargoSource,
    cargoLockSource,
    iosSource,
    historySource,
  ] = await Promise.all([
    read("package.json"),
    read("package-lock.json"),
    read("src-tauri/tauri.conf.json"),
    read("src-tauri/Cargo.toml"),
    read("src-tauri/Cargo.lock"),
    read("ios-native/project.yml"),
    read("src/client/releases.json"),
  ]);
  const packageLock = JSON.parse(packageLockSource);
  return {
    version: JSON.parse(packageSource).version,
    packageLock: {
      version: packageLock.version,
      rootVersion: packageLock.packages?.[""]?.version,
    },
    tauri: { version: JSON.parse(tauriSource).version },
    cargo: { version: cargoSource.match(/^version\s*=\s*"([^"]+)"/m)?.[1] },
    cargoLock: cargoLockSource.match(
      /\[\[package\]\]\s+name = "onlinebg-client"\s+version = "([^"]+)"/,
    )?.[1],
    ios: {
      version: iosSource.match(/CFBundleShortVersionString:\s*"([^"]+)"/)?.[1],
    },
    releases: JSON.parse(historySource).map((entry) => entry.version),
  };
}

export function releaseVersionMismatches(sources) {
  const mismatches = [];
  if (sources.tauri.version !== "../package.json")
    mismatches.push({
      source: "src-tauri/tauri.conf.json",
      message: "tauri.conf.json 的 version 应指向 ../package.json",
    });
  if (
    sources.packageLock.version !== sources.version ||
    sources.packageLock.rootVersion !== sources.version
  )
    mismatches.push({
      source: "package-lock.json",
      message: `package-lock.json 版本 ${sources.packageLock.version ?? "缺失"}/${sources.packageLock.rootVersion ?? "缺失"} 与 package.json 的 ${sources.version} 不一致`,
    });
  if (sources.cargo.version !== sources.version)
    mismatches.push({
      source: "src-tauri/Cargo.toml",
      message: `Cargo 版本 ${sources.cargo.version ?? "缺失"} 与 package.json 的 ${sources.version} 不一致`,
    });
  if (sources.cargoLock !== sources.version)
    mismatches.push({
      source: "src-tauri/Cargo.lock",
      message: `Cargo.lock 版本 ${sources.cargoLock ?? "缺失"} 与 package.json 的 ${sources.version} 不一致`,
    });
  if (!releaseChannel(sources.version).preview && sources.ios.version !== sources.version)
    mismatches.push({
      source: "ios-native/project.yml",
      message: `iOS 短版本 ${sources.ios.version ?? "缺失"} 与 package.json 的 ${sources.version} 不一致`,
    });
  if (!sources.releases.includes(sources.version))
    mismatches.push({
      source: "src/client/releases.json",
      message: `缺少 package.json 版本 ${sources.version} 的更新记录`,
    });
  return mismatches;
}
