import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma, equalsFilter } from '../lib/prisma.js';
import { ROLES } from '../lib/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { AUTH_COOKIE_NAME, requireAuth, signAuthToken } from '../middleware/auth.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  studentId: z.string().trim().min(2).max(30),
  department: z.string().trim().max(80).optional().or(z.literal('')),
  password: z.string().min(6).max(100),
});

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    email: z.string().trim().min(1).optional(),
    studentId: z.string().trim().min(1).optional(),
    password: z.string().min(1),
  })
  .refine((v) => v.identifier || v.email || v.studentId, {
    message: 'Provide your Student ID or campus email',
  });

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  studentId: z.string().trim().min(2).max(30).optional().or(z.literal('')),
  department: z.string().trim().max(80).optional().or(z.literal('')),
});

function setAuthCookie(res, token) {
  const crossSite = process.env.COOKIE_SAMESITE === 'none';
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: crossSite ? 'none' : 'lax',
    secure: crossSite || process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    studentId: user.studentId,
    role: user.role,
    department: user.department,
    createdAt: user.createdAt,
  };
}

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    if (req.body?.role && req.body.role !== ROLES.STUDENT) {
      throw new AppError(403, 'Public registration is restricted to Student accounts');
    }

    const data = registerSchema.parse(req.body);
    const normalizedStudentId = data.studentId.trim().toUpperCase();

    const [existingEmail, existingStudentId] = await Promise.all([
      prisma.user.findUnique({ where: { email: data.email } }),
      prisma.user.findUnique({ where: { studentId: normalizedStudentId } }),
    ]);

    if (existingEmail) {
      throw new AppError(409, 'An account with this email already exists');
    }
    if (existingStudentId) {
      throw new AppError(409, 'An account with this Student ID already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        studentId: normalizedStudentId,
        department: data.department ? data.department : null,
        passwordHash,
        role: ROLES.STUDENT,
      },
    });

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    res.status(201).json({ user: sanitizeUser(user), token });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);
    const rawIdentifier = (data.identifier || data.studentId || data.email || '').trim();
    const isEmail = rawIdentifier.includes('@');

    const user = isEmail
      ? await prisma.user.findFirst({ where: { email: equalsFilter(rawIdentifier) } })
      : await prisma.user.findFirst({
          where: {
            OR: [
              { studentId: rawIdentifier },
              { studentId: rawIdentifier.toUpperCase() },
            ],
          },
        });

    if (!user) {
      throw new AppError(401, 'Invalid credentials');
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'Invalid credentials');
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    res.json({ user: sanitizeUser(user), token });
  })
);

router.post('/logout', (_req, res) => {
  const crossSite = process.env.COOKIE_SAMESITE === 'none';
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: crossSite ? 'none' : 'lax',
    secure: crossSite || process.env.NODE_ENV === 'production',
  });
  res.json({ ok: true });
});

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const memberships = await prisma.clubMembership.findMany({
      where: { userId: req.user.id },
      orderBy: { joinedAt: 'desc' },
      include: {
        club: { select: { id: true, name: true, category: true, status: true } },
      },
    });
    res.json({ user: req.user, memberships });
  })
);

router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = updateProfileSchema.parse(req.body);
    const nextStudentId =
      req.user.role === ROLES.STUDENT
        ? (data.studentId ? data.studentId.trim().toUpperCase() : req.user.studentId)
        : data.studentId
          ? data.studentId.trim().toUpperCase()
          : null;

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        name: data.name,
        studentId: nextStudentId,
        department: data.department ? data.department : null,
      },
    });
    res.json({ user: sanitizeUser(updated) });
  })
);

export default router;
