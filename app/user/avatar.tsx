import React, { useCallback } from 'react';
import { router } from 'expo-router';
import { AvatarScreen } from '~/features/avatar/screens/avatar/AvatarScreen';
import { useCharacterExitGuard } from '~/features/character/session/hooks/useCharacterExitGuard';

export default function AvatarPage() {
  useCharacterExitGuard();
  const handleClose = useCallback(() => {
    router.back();
  }, []);

  return <AvatarScreen onClose={handleClose} />;
}
