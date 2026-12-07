import React from 'react';
import { StyleSheet, View } from 'react-native';
import { RunningScreen } from '~/features/running/screens/running/RunningScreen';

/**
 * 러닝 화면
 */
export default function RunningRoute() {
  console.log('🏃 [RUNNING_SCREEN] 러닝 화면 렌더링');

  return (
    <View style={styles.container} testID="running-screen">
      <RunningScreen />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
