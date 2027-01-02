import React from 'react';
import { Alert, Modal } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { RunningControlPanel } from '~/features/running/screens/running/RunningControlPanel';
import { i18n } from '~/i18n';
import { useUserStore } from '~/stores/user/userStore';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockEndRunning = jest.fn();
const mockResumeRunning = jest.fn();
const mockResetRunning = jest.fn();
const mockFinishRestored = jest.fn();
const mockDismissRestored = jest.fn();
let mockRecovery = false;
let mockEndRejection: string | null = null;
let mockScreenFocused = true;
let mockCurrentRecord: { endTimestamp?: number } | null = null;

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => {
    require('react').useEffect(
      () => (mockScreenFocused ? effect() : undefined),
      [effect, mockScreenFocused],
    );
  },
}));
jest.mock('~/features/running/screens/running/RunningStartPanel', () => ({
  RunningStartPanel: () => null,
}));
jest.mock('~/features/running/screens/runningFinished/RunningFinishedScreen', () => ({
  RunningFinishedScreen: () => null,
}));

jest.mock('~/features/running/contexts/RunningContext', () => ({
  useRunning: () => ({
    currentRecord: mockCurrentRecord,
    endRejection: mockEndRejection,
    resetRunning: mockResetRunning,
    pauseRunning: jest.fn(),
    resumeRunning: mockResumeRunning,
    endRunning: mockEndRunning,
    finishRestoredRun: mockRecovery ? mockFinishRestored : undefined,
    dismissRestoredRun: mockRecovery ? mockDismissRestored : undefined,
  }),
}));

jest.mock('~/shared/hooks', () => ({ useBottomActionOffset: () => 74 }));
jest.mock('~/features/running/screens/running/StatsView', () => ({ StatsView: () => null }));
jest.mock('~/features/running/components/MainDistanceCard', () => ({
  MainDistanceCard: () => null,
}));

jest.mock('~/features/running/screens/running/StopButton', () => ({
  StopButton: ({ onStop }: { onStop: () => void }) => {
    const React = require('react');
    const { TouchableOpacity, Text } = require('react-native');
    return React.createElement(
      TouchableOpacity,
      { onPress: onStop },
      React.createElement(Text, null, '종료'),
    );
  },
}));

jest.mock('~/features/running/screens/running/PlayButton', () => ({
  PlayButton: ({ onPress }: { onPress: () => void }) => {
    const React = require('react');
    const { TouchableOpacity, Text } = require('react-native');
    return React.createElement(
      TouchableOpacity,
      { onPress },
      React.createElement(Text, null, '이어 달리기'),
    );
  },
}));

describe('running end recovery', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ko');
    mockScreenFocused = true;
    jest.clearAllMocks();
    useAppStore.getState().resetAppState();
    mockCurrentRecord = null;
    mockRecovery = false;
    mockEndRejection = null;
    useUserStore.setState({
      currentUser: {
        id: 1,
        nickname: 'runner',
        userAccounts: [],
        level: 1,
        createdAt: new Date(0),
      },
    });
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await i18n.changeLanguage('ko');
  });

  it('offers the interrupted phone record only while stopped and never ends on opening', async () => {
    mockRecovery = true;
    renderWithProviders(<RunningControlPanel />);
    expect(screen.getByText('이전 러닝을 종료할까요?')).toBeOnTheScreen();
    expect(mockFinishRestored).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: '취소' }));
    expect(mockDismissRestored).toHaveBeenCalledTimes(1);
    expect(mockFinishRestored).not.toHaveBeenCalled();
    // The StopButton mock invokes the callback after the separately tested hold.
    await act(async () => fireEvent.press(screen.getByText('종료')));
    expect(mockFinishRestored).toHaveBeenCalledTimes(1);
    expect(mockEndRunning).not.toHaveBeenCalled();
    act(() => useAppStore.getState().setRunningState(RunningState.Running));
    expect(screen.queryByText('이전 러닝을 종료할까요?')).toBeNull();
  });

  it.each([
    { name: 'running', state: RunningState.Running },
    { name: 'paused', state: RunningState.Paused },
  ])(
    'keeps $name unsaved after a save error and completes only after a successful retry',
    async ({ state }) => {
      useAppStore.getState().setRunningState(state);
      mockEndRunning.mockImplementationOnce(async () => {
        useAppStore.getState().setRunningState(RunningState.Paused);
        throw new Error('storage-write-failed');
      });
      renderWithProviders(<RunningControlPanel />);

      fireEvent.press(screen.getByText('종료'));

      expect(await screen.findByRole('header', { name: '저장 실패' })).toBeOnTheScreen();
      expect(screen.getByRole('alert')).toHaveTextContent(/종료 버튼을 3초간/);
      expect(Alert.alert).not.toHaveBeenCalled();
      fireEvent.press(screen.getByRole('button', { name: '확인' }));
      expect(screen.queryByRole('alert')).toBeNull();
      expect(mockEndRunning).toHaveBeenCalledTimes(1);
      expect(mockResetRunning).not.toHaveBeenCalled();
      expect(useAppStore.getState().runningState).toBe(RunningState.Paused);

      mockEndRunning.mockImplementationOnce(async () => {
        useAppStore.getState().setRunningState(RunningState.Finished);
        return null;
      });
      fireEvent.press(screen.getByText('종료'));

      await waitFor(() => {
        expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
      });
    },
  );

  it('lets the runner close a preserved, permanently rejected run without resubmitting it', () => {
    mockCurrentRecord = { endTimestamp: 1736091000 };
    mockEndRejection = 'RUNNING_EXCESSIVE_AVERAGE_SPEED';
    useAppStore.getState().setRunningState(RunningState.Paused);
    renderWithProviders(<RunningControlPanel />);
    expect(
      screen.getByText('평균 속도가 러닝 기록 허용 범위를 초과해 저장할 수 없어요.'),
    ).toBeOnTheScreen();
    fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
    expect(mockResetRunning).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: '확인' }));
    expect(mockResetRunning).toHaveBeenCalledTimes(1);
    expect(mockEndRunning).not.toHaveBeenCalled();
  });

  it('does not offer resume after a finalized record failed to save', () => {
    mockCurrentRecord = { endTimestamp: 1736091000 };
    useAppStore.getState().setRunningState(RunningState.Paused);
    renderWithProviders(<RunningControlPanel />);

    expect(screen.queryByText('이어 달리기')).toBeNull();
    expect(screen.getByText('종료')).toBeTruthy();
  });

  it.each([
    { name: 'running', state: RunningState.Running },
    { name: 'paused', state: RunningState.Paused },
  ])(
    'shows a safe validation reason in the $name view instead of advising retry',
    async ({ state }) => {
      useAppStore.getState().setRunningState(state);
      mockEndRunning.mockRejectedValueOnce({
        isAxiosError: true,
        response: {
          status: 400,
          data: {
            message: 'untrusted server diagnostic',
            extra: { code: 'RUNNING_EXCESSIVE_AVERAGE_SPEED' },
          },
        },
      });
      renderWithProviders(<RunningControlPanel />);

      fireEvent.press(screen.getByText('종료'));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        '평균 속도가 러닝 기록 허용 범위를 초과해 저장할 수 없어요.',
      );
      expect(screen.queryByText(/untrusted server diagnostic/)).toBeNull();
      expect(Alert.alert).not.toHaveBeenCalled();
    },
  );

  it('uses the current language after ending swaps the active panel for the paused panel', async () => {
    let failSave!: (error: Error) => void;
    mockEndRunning.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          failSave = reject;
        }),
    );
    useAppStore.getState().setRunningState(RunningState.Running);
    renderWithProviders(<RunningControlPanel />);
    fireEvent.press(screen.getByText('종료'));

    await act(async () => {
      useAppStore.getState().setRunningState(RunningState.Paused);
      await i18n.changeLanguage('ja');
    });
    expect(screen.getByTestId('running-paused-container')).toBeOnTheScreen();
    await act(async () => {
      failSave(new Error('Storage failure'));
    });

    expect(screen.getByRole('header', { name: '保存失敗' })).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'ランニング記録を保存できませんでした。アプリを閉じずに、終了ボタンを3秒間長押ししてもう一度お試しください。',
    );
  });

  it.each(['blur', 'account'] as const)(
    'discards a pending save error after %s changes',
    async (change) => {
      let failSave!: (error: Error) => void;
      mockEndRunning.mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            failSave = reject;
          }),
      );
      useAppStore.getState().setRunningState(RunningState.Running);
      const view = renderWithProviders(<RunningControlPanel />);
      fireEvent.press(screen.getByText('종료'));

      if (change === 'blur') {
        mockScreenFocused = false;
        view.rerender(<RunningControlPanel />);
        mockScreenFocused = true;
        view.rerender(<RunningControlPanel />);
      } else {
        useUserStore.setState({
          currentUser: {
            id: 2,
            nickname: 'other',
            userAccounts: [],
            level: 1,
            createdAt: new Date(0),
          },
        });
      }
      await act(async () => {
        failSave(new Error('Storage failure'));
      });

      expect(screen.queryByRole('alert')).toBeNull();
      expect(Alert.alert).not.toHaveBeenCalled();
    },
  );

  it('still offers resume for an ordinary paused run', () => {
    mockCurrentRecord = {};
    useAppStore.getState().setRunningState(RunningState.Paused);
    renderWithProviders(<RunningControlPanel />);

    fireEvent.press(screen.getByText('이어 달리기'));

    expect(mockResumeRunning).toHaveBeenCalledTimes(1);
  });
});
