import React, { useEffect, useState } from 'react';
import { Alert, Button, StyleSheet, Text, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import {
  KokoroEnglish,
  KokoroVietnamese,
  saveWav,
  type DownloadProgress,
  type SpeechAudio,
} from 'rn-easy-ai';

type Language = 'vi' | 'en';

const LANGUAGES: Record<Language, { label: string; sentence: string }> = {
  vi: { label: 'Tiếng Việt', sentence: 'Xin chào Việt Nam!' },
  en: { label: 'English', sentence: 'Hello! This voice runs on your phone.' },
};

function progressText(progress: DownloadProgress): string {
  // fraction goes from 0 to 1, or is -1 when the server doesn't report a size.
  return progress.fraction >= 0
    ? `Downloading model: ${Math.round(progress.fraction * 100)}%`
    : 'Downloading model…';
}

/** Vietnamese and English text-to-speech (Kokoro). */
export function SpeakDemo() {
  const [language, setLanguage] = useState<Language>('vi');
  const [status, setStatus] = useState<string | null>(null);
  const player = useAudioPlayer(null);

  // iOS: play even when the silent switch is on.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true });
  }, []);

  const speak = async () => {
    try {
      setStatus('Loading model…');
      const onProgress = (progress: DownloadProgress) => setStatus(progressText(progress));
      let audio: SpeechAudio;
      // Each model downloads the first time (Vietnamese 92 MB, English 149 MB), then loads from storage.
      if (language === 'vi') {
        const tts = await KokoroVietnamese.load({ onProgress });
        setStatus('Synthesizing…');
        audio = await tts.synthesize(LANGUAGES.vi.sentence, { voice: 'mai_linh' });
        tts.dispose();
      } else {
        const tts = await KokoroEnglish.load({ accent: 'us', onProgress });
        setStatus('Synthesizing…');
        audio = await tts.synthesize(LANGUAGES.en.sentence, { voice: 'af_heart' });
        tts.dispose();
      }

      // Load the new file into the player directly: setting state and calling
      // play() in the same tick would play the old (empty) source.
      player.replace({ uri: saveWav(audio) });
      player.play();
      setStatus(null);
    } catch (e) {
      setStatus(null);
      Alert.alert('Speak failed', e instanceof Error ? e.message : String(e));
    }
  };

  const busy = status !== null;
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {(Object.keys(LANGUAGES) as Language[]).map(key => (
          <Button
            key={key}
            title={LANGUAGES[key].label}
            onPress={() => setLanguage(key)}
            disabled={busy || key === language}
          />
        ))}
      </View>
      <Text style={styles.sentence}>“{LANGUAGES[language].sentence}”</Text>
      <Button title="Speak" onPress={speak} disabled={busy} />
      {status ? <Text style={styles.status}>{status}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  sentence: { fontStyle: 'italic' },
  status: { color: '#666666' },
});
