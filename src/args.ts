import { parseArgs } from 'node:util';
import type { PackageManager } from './packageManager.js';
import type { ExpoRouter, Framework, StateManagement } from './prompts.js';
import { cliVersion } from './version.js';
import { parseKeychainKeys, parseKeychainValues } from './keychain.js';
import { AI_FEATURES, type AiFeature } from './rnEasyAi.js';

/**
 * Everything the interactive prompts ask for can also be passed as a flag, so
 * the CLI can run unattended (CI, scripts, AI agents). A flag always wins over
 * its prompt; with --yes, anything not passed takes the prompt's default
 * instead of being asked.
 */
export interface CliOptions {
  projectName?: string;
  framework?: Framework;
  packageManager?: PackageManager;
  stateManagement?: StateManagement;
  expoRouter?: ExpoRouter;
  reactNativeVersion?: string;
  expoSdk?: number;
  repackVersion?: string;
  useReactotron?: boolean;
  useNativewind?: boolean;
  useKeychain?: boolean;
  keychainKeys?: string[];
  /** From --keychain-value key=value; checked against the keys in prompts.ts. */
  keychainValues?: Record<string, string>;
  useRustModule?: boolean;
  useSpm?: boolean;
  /** From --ai <list> / --no-ai (empty). */
  aiFeatures?: AiFeature[];
  install?: boolean;
  scan?: boolean;
  yes: boolean;
}

const FRAMEWORKS: Framework[] = ['rn-cli', 'expo', 'superapp', 'expo-superapp'];
const PACKAGE_MANAGERS: PackageManager[] = ['npm', 'yarn', 'pnpm', 'bun'];
const STATE_MANAGEMENTS: StateManagement[] = ['none', 'zustand', 'redux-toolkit'];
const EXPO_ROUTERS: ExpoRouter[] = ['expo-router', 'react-navigation'];

const HELP = `Usage: create-dda-stack [project-name] [options]
       create-dda-stack add-miniapp [name] [options]   (see add-miniapp --help)
       create-dda-stack check [app-dir]                (see check --help)

Options:
  --stack <stack>        rn-cli | expo | superapp | expo-superapp
  --pm <pm>              npm | yarn | pnpm | bun
  --state <lib>          none | zustand | redux-toolkit
  --router <router>      expo-router | react-navigation (expo only)
  --rn <version>         React Native version (rn-cli only), e.g. 0.87.1
  --expo-sdk <number>    Expo SDK (expo and expo-superapp), e.g. 57
  --repack <version>     Re.Pack version (superapp only), e.g. 5.4.0
  --[no-]reactotron      Add Reactotron
  --[no-]nativewind      Add NativeWind (rn-cli and expo only)
  --[no-]keychain        Add react-native-keychain with a typed secure storage helper
  --keychain-keys <list> Comma-separated keys for it, e.g. auth_token,refresh_token
  --keychain-value <k=v> Starting value for a key, saved to .env (repeatable).
                         Ends up in the JS bundle and your shell history — dev/test only
  --[no-]rust-module     Add a local Expo module written in Rust (expo and expo-superapp)
  --[no-]spm             iOS with Swift Package Manager instead of CocoaPods (rn-cli, RN 0.89+)
  --ai <list>            Add rn-easy-ai on-device AI demos (expo only): all, or any of
                         tts, stt, detection, llm, e.g. --ai tts,llm. --no-ai for none
  --[no-]install         Install dependencies after scaffolding
  --[no-]scan            Scan the new project for App Store / Play rejection risks
  -y, --yes              Use defaults for anything not passed instead of asking
  -h, --help             Show this help
  -v, --version          Show the version

Stacks:
  superapp               React Native CLI host + sub-app (Re.Pack + Module Federation)
  expo-superapp          Expo host + sub-app (Re.Pack + Module Federation), Expo SDK 56+

Example:
  npm create dda-stack@latest my-app -- --stack expo --state zustand --pm pnpm --yes`;

export class CliArgsError extends Error {}

function oneOf<T extends string>(flag: string, value: string | undefined, allowed: readonly T[]): T | undefined {
  if (value === undefined) return undefined;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new CliArgsError(`--${flag} must be one of: ${allowed.join(', ')} (got "${value}")`);
  }
  return value as T;
}

/** `--x` / `--no-x` pair -> true / false / undefined (not passed). */
function toggle(flag: string, on: boolean | undefined, off: boolean | undefined): boolean | undefined {
  if (on && off) throw new CliArgsError(`--${flag} and --no-${flag} can't both be passed`);
  if (on) return true;
  if (off) return false;
  return undefined;
}

function parseAiFeatures(value: string): AiFeature[] {
  const known = AI_FEATURES.map(feature => feature.value);
  if (value.trim() === 'all') return known;
  const features = value.split(',').map(feature => feature.trim()).filter(Boolean);
  const unknown = features.find(feature => !(known as string[]).includes(feature));
  if (unknown !== undefined || features.length === 0) {
    throw new CliArgsError(`--ai takes all, or a comma-separated list of: ${known.join(', ')} (got "${value}")`);
  }
  // In the order they're listed on the AI tab.
  return known.filter(feature => features.includes(feature));
}

export function parseCliArgs(argv: string[]): CliOptions {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        stack: { type: 'string' },
        pm: { type: 'string' },
        state: { type: 'string' },
        router: { type: 'string' },
        rn: { type: 'string' },
        'expo-sdk': { type: 'string' },
        repack: { type: 'string' },
        // util.parseArgs only learned `--no-` negation in Node 22.4, and this
        // CLI supports Node 18 — so each negation is declared explicitly.
        reactotron: { type: 'boolean' },
        'no-reactotron': { type: 'boolean' },
        nativewind: { type: 'boolean' },
        'no-nativewind': { type: 'boolean' },
        keychain: { type: 'boolean' },
        'no-keychain': { type: 'boolean' },
        'keychain-keys': { type: 'string' },
        'keychain-value': { type: 'string', multiple: true },
        'rust-module': { type: 'boolean' },
        'no-rust-module': { type: 'boolean' },
        spm: { type: 'boolean' },
        'no-spm': { type: 'boolean' },
        ai: { type: 'string' },
        'no-ai': { type: 'boolean' },
        install: { type: 'boolean' },
        'no-install': { type: 'boolean' },
        scan: { type: 'boolean' },
        'no-scan': { type: 'boolean' },
        yes: { type: 'boolean', short: 'y' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (err) {
    throw new CliArgsError(`${(err as Error).message}\n\n${HELP}`);
  }
  const { values, positionals } = parsed;

  if (values.help) {
    console.log(HELP);
    process.exit(0);
  }
  if (values.version) {
    console.log(cliVersion);
    process.exit(0);
  }
  if (positionals.length > 1) {
    throw new CliArgsError(`Expected at most one project name, got: ${positionals.join(' ')}`);
  }

  const framework = oneOf('stack', values.stack, FRAMEWORKS);

  let expoSdk: number | undefined;
  if (values['expo-sdk'] !== undefined) {
    expoSdk = Number(values['expo-sdk']);
    if (!Number.isInteger(expoSdk)) {
      throw new CliArgsError(`--expo-sdk must be a whole number, e.g. 57 (got "${values['expo-sdk']}")`);
    }
  }

  // Each version flag only makes sense for one stack — reject rather than
  // silently ignore it, so a typo'd --stack doesn't produce a surprise project.
  const stackOnly: Array<[string, unknown, Framework[]]> = [
    ['rn', values.rn, ['rn-cli']],
    ['expo-sdk', values['expo-sdk'], ['expo', 'expo-superapp']],
    ['repack', values.repack, ['superapp']],
    ['router', values.router, ['expo']],
  ];
  for (const [flag, value, only] of stackOnly) {
    if (value === undefined) continue;
    const stacks = only.map(stack => `--stack ${stack}`).join(' or ');
    if (!framework) throw new CliArgsError(`--${flag} needs ${stacks}`);
    if (!only.includes(framework)) throw new CliArgsError(`--${flag} only applies to ${stacks}`);
  }

  const useNativewind = toggle('nativewind', values.nativewind, values['no-nativewind']);
  if (useNativewind && (framework === 'superapp' || framework === 'expo-superapp')) {
    // Re.Pack bundles with Rspack, not Metro, so NativeWind's Metro plugin can't apply.
    throw new CliArgsError(`--nativewind is not supported for --stack ${framework}`);
  }

  const useRustModule = toggle('rust-module', values['rust-module'], values['no-rust-module']);
  if (useRustModule && framework !== 'expo' && framework !== 'expo-superapp') {
    // The module's Swift/Kotlin side is an Expo Module, which needs expo-modules-core.
    throw new CliArgsError('--rust-module needs --stack expo or --stack expo-superapp');
  }

  const useSpm = toggle('spm', values.spm, values['no-spm']);
  if (useSpm && framework !== 'rn-cli') {
    // Superapp hosts stay on CocoaPods (Re.Pack isn't known to work under SPM), and Expo has its own prebuild.
    throw new CliArgsError('--spm needs --stack rn-cli');
  }

  let aiFeatures: AiFeature[] | undefined;
  if (values.ai !== undefined) {
    if (values['no-ai']) throw new CliArgsError("--ai and --no-ai can't both be passed");
    // A bare RN CLI project would need install-expo-modules, which doesn't support React Native 0.88+ yet.
    if (framework !== 'expo') throw new CliArgsError('--ai needs --stack expo');
    aiFeatures = parseAiFeatures(values.ai);
  } else if (values['no-ai']) {
    aiFeatures = [];
  }

  let useKeychain = toggle('keychain', values.keychain, values['no-keychain']);
  let keychainKeys: string[] | undefined;
  if (values['keychain-keys'] !== undefined) {
    if (useKeychain === false) throw new CliArgsError("--keychain-keys can't be used with --no-keychain");
    const parsed = parseKeychainKeys(values['keychain-keys']);
    if ('error' in parsed) throw new CliArgsError(`--keychain-keys: ${parsed.error}`);
    keychainKeys = parsed.keys;
    // Passing keys is asking for the keychain.
    useKeychain = true;
  }
  let keychainValues: Record<string, string> | undefined;
  if (values['keychain-value'] !== undefined) {
    if (useKeychain === false) throw new CliArgsError("--keychain-value can't be used with --no-keychain");
    const parsed = parseKeychainValues(values['keychain-value']);
    if ('error' in parsed) throw new CliArgsError(`--keychain-value: ${parsed.error}`);
    keychainValues = parsed.values;
    useKeychain = true;
  }

  const options: CliOptions = {
    projectName: positionals[0],
    framework,
    packageManager: oneOf('pm', values.pm, PACKAGE_MANAGERS),
    stateManagement: oneOf('state', values.state, STATE_MANAGEMENTS),
    expoRouter: oneOf('router', values.router, EXPO_ROUTERS),
    reactNativeVersion: values.rn?.trim(),
    expoSdk,
    repackVersion: values.repack,
    useReactotron: toggle('reactotron', values.reactotron, values['no-reactotron']),
    useNativewind,
    useKeychain,
    keychainKeys,
    keychainValues,
    useRustModule,
    useSpm,
    aiFeatures,
    install: toggle('install', values.install, values['no-install']),
    scan: toggle('scan', values.scan, values['no-scan']),
    yes: values.yes ?? false,
  };

  if (options.yes && !options.projectName) {
    throw new CliArgsError('--yes needs a project name, e.g. create-dda-stack my-app --yes');
  }
  return options;
}
