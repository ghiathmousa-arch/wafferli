import { expect, it } from "vitest";
import { isOlderVersion } from "./app-version";

it.each([
  ["1.2.3", "1.2.3", false],
  ["1.2.2", "1.2.3", true],
  ["1.10.0", "1.9.0", false],
  ["1.9.0", "1.10.0", true],
  ["2.0.0", "1.99.99", false],
  ["0.9.9", "1.0.0", true],
  ["", "1.0.0", true],
  ["abc", "1.0.0", true],
])("%s older than %s: %s", (version, minimum, expected) => {
  expect(isOlderVersion(version, minimum)).toBe(expected);
});
