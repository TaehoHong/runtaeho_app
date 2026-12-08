import React, { useCallback } from 'react';
import { router } from 'expo-router';
import { AvatarScreen } from '~/features/avatar/screens/avatar/AvatarScreen';
import { useUnityExitGuard } from '~/features/unity/hooks/useUnityExitGuard';

export default function AvatarPage() {
  useUnityExitGuard();
  const handleClose = useCallback(() => {
    router.back();
  }, []);

  return <AvatarScreen onClose={handleClose} />;
}
