import { StyleSheet, View } from 'react-native';
import { useBottomActionOffset } from '~/shared/hooks';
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
  const { currentRecord, pauseRunning, resumeRunning, isEnding } = useRunning();
  const buttonBottom = useBottomActionOffset(42);
  const isActive = phase === 'active';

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
