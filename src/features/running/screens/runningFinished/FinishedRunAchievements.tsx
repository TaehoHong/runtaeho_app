import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NewAchievementsBanner } from '~/features/achievements/components/NewAchievementsBanner';
import { useAchievementCheck } from '~/features/achievements/hooks/useAchievementCheck';
import { useAchievementSession } from '~/features/achievements/queries/achievementQueries';
import { useRunning } from '../../contexts/RunningContext';

/** Shows what the run earned once the server has accepted it. A queued run is settled later. */
export function FinishedRunAchievements() {
  const { top } = useSafeAreaInsets();
  const { currentRecord } = useRunning();
  const session = useAchievementSession();
  const result = useAchievementCheck(
    session,
    'run',
    currentRecord?.acceptanceStatus === 'ACCEPTED',
  );
  if (!result) return null;
  return (
    <View style={[styles.scene, { top: top + 12 }]} pointerEvents="none">
      <NewAchievementsBanner result={result} session={session} />
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { position: 'absolute', left: 16, right: 16 },
});
