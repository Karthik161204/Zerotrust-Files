import { ACTIONS } from './constants.js';

const same = (a, b) => String(a) === String(b);

/**
 * Pure authorization decision. No I/O.
 *
 * chain  : [target, parentFolder, grandparentFolder, ...]  (target first)
 *          each node: { type, id, ownerId }
 * grants : permission records already filtered to this user/groups (re-checked here anyway)
 *
 * Rules (documented so the behaviour is predictable):
 *  1. Walk from the target upward. The CLOSEST level that says anything wins.
 *  2. Within one level: explicit DENY > ownership > explicit ALLOW.
 *  3. No matching rule anywhere => DENY (default deny).
 *  4. Being authenticated, or having an admin role, grants nothing here by itself.
 */
export function evaluatePolicy({ userId, groupIds = [], chain, grants, action }) {
  if (!ACTIONS.includes(action)) throw new Error(`Unknown action: ${action}`);
  if (!chain || chain.length === 0) throw new Error('Resource chain must not be empty');

  const groupSet = new Set(groupIds.map(String));
  const appliesToUser = (g) =>
    (g.subjectType === 'user' && same(g.subjectId, userId)) ||
    (g.subjectType === 'group' && groupSet.has(String(g.subjectId)));

  for (let level = 0; level < chain.length; level++) {
    const node = chain[level];
    const here = grants.filter(
      (g) => g.resourceType === node.type && same(g.resourceId, node.id) && g.actions.includes(action) && appliesToUser(g)
    );

    const deny = here.find((g) => g.effect === 'DENY');
    if (deny) return outcome(false, 'EXPLICIT_DENY', level, deny);

    if (same(node.ownerId, userId)) {
      return { allowed: true, reason: 'OWNER', level, inherited: level > 0, grantId: null, via: null };
    }

    const allow = here.find((g) => g.effect === 'ALLOW');
    if (allow) return outcome(true, 'GRANTED', level, allow);
  }

  return { allowed: false, reason: 'NO_MATCHING_GRANT', level: null, inherited: false, grantId: null, via: null };
}

function outcome(allowed, reason, level, grant) {
  return {
    allowed,
    reason,
    level,
    inherited: level > 0,
    grantId: grant._id ?? grant.id ?? null,
    via: grant.subjectType,
  };
}
