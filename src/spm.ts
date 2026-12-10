import fs from 'node:fs';
import path from 'node:path';
import { execa } from 'execa';
import * as p from '@clack/prompts';
import { formatCommandError, isCommandAvailable } from './packageManager.js';
import { reactNativeMinor } from './reanimated.js';
import { reportError } from './errorReport.js';
import { spinner } from './theme.js';

/** RN 0.89 ships an opt-in Swift Package Manager setup (`npx react-native spm`) beside CocoaPods. */
export const MIN_SPM_REACT_NATIVE_MINOR = 89;

export function reactNativeSupportsSpm(version: string): boolean {
  const minor = reactNativeMinor(version);
  return minor !== undefined && minor >= MIN_SPM_REACT_NATIVE_MINOR;
}

/** Reads the generated project's react-native version, so it also works when none was picked. */
export function projectSupportsSpm(projectDir: string): boolean {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf8'));
    return reactNativeSupportsSpm(pkg.dependencies?.['react-native'] ?? '');
  } catch {
    return false;
  }
}

/**
 * React Native's SPM setup links every native library's folder, sources
 * included, under ios/build/generated/autolinking/libs/ — keep tsc out of it
 * (the template's .eslintignore does the same for ESLint).
 */
export function excludeSpmBuildFromTsconfig(projectDir: string) {
  const tsconfigPath = path.join(projectDir, 'tsconfig.json');
  try {
    const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf8'));
    tsconfig.exclude = [...(tsconfig.exclude ?? []), 'ios/build'];
    fs.writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2) + '\n');
  } catch {
    p.log.warn("Could not add ios/build to tsconfig.json's exclude list — add it yourself, or tsc will check library sources there.");
  }
}

/** The steps setupSpm runs, for printing when it couldn't. */
export const MANUAL_SPM_STEPS = [
  'node scripts/spm-overrides.js save  # Package.swift for libraries without one',
  'npx react-native spm add --deintegrate',
];

/**
 * Moves a freshly installed rn-cli project from CocoaPods to SPM. Needs
 * node_modules: both steps run React Native's own scripts. Returns false (after
 * saying why) when it couldn't, so the caller prints MANUAL_SPM_STEPS instead.
 */
export async function setupSpm(projectDir: string, label: string): Promise<boolean> {
  if (process.platform !== 'darwin') {
    p.log.warn('Swift Package Manager setup needs macOS (CocoaPods and Xcode) — skipping it.');
    return false;
  }

  const s = spinner();
  s.start(`Setting up Swift Package Manager in ${label}`);
  try {
    // `spm add` stops at the first library without a Package.swift, so
    // generate and fix those first. See the script's own comments.
    await execa('node', ['scripts/spm-overrides.js', 'save'], { cwd: projectDir, all: true });

    // The template's Xcode project is CocoaPods-integrated even before the
    // first `pod install`, so `add` needs --deintegrate, which runs `pod`.
    // Without a global one, use the Gemfile's CocoaPods.
    const viaBundler = !(await isCommandAvailable('pod'));
    if (viaBundler) await execa('bundle', ['install'], { cwd: projectDir, all: true });
    const add = ['npx', 'react-native', 'spm', 'add', '--deintegrate'];
    const [cmd, ...args] = viaBundler ? ['bundle', 'exec', ...add] : add;
    await execa(cmd, args, { cwd: projectDir, all: true });

    s.stop(`Swift Package Manager set up in ${label}`);
    return true;
  } catch (err) {
    s.stop(`Swift Package Manager setup failed in ${label}`);
    p.log.error(formatCommandError(err));
    await reportError(err, `SPM setup in ${label}`);
    process.exitCode = 1;
    return false;
  }
}
