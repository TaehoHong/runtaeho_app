import React from 'react';

type GlobalJsCharacterHostModule = typeof import('./GlobalJsCharacterHost');
let GlobalJsCharacterHostComponent: React.ComponentType | null = null;

const getGlobalJsCharacterHost = (): React.ComponentType => {
  if (!GlobalJsCharacterHostComponent) {
    GlobalJsCharacterHostComponent = (
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./GlobalJsCharacterHost') as GlobalJsCharacterHostModule
    ).GlobalJsCharacterHost;
  }

  return GlobalJsCharacterHostComponent;
};

export const GlobalCharacterHost: React.FC = () => {
  const GlobalJsCharacterHost = getGlobalJsCharacterHost();
  return <GlobalJsCharacterHost />;
};

export default GlobalCharacterHost;
