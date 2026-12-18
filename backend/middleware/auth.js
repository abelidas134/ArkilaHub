// Login tokens (JWT) and role checks  (NFR-04, NFR-05, FR-ACC-03)
const jwt = require('jsonwebtoken');
const db = require('../db');

const SESSION_MINUTES = 30;   // NFR-05: session ends after 30 minutes without activity

function secret() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing in .env');
  return process.env.JWT_SECRET;
}

function sign(user) {
  return jwt.sign(
    { user_id: user.user_id, role: user.role, full_name: user.full_name },
    secret(),
    { expiresIn: SESSION_MINUTES + 'm' }
  );
}

// Every protected route: checks the token, checks the account is still active,
// and sends a fresh token back so the 30 minute timer restarts on activity.
async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please log in.' });

  let data;
  try {
    data = jwt.verify(token, secret());
  } catch (e) {
    return res.status(401).json({ message: 'Your session ended. Please log in again.' });
  }

  try {
    const [[u]] = await db.query('SELECT user_id, full_name, role, is_active, locked FROM Users WHERE user_id=?', [data.user_id]);
    if (!u || !u.is_active || u.locked) {
      return res.status(401).json({ message: 'This account can no longer log in.' });
    }
    req.user = { user_id: u.user_id, role: u.role, full_name: u.full_name };
    res.setHeader('X-New-Token', sign(req.user));
    next();
  } catch (e) {
    next(e);
  }
}

// roleRequired('staff', 'admin')
function roleRequired(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have access to this.' });
    }
    next();
  };
}

// The user themself, or one of the given roles. Used for /users/:id routes.
function selfOr(...roles) {
  return (req, res, next) => {
    if (req.user && (String(req.user.user_id) === String(req.params.id) || roles.includes(req.user.role))) {
      return next();
    }
    return res.status(403).json({ message: 'You do not have access to this.' });
  };
}

module.exports = { sign, authRequired, roleRequired, selfOr };
