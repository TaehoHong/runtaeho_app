import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isSessionCurrent } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { useAppStore } from '~/stores/app/appStore';
import { followApi } from './api/followApi';
import {
  nextInviteToken,
  parseInviteLink,
  rememberInvite,
  saveInstallInvite,
} from './services/friendInvite';
import { useInvitationStore } from './stores/invitationStore';

function owner() {
  return useAppStore.getState().authenticatedNavigationSession?.userId ?? null;
}

export function FriendInviteLinkHandler() {
  const route = useContext(AuthRouteContext);
  const session = useAppStore((state) => state.authenticatedNavigationSession);
  const { current, paused } = useInvitationStore();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    const wake = () => {
      if (!active) return;
      useInvitationStore.setState({ paused: false });
      setRevision((value) => value + 1);
    };
    const save = async (url: string | null) => {
      const token = url && parseInviteLink(url);
      if (token) await rememberInvite(token, owner());
      else if (url === null) await saveInstallInvite(owner());
    };
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const token = parseInviteLink(url);
      if (!token) return;
      const showing = useInvitationStore.getState().current;
      if (showing?.source === token && isSessionCurrent(showing.session)) return;
      void rememberInvite(token, owner()).then(wake, () =>
        console.warn('[Invite] Could not save incoming invitation'),
      );
    });
    void Linking.getInitialURL().then(save).then(wake, wake);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const userId = session?.userId;
  const generation = session?.generation;
  useEffect(() => {
    useInvitationStore.setState({ current: null, paused: false });
  }, [userId, generation]);

  useEffect(() => {
    if (
      !revision ||
      current ||
      paused ||
      route !== 'app' ||
      !session ||
      session.userId === null ||
      !isSessionCurrent(session)
    )
      return;
    const controller = new AbortController();
    const { signal } = controller;
    let retry: ReturnType<typeof AppState.addEventListener> | undefined;
    const restore = async (id: number) => {
      const token = await nextInviteToken(id);
      if (signal.aborted || !isSessionCurrent(session)) return;
      const source = token ?? (await followApi.pendingInvitations(session, signal))[0];
      if (!source || signal.aborted || !isSessionCurrent(session)) return;
      router.navigate('/user/friends');
      useInvitationStore.setState({ current: { session, source } });
    };
    void restore(session.userId).catch(() => {
      if (signal.aborted) return;
      retry = AppState.addEventListener('change', (status) => {
        if (status === 'active') setRevision((value) => value + 1);
      });
    });
    return () => {
      controller.abort();
      retry?.remove();
    };
  }, [current, paused, revision, route, session]);

  return null;
}
