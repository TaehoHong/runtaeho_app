import { create } from 'zustand';
import type { SessionSnapshot } from '~/features/auth/stores/authStore';
import type { Invitation } from '../api/followApi';

// Only the handoff to the friends screen lives here. SecureStore or the server owns the pending invitation.
interface InvitationStore {
  current: { session: SessionSnapshot; source: string | Invitation } | null;
  paused: boolean;
}

export const useInvitationStore = create<InvitationStore>(() => ({ current: null, paused: false }));
