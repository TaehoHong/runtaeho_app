import { StyleSheet, View } from 'react-native';
import { useBottomActionOffset } from '~/shared/hooks';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY } from '~/shared/styles';
import {
  getRunningRejectionMessage,
  RunningValidationError,
} from '../../services/runningRejection';
import { CompleteButton } from '../runningFinished/CompleteButton';
import { useRunning } from '../../contexts/RunningContext';
import { MainDistanceCard } from '../../components/MainDistanceCard';
import { PauseButton } from './PauseButton';
import { PlayButton } from './PlayButton';
import { StopButton } from './StopButton';
import { StatsView } from './StatsView';

interface RunningTrackingPanelProps {
  phase: 'active' | 'paused';
  onStop: () => void;
}

export function RunningTrackingPanel({ phase, onStop }: RunningTrackingPanelProps) {
  const { currentRecord, pauseRunning, resumeRunning, isEnding, endRejection, resetRunning } =
    useRunning();
  const t = useAppTranslation();
  const buttonBottom = useBottomActionOffset(42);
  const isActive = phase === 'active';

  if (endRejection) {
    return (
      <View style={[styles.container, styles.rejected]}>
        <Text accessibilityRole="header" style={styles.rejectedTitle}>
          {t('저장 실패')}
        </Text>
        <Text accessibilityRole="alert" style={styles.rejectedMessage}>
          {getRunningRejectionMessage(new RunningValidationError(endRejection))}
        </Text>
        <CompleteButton onPress={resetRunning} disabled={isEnding} />
      </View>
    );
  }

  return (
    <View testID={`running-${phase}-container`} style={styles.container}>
      <View testID={`running-${phase}-stats-section`} style={styles.statsSection}>
        <StatsView paceType={isActive ? 'instant' : 'average'} />
      </View>
      <MainDistanceCard />
      <View
        testID={`running-${phase}-button-container`}
        style={[styles.buttonContainer, { bottom: buttonBottom }]}
      >
        {isActive ? (
          <PauseButton disabled={isEnding} onPress={pauseRunning} />
        ) : (
          currentRecord?.endTimestamp === undefined && (
            <PlayButton disabled={isEnding} onPress={resumeRunning} />
          )
        )}
        <StopButton disabled={isEnding} onPress={onStop} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  rejected: { alignItems: 'center', justifyContent: 'center' },
  rejectedTitle: { color: GREY[800], fontSize: 18, fontWeight: '700' },
  rejectedMessage: {
    color: GREY[800],
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    padding: 16,
  },
  statsSection: {
    marginBottom: 16,
  },
  buttonContainer: {
    position: 'absolute',
    left: 58,
    right: 58,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
