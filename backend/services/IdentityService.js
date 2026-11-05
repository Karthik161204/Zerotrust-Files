import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { UserGroup } from '../models/UserGroup.js';
import { AppError, Forbidden, NotImplemented, Unauthenticated } from '../utils/errors.js';

/**
 * IdentityContext (what the rest of the backend consumes):
 *   { userId, email, name, role, groups: [{ id, name }], source }
 *
 * Controllers and AuthorizationService depend ONLY on this shape, never on how the
 * user logged in.
 *
 * Authenticated != Authorized: producing an IdentityContext proves WHO the caller is.
 * It grants no access to any file.
 */

// ============================================================
//  CLOUDFLARE ACCESS WILL PROVIDE THE AUTHENTICATED IDENTITY HERE.
// ============================================================
// Production plan (not implemented, not faked):
//   1. Read the Cf-Access-Jwt-Assertion header.
//   2. Verify its signature against the JWKS at
//      <CLOUDFLARE_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs   (full URL, e.g. https://<team>.cloudflareaccess.com)
//   3. Verify iss and that aud === CLOUDFLARE_ACCESS_AUD, and that it has not expired.
//   4. Return { email } from the verified claims.
// Never trust a bare email header without verifying the JWT.
async function extractFromCloudflareAccess(_req) {
  throw NotImplemented('Cloudflare Access integration point: JWT verification is not implemented yet.');
}

// DEVELOPMENT ONLY. Not Cloudflare Access, not SSO. Refused at startup in production.
async function extractFromDevHeader(req) {
  const email = String(req.get('x-dev-user-email') || '').trim().toLowerCase();
  if (!email) throw Unauthenticated('No identity supplied. (Dev identity: send the X-Dev-User-Email header.)');
  return { email };
}

async function buildContext(email, source) {
  const user = await User.findOne({ email });
  if (!user) {
    // Authenticated by the identity provider, but unknown to this application.
    throw new AppError(403, 'NOT_PROVISIONED', 'You are signed in, but you have not been granted access to this application.');
  }
  if (user.status !== 'active') throw Forbidden('This account is not active.');

  const memberships = await UserGroup.find({ userId: user._id }).populate('groupId', 'name');
  const groups = memberships.filter((m) => m.groupId).map((m) => ({ id: String(m.groupId._id), name: m.groupId.name }));

  return { userId: String(user._id), email: user.email, name: user.name, role: user.role, groups, source };
}

export const IdentityService = {
  async resolve(req) {
    if (config.identity.cloudflareAccessEnabled) {
      const { email } = await extractFromCloudflareAccess(req);
      return buildContext(email, 'cloudflare-access');
    }
    if (config.identity.devEnabled) {
      const { email } = await extractFromDevHeader(req);
      return buildContext(email, 'dev');
    }
    throw Unauthenticated();
  },
};
