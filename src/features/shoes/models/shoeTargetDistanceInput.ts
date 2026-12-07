export function isShoeTargetDistanceInputValid(value: string): boolean {
  return /^\d+$/.test(value);
}

export function shoeTargetDistanceInputToMeters(value: string): number {
  return parseInt(value, 10) * 1000;
}
