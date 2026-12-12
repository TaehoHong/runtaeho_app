import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { permissionManager } from '~/services/PermissionManager';
import { PermissionRequestModal } from '../components/PermissionRequestModal';

const missing = {
  location: false,
  motion: true,
  canRequest: false,
  needsPreciseLocation: true,
  canStartRunning: false,
};

afterEach(() => {
  jest.restoreAllMocks();
});

it('shows only missing access, rechecks on foreground and closes after settings are fixed', async () => {
  let resume: (state: AppStateStatus) => void;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
    resume = handler;
    return { remove: jest.fn() };
  });
  const check = jest
    .spyOn(permissionManager, 'checkRequiredPermissions')
    .mockResolvedValue(missing);
  const open = jest.spyOn(permissionManager, 'openAppSettings').mockResolvedValue(undefined);
  const close = jest.fn();
  renderWithProviders(<PermissionRequestModal visible onClose={close} />);
  expect(await screen.findByText('정확한 위치')).toBeOnTheScreen();
  expect(screen.queryByText('동작 및 피트니스')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: '설정으로 이동' }));
  expect(open).toHaveBeenCalledTimes(1);
  expect(close).not.toHaveBeenCalled();
  check.mockResolvedValue({
    ...missing,
    needsPreciseLocation: false,
    location: true,
    canStartRunning: true,
  });
  act(() => resume('active'));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
});

it('offers a native request for motion that was never asked', async () => {
  const motion = {
    ...missing,
    location: true,
    motion: false,
    canRequest: true,
    needsPreciseLocation: false,
  };
  jest.spyOn(permissionManager, 'checkRequiredPermissions').mockResolvedValue(motion);
  const request = jest
    .spyOn(permissionManager, 'requestForRunning')
    .mockResolvedValue({ ...motion, motion: true, canStartRunning: true });
  const close = jest.fn();
  renderWithProviders(<PermissionRequestModal visible onClose={close} />);
  expect(await screen.findByText('동작 및 피트니스')).toBeOnTheScreen();
  expect(screen.queryByText('위치 권한')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: '권한 요청' }));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(request).toHaveBeenCalledTimes(1);
});
