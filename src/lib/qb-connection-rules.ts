/**
 * Pure invariant logic for QB connection flag transitions.
 *
 * Extracted from the API route so it's trivially unit-testable. The route
 * just calls computeNextFlags() and writes the result.
 */

export type ConnectionFlags = {
  isPrimary: boolean;
  readOnly: boolean;
  active: boolean;
};

export type FlagPatch = {
  isPrimary?: boolean;
  readOnly?: boolean;
  active?: boolean;
};

/**
 * Apply a flag patch to an existing connection, resolving invariants:
 *   1. A connection cannot be BOTH isPrimary AND readOnly. If the patch
 *      tries to set readOnly=true (explicit), it wins and primary is
 *      cleared. Otherwise isPrimary wins and readOnly is cleared.
 *   2. An inactive (active=false) connection cannot be isPrimary.
 */
export function computeNextFlags(
  existing: ConnectionFlags,
  patch: FlagPatch,
): ConnectionFlags {
  let isPrimary = patch.isPrimary ?? existing.isPrimary;
  let readOnly = patch.readOnly ?? existing.readOnly;
  const active = patch.active ?? existing.active;

  // Contradiction resolution
  if (isPrimary && readOnly) {
    if (patch.readOnly === true) isPrimary = false;
    else readOnly = false;
  }

  // Inactive connections can't be primary
  if (!active) isPrimary = false;

  return { isPrimary, readOnly, active };
}
