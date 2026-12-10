const db = require('./db');

async function profileComplete(user) {
  const table = user.account_type === 'brand' ? 'brand_profiles' : 'manufacturer_profiles';
  return !!(await db.prepare(`SELECT 1 FROM ${table} WHERE user_id = ?`).get(user.id));
}

async function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    accountType: user.account_type,
    profileComplete: await profileComplete(user),
    createdAt: user.created_at,
    emailVerified: !!user.email_verified,
  };
}

async function getUser(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

module.exports = { profileComplete, publicUser, getUser };
