import type { DebugParamSpec } from './debugParams';

/**
 * The URL query for the dev panel's choices (`?a=b&c=d`): only values that
 * differ from their option's default, in the spec list's order, so the URL
 * stays short and readable. Empty string when everything is default.
 */
export function devQuery(
  values: Readonly<Record<string, string>>,
  specs: readonly DebugParamSpec[],
): string {
  const params = new URLSearchParams();
  for (const spec of specs) {
    const value = (values[spec.name] ?? spec.default).trim();
    if (value !== '' && value !== spec.default) {
      params.set(spec.name, value);
    }
  }
  const query = params.toString();
  return query === '' ? '' : `?${query}`;
}

/** The current value of each option: what the URL says, or its default. */
export function currentDevValues(
  search: string,
  specs: readonly DebugParamSpec[],
): Record<string, string> {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    specs.map((spec) => [spec.name, params.get(spec.name) ?? spec.default]),
  );
}
