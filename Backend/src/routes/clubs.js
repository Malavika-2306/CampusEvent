import { Router } from 'express';
import { z } from 'zod';
import { prisma, containsFilter } from '../lib/prisma.js';
import { CLUB_STATUS, EVENT_STATUS, ROLES } from '../lib/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { assertClubManager } from '../services/permissions.js';

const router = Router();

const createClubSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(50),
  description: z.string().trim().min(10).max(1000),
});

const announcementSchema = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(4).max(2000),
});

router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { search = '', category = '' } = req.query;

    const where = {
      status: CLUB_STATUS.APPROVED,
      ...(category ? { category: String(category) } : {}),
      ...(search
        ? {
            OR: [
              { name: containsFilter(search) },
              { description: containsFilter(search) },
            ],
          }
        : {}),
    };

    const clubs = await prisma.club.findMany({
      where,
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            memberships: true,
            events: { where: { status: EVENT_STATUS.APPROVED } },
          },
        },
        ...(req.user
          ? {
              memberships: {
                where: { userId: req.user.id },
                select: { role: true },
              },
            }
          : {}),
      },
    });

    const formatted = clubs.map((club) => ({
      id: club.id,
      name: club.name,
      category: club.category,
      description: club.description,
      status: club.status,
      memberCount: club._count.memberships,
      eventCount: club._count.events,
      myMembershipRole: club.memberships?.[0]?.role || null,
      createdAt: club.createdAt,
    }));

    res.json({ clubs: formatted });
  })
);

router.get(
  '/:id',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const club = await prisma.club.findUnique({
      where: { id: req.params.id },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        memberships: {
          include: {
            user: { select: { id: true, name: true, department: true } },
          },
          orderBy: { joinedAt: 'asc' },
        },
        events: {
          where: { status: EVENT_STATUS.APPROVED },
          include: {
            venue: true,
            _count: {
              select: {
                registrations: { where: { status: 'REGISTERED' } },
              },
            },
          },
          orderBy: { startTime: 'asc' },
        },
        announcements: {
          include: { author: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!club) {
      throw new AppError(404, 'Club not found');
    }

    const canViewNonApproved =
      req.user &&
      (req.user.role === ROLES.ADMIN || club.createdById === req.user.id);
    if (club.status !== CLUB_STATUS.APPROVED && !canViewNonApproved) {
      throw new AppError(404, 'Club not found');
    }

    const myMembership = req.user
      ? club.memberships.find((m) => m.userId === req.user.id)
      : null;

    res.json({
      club: {
        id: club.id,
        name: club.name,
        category: club.category,
        description: club.description,
        status: club.status,
        reviewNote: club.reviewNote,
        createdBy: club.createdBy,
        memberCount: club.memberships.length,
        officers: club.memberships
          .filter((m) => m.role === 'OFFICER')
          .map((m) => m.user),
        myMembershipRole: myMembership?.role || null,
        events: club.events.map((ev) => ({
          ...ev,
          registeredCount: ev._count.registrations,
        })),
        announcements: club.announcements,
      },
    });
  })
);

router.post(
  '/',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const data = createClubSchema.parse(req.body);
    const status =
      req.user.role === ROLES.ADMIN ? CLUB_STATUS.APPROVED : CLUB_STATUS.PENDING;

    const club = await prisma.$transaction(async (tx) => {
      const created = await tx.club.create({
        data: {
          ...data,
          status,
          createdById: req.user.id,
        },
      });
      await tx.clubMembership.create({
        data: {
          userId: req.user.id,
          clubId: created.id,
          role: 'OFFICER',
        },
      });
      return created;
    });

    res.status(201).json({ club });
  })
);

router.post(
  '/:id/join',
  requireAuth,
  asyncHandler(async (req, res) => {
    const club = await prisma.club.findUnique({ where: { id: req.params.id } });
    if (!club || club.status !== CLUB_STATUS.APPROVED) {
      throw new AppError(404, 'Approved club not found');
    }

    const existing = await prisma.clubMembership.findUnique({
      where: {
        userId_clubId: { userId: req.user.id, clubId: club.id },
      },
    });
    if (existing) {
      return res.json({ membership: existing, joined: true });
    }

    const membership = await prisma.clubMembership.create({
      data: {
        userId: req.user.id,
        clubId: club.id,
        role: 'MEMBER',
      },
    });

    res.status(201).json({ membership, joined: true });
  })
);

router.delete(
  '/:id/join',
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await prisma.clubMembership.findUnique({
      where: {
        userId_clubId: { userId: req.user.id, clubId: req.params.id },
      },
    });
    if (!existing) {
      throw new AppError(404, 'Membership not found');
    }
    if (existing.role === 'OFFICER') {
      const officerCount = await prisma.clubMembership.count({
        where: { clubId: req.params.id, role: 'OFFICER' },
      });
      if (officerCount <= 1) {
        throw new AppError(400, 'Cannot leave club as its only officer');
      }
    }

    await prisma.clubMembership.delete({ where: { id: existing.id } });
    res.json({ joined: false });
  })
);

router.post(
  '/:id/announcements',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const data = announcementSchema.parse(req.body);
    await assertClubManager(req.user, req.params.id);

    const announcement = await prisma.announcement.create({
      data: {
        title: data.title,
        body: data.body,
        clubId: req.params.id,
        authorId: req.user.id,
      },
      include: { author: { select: { id: true, name: true } } },
    });

    res.status(201).json({ announcement });
  })
);

export default router;
