import { act, fireEvent, screen } from '@testing-library/react-native';
import { i18n } from '~/i18n';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { PauseButton } from '../screens/running/PauseButton';
import { PlayButton } from '../screens/running/PlayButton';
import { StartButton } from '../screens/running/StartButton';
import { StopButton } from '../screens/running/StopButton';
import { CompleteButton } from '../screens/runningFinished/CompleteButton';
import { ShareButton } from '../screens/runningFinished/ShareButton';

afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('ko');
  });
});

it('RUN-SCREEN-004 updates the spoken names of running controls after a language change', async () => {
  const onPause = jest.fn();
  const onResume = jest.fn();
  const onStop = jest.fn();
  renderWithProviders(
    <>
      <PauseButton onPress={onPause} />
      <PlayButton onPress={onResume} />
      <StopButton onPress={onStop} disabled />
    </>,
  );

  fireEvent.press(screen.getByRole('button', { name: '러닝 일시정지' }));
  fireEvent.press(screen.getByRole('button', { name: '러닝 재개' }));
  const stop = screen.getByRole('button', { name: '러닝 종료', disabled: true });
  expect(stop).toBeDisabled();
  fireEvent.press(stop);
  expect(onPause).toHaveBeenCalledTimes(1);
  expect(onResume).toHaveBeenCalledTimes(1);
  expect(onStop).not.toHaveBeenCalled();

  await act(async () => {
    await i18n.changeLanguage('ja');
  });
  expect(screen.getByRole('button', { name: 'ランニングを一時停止' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'ランニングを再開' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'ランニングを終了', disabled: true })).toBeDisabled();
});

it('exposes the start, share and confirmation actions as buttons with their disabled state', () => {
  renderWithProviders(
    <>
      <StartButton onPress={jest.fn()} haveRunningRecord={false} />
      <ShareButton onPress={jest.fn()} disabled />
      <CompleteButton onPress={jest.fn()} disabled />
    </>,
  );

  expect(screen.getByRole('button', { name: '러닝 시작', disabled: false })).toBeEnabled();
  expect(screen.getByRole('button', { name: '공유하기', disabled: true })).toBeDisabled();
  expect(screen.getByRole('button', { name: '확인', disabled: true })).toBeDisabled();
});
