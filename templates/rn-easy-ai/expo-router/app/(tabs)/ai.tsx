import React from 'react';
import { NativeTabScreen } from '../../src/components/NativeTabScreen';
import { AIScreen } from '../../src/screens/AI/AIScreen';

export default function AIRoute() {
  return (
    <NativeTabScreen>
      <AIScreen />
    </NativeTabScreen>
  );
}
