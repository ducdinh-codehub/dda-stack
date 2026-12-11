import fs from 'node:fs';
import path from 'node:path';
import * as p from '@clack/prompts';
import { overlayTemplate, TEMPLATES_ROOT, type TemplateVars } from './scaffold.js';

/**
 * rn-easy-ai (on-device AI) features the CLI can add, each with a demo on an
 * "AI" tab. Expo only: the library uses expo-file-system, and on a bare RN CLI
 * project install-expo-modules can't set that up on React Native 0.88+ yet.
 * Speaker verification, voice analysis and OCR aren't offered: their demos need
 * WAV recordings or a model you convert yourself.
 */
export type AiFeature = 'tts' | 'stt' | 'detection' | 'llm';

export const AI_FEATURES: Array<{ value: AiFeature; label: string; hint: string }> = [
  { value: 'tts', label: 'Text-to-speech', hint: 'Vietnamese and English voices' },
  { value: 'stt', label: 'Speech-to-text', hint: 'live from the microphone, Vietnamese and English' },
  { value: 'detection', label: 'Object detection', hint: 'live camera, iOS only for now' },
  { value: 'llm', label: 'Local LLM chat', hint: 'Qwen2.5 via llama.rn, 491 MB download on first use' },
];

/** expo-audio's useAudioStream, which live speech-to-text needs, starts at SDK 58. */
export const MIN_STT_EXPO_SDK = 58;

const DEMOS: Record<AiFeature, { component: string; title: string; description: string }> = {
  tts: {
    component: 'SpeakDemo',
    title: 'Text-to-speech',
    description: 'Natural Vietnamese and English voices (Kokoro).',
  },
  stt: {
    component: 'DictationDemo',
    title: 'Speech-to-text',
    description: 'Speak, and each sentence appears when you pause (Zipformer).',
  },
  detection: {
    component: 'ObjectDetectionDemo',
    title: 'Object detection',
    description: 'Find people, cars, animals and 70+ other objects live (D-FINE).',
  },
  llm: {
    component: 'ChatDemo',
    title: 'Local LLM chat',
    description: 'A small chat model that understands Vietnamese (Qwen2.5). It can make mistakes.',
  },
};

export function addRnEasyAi(
  destDir: string,
  features: AiFeature[],
  vars: TemplateVars,
  opts: { expoRouter: boolean },
) {
  const root = path.join(TEMPLATES_ROOT, 'rn-easy-ai');
  overlayTemplate(path.join(root, 'base'), destDir, {
    ...vars,
    aiImports: features
      .map(feature => `import { ${DEMOS[feature].component} } from '../../components/ai/${DEMOS[feature].component}';`)
      .join('\n'),
    aiDemos: features
      .map(feature => {
        const { component, title, description } = DEMOS[feature];
        return [
          `        <Section title="${title}" description="${description}">`,
          `          <${component} />`,
          '        </Section>',
        ].join('\n');
      })
      .join('\n'),
  });
  for (const feature of features) overlayTemplate(path.join(root, feature), destDir, vars);

  configureAppJson(destDir, features);
  if (opts.expoRouter) {
    overlayTemplate(path.join(root, 'expo-router'), destDir, vars);
    addExpoRouterTab(destDir);
  } else {
    addReactNavigationTab(destDir);
  }
}

/** Permissions and config plugins the chosen features need at build time. */
function configureAppJson(destDir: string, features: AiFeature[]) {
  const appJsonPath = path.join(destDir, 'app.json');
  const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  const expo = appJson.expo;
  const plugins: unknown[] = expo.plugins ?? [];
  if (features.includes('stt')) {
    plugins.push(['expo-audio', { microphonePermission: 'The microphone is used to turn your speech into text.' }]);
  }
  if (features.includes('llm')) {
    // Also asks iOS for the increased memory limit in production builds.
    plugins.push('llama.rn');
  }
  if (features.includes('detection')) {
    // The app crashes when it opens the camera without this.
    expo.ios ??= {};
    expo.ios.infoPlist ??= {};
    expo.ios.infoPlist.NSCameraUsageDescription ??= 'The camera is used to find objects in real time.';
  }
  if (plugins.length > 0) expo.plugins = plugins;
  fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n');
}

function warnNoTab() {
  p.log.warn('Added the AI demos in src/screens/AI/AIScreen.tsx, but not their tab: add it to your navigator yourself.');
}

/** Copies the Explore tab's trigger (the SDK 54 and 55+ layouts spell it differently). */
function addExpoRouterTab(destDir: string) {
  const layoutPath = path.join(destDir, 'app', '(tabs)', '_layout.tsx');
  const layout = fs.readFileSync(layoutPath, 'utf8');
  const explore = /( *)<NativeTabs\.Trigger name="explore">[\s\S]*?<\/NativeTabs\.Trigger>\n/.exec(layout)?.[0];
  if (!explore) return warnNoTab();
  const ai = explore
    .replace('name="explore"', 'name="ai"')
    .replace('>Explore<', '>AI<')
    .replace('sf="safari.fill"', 'sf="sparkles"');
  fs.writeFileSync(layoutPath, layout.replace(explore, explore + ai));
}

/** Copies the Explore tab's screen in the Expo stack's native bottom tab navigator. */
function addReactNavigationTab(destDir: string) {
  const navigatorPath = path.join(destDir, 'src', 'navigation', 'RootNavigator.tsx');
  const typesPath = path.join(destDir, 'src', 'navigation', 'types.ts');
  const navigator = fs.readFileSync(navigatorPath, 'utf8');
  const types = fs.readFileSync(typesPath, 'utf8');
  const screenImport = "import { ExploreScreen } from '../screens/Explore/ExploreScreen';\n";
  const explore = /( *)<Tab\.Screen\n\s*name="Explore"[\s\S]*?\/>\n/.exec(navigator)?.[0];
  const typesAnchor = '  Explore: undefined;\n';
  if (!navigator.includes(screenImport) || !explore || !types.includes(typesAnchor)) return warnNoTab();
  const ai = explore
    .replace('name="Explore"', 'name="AI"')
    .replace('component={ExploreScreen}', 'component={AIScreen}')
    .replace("tabBarLabel: 'Explore'", "tabBarLabel: 'AI'")
    .replace("name: 'safari.fill'", "name: 'sparkles'");
  fs.writeFileSync(
    navigatorPath,
    navigator
      .replace(screenImport, screenImport + "import { AIScreen } from '../screens/AI/AIScreen';\n")
      .replace(explore, explore + ai),
  );
  fs.writeFileSync(typesPath, types.replace(typesAnchor, typesAnchor + '  AI: undefined;\n'));
}
