export class RunningStartError extends Error {
  constructor(
    readonly reason: 'permission' | 'cancelled',
    message: string,
  ) {
    super(message);
    this.name = 'RunningStartError';
  }
}
