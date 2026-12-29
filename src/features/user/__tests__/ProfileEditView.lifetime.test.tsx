import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useUserStore } from '~/stores/user/userStore';
import { createUser } from '../models/User';
import { ProfileEditScreen } from '../screens/ProfileEditScreen';

const mockBack = jest.fn();
const mockUpdate = jest.fn();
const mockRefresh = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('~/shared/hooks', () => ({ useMediaPicker: () => ({ pickMedia: jest.fn() }) }));
jest.mock('../api/userApi', () => ({
  userService: {
    getUserData: (...args: unknown[]) => mockRefresh(...args),
    updateProfile: (...args: unknown[]) => mockUpdate(...args),
  },
}));
const savedProfile = { id: 7, nickname: 'after', profileImageUrl: 'https://cdn.example/image.png' };
beforeEach(() => {
  useUserStore.setState({ currentUser: createUser({ id: 7, nickname: 'before' }) });
  mockUpdate.mockResolvedValue(savedProfile);
  mockRefresh.mockRejectedValue(new Error('Read failed after update'));
});

it('keeps an invalid nickname in the form and clears its inline error after correction', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  render(<ProfileEditScreen />);
  const field = screen.getByPlaceholderText('닉네임을 입력하세요');
  fireEvent.changeText(field, ' 태 ');
  fireEvent.press(screen.getByText('저장'));

  expect(screen.getByRole('alert')).toHaveTextContent('닉네임은 2자 이상이어야 합니다.');
  expect(field.props.value).toBe(' 태 ');
  expect(screen.getByText('3/20')).toBeOnTheScreen();
  expect(alert).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();

  fireEvent.changeText(field, '태호');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('2/20')).toBeOnTheScreen();
  alert.mockRestore();
});

it('closing during a pending save leaves without a false discard promise and still refreshes the committed profile', async () => {
  let finish!: (value: unknown) => void;
  mockUpdate.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const form = render(<ProfileEditScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('닉네임을 입력하세요'), 'after');
  fireEvent.press(screen.getByText('저장'));
  fireEvent.press(
    screen.UNSAFE_getAllByType(Ionicons).find((node) => node.props.name === 'close')!,
  );
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(alert).not.toHaveBeenCalled();
  form.unmount();
  await act(async () => {
    finish(savedProfile);
  });
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  expect(useUserStore.getState().currentUser).toMatchObject({
    nickname: 'after',
    profileImageURL: savedProfile.profileImageUrl,
  });
  expect(alert).not.toHaveBeenCalled();
  alert.mockRestore();
});

it('a success alert confirmation cannot pop a later screen', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const form = render(<ProfileEditScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('닉네임을 입력하세요'), 'after');
  await act(async () => { fireEvent.press(screen.getByText('저장')); });
  const confirm = alert.mock.calls[0]![2]![0]!.onPress!;
  form.unmount();
  confirm();
  expect(mockBack).not.toHaveBeenCalled();
  alert.mockRestore();
});


it('closing an unsaved draft still asks before discarding changes', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  render(<ProfileEditScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('닉네임을 입력하세요'), 'after');
  fireEvent.press(screen.UNSAFE_getAllByType(Ionicons).find(node => node.props.name === 'close')!);
  expect(alert).toHaveBeenCalledWith('변경 사항 취소', '수정된 내용이 저장되지 않습니다. 나가시겠습니까?', [
    { text: '계속 편집', style: 'cancel' },
    { text: '나가기', style: 'destructive', onPress: expect.any(Function) },
  ]);
  expect(mockBack).not.toHaveBeenCalled();
  alert.mock.calls[0]![2]![1]!.onPress!();
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockUpdate).not.toHaveBeenCalled();
  alert.mockRestore();
});

it('handles save and close in the same render without a discard alert or duplicate save', async () => {
  let finish!: (value: unknown) => void;
  mockUpdate.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const form = render(<ProfileEditScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('닉네임을 입력하세요'), 'after');
  const save = screen.getByText('저장');
  const close = screen.UNSAFE_getAllByType(Ionicons).find(node => node.props.name === 'close')!;
  act(() => {
    fireEvent.press(save);
    fireEvent.press(save);
    fireEvent.press(close);
  });
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(alert).not.toHaveBeenCalled();
  form.unmount();
  await act(async () => { finish(savedProfile); });
  expect(alert).not.toHaveBeenCalled();
  alert.mockRestore();
});
