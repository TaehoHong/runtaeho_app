import { Redirect } from 'expo-router';
import { isBillingSupported } from '~/features/billing/BillingProvider';
import { StoreScreen } from '~/features/billing/screens/StoreScreen';

export default function StoreRoute() {
  if (!isBillingSupported()) return <Redirect href="/(tabs)/running" />;
  return <StoreScreen />;
}
