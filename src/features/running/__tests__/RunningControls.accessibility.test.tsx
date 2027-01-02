import { act, fireEvent, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { i18n } from '~/i18n';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { PauseButton } from '../screens/running/PauseButton';
import { PlayButton } from '../screens/running/PlayButton';
import { StartButton } from '../screens/running/StartButton';
import { StopButton } from '../screens/running/StopButton';
import { CompleteButton } from '../screens/runningFinished/CompleteButton';
import { ShareButton } from '../screens/runningFinished/ShareButton';

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await act(async () => {
    await i18n.changeLanguage('ko');
  });
});

describe('hold to finish', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  it('requires a fresh uninterrupted three seconds and fires once before release', () => {
    const end = jest.fn();
    renderWithProviders(<StopButton onStop={end} />);
    const stop = screen.getByRole('button', { name: '러닝 종료' });
    fireEvent.press(stop);
    expect(end).not.toHaveBeenCalled();
    fireEvent(stop, 'pressIn');
    act(() => jest.advanceTimersByTime(2999));
    fireEvent(stop, 'pressOut');
    act(() => jest.advanceTimersByTime(1000));
    expect(end).not.toHaveBeenCalled();
    fireEvent(stop, 'pressIn');
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText('1')).toBeOnTheScreen();
    act(() => jest.advanceTimersByTime(999));
    expect(end).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(end).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(3500));
    fireEvent(stop, 'pressOut');
    fireEvent.press(stop);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('checks native touch duration if release reaches JS before the last timer tick', () => {
    const end = jest.fn();
    renderWithProviders(<StopButton onStop={end} />);
    const stop = screen.getByRole('button', { name: '러닝 종료' });
    fireEvent(stop, 'pressIn', { nativeEvent: { timestamp: 1000 } });
    fireEvent(stop, 'pressOut', { nativeEvent: { timestamp: 3999 } });
    expect(end).not.toHaveBeenCalled();
    fireEvent(stop, 'pressIn', { nativeEvent: { timestamp: 5000 } });
    act(() => jest.advanceTimersByTime(2980));
    fireEvent(stop, 'pressOut', { nativeEvent: { timestamp: 8000 } });
    expect(end).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(1000));
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('cancels a hold on background, disable and unmount', () => {
    const end = jest.fn();
    const subscriptions = jest.spyOn(AppState, 'addEventListener');
    const view = renderWithProviders(<StopButton onStop={end} />);
    const begin = () => {
      fireEvent(screen.getByRole('button', { name: '러닝 종료' }), 'pressIn');
      act(() => jest.advanceTimersByTime(2500));
    };
    begin();
    act(() => {
      subscriptions.mock.calls.forEach(([event, notify]) => {
        if (event === 'change') notify('background');
      });
      jest.advanceTimersByTime(500);
    });
    begin();
    view.rerender(<StopButton onStop={end} disabled />);
    act(() => jest.advanceTimersByTime(500));
    view.rerender(<StopButton onStop={end} />);
    begin();
    view.unmount();
    act(() => jest.advanceTimersByTime(500));
    expect(end).not.toHaveBeenCalled();
  });

  it('allows an immediate cancel while the recorder has not started', () => {
    const cancel = jest.fn();
    renderWithProviders(<StopButton cancelStart onStop={cancel} />);
    fireEvent.press(screen.getByRole('button', { name: '취소' }));
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

it('exposes the icon actions and updates their spoken names with the app language', async () => {
  const onPause = jest.fn();
  const onResume = jest.fn();
  const onStop = jest.fn();
  renderWithProviders(
    <>
      <PauseButton onPress={onPause} />
      <PlayButton onPress={onResume} />
      <StopButton onStop={onStop} disabled />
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
