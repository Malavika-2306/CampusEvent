import { Router } from 'express';
import { z } from 'zod';
import { prisma, containsFilter } from '../lib/prisma.js';
import {
  CLUB_STATUS,
  EVENT_STATUS,
  NOTIFICATION_TYPES,
  REGISTRATION_STATUS,
  ROLES,
} from '../lib/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { assertClubManager } from '../services/permissions.js';
import { findVenueConflict } from '../services/venueConflict.js';

const router = Router();

const httpUrlSchema = z
  .string()
  .trim()
  .url()
  .refine(
    (val) => {
      const protocol = new URL(val).protocol;
      return protocol === 'http:' || protocol === 'https:';
    },
    { message: 'Banner URL must start with http:// or https://' }
  );

const eventInputSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(10).max(3000),
  category: z.string().trim().min(2).max(50),
  clubId: z.string().min(1),
  venueId: z.string().min(1),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  capacity: z.coerce.number().int().min(1).max(10000),
  bannerUrl: httpUrlSchema.optional().or(z.literal('')),
  publishImmediately: z.boolean().optional(),
});

const updateEventSchema = eventInputSchema.partial().omit({ clubId: true, publishImmediately: true });

const checkInSchema = z
  .object({
    checkInCode: z.string().trim().optional(),
    userId: z.string().trim().optional(),
  })
  .refine((v) => v.checkInCode || v.userId, {
    message: 'Provide either checkInCode or userId',
  });

const announcementSchema = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(4).max(2000),
});

function formatEventSummary(event) {
  const registeredCount = event._count?.registrations ?? 0;
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    category: event.category,
    clubId: event.clubId,
    club: event.club,
    venueId: event.venueId,
    venue: event.venue,
    startTime: event.startTime,
    endTime: event.endTime,
    capacity: event.capacity,
    registeredCount,
    spotsRemaining: Math.max(0, event.capacity - registeredCount),
    bannerUrl: event.bannerUrl,
    status: event.status,
    reviewNote: event.reviewNote,
    createdById: event.createdById,
    myRegistration: event.registrations?.[0] || null,
    createdAt: event.createdAt,
  };
}

router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const {
      search = '',
      category = '',
      clubId = '',
      timeframe = 'upcoming',
      page = '1',
      limit = '24',
    } = req.query;

    const take = Math.min(50, Math.max(1, Number(limit) || 24));
    const currentPage = Math.max(1, Number(page) || 1);
    const skip = (currentPage - 1) * take;
    const now = new Date();

    const where = {
      status: EVENT_STATUS.APPROVED,
      ...(category ? { category: String(category) } : {}),
      ...(clubId ? { clubId: String(clubId) } : {}),
      ...(timeframe === 'upcoming'
        ? { endTime: { gte: now } }
        : timeframe === 'past'
          ? { endTime: { lt: now } }
          : {}),
      ...(search
        ? {
            OR: [
              { title: containsFilter(search) },
              { description: containsFilter(search) },
              { club: { name: containsFilter(search) } },
            ],
          }
        : {}),
    };

    const [events, total] = await Promise.all([
      prisma.event.findMany({
        where,
        skip,
        take,
        orderBy: { startTime: timeframe === 'past' ? 'desc' : 'asc' },
        include: {
          club: { select: { id: true, name: true, category: true } },
          venue: { select: { id: true, name: true, building: true, capacity: true } },
          _count: {
            select: {
              registrations: { where: { status: REGISTRATION_STATUS.REGISTERED } },
            },
          },
          ...(req.user
            ? {
                registrations: {
                  where: { userId: req.user.id },
                  select: { id: true, status: true, checkInCode: true, checkedInAt: true },
                },
              }
            : {}),
        },
      }),
      prisma.event.count({ where }),
    ]);

    res.json({
      events: events.map(formatEventSummary),
      pagination: {
        page: currentPage,
        limit: take,
        total,
        totalPages: Math.max(1, Math.ceil(total / take)),
      },
    });
  })
);

router.get(
  '/:id',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({
      where: { id: req.params.id },
      include: {
        club: { select: { id: true, name: true, category: true, description: true } },
        venue: true,
        createdBy: { select: { id: true, name: true, email: true } },
        announcements: {
          include: { author: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
        _count: {
          select: {
            registrations: { where: { status: REGISTRATION_STATUS.REGISTERED } },
          },
        },
        ...(req.user
          ? {
              registrations: {
                where: { userId: req.user.id },
                select: { id: true, status: true, checkInCode: true, checkedInAt: true },
              },
            }
          : {}),
      },
    });

    if (!event) {
      throw new AppError(404, 'Event not found');
    }

    if (event.status !== EVENT_STATUS.APPROVED) {
      let authorized = false;
      if (req.user) {
        if (req.user.role === ROLES.ADMIN || event.createdById === req.user.id) {
          authorized = true;
        } else {
          const officer = await prisma.clubMembership.findUnique({
            where: { userId_clubId: { userId: req.user.id, clubId: event.clubId } },
          });
          authorized = officer?.role === 'OFFICER';
        }
      }
      if (!authorized) {
        throw new AppError(404, 'Event not found');
      }
    }

    const waitlistedCount = await prisma.registration.count({
      where: { eventId: event.id, status: REGISTRATION_STATUS.WAITLISTED },
    });

    res.json({
      event: {
        ...formatEventSummary(event),
        waitlistedCount,
        createdBy: event.createdBy,
        announcements: event.announcements,
      },
    });
  })
);

router.post(
  '/',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const data = eventInputSchema.parse(req.body);
    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);

    if (endTime <= startTime) {
      throw new AppError(400, 'End time must be after start time');
    }

    await assertClubManager(req.user, data.clubId);

    const [club, venue] = await Promise.all([
      prisma.club.findUnique({ where: { id: data.clubId } }),
      prisma.venue.findUnique({ where: { id: data.venueId } }),
    ]);

    if (!club || club.status !== CLUB_STATUS.APPROVED) {
      throw new AppError(400, 'Events can only be created for an approved club');
    }
    if (!venue) {
      throw new AppError(404, 'Selected venue not found');
    }
    if (data.capacity > venue.capacity) {
      throw new AppError(
        400,
        `Event capacity (${data.capacity}) exceeds ${venue.name} capacity (${venue.capacity})`
      );
    }

    const shouldApprove = req.user.role === ROLES.ADMIN && data.publishImmediately !== false;
    if (shouldApprove) {
      const conflict = await findVenueConflict({
        venueId: venue.id,
        startTime,
        endTime,
      });
      if (conflict) {
        throw new AppError(
          409,
          `Venue is already booked by "${conflict.title}" during that time window`
        );
      }
    }

    const event = await prisma.event.create({
      data: {
        title: data.title,
        description: data.description,
        category: data.category,
        clubId: data.clubId,
        venueId: data.venueId,
        createdById: req.user.id,
        startTime,
        endTime,
        capacity: data.capacity,
        bannerUrl: data.bannerUrl || null,
        status: shouldApprove ? EVENT_STATUS.APPROVED : EVENT_STATUS.PENDING,
      },
      include: {
        club: { select: { id: true, name: true, category: true } },
        venue: { select: { id: true, name: true, building: true, capacity: true } },
      },
    });

    res.status(201).json({ event });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const existing = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError(404, 'Event not found');
    }
    if (existing.status === EVENT_STATUS.CANCELLED) {
      throw new AppError(400, 'Cancelled events cannot be edited');
    }
    await assertClubManager(req.user, existing.clubId);

    const data = updateEventSchema.parse(req.body);
    const startTime = data.startTime ? new Date(data.startTime) : existing.startTime;
    const endTime = data.endTime ? new Date(data.endTime) : existing.endTime;
    const venueId = data.venueId || existing.venueId;
    const capacity = data.capacity ?? existing.capacity;

    if (endTime <= startTime) {
      throw new AppError(400, 'End time must be after start time');
    }

    const [venue, activeRegistered] = await Promise.all([
      prisma.venue.findUnique({ where: { id: venueId } }),
      prisma.registration.count({
        where: { eventId: existing.id, status: REGISTRATION_STATUS.REGISTERED },
      }),
    ]);
    if (!venue) {
      throw new AppError(404, 'Venue not found');
    }
    if (capacity > venue.capacity) {
      throw new AppError(400, `Capacity exceeds ${venue.name} maximum (${venue.capacity})`);
    }
    if (capacity < activeRegistered) {
      throw new AppError(
        400,
        `Cannot reduce capacity below ${activeRegistered} already-registered attendees`
      );
    }

    if (existing.status === EVENT_STATUS.APPROVED) {
      const conflict = await findVenueConflict({
        venueId,
        startTime,
        endTime,
        excludeEventId: existing.id,
      });
      if (conflict) {
        throw new AppError(
          409,
          `Venue is already booked by "${conflict.title}" during that time window`
        );
      }
    }

    const resubmitRejected = existing.status === EVENT_STATUS.REJECTED;

    const updated = await prisma.event.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.venueId !== undefined ? { venueId: data.venueId } : {}),
        ...(data.startTime !== undefined ? { startTime } : {}),
        ...(data.endTime !== undefined ? { endTime } : {}),
        ...(data.capacity !== undefined ? { capacity } : {}),
        ...(data.bannerUrl !== undefined ? { bannerUrl: data.bannerUrl || null } : {}),
        ...(resubmitRejected ? { status: EVENT_STATUS.PENDING, reviewNote: null } : {}),
      },
      include: {
        club: { select: { id: true, name: true, category: true } },
        venue: { select: { id: true, name: true, building: true, capacity: true } },
      },
    });

    res.json({ event: updated });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const existing = await prisma.event.findUnique({
      where: { id: req.params.id },
      include: {
        registrations: {
          where: {
            status: { in: [REGISTRATION_STATUS.REGISTERED, REGISTRATION_STATUS.WAITLISTED] },
          },
          select: { userId: true },
        },
      },
    });

    if (!existing) {
      throw new AppError(404, 'Event not found');
    }
    await assertClubManager(req.user, existing.clubId);

    await prisma.$transaction(async (tx) => {
      await tx.event.update({
        where: { id: existing.id },
        data: { status: EVENT_STATUS.CANCELLED },
      });

      if (existing.registrations.length > 0) {
        await tx.notification.createMany({
          data: existing.registrations.map((r) => ({
            userId: r.userId,
            title: 'Event Cancelled',
            message: `"${existing.title}" has been cancelled by the organizer.`,
            type: NOTIFICATION_TYPES.INFO,
            link: `/events/${existing.id}`,
          })),
        });
      }
    });

    res.json({ ok: true, status: EVENT_STATUS.CANCELLED });
  })
);

router.get(
  '/:id/attendees',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    await assertClubManager(req.user, event.clubId);

    const attendees = await prisma.registration.findMany({
      where: {
        eventId: event.id,
        status: { not: REGISTRATION_STATUS.CANCELLED },
      },
      orderBy: [{ status: 'asc' }, { registeredAt: 'asc' }],
      include: {
        user: {
          select: { id: true, name: true, email: true, studentId: true, department: true },
        },
      },
    });

    res.json({ attendees });
  })
);

router.post(
  '/:id/check-in',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    await assertClubManager(req.user, event.clubId);

    const { checkInCode, userId } = checkInSchema.parse(req.body);

    const registration = await prisma.registration.findFirst({
      where: {
        eventId: event.id,
        ...(checkInCode ? { checkInCode: checkInCode.toUpperCase() } : {}),
        ...(userId ? { userId } : {}),
      },
      include: {
        user: { select: { id: true, name: true, email: true, studentId: true } },
      },
    });

    if (!registration) {
      throw new AppError(404, 'No matching registration found for this event');
    }
    if (registration.status !== REGISTRATION_STATUS.REGISTERED) {
      throw new AppError(
        400,
        `Cannot check in a registration with status ${registration.status}`
      );
    }

    const updated = await prisma.registration.update({
      where: { id: registration.id },
      data: { checkedInAt: registration.checkedInAt || new Date() },
      include: {
        user: { select: { id: true, name: true, email: true, studentId: true } },
      },
    });

    res.json({ registration: updated });
  })
);

router.post(
  '/:id/announcements',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({
      where: { id: req.params.id },
      include: {
        registrations: {
          where: { status: REGISTRATION_STATUS.REGISTERED },
          select: { userId: true },
        },
      },
    });
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    await assertClubManager(req.user, event.clubId);

    const data = announcementSchema.parse(req.body);

    const announcement = await prisma.$transaction(async (tx) => {
      const created = await tx.announcement.create({
        data: {
          title: data.title,
          body: data.body,
          eventId: event.id,
          clubId: event.clubId,
          authorId: req.user.id,
        },
        include: { author: { select: { id: true, name: true } } },
      });

      if (event.registrations.length > 0) {
        await tx.notification.createMany({
          data: event.registrations.map((r) => ({
            userId: r.userId,
            title: `${event.title}: ${data.title}`,
            message: data.body.slice(0, 180),
            type: NOTIFICATION_TYPES.INFO,
            link: `/events/${event.id}`,
          })),
        });
      }

      return created;
    });

    res.status(201).json({ announcement });
  })
);

export default router;
