import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, StyleSheet, Text, View } from 'react-native';
import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { SpeechToText, type SttSession } from 'rn-easy-ai';

type Language = 'vi' | 'en';

/** Live speech-to-text from the microphone (Zipformer). Each sentence appears when you pause. */
export function DictationDemo() {
  const [language, setLanguage] = useState<Language>('vi');
  const [text, setText] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const stt = useRef<SpeechToText | null>(null);
  const session = useRef<SttSession | null>(null);

  const { stream, isStreaming } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    onBuffer: buffer => {
      session.current?.feed(new Float32Array(buffer.data), buffer.sampleRate);
    },
  });

  // Free the model's memory when leaving the screen.
  useEffect(() => () => stt.current?.dispose(), []);

  const start = async () => {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        Alert.alert('Microphone access is needed for speech-to-text.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true });
      setStatus('Loading model…');
      // Downloads the model (about 75 MB) the first time, then loads it from storage.
      stt.current ??= await SpeechToText.load(language, {
        onProgress: progress =>
          setStatus(
            progress.fraction >= 0
              ? `Downloading model: ${Math.round(progress.fraction * 100)}%`
              : 'Downloading model…',
          ),
      });
      session.current = await stt.current.createSession({
        onResult: segment => setText(current => `${current} ${segment.text}`.trim()),
      });
      setText('');
      setStatus(null);
      await stream.start();
    } catch (e) {
      setStatus(null);
      Alert.alert('Speech-to-text failed', e instanceof Error ? e.message : String(e));
    }
  };

  const stop = async () => {
    stream.stop();
    await session.current?.stop(); // transcribes the last sentence
    session.current = null;
  };

  const switchLanguage = (next: Language) => {
    stt.current?.dispose();
    stt.current = null;
    setLanguage(next);
  };

  const busy = status !== null;
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Button title="Tiếng Việt" onPress={() => switchLanguage('vi')} disabled={busy || isStreaming || language === 'vi'} />
        <Button title="English" onPress={() => switchLanguage('en')} disabled={busy || isStreaming || language === 'en'} />
      </View>
      <Button
        title={isStreaming ? 'Stop' : 'Start listening'}
        onPress={isStreaming ? stop : start}
        disabled={busy}
      />
      {status ? <Text style={styles.status}>{status}</Text> : null}
      <Text style={styles.text}>{text || (isStreaming ? 'Listening…' : 'Your words appear here.')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  status: { color: '#666666' },
  text: { fontSize: 16 },
});
