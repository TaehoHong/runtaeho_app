import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { leagueService } from '~/features/league/api/leagueApi';
import { queryClient, queryKeys } from '~/services/queryClient';
import { useAppStore } from '~/stores/app/appStore';
import { SessionSupersededError } from '~/utils/storage/errors';
import type { RunningRecord } from '../models/RunningRecord';
import { offlineStorageService } from './OfflineStorageService';
import { completeShoeUpdate } from './runningCompletion';

interface ConfirmFinishedRunOptions {
  record: RunningRecord | null;
  distanceMeters: number;
  wasRunTooShort: boolean;
  shoeId: number | null;
  session: SessionSnapshot;
}

async function updateLeagueAfterRun(
  distanceMeters: number,
  previousLeague: ReturnType<typeof useAppStore.getState>['leagueBeforeRunningEnd'],
  session: SessionSnapshot,
) {
  let league = await leagueService.getCurrentLeague();
  if (!isSessionCurrent(session)) return;
  if (!league) {
    await leagueService.joinLeague();
    if (!isSessionCurrent(session)) return;
    league = await leagueService.getCurrentLeague();
    if (!isSessionCurrent(session)) return;
  }
  if (league && previousLeague?.sessionId === league.sessionId) {
    useAppStore.getState().setPreviousLeagueRank(previousLeague.rank);
  }
  const participant = league?.participants.find((item) => item.isMe);
  if (participant) await leagueService.updateParticipantDistance(participant.id, distanceMeters);
  if (isSessionCurrent(session)) {
    await queryClient.invalidateQueries({ queryKey: queryKeys.league.current });
  }
}

export async function confirmFinishedRun({
  record,
  distanceMeters,
  wasRunTooShort,
  shoeId,
  session,
}: ConfirmFinishedRunOptions): Promise<'confirmed' | 'missing-record'> {
  if (!isSessionCurrent(session)) throw new SessionSupersededError();
  if (wasRunTooShort) return 'confirmed';
  if (!record) return 'missing-record';
  if (record.watchSessionId && record.acceptanceStatus === 'PENDING') return 'confirmed';

  if (shoeId !== null && record.acceptanceStatus !== 'DUPLICATE') {
    await offlineStorageService.addPendingShoePatch(record.id, shoeId, session);
  }
  if (!isSessionCurrent(session)) throw new SessionSupersededError();

  // Persist the choice before scheduling replay. Replay waits for any pending end request.
  void offlineStorageService
    .serializeReplay(() => offlineStorageService.retryPendingShoePatches(session))
    .then((saved) => {
      if (saved) completeShoeUpdate(queryClient, session);
    })
    .catch(() => console.warn('[confirmFinishedRun] Shoe update remains pending'));

  const { leagueBeforeRunningEnd, setPreviousLeagueRank, setLeagueBeforeRunningEnd } =
    useAppStore.getState();
  setPreviousLeagueRank(null);
  if (
    !record.watchSessionId &&
    record.acceptanceStatus !== 'DUPLICATE' &&
    record.acceptanceStatus !== 'PERSONAL_ONLY'
  ) {
    void updateLeagueAfterRun(distanceMeters, leagueBeforeRunningEnd, session).catch(() =>
      console.warn('[confirmFinishedRun] League update unavailable'),
    );
  }

  setLeagueBeforeRunningEnd(null);
  return 'confirmed';
}
