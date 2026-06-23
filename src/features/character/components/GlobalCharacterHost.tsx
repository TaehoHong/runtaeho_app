import React from 'react';
import { getConfiguredCharacterRuntimeKind } from '../runtime/characterRuntimeConfig';
import { GlobalUnityHost } from '~/features/unity/components/GlobalUnityHost';

type GlobalJsCharacterHostModule = typeof import('./GlobalJsCharacterHost');
let GlobalJsCharacterHostComponent: React.ComponentType | null = null;

const getGlobalJsCharacterHost = (): React.ComponentType => {
  if (!GlobalJsCharacterHostComponent) {
    // Lazy-load the Skia host only for the js-skia flag so the Unity default path does not load Skia.
    GlobalJsCharacterHostComponent = (
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./GlobalJsCharacterHost') as GlobalJsCharacterHostModule
    ).GlobalJsCharacterHost;
  }

  return GlobalJsCharacterHostComponent;
};

export const GlobalCharacterHost: React.FC = () => {
  if (getConfiguredCharacterRuntimeKind() === 'js-skia') {
    const GlobalJsCharacterHost = getGlobalJsCharacterHost();
    return <GlobalJsCharacterHost />;
  }

  return <GlobalUnityHost />;
};

export default GlobalCharacterHost;
