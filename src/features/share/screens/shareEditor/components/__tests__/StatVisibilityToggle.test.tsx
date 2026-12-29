import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useShareEditorState } from '../../hooks/useShareEditorState';
import { StatVisibilityToggle } from '../StatVisibilityToggle';

function EditorControls() {
  const editor = useShareEditorState();
  return (
    <StatVisibilityToggle
      statElements={editor.statElements}
      onToggle={editor.toggleStatVisibility}
      avatarVisible={editor.avatarVisible}
      onAvatarToggle={editor.toggleAvatarVisibility}
    />
  );
}

it('announces each share layer by name and changes its checked state when pressed', () => {
  render(<EditorControls />);
  expect(screen.getByText('표시할 정보')).toBeOnTheScreen();
  for (const name of ['아바타', '거리', '시간', '페이스', '지도']) {
    fireEvent.press(screen.getByRole('switch', { name, checked: true }));
    expect(screen.getByRole('switch', { name, checked: false })).toBeOnTheScreen();
  }
});
