import { waitForAuthStoreHydration } from '~/features/auth/stores/authStore';
import { userStoreHydration } from '~/stores/user/userStore';

export async function waitForAuthSessionHydration(): Promise<boolean> {
  const restored = await Promise.all([waitForAuthStoreHydration(), userStoreHydration.wait()]);
  return restored.every(Boolean);
}
