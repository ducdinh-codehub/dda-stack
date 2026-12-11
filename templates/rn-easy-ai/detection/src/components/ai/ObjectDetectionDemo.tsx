import React, { useState } from 'react';
import { Button, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ObjectDetectionCamera } from 'rn-easy-ai';

/**
 * Live object detection from the camera (D-FINE, 80 everyday objects). The
 * camera only runs while the full-screen view is open. iOS only for now.
 */
export function ObjectDetectionDemo() {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  if (Platform.OS !== 'ios') {
    return <Text style={styles.note}>Live detection is iOS only for now. On Android, detect objects in photos instead.</Text>;
  }

  return (
    <View>
      <Button title="Open camera" onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setOpen(false)}>
        <View style={styles.camera}>
          <ObjectDetectionCamera
            style={StyleSheet.absoluteFill}
            isActive={open}
            maxResults={5}
            onDetections={({ objects }) => {
              setStatus(null);
              setLabel(objects.map(object => object.label).join(', '));
            }}
            // Downloads the model (16 MB) the first time.
            onModelProgress={progress =>
              setStatus(
                progress.fraction >= 0
                  ? `Downloading model: ${Math.round(progress.fraction * 100)}%`
                  : 'Downloading model…',
              )
            }
            onError={message => setStatus(message)}
          />
          <SafeAreaView style={styles.overlay} pointerEvents="box-none">
            <Text style={styles.label}>{status ?? (label || 'Point the camera at something')}</Text>
            <Button title="Close" onPress={() => setOpen(false)} />
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { color: '#666666' },
  camera: { flex: 1, backgroundColor: '#000000' },
  overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 12, paddingBottom: 24 },
  label: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
});
