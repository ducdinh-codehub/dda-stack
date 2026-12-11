import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, StyleSheet, Text, TextInput, View } from 'react-native';
import { ModelManager } from 'rn-easy-ai';
import { LocalLLM, type ChatMessage } from 'rn-easy-ai/llm';

// 491 MB, for most phones with 3 GB+ RAM. LocalLLM.recommendedModel() suggests one for the device.
const MODEL = 'qwen2.5-0.5b';

/**
 * A small chat model that runs on the phone and understands Vietnamese
 * (Qwen2.5 via llama.rn). Small models make mistakes: don't rely on its answers.
 */
export function ChatDemo() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reply, setReply] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const llm = useRef<LocalLLM | null>(null);

  // Free the model's memory when leaving the screen.
  useEffect(() => () => void llm.current?.dispose(), []);

  const send = async () => {
    const content = input.trim();
    if (!content) return;
    const history: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(history);
    setInput('');
    try {
      if (!llm.current) {
        setStatus('Preparing model…');
        // Downloads once, then works offline.
        await ModelManager.ensure(MODEL, {
          onProgress: progress =>
            setStatus(
              progress.fraction >= 0
                ? `Downloading model: ${Math.round(progress.fraction * 100)}%`
                : 'Downloading model…',
            ),
        });
        setStatus('Loading model…');
        llm.current = await LocalLLM.load({ model: MODEL });
      }
      setStatus(null);
      setReply('');
      const { text } = await llm.current.chat(history, {
        onToken: token => setReply(current => current + token),
      });
      setMessages([...history, { role: 'assistant', content: text }]);
      setReply('');
    } catch (e) {
      setStatus(null);
      Alert.alert('Chat failed', e instanceof Error ? e.message : String(e));
    }
  };

  const busy = status !== null || reply !== '';
  return (
    <View style={styles.container}>
      {messages.map((message, index) => (
        <Text key={index} style={message.role === 'user' ? styles.user : styles.assistant}>
          {message.content}
        </Text>
      ))}
      {reply ? <Text style={styles.assistant}>{reply}</Text> : null}
      {status ? <Text style={styles.status}>{status}</Text> : null}
      <TextInput
        style={styles.input}
        value={input}
        onChangeText={setInput}
        placeholder="Hỏi gì đó… / Ask something…"
        editable={!busy}
        onSubmitEditing={send}
      />
      <Button title="Send" onPress={send} disabled={busy || !input.trim()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  user: { alignSelf: 'flex-end', fontWeight: '600' },
  assistant: { alignSelf: 'flex-start' },
  status: { color: '#666666' },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d8',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
  },
});
