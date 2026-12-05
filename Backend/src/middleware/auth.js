import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';
import { AppError } from './errorHandler.js';

export const AUTH_COOKIE_NAME = 'campus_token';

const DEV_JWT_FALLBACK = 'campus-activities-dev-secret-change-in-prod';

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret === DEV_JWT_FALLBACK || secret.length < 16) {
      throw new Error('JWT_SECRET must be configured with at least 16 characters in production');
    }
    return secret;
  }
  return secret || DEV_JWT_FALLBACK;
}

export function signAuthToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.[AUTH_COOKIE_NAME]) {
    return req.cookies[AUTH_COOKIE_NAME];
  }
  return null;
}

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  studentId: true,
  role: true,
  department: true,
  createdAt: true,
};

async function resolveUserFromToken(token) {
  const payload = jwt.verify(token, getJwtSecret());
  return prisma.user.findUnique({
    where: { id: payload.sub },
    select: USER_PUBLIC_SELECT,
  });
}

/**
 * Attaches req.user if a valid token is present; does not fail when unauthenticated.
 */
export async function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) {
    return next();
  }
  try {
    const user = await resolveUserFromToken(token);
    if (user) {
      req.user = user;
    }
  } catch {
    // Ignore expired or invalid optional tokens
  }
  return next();
}

/**
 * Requires an authenticated user on the request.
 */
export async function requireAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) {
    return next(new AppError(401, 'Authentication required'));
  }
  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      return next(new AppError(401, 'User account not found'));
    }
    req.user = user;
    return next();
  } catch {
    return next(new AppError(401, 'Invalid or expired authentication token'));
  }
}

/**
 * Enforces that req.user has one of the allowed roles.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to perform this action'));
    }
    return next();
  };
}
