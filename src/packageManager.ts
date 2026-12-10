import { execa } from 'execa';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as p from '@clack/prompts';
import { question, spinner } from './theme.js';

export type PackageManager = 'npm' | 'yarn' | 'pnpm' | 'bun';

const PACKAGE_MANAGERS: PackageManager[] = ['npm', 'yarn', 'pnpm', 'bun'];

/**
 * npm_config_user_agent looks like "pnpm/9.1.0 npm/? node/v20.11.0 darwin x64"
 * when the CLI was invoked via `pnpm create ...` / `yarn create ...` / etc.
 */
export function detectPackageManager(): PackageManager {
  const userAgent = process.env.npm_config_user_agent ?? '';
  const match = PACKAGE_MANAGERS.find(pm => userAgent.startsWith(pm));
  return match ?? 'npm';
}

const INSTALL_ARGS: Record<PackageManager, string[]> = {
  npm: ['install'],
  yarn: [],
  pnpm: ['install'],
  bun: ['install'],
};

const DLX_PREFIX: Record<PackageManager, string[]> = {
  npm: ['npx', '--yes'],
  yarn: ['yarn', 'dlx'],
  pnpm: ['pnpm', 'dlx'],
  bun: ['bunx'],
};

// Both of these capture output instead of streaming it to the terminal (execa's
// default `stdio`) — the underlying tools are noisy (banners, progress bars,
// dependency listings) and none of that is interactive input we'd need to relay.
// On failure the caller can still surface `err.all` for debugging.

// Corepack refuses to run yarn/pnpm when an ancestor package.json pins a
// different one via "packageManager" (e.g. a company monorepo). The user picked
// this package manager for the new project, so let it run. Only for installs:
// by then the project is its own root (see the yarn.lock below), so nothing
// reaches the ancestor. Don't add it to runDlx — the RN CLI's own yarn calls
// would then climb up and rewrite the ancestor's package.json.
const COREPACK_ENV = { COREPACK_ENABLE_STRICT: '0' };

/**
 * Yarn 4.18+ quarantines any version published less than a day ago
 * (npmMinimalAgeGate, YN0016). The RN template pins react-native and its
 * @react-native/* packages to exact versions, so for the first day after every
 * RN release both the RN CLI's own `yarn add @react-native-community/template@x`
 * and our install fail outright. Exempt just those packages; everything else
 * keeps the age gate. Older yarns (e.g. the 3.6.4 the RN template pins) reject
 * unknown YARN_* settings, so only pass it to a yarn in `cwd` that knows it.
 */
export async function yarnAgeGateEnv(cwd: string): Promise<Record<string, string>> {
  try {
    await execa('yarn', ['config', 'get', 'npmPreapprovedPackages'], { cwd, env: COREPACK_ENV });
    return { YARN_NPM_PREAPPROVED_PACKAGES: 'react-native,@react-native/*,@react-native-community/*' };
  } catch {
    return {};
  }
}

export async function installDependencies(projectDir: string, pm: PackageManager) {
  if (pm === 'yarn') {
    // Yarn Berry treats the nearest ancestor directory with its own package.json
    // as this project's root unless projectDir is declared as one of its
    // workspaces or has its own lockfile — which fails whenever the generated
    // project happens to sit inside another yarn/npm-managed directory (e.g.
    // this CLI's own repo during local testing, or a company monorepo). An empty
    // yarn.lock marks it as self-contained, per Yarn's own suggested fix.
    const lockfilePath = path.join(projectDir, 'yarn.lock');
    if (!fs.existsSync(lockfilePath)) {
      fs.writeFileSync(lockfilePath, '');
    }
    // Yarn Berry defaults to Plug'n'Play, which neither React Native nor Expo
    // supports. The RN CLI writes this file itself, but create-expo-app doesn't,
    // and the RN CLI's write is blocked inside a folder that pins another
    // package manager.
    const yarnrcPath = path.join(projectDir, '.yarnrc.yml');
    if (!fs.existsSync(yarnrcPath)) {
      fs.writeFileSync(yarnrcPath, 'nodeLinker: node-modules\n');
    }
  }

  await execa(pm, INSTALL_ARGS[pm], {
    cwd: projectDir,
    all: true,
    // Under CI, Yarn Berry defaults to immutable installs and refuses to write
    // a lockfile — but a freshly generated project has none yet (YN0028).
    env:
      pm === 'yarn'
        ? { ...COREPACK_ENV, ...(await yarnAgeGateEnv(projectDir)), YARN_ENABLE_IMMUTABLE_INSTALLS: 'false' }
        : COREPACK_ENV,
  });
}

/**
 * pnpm 10+ skips dependencies' install scripts unless they're approved, and
 * from pnpm 12 (and on CI with 10) an unapproved one fails the whole install
 * (ERR_PNPM_IGNORED_BUILDS). Pre-approve the ones our templates pull in —
 * the same entry `pnpm approve-builds` would write.
 */
export function approvePnpmBuilds(projectDir: string, packages: string[]) {
  const lines = ['allowBuilds:', ...packages.map(name => `  ${name}: true`)];
  fs.writeFileSync(path.join(projectDir, 'pnpm-workspace.yaml'), lines.join('\n') + '\n');
}

/** Runs a one-off package binary (e.g. the official RN CLI / Expo init) without installing it globally. */
export async function runDlx(
  pm: PackageManager,
  pkgAndArgs: string[],
  cwd: string,
  opts?: {
    timeout?: number;
    // Some generators (create-expo-app, at least) can show their own interactive
    // prompt (e.g. picking an SDK version) — inherit stdio so it's actually
    // visible and answerable, instead of hanging on unreadable/unanswerable
    // piped stdin. Only opt into this where that's a known possibility.
    interactive?: boolean;
    env?: Record<string, string>;
  },
) {
  const [prefixCmd, ...prefixArgs] = DLX_PREFIX[pm];
  await execa(prefixCmd, [...prefixArgs, ...pkgAndArgs], {
    cwd,
    timeout: opts?.timeout,
    env: opts?.env,
    ...(opts?.interactive ? { stdio: 'inherit' } : { all: true }),
  });
}

export async function isCommandAvailable(cmd: string): Promise<boolean> {
  try {
    await execa(process.platform === 'win32' ? 'where' : 'which', [cmd]);
    return true;
  } catch {
    return false;
  }
}

/** Where the official bun installer places the binary (respects a custom BUN_INSTALL). */
function bunInstallBinDir(): string {
  return path.join(process.env.BUN_INSTALL ?? path.join(os.homedir(), '.bun'), 'bin');
}

async function isBunAvailable(): Promise<boolean> {
  if (await isCommandAvailable('bun')) return true;

  // The installer only edits the shell profile for *future* shells to pick up
  // PATH — a session that was already open before installing (or any shell that
  // doesn't re-source that profile) will keep failing the PATH-based check above
  // forever, even though bun is genuinely installed. Fall back to checking its
  // well-known install location directly, and patch PATH for this process if found.
  const dir = bunInstallBinDir();
  const bunBin = path.join(dir, process.platform === 'win32' ? 'bun.exe' : 'bun');
  if (fs.existsSync(bunBin)) {
    process.env.PATH = `${dir}${path.delimiter}${process.env.PATH ?? ''}`;
    return true;
  }
  return false;
}

const COREPACK_PACKAGE: Record<'yarn' | 'pnpm', string> = {
  yarn: 'yarn@stable',
  pnpm: 'pnpm@latest',
};

/**
 * npm always ships with Node, so it's never missing. yarn/pnpm are activated
 * through Node's built-in corepack shim — no separate download/installer, no
 * shell profile edits, so it's safe to do without asking. bun has no corepack
 * shim; its installer is a `curl | bash` that edits the shell profile, so that
 * one needs an explicit yes from the user first.
 */
export async function ensurePackageManagerAvailable(
  pm: PackageManager,
  // False under --yes: nobody is there to answer, and the bun installer is a
  // `curl | bash` that edits the shell profile — never run it unasked.
  { canPrompt }: { canPrompt: boolean },
): Promise<boolean> {
  if (pm === 'npm') return true;
  if (pm === 'bun') return (await isBunAvailable()) || (canPrompt && installBun());
  if (await isCommandAvailable(pm)) return true;

  return installViaCorepack(pm);
}

async function installViaCorepack(pm: 'yarn' | 'pnpm'): Promise<boolean> {
  const s = spinner();
  s.start(`${pm} not found — activating via corepack`);
  try {
    await execa('corepack', ['enable'], { stdio: 'ignore' });
    await execa('corepack', ['prepare', COREPACK_PACKAGE[pm], '--activate'], { stdio: 'ignore' });
    s.stop(`${pm} activated via corepack`);
    return true;
  } catch (err) {
    s.stop(`Could not activate ${pm} via corepack`);
    p.log.error(String(err));
    return false;
  }
}

async function installBun(): Promise<boolean> {
  const shouldInstall = await p.confirm({
    message: question('bun is not installed. Install it now via the official installer (curl | bash)?'),
    initialValue: true,
  });
  if (p.isCancel(shouldInstall) || !shouldInstall) return false;

  const s = spinner();
  s.start('Installing bun');
  try {
    if (process.platform === 'win32') {
      await execa('powershell', ['-c', 'irm bun.sh/install.ps1 | iex'], { stdio: 'ignore' });
    } else {
      await execa('bash', ['-c', 'curl -fsSL https://bun.sh/install | bash'], { stdio: 'ignore' });
    }
  } catch (err) {
    s.stop('bun installation failed');
    p.log.error(String(err));
    return false;
  }

  const ok = await isBunAvailable();
  s.stop(ok ? 'bun installed' : 'bun installation finished, but bun is still not on PATH');
  return ok;
}

/** Extracts the most useful debugging text from a failed execa call — its
 *  captured output, not just the generic "Command failed with exit code 1". */
export function formatCommandError(err: unknown): string {
  if (err && typeof err === 'object' && 'shortMessage' in err) {
    const e = err as { shortMessage?: string; all?: string; stderr?: string };
    const output = e.all || e.stderr;
    return output ? `${e.shortMessage}\n\n${output}` : String(e.shortMessage ?? err);
  }
  return String(err);
}

export function formatRunCommand(pm: PackageManager, script: string): string {
  switch (pm) {
    case 'npm':
      return `npm run ${script}`;
    case 'yarn':
      return `yarn ${script}`;
    case 'pnpm':
      return `pnpm ${script}`;
    case 'bun':
      return `bun run ${script}`;
  }
}
