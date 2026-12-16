const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/** Is `version` older than `minimum`? Anything that is not MAJOR.MINOR.PATCH counts as old. */
export function isOlderVersion(version: string, minimum: string): boolean {
  const current = VERSION.exec(version);
  const required = VERSION.exec(minimum);
  if (!required) throw new RangeError(`Invalid minimum version "${minimum}"`);
  if (!current) return true;
  for (let part = 1; part <= 3; part++) {
    const difference = Number(current[part]) - Number(required[part]);
    if (difference !== 0) return difference < 0;
  }
  return false;
}
