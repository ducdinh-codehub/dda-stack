import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
{{aiImports}}

// The header and tab bar already pad the top and bottom — this library's
// SafeAreaView uses the window's insets, so padding those edges again would
// double the gap. Expo Router's header-less tabs add the top edge in app/(tabs)/.
const SCREEN_EDGES = ['left', 'right'] as const;

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionDescription}>{description}</Text>
      {children}
    </View>
  );
}

/**
 * On-device AI with rn-easy-ai: everything runs on the phone, with no server.
 * Each model downloads the first time it's used, then works offline.
 * Docs: https://www.npmjs.com/package/rn-easy-ai
 */
export function AIScreen() {
  return (
    <SafeAreaView style={styles.container} edges={SCREEN_EDGES}>
      <ScrollView contentContainerStyle={styles.content}>
{{aiDemos}}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  content: { padding: 24, gap: 24 },
  section: {
    gap: 8,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#f4f4f5',
  },
  sectionTitle: { fontSize: 18, fontWeight: '600' },
  sectionDescription: { fontSize: 14, color: '#555555' },
});
