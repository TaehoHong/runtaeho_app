import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { GREY } from '~/shared/styles';
import { locationService } from '../../services/LocationService';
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
  phase: 'starting' | 'active' | 'paused';
  onStop: () => void;
}

export function RunningTrackingPanel({ phase, onStop }: RunningTrackingPanelProps) {
  useAppLanguage();
  const {
    currentRecord,
    pauseRunning,
    resumeRunning,
    isEnding,
    endRejection,
    resetRunning,
    startingAt,
    watchStartSent,
  } = useRunning();
  const bottomClearance = useBottomActionOffset(42);
  const isActive = phase === 'active';
  const starting = phase === 'starting';
  // The phone already has a measured anchor while its record ID is in flight.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!starting || !startingAt) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [starting, startingAt]);
  const startingElapsed = startingAt ? Math.max(0, Math.floor((now - startingAt) / 1000)) : null;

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
        <StatsView
          paceType={isActive ? 'instant' : 'average'}
          startingElapsed={starting ? startingElapsed : undefined}
        />
      </View>
      {starting ? (
        <MainDistanceCard
          distanceMeters={startingAt ? locationService.totalDistanceMeters : null}
        />
      ) : (
        <MainDistanceCard />
      )}
      <View testID={`running-${phase}-button-container`} style={styles.buttonContainer}>
        {starting ? (
          <ActivityIndicator color={GREY[500]} />
        ) : isActive ? (
          <PauseButton disabled={isEnding} onPress={pauseRunning} />
        ) : (
          currentRecord?.endTimestamp === undefined && (
            <PlayButton disabled={isEnding} onPress={resumeRunning} />
          )
        )}
        {(!starting || (!watchStartSent && !startingAt)) && (
          <StopButton
            key={currentRecord?.watchSessionId ?? currentRecord?.id}
            disabled={isEnding}
            cancelStart={starting}
            onStop={onStop}
          />
        )}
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
