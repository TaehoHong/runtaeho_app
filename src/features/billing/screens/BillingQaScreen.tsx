import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
import { startStoreCheck, type StoreCheck } from '../services/store';

export function BillingQaScreen() {
  const [result, setResult] = useState<StoreCheck>({ status: 'connecting' });
  useFocusEffect(useCallback(() => startStoreCheck(setResult), []));

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Billing QA</Text>
      <Text accessibilityLiveRegion="polite">{result.status}</Text>
      {result.status === 'ready' && (
        <>
          <Text>
            {result.displayPrice} {result.currency}
          </Text>
          {result.purchase ? (
            <Pressable accessibilityRole="button" onPress={result.purchase} style={styles.button}>
              <Text>Test in StoreKit</Text>
            </Pressable>
          ) : (
            <Text>Read only</Text>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 16,
    padding: 24,
    justifyContent: 'center',
    backgroundColor: GREY.WHITE,
  },
  title: { fontSize: 20, fontWeight: '700' },
  button: { padding: 16, borderRadius: 8, alignItems: 'center', backgroundColor: PRIMARY[100] },
});
