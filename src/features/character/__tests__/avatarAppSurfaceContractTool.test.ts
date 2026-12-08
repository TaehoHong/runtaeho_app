const path = require('path');

const {
  buildAvatarAppSurfaceContractReport,
} = require('../../../../tools/verify-avatar-app-surface-contracts.cjs');

const APP_ROOT = path.resolve(__dirname, '../../../..');

interface SurfaceEvidence {
  path: string;
  matchedSnippets: string[];
}

interface AppSurfaceReportEntry {
  screen: string;
  requiredBehavior: string;
  contractStatus: string;
  sourceEvidence: SurfaceEvidence[];
  testEvidence: SurfaceEvidence[];
  remainingEvidence: string[];
}

describe('avatar app surface contract tool', () => {
  it('records source and test evidence for every app surface in the parity goal', () => {
    const report = buildAvatarAppSurfaceContractReport({ appRoot: APP_ROOT });

    expect(report.schemaVersion).toBe(1);
    expect(report.summary.totalSurfaces).toBe(5);
    expect(report.summary.contractVerifiedSurfaces).toBe(5);
    expect(report.summary.screensRequiringManualVisualVerification).toEqual([
      'AvatarPreview',
      'RunningView',
      'ShareEditor',
      'Share export',
      'LeagueResult',
    ]);

    expect(report.surfaces.map((surface: AppSurfaceReportEntry) => surface.screen)).toEqual([
      'AvatarPreview',
      'RunningView',
      'ShareEditor',
      'Share export',
      'LeagueResult',
    ]);

    const avatarPreview = report.surfaces.find(
      (surface: AppSurfaceReportEntry) => surface.screen === 'AvatarPreview'
    );
    expect(avatarPreview.contractStatus).toBe('verified');
    expect(avatarPreview.sourceEvidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'src/features/avatar/screens/avatar/AvatarPreview.tsx',
          matchedSnippets: expect.arrayContaining(['syncAvatar(items, hairColor']),
        }),
      ])
    );
    expect(avatarPreview.testEvidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'src/features/avatar/__tests__/AvatarPreview.initialSync.test.tsx',
          matchedSnippets: expect.arrayContaining(['#8B4513']),
        }),
      ])
    );

    const runningView = report.surfaces.find(
      (surface: AppSurfaceReportEntry) => surface.screen === 'RunningView'
    );
    expect(runningView.sourceEvidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'src/features/running/hooks/tracking/useUnityCharacterControl.ts',
          matchedSnippets: expect.arrayContaining([
            'setCharacterSpeed(speed)',
            'stopCharacter()',
          ]),
        }),
      ])
    );
    expect(runningView.testEvidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'src/features/character/runtime/__tests__/JsCharacterRuntime.test.ts',
          matchedSnippets: expect.arrayContaining([
            'matches Unity speed-driven MOVE bool behavior for RunningView control',
          ]),
        }),
      ])
    );

    const shareEditor = report.surfaces.find(
      (surface: AppSurfaceReportEntry) => surface.screen === 'ShareEditor'
    );
    expect(shareEditor.sourceEvidence[0].matchedSnippets).toEqual(
      expect.arrayContaining([
        'setPoseForSlider(toCharacterMotion',
        'setAnimationNormalizedTime(nextAnimationTime)',
        'setCharacterPosition(',
        'setCharacterScale(scale)',
        'setCharacterRotation(rotation)',
        'setCharacterVisible(visible)',
      ])
    );

    const shareExport = report.surfaces.find(
      (surface: AppSurfaceReportEntry) => surface.screen === 'Share export'
    );
    expect(shareExport.requiredBehavior).toContain('rendered avatar scene');
    expect(shareExport.sourceEvidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'src/features/share/screens/shareEditor/ShareEditorScreen.tsx',
          matchedSnippets: expect.arrayContaining([
            'prepareExportSurface()',
            'prepareSceneForCapture(isCurrent)',
            'shareResult(exportStageRef, bounds, isCurrent)',
          ]),
        }),
      ])
    );
    expect(shareExport.remainingEvidence).toEqual(
      expect.arrayContaining([
        expect.stringContaining('actual iOS or Android capture'),
      ])
    );

    const leagueResult = report.surfaces.find(
      (surface: AppSurfaceReportEntry) => surface.screen === 'LeagueResult'
    );
    expect(leagueResult.sourceEvidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'src/features/league/hooks/useLeagueResultAnimation.ts',
          matchedSnippets: expect.arrayContaining([
            'LeagueResultStatus.PROMOTED',
            "return 'ATTACK'",
            'setCharacterMotion(motion)',
          ]),
        }),
      ])
    );
  });
});
