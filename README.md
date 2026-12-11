<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/create-dda-stack@latest/assets/banner.svg" alt="LET PLAY !" width="800">
</p>

> Also by me: [**rn-easy-ai**](https://www.npmjs.com/package/rn-easy-ai), offline on-device AI for React Native (Vietnamese TTS, speaker verification, OCR, ONNX inference).

# create-dda-stack

Build a React Native **superapp** in one command: a host app that loads mini-apps over the network, with Re.Pack and Module Federation already set up.

Setting up Module Federation in React Native by hand is slow and easy to get wrong. This does it for you, on React Native CLI or Expo. Regular Expo and React Native CLI apps are supported too.

<p align="center">
  <img src="assets/superapp-demo.gif" alt="A superapp host on iPhone switching between its Home tab and two mini-apps, Shop and Payments, each loaded at runtime from its own dev server" width="320">
</p>

## Contents

- [Quick start](#quick-start)
- [Build a superapp](#build-a-superapp)
- [Secure storage with Keychain](#secure-storage-with-keychain)
- [Native code in Rust](#native-code-in-rust)
- [On-device AI with rn-easy-ai](#on-device-ai-with-rn-easy-ai)
- [Swift Package Manager on iOS](#swift-package-manager-on-ios)
- [Check before you submit](#check-before-you-submit)
- [Pick a stack](#pick-a-stack)
- [What you get](#what-you-get)
- [Skip the questions](#skip-the-questions)
- [Add a mini-app to a superapp](#add-a-mini-app-to-a-superapp)
- [Requirements](#requirements)
- [Report an issue](#report-an-issue)
- [Contributing](#contributing)
- [License](#license)

## Quick start

```bash
npx create-dda-stack@latest my-app --stack superapp
```

Use `--stack expo-superapp` for the same setup on Expo (SDK 56+), or leave out `--stack` and pick from a list. Works with npm, yarn, pnpm and bun.

## Build a superapp

The superapp stacks create two folders next to each other:

| Folder | What it is |
| --- | --- |
| `my-app-host` | The host app. It has a bottom tab for each mini-app and loads it at runtime |
| `my-app-remote` | Your first mini-app. It's a separate project with its own dev server |

Build the host once with the steps the CLI prints at the end. Then start every dev server from the host, in one terminal:

```bash
cd my-app-host
npm run dev:all
```

Then add as many mini-apps as you need. Each one gets its own tab in the host:

```bash
npx create-dda-stack@latest add-miniapp payments --title Payments --icon 💳
```

See [Add a mini-app to a superapp](#add-a-mini-app-to-a-superapp) for details.

## Secure storage with Keychain

Keep tokens and other secrets in the iOS Keychain / Android Keystore with [react-native-keychain](https://github.com/oblador/react-native-keychain). Works on every stack. Say yes when the CLI asks about secure storage, or pass `--keychain`:

```bash
npx create-dda-stack@latest my-app --stack superapp --keychain
```

You get a typed helper in `src/storage/secureStorage.ts`:

```ts
import { setSecureItem, getSecureItem, clearSecureItems } from './storage/secureStorage';

await setSecureItem('auth_token', token);
const token = await getSecureItem('auth_token'); // string | null
await clearSecureItems(); // e.g. on sign-out
```

- **Pick your keys**: choose **Now** to type each key name and paste its value in the CLI, or **Later** to start with `auth_token` and `refresh_token` and edit them yourself. With flags, use `--keychain-keys` and `--keychain-value`.
- **Starting values**: values entered in the CLI go into the git-ignored `.env` and are copied to the keychain on first launch. They're inlined into the JS bundle, so use dev/test values there, and save real secrets at runtime with `setSecureItem`.
- **Axios**: if you include `auth_token`, the Axios client reads its token from the keychain.
- **Superapps**: the host and its mini-apps share the same keychain entries.

## Native code in Rust

Write native code once in Rust and call it from JS on iOS and Android. Works on the Expo stacks.

```bash
npx create-dda-stack@latest my-app --stack expo --rust-module
```

You get `modules/rust-core`, a local Expo module with working examples:

```ts
import RustCore from './modules/rust-core';

RustCore.add(2, 3); // 5
RustCore.greet('Ana'); // "Hello, Ana, from Rust!"
RustCore.sum([1, 2, 3]); // 6
await RustCore.countPrimes(1_000_000); // 78498, runs off the JS thread
```

### Before the first run

Install the tools once:

- [Rust](https://rustup.rs)
- For Android: the NDK (Android Studio > SDK Manager > SDK Tools > NDK), then `cargo install cargo-ndk`
- For iOS: Xcode

Then build in this order:

```bash
npm run build:rust    # 1. compile the Rust code
npx expo prebuild     # 2. create ios/ and android/
npm run ios           # 3. run the app (or: npm run android)
```

Run `build:rust` before `prebuild`. If you forget, `pod install` and Gradle stop and tell you to run it.

After changing the Rust code, run `build:rust` again, then rebuild the app.

### Good to know

- **No Expo Go**: this is native code, so use a development build.
- **Superapps**: the module goes in the host only. Mini-apps are JS bundles and can't carry native code.
- **No binding generator**: Rust is called through plain C functions on iOS and JNI on Android, so you can read every line.
- **Adding your own functions**: follow the steps in `modules/rust-core/README.md`.

## On-device AI with rn-easy-ai

Add [rn-easy-ai](https://www.npmjs.com/package/rn-easy-ai) to an Expo app: on-device AI that runs on the phone with no server. Pick the demos when the CLI asks, or pass `--ai`:

```bash
npx create-dda-stack@latest my-app --stack expo --ai all
npx create-dda-stack@latest my-app --stack expo --ai tts,llm
```

You get rn-easy-ai and its peer packages, plus an **AI** tab with a demo for each feature you picked (`src/components/ai/`):

| Feature | Demo |
| --- | --- |
| `tts` | Text-to-speech, Vietnamese and English voices |
| `stt` | Live speech-to-text from the microphone (Expo SDK 58+) |
| `detection` | Live object detection from the camera (iOS only for now) |
| `llm` | Local chat with Qwen2.5 via llama.rn (491 MB download on first use) |

- **Development build only**: it's native code, so use `npm run ios` / `npm run android`, not Expo Go.
- **First run**: the first native build downloads the AI runtime, and each model downloads the first time you use it. After that it works offline.
- **Expo stack only** for now. On a React Native CLI project, rn-easy-ai needs Expo modules, and `install-expo-modules` doesn't support React Native 0.88+ yet. You can still add it by hand on older versions: see rn-easy-ai's README.

## Swift Package Manager on iOS

React Native 0.89+ can use Swift Package Manager (SPM) instead of CocoaPods. It's opt-in. Say yes when the CLI asks, or pass `--spm`:

```bash
npx create-dda-stack@latest my-app --stack rn-cli --spm
```

After installing dependencies, the CLI moves iOS to SPM and fixes the libraries that don't support it yet. It needs macOS and CocoaPods: either `pod` on your PATH or the project's Gemfile. Then:

- **Open `ios/<AppName>.xcodeproj`** in Xcode, or run `npm run ios`. There's no `.xcworkspace`: that file comes from CocoaPods.
- **After a fresh clone or a React Native upgrade**, run `npx react-native spm` where you'd run `pod install`.
- **Commit `ios/spm-overrides/`.** It holds a `Package.swift` for each library that doesn't ship one (e.g. async-storage). The project's `postinstall` copies them back into `node_modules` after every install.
- **After upgrading one of those libraries, or adding one that SPM says is missing a `Package.swift`**, run `node scripts/spm-overrides.js save` and commit the result.
- **To go back to CocoaPods**, run `npx react-native spm deinit`, then `cd ios && bundle exec pod install`.

To switch an existing project by hand, run these from the project folder after installing dependencies:

```bash
npx react-native spm add --deintegrate   # switch once (removes CocoaPods from the Xcode project, keeps the Podfile)
npx react-native spm                     # use instead of pod install: after a fresh clone or a React Native upgrade
npx react-native spm deinit              # switch back to CocoaPods, then run pod install
```

### Libraries without SPM support

When you switch by hand, every native library needs a `Package.swift`. `@react-native-async-storage/async-storage`, which the template includes, doesn't ship one, so SPM stops with `Package.swift is missing for library ...`. Generate one, make two fixes to it, and save it as a patch: it's written inside `node_modules`, so it's gone after the next install otherwise.

**1. Generate it.** On bun, run `bun patch @react-native-async-storage/async-storage` first, so the package can be edited in place.

```bash
npx react-native spm scaffold
```

**2. Make two fixes** in `node_modules/@react-native-async-storage/async-storage/Package.swift` (React Native 0.89.0's scaffold gets these wrong for async-storage):

```diff
-        .library(name: "RNCAsyncStorage", targets: ["RNCAsyncStorage"]),
+        .library(name: "RNCAsyncStorage", targets: ["RNCAsyncStorageSPM"]),
 ...
-            name: "RNCAsyncStorage",
+            name: "RNCAsyncStorageSPM",
 ...
-.unsafeFlags(["-DFOLLY_NO_CONFIG", ...
+.unsafeFlags(["-DFOLLY_NO_CONFIG", "-DFOLLY_CFG_NO_COROUTINES=1", ...
```

- **The target rename** fixes `invalid header layout: umbrella header found at ios/RNCAsyncStorage.h`. Xcode shows that as `Missing package product` errors.
- **The folly flag** fixes `'folly/coro/Coroutine.h' file not found`. CocoaPods adds it to every library, but the scaffold doesn't.

**3. Save it as a patch** with your package manager. The scaffold writes `Package.swift` and `react-native-spm-prefix.h`, and adds a name to the library's `package.json`; the patch needs all three.

**npm** (needs `package-lock.json`):

```bash
npm i -D patch-package
npx patch-package @react-native-async-storage/async-storage
npm pkg set scripts.postinstall="patch-package"
```

**yarn** (3 or 4) and **pnpm**:

```bash
yarn patch @react-native-async-storage/async-storage   # or pnpm patch; prints a temporary folder
cd node_modules/@react-native-async-storage/async-storage
cp Package.swift react-native-spm-prefix.h package.json <that folder>/
cd -
yarn patch-commit -s <that folder>                     # or pnpm patch-commit <that folder>
```

**bun**:

```bash
bun patch --commit node_modules/@react-native-async-storage/async-storage
```

Then run `npx react-native spm` and commit `patches/` and `package.json`. Do the same for any other native library that reports a missing `Package.swift`, and again after upgrading a patched library, since each patch is tied to one version.

## Check before you submit

When the CLI finishes creating a project, it asks whether to scan it for App Store and Google Play rejection risks. Pass `--scan` or `--no-scan` to skip the question.

Before you upload to the App Store or Google Play, scan the app again:

```bash
npx create-dda-stack@latest check ./my-app
```

It reads the app's files and lists each problem with the guideline it breaks and how to fix it. It checks for:

- missing or vague iOS permission messages for camera, photos, location, contacts, microphone and Face ID
- no privacy manifest, no way to delete an account, or Google or Facebook login without Sign in with Apple
- placeholder bundle IDs, a Play target API level that's too low, and restricted Android permissions
- localhost or plain `http://` URLs, and the `example.com` API placeholder left in `.env`

It exits with `1` if anything high-risk is found, so you can run it in CI before `eas submit`. It catches common mistakes only. It doesn't replace reading the store guidelines.

## Pick a stack

| Stack | Best for |
| --- | --- |
| **Superapp** | A host app that loads mini-apps (Re.Pack + Module Federation) |
| **Expo Superapp** | The same superapp setup on Expo (SDK 56+) |
| **Expo** | A single app, started fast. Pick Expo Router (file-based) or React Navigation |
| **React Native CLI** | A single app with full native control |

## What you get

Every app comes with:

- **Navigation** with bottom tabs (Home + Explore)
- **React Query** for data fetching
- **Axios** client with auth token handling
- **`.env`** config with types
- **ESLint + Prettier**, ready to run with `npm run lint`

You can also add:

- **State management**: Zustand or Redux Toolkit
- **NativeWind**: Tailwind CSS for React Native
- **Reactotron**: a desktop debugger
- **Secure storage**: react-native-keychain. See [Secure storage with Keychain](#secure-storage-with-keychain)
- **Rust**: a native module written in Rust (Expo stacks). See [Native code in Rust](#native-code-in-rust)

## Skip the questions

Pass flags to set up everything in one line:

```bash
npx create-dda-stack@latest my-app --stack expo --state zustand --pm pnpm --yes
```

| Flag | Options |
| --- | --- |
| `--stack` | `superapp`, `expo-superapp`, `expo`, `rn-cli` |
| `--state` | `none`, `zustand`, `redux-toolkit` |
| `--pm` | `npm`, `yarn`, `pnpm`, `bun` |
| `--router` | `expo-router`, `react-navigation` (Expo only) |
| `--nativewind` | Add NativeWind |
| `--reactotron` | Add Reactotron |
| `--keychain` | Add react-native-keychain (keys: `auth_token`, `refresh_token`) |
| `--keychain-keys` | Pick your own keys, e.g. `auth_token,api_key` |
| `--keychain-value` | Set a key's value now, e.g. `auth_token=dev-token` (repeat for more keys) |
| `--rust-module` | Add a native module written in Rust (`expo` and `expo-superapp` only) |
| `--spm` | iOS with Swift Package Manager instead of CocoaPods (`rn-cli`, React Native 0.89+) |
| `--ai <list>` | Add rn-easy-ai on-device AI demos: `all`, or any of `tts,stt,detection,llm` (`expo` only). `--no-ai` for none |
| `--no-install` | Skip installing dependencies |
| `--yes` | Use defaults for anything not set |

See `npx create-dda-stack --help` for all flags, including version pinning.

## Add a mini-app to a superapp

Run this inside your host app (or the folder that contains it):

```bash
npx create-dda-stack@latest add-miniapp payments --title Payments --icon 💳
```

This creates a new sub-app next to the host and adds a new bottom tab for it in the host. The sub-app uses the same React Native (or Expo SDK), Re.Pack, state library and package manager as the host, and gets the next free dev port.

Then start everything from the host, in one terminal:

```bash
npm run dev:all                    # the host plus every mini-app in miniapps.json
npm run dev:all -- --reset-cache   # extra flags go to every dev server
```

`dev:all` prefixes each mini-app's output with its name, skips any mini-app that's already running, and stops them all on Ctrl+C. The host keeps the terminal's keyboard shortcuts (`r` to reload, `d` for the dev menu). You can still start each one yourself with `npm start` in its folder.

If a mini-app tab can't load (its dev server isn't running, or the host wasn't restarted), the tab says why and offers a **Reload app** button instead of crashing.

> [!IMPORTANT]
> **Restart the host's dev server after adding a mini-app.** The host only reads its list of mini-apps when the dev server starts. If it was already running, the new tab shows `Cannot find module 'payments/HomeScreen'` until you restart it. Reloading the app isn't enough, but you don't need to rebuild it with `npm run ios` either. `dev:all` won't start while the host is already running, for this reason. Stop the host first.

Each mini-app is one entry in the host's `miniapps.json`. Edit that file to change a tab's title or icon, or to set `prodUrl`: the address that serves `<platform>/mf-manifest.json` in release builds. A mini-app without a `prodUrl` doesn't break a release build, but its tab shows "isn't available right now" and the build prints a warning. Restart the host's dev server after a change.

If a mini-app uses a native module, install it in the host too and run `pod install` there. Sub-apps can't ship native code to the host.

See `npx create-dda-stack add-miniapp --help` for all flags.

## Requirements

Node.js 18 or newer.

## Report an issue

If something goes wrong, the CLI saves the details to `create-dda-stack-error.log` and prints a link to a pre-filled GitHub issue. Nothing is sent automatically — you review the issue and choose whether to submit it.

<p align="center">
  <img src="assets/error-report.svg" alt="The CLI showing an error, the saved report file, and a Report this issue on GitHub link" width="800">
</p>

## Contributing

```bash
pnpm install
pnpm dev     # run from source
pnpm build
```

## License

MIT
