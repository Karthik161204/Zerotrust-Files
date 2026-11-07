import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { UserGroup } from '../models/UserGroup.js';
import { storageService } from '../services/StorageService.js';

export const health = (_req, res) => {
  res.json({
    status: 'ok',
    storageProvider: storageService.providerName,
    identitySource: config.identity.cloudflareAccessEnabled ? 'cloudflare-access' : config.identity.devEnabled ? 'dev' : 'none',
  });
};

// The current IdentityContext, as the backend sees it.
export const me = (req, res) => {
  const { userId, email, name, role, groups, source } = req.identity;
  res.json({ id: userId, email, name, role, groups, identitySource: source });
};

// DEV ONLY: lists seeded users so the frontend can offer a dev identity switcher.
export const devUsers = async (_req, res) => {
  const users = await User.find().sort({ name: 1 });
  const memberships = await UserGroup.find().populate('groupId', 'name');
  res.json(
    users.map((u) => ({
      name: u.name,
      email: u.email,
      role: u.role,
      groups: memberships.filter((m) => String(m.userId) === String(u._id) && m.groupId).map((m) => m.groupId.name),
    }))
  );
};
