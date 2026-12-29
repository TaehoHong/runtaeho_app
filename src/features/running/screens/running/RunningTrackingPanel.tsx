import { ScrollView, StyleSheet, View } from 'react-native';
import { useBottomActionOffset } from '~/shared/hooks';
import { useAppLanguage } from '~/i18n';
import {
  getRunningRejectionMessage,
  RunningValidationError,
} from '../../services/runningRejection';
import { RunningSaveErrorModal } from './RunningSaveErrorModal';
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
  useAppLanguage();
  const { currentRecord, pauseRunning, resumeRunning, isEnding, endRejection, resetRunning } =
    useRunning();
  const bottomClearance = useBottomActionOffset(42);
  const isActive = phase === 'active';

  if (endRejection) {
    return (
      <RunningSaveErrorModal
        message={getRunningRejectionMessage(new RunningValidationError(endRejection))}
        onConfirm={resetRunning}
        disabled={isEnding}
        requireConfirmation
      />
    );
  }

  return (
    <ScrollView
      testID={`running-${phase}-container`}
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: bottomClearance }]}
      bounces={false}
    >
      <View testID={`running-${phase}-stats-section`} style={styles.statsSection}>
        <StatsView paceType={isActive ? 'instant' : 'average'} />
      </View>
      <MainDistanceCard />
      <View testID={`running-${phase}-button-container`} style={styles.buttonContainer}>
        {isActive ? (
          <PauseButton disabled={isEnding} onPress={pauseRunning} />
        ) : (
          currentRecord?.endTimestamp === undefined && (
            <PlayButton disabled={isEnding} onPress={resumeRunning} />
          )
        )}
        <StopButton disabled={isEnding} onPress={onStop} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingTop: 26,
    paddingHorizontal: 32,
  },
  statsSection: {
    marginBottom: 34,
  },
  buttonContainer: {
    marginTop: 34,
    gap: 96,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
