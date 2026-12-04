import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import {
  CLUB_STATUS,
  EVENT_STATUS,
  NOTIFICATION_TYPES,
  ROLES,
} from '../lib/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { findVenueConflict } from '../services/venueConflict.js';

const router = Router();

const venueSchema = z.object({
  name: z.string().trim().min(2).max(100),
  building: z.string().trim().min(2).max(100),
  capacity: z.coerce.number().int().min(1).max(20000),
});

const reviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  reviewNote: z.string().trim().max(500).optional(),
});

const clubReviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'ARCHIVED']),
  reviewNote: z.string().trim().max(500).optional(),
});

router.get(
  '/venues',
  asyncHandler(async (_req, res) => {
    const venues = await prisma.venue.findMany({ orderBy: { name: 'asc' } });
    res.json({ venues });
  })
);

router.post(
  '/venues',
  requireAuth,
  requireRole(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const data = venueSchema.parse(req.body);
    const venue = await prisma.venue.create({ data });
    res.status(201).json({ venue });
  })
);

router.get(
  '/admin/overview',
  requireAuth,
  requireRole(ROLES.ADMIN),
  asyncHandler(async (_req, res) => {
    const [pendingClubs, pendingEvents, allClubs, allEvents, venues, stats] = await Promise.all([
      prisma.club.findMany({
        where: { status: CLUB_STATUS.PENDING },
        orderBy: { createdAt: 'asc' },
        include: { createdBy: { select: { id: true, name: true, email: true } } },
      }),
      prisma.event.findMany({
        where: { status: EVENT_STATUS.PENDING },
        orderBy: { startTime: 'asc' },
        include: {
          club: { select: { id: true, name: true } },
          venue: true,
          createdBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.club.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: { memberships: true, events: true } },
        },
      }),
      prisma.event.findMany({
        orderBy: { startTime: 'desc' },
        take: 40,
        include: {
          club: { select: { id: true, name: true } },
          venue: { select: { id: true, name: true } },
          _count: {
            select: { registrations: { where: { status: 'REGISTERED' } } },
          },
        },
      }),
      prisma.venue.findMany({ orderBy: { name: 'asc' } }),
      Promise.all([
        prisma.user.count(),
        prisma.club.count({ where: { status: CLUB_STATUS.APPROVED } }),
        prisma.event.count({ where: { status: EVENT_STATUS.APPROVED } }),
        prisma.registration.count({ where: { status: 'REGISTERED' } }),
      ]),
    ]);

    res.json({
      pendingClubs,
      pendingEvents,
      allClubs,
      allEvents: allEvents.map((ev) => ({
        ...ev,
        registeredCount: ev._count.registrations,
      })),
      venues,
      stats: {
        users: stats[0],
        approvedClubs: stats[1],
        approvedEvents: stats[2],
        activeRegistrations: stats[3],
      },
    });
  })
);

router.patch(
  '/admin/clubs/:id/status',
  requireAuth,
  requireRole(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const { status, reviewNote } = clubReviewSchema.parse(req.body);
    const club = await prisma.club.findUnique({ where: { id: req.params.id } });
    if (!club) {
      throw new AppError(404, 'Club not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.club.update({
        where: { id: club.id },
        data: { status, reviewNote: reviewNote || null },
      });

      await tx.notification.create({
        data: {
          userId: club.createdById,
          title:
            status === 'APPROVED'
              ? 'Club Proposal Approved'
              : status === 'ARCHIVED'
                ? 'Club Archived'
                : 'Club Proposal Rejected',
          message:
            status === 'APPROVED'
              ? `Your club "${club.name}" has been approved and is now live in the directory.`
              : `Your club "${club.name}" is now ${status.toLowerCase()}.${reviewNote ? ` Note: ${reviewNote}` : ''}`,
          type: NOTIFICATION_TYPES.APPROVAL,
          link: `/clubs/${club.id}`,
        },
      });

      return saved;
    });

    res.json({ club: updated });
  })
);

router.patch(
  '/admin/events/:id/status',
  requireAuth,
  requireRole(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const { status, reviewNote } = reviewSchema.parse(req.body);
    const event = await prisma.event.findUnique({
      where: { id: req.params.id },
      include: { venue: true },
    });
    if (!event) {
      throw new AppError(404, 'Event not found');
    }

    if (status === EVENT_STATUS.APPROVED) {
      const conflict = await findVenueConflict({
        venueId: event.venueId,
        startTime: event.startTime,
        endTime: event.endTime,
        excludeEventId: event.id,
      });
      if (conflict) {
        throw new AppError(
          409,
          `Cannot approve: ${event.venue.name} is already booked by "${conflict.title}" during that time`
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.event.update({
        where: { id: event.id },
        data: { status, reviewNote: reviewNote || null },
      });

      await tx.notification.create({
        data: {
          userId: event.createdById,
          title: `Event ${status === 'APPROVED' ? 'Approved' : 'Rejected'}`,
          message:
            status === 'APPROVED'
              ? `Your event "${event.title}" has been approved and published.`
              : `Your event "${event.title}" was rejected.${reviewNote ? ` Note: ${reviewNote}` : ''}`,
          type: NOTIFICATION_TYPES.APPROVAL,
          link: `/events/${event.id}`,
        },
      });

      return saved;
    });

    res.json({ event: updated });
  })
);

export default router;
