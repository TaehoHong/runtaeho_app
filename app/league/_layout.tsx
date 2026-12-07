/**
 * League 라우트 레이아웃
 */

import { Stack } from 'expo-router/stack';

export default function LeagueLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="result" options={{ gestureEnabled: false }} />
      <Stack.Screen
        name="result-detail"
        options={{
          gestureEnabled: false,
          animation: 'none',
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
    </Stack>
  );
}
