/** Guards against corrupt input (a bug in the caller), not against user mistakes. */
export function assertInteger(value: number, name: string, min = 0): void {
  if (!Number.isSafeInteger(value) || value < min) {
    throw new RangeError(`${name} must be an integer >= ${min}, got ${value}`);
  }
}
