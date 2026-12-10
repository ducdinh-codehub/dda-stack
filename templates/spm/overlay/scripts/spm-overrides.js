/**
 * Swift Package Manager support for native libraries that don't ship a
 * Package.swift (e.g. @react-native-async-storage/async-storage).
 *
 *   node scripts/spm-overrides.js save   Generate them with `react-native spm scaffold`,
 *                                        fix known scaffold problems, and save them to
 *                                        ios/spm-overrides/. Commit that folder.
 *   node scripts/spm-overrides.js        Copy the saved files back into node_modules.
 *                                        Runs as postinstall: every install resets them.
 *
 * Run `save` again after upgrading a library listed in ios/spm-overrides/overrides.json,
 * or after adding one that SPM reports as missing a Package.swift.
 */
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const overridesDir = path.join(root, 'ios', 'spm-overrides');
const manifestPath = path.join(overridesDir, 'overrides.json');
const SCAFFOLD_MARKER = 'AUTO-SCAFFOLDED by react-native spm scaffold';
// What `spm scaffold` writes next to a library's package.json. It also adds a
// `swiftpmConfig` name there, but SPM reads the name from Package.swift too.
const SCAFFOLD_FILES = ['Package.swift', 'react-native-spm-prefix.h'];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function libraryDir(name) {
  return path.join(root, 'node_modules', name);
}

function restore() {
  if (!fs.existsSync(manifestPath)) return;
  for (const [name, saved] of Object.entries(readJson(manifestPath))) {
    const dir = libraryDir(name);
    if (!fs.existsSync(dir)) continue;
    const { version } = readJson(path.join(dir, 'package.json'));
    if (version !== saved.version) {
      console.warn(
        `[spm-overrides] ${name} is now ${version}, but ios/spm-overrides was saved for ${saved.version}. ` +
          'Run: node scripts/spm-overrides.js save',
      );
      continue;
    }
    for (const file of saved.files) {
      fs.copyFileSync(path.join(overridesDir, name, file), path.join(dir, file));
    }
  }
}

/**
 * Fixes for what React Native 0.89's scaffold gets wrong. Each one only
 * applies while the generated text still matches, so a fixed scaffold is left alone.
 */
function fixPackageSwift(source, dir) {
  let fixed = source;

  // CocoaPods adds this to every library; without it folly's headers include
  // folly/coro/Coroutine.h, which React Native doesn't ship.
  if (!fixed.includes('FOLLY_CFG_NO_COROUTINES')) {
    fixed = fixed.replace('"-DFOLLY_NO_CONFIG", ', '"-DFOLLY_NO_CONFIG", "-DFOLLY_CFG_NO_COROUTINES=1", ');
  }

  // A header named after the target in publicHeadersPath makes SwiftPM treat it
  // as the umbrella header, and then any folder next to it (e.g. a leftover
  // .xcodeproj) fails with "invalid header layout". Renaming the target avoids
  // that; the product, which is what the app links, keeps its name.
  const target = /\.target\(\s*name: "([^"]+)"/.exec(fixed)?.[1];
  const headers = /publicHeadersPath: "([^"]+)"/.exec(fixed)?.[1];
  if (target && headers) {
    const headersDir = path.join(dir, headers);
    const hasFolders =
      fs.existsSync(headersDir) &&
      fs.readdirSync(headersDir, { withFileTypes: true }).some(entry => entry.isDirectory());
    if (hasFolders && fs.existsSync(path.join(headersDir, `${target}.h`))) {
      const renamed = `${target}SPM`;
      fixed = fixed
        .replace(`targets: ["${target}"]`, `targets: ["${renamed}"]`)
        .replace(/(\.target\(\s*name: )"[^"]+"/, `$1"${renamed}"`);
    }
  }
  return fixed;
}

function save() {
  // Generates a Package.swift for every linked library that lacks one. It can
  // exit non-zero after writing them (e.g. on a project still using CocoaPods),
  // so the files are checked below instead.
  spawnSync('npx', ['react-native', 'spm', 'scaffold'], { cwd: root, stdio: 'inherit' });

  const { dependencies = {} } = readJson(path.join(root, 'package.json'));
  const manifest = {};
  for (const name of Object.keys(dependencies)) {
    const dir = libraryDir(name);
    const packageSwift = path.join(dir, 'Package.swift');
    if (!fs.existsSync(packageSwift)) continue;
    const source = fs.readFileSync(packageSwift, 'utf8');
    if (!source.includes(SCAFFOLD_MARKER)) continue;

    fs.writeFileSync(packageSwift, fixPackageSwift(source, dir));
    const files = SCAFFOLD_FILES.filter(file => fs.existsSync(path.join(dir, file)));
    fs.mkdirSync(path.join(overridesDir, name), { recursive: true });
    for (const file of files) {
      fs.copyFileSync(path.join(dir, file), path.join(overridesDir, name, file));
    }
    manifest[name] = { version: readJson(path.join(dir, 'package.json')).version, files };
    console.log(`[spm-overrides] Saved ${name}`);
  }

  fs.mkdirSync(overridesDir, { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

if (process.argv[2] === 'save') {
  save();
} else {
  restore();
}
