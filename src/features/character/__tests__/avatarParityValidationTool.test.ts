const {
  DEFAULT_VALIDATION_COMMANDS,
  runAvatarParityValidation,
} = require('../../../../tools/run-avatar-parity-validation.cjs');

describe('avatar parity validation tool', () => {
  it('records passed and skipped validation commands with command-line evidence', () => {
    const calls: Array<{ command: string; args: string[]; cwd: string }> = [];
    const report = runAvatarParityValidation({
      appRoot: '/tmp/app',
      now: () => new Date('2026-07-02T00:00:00.000Z'),
      commands: [
        {
          id: 'unit',
          label: 'Relevant unit tests',
          command: 'npm',
          args: ['run', 'test:unit', '--', 'avatar.test.ts'],
          required: true,
        },
        {
          id: 'device-smoke',
          label: 'Simulator/emulator smoke',
          command: 'npm',
          args: ['run', 'test:e2e:ios'],
          required: false,
          skipReason: 'no booted simulator or connected emulator',
        },
      ],
      runner: ({ command, args, cwd }: { command: string; args: string[]; cwd: string }) => {
        calls.push({ command, args, cwd });
        return {
          exitCode: 0,
          stdout: 'PASS',
          stderr: '',
          durationMs: 12,
        };
      },
    });

    expect(calls).toEqual([
      {
        command: 'npm',
        args: ['run', 'test:unit', '--', 'avatar.test.ts'],
        cwd: '/tmp/app',
      },
    ]);
    expect(report).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      summary: {
        totalCommands: 2,
        passed: 1,
        failed: 0,
        skipped: 1,
        complete: false,
      },
      commands: [
        {
          id: 'unit',
          label: 'Relevant unit tests',
          status: 'passed',
          commandLine: 'npm run test:unit -- avatar.test.ts',
          exitCode: 0,
          durationMs: 12,
          stdoutTail: 'PASS',
          stderrTail: '',
        },
        {
          id: 'device-smoke',
          label: 'Simulator/emulator smoke',
          status: 'skipped',
          commandLine: 'npm run test:e2e:ios',
          skipReason: 'no booted simulator or connected emulator',
        },
      ],
    });
  });

  it('keeps the Unity capture request handoff in the default validation evidence set', () => {
    const unitCommand = DEFAULT_VALIDATION_COMMANDS.find(
      (command: { id: string }) => command.id === 'avatar-parity-unit-tests'
    );
    const captureRequestCommand = DEFAULT_VALIDATION_COMMANDS.find(
      (command: { id: string }) => command.id === 'unity-capture-request'
    );

    expect(unitCommand.args).toEqual(
      expect.arrayContaining([
        'src/features/character/__tests__/avatarUnityCaptureRequestTool.test.ts',
      ])
    );
    expect(captureRequestCommand).toMatchObject({
      id: 'unity-capture-request',
      label: 'Unity external capture request handoff',
      command: 'npm',
      args: ['run', 'avatar:parity:capture-request'],
      required: true,
    });
  });

  it('keeps the review bundle in the default validation evidence set', () => {
    const unitCommand = DEFAULT_VALIDATION_COMMANDS.find(
      (command: { id: string }) => command.id === 'avatar-parity-unit-tests'
    );
    const reviewBundleCommand = DEFAULT_VALIDATION_COMMANDS.find(
      (command: { id: string }) => command.id === 'review-bundle'
    );

    expect(unitCommand.args).toEqual(
      expect.arrayContaining([
        'src/features/character/__tests__/avatarParityReviewBundleTool.test.ts',
      ])
    );
    expect(reviewBundleCommand).toMatchObject({
      id: 'review-bundle',
      label: 'Avatar parity visual review bundle',
      command: 'npm',
      args: ['run', 'avatar:parity:review-bundle'],
      required: true,
    });
  });

  it('keeps the share export device capture request in the default validation evidence set', () => {
    const unitCommand = DEFAULT_VALIDATION_COMMANDS.find(
      (command: { id: string }) => command.id === 'avatar-parity-unit-tests'
    );
    const requestCommand = DEFAULT_VALIDATION_COMMANDS.find(
      (command: { id: string }) => command.id === 'share-export-device-capture-request'
    );

    expect(unitCommand.args).toEqual(
      expect.arrayContaining([
        'src/features/character/__tests__/avatarShareExportDeviceCaptureRequestTool.test.ts',
      ])
    );
    expect(requestCommand).toMatchObject({
      id: 'share-export-device-capture-request',
      label: 'Share export device capture request handoff',
      command: 'npm',
      args: ['run', 'avatar:parity:share-export-device-request'],
      required: true,
    });
  });

  it('keeps app-runtime parity regressions in the default validation evidence set', () => {
    const unitCommand = DEFAULT_VALIDATION_COMMANDS.find(
      (command: { id: string }) => command.id === 'avatar-parity-unit-tests'
    );

    expect(unitCommand.args).toEqual(
      expect.arrayContaining([
        'src/features/character/runtime/__tests__/JsCharacterRuntime.test.ts',
        'src/features/running/__tests__/useCharacterRuntimeControl.test.tsx',
      ])
    );
  });
});
