import crypto from 'node:crypto';
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import {
  EVENT_STATUS,
  NOTIFICATION_TYPES,
  REGISTRATION_STATUS,
  ROLES,
} from '../lib/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

function generateCheckInCode() {
  return `CA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

router.post(
  '/events/:id/register',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: req.params.id } });
      if (!event || event.status !== EVENT_STATUS.APPROVED) {
        throw new AppError(404, 'Approved event not found');
      }
      if (new Date(event.endTime) < new Date()) {
        throw new AppError(400, 'Cannot register for an event that has already ended');
      }

      const existing = await tx.registration.findUnique({
        where: {
          eventId_userId: { eventId: event.id, userId: req.user.id },
        },
      });

      if (existing && existing.status !== REGISTRATION_STATUS.CANCELLED) {
        throw new AppError(409, `You are already ${existing.status.toLowerCase()} for this event`);
      }

      const activeCount = await tx.registration.count({
        where: {
          eventId: event.id,
          status: REGISTRATION_STATUS.REGISTERED,
        },
      });

      const nextStatus =
        activeCount < event.capacity
          ? REGISTRATION_STATUS.REGISTERED
          : REGISTRATION_STATUS.WAITLISTED;

      const registration = existing
        ? await tx.registration.update({
            where: { id: existing.id },
            data: {
              status: nextStatus,
              registeredAt: new Date(),
              checkedInAt: null,
              checkInCode: existing.checkInCode || generateCheckInCode(),
            },
          })
        : await tx.registration.create({
            data: {
              eventId: event.id,
              userId: req.user.id,
              status: nextStatus,
              checkInCode: generateCheckInCode(),
            },
          });

      return { registration, eventTitle: event.title };
    });

    res.status(201).json({
      registration: result.registration,
      message:
        result.registration.status === REGISTRATION_STATUS.REGISTERED
          ? `Confirmed spot for ${result.eventTitle}`
          : `Added to waitlist for ${result.eventTitle}`,
    });
  })
);

router.delete(
  '/events/:id/register',
  requireAuth,
  asyncHandler(async (req, res) => {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.registration.findUnique({
        where: {
          eventId_userId: { eventId: req.params.id, userId: req.user.id },
        },
        include: { event: { select: { id: true, title: true } } },
      });

      if (!existing || existing.status === REGISTRATION_STATUS.CANCELLED) {
        throw new AppError(404, 'Active registration not found');
      }

      const wasRegistered = existing.status === REGISTRATION_STATUS.REGISTERED;

      await tx.registration.update({
        where: { id: existing.id },
        data: { status: REGISTRATION_STATUS.CANCELLED },
      });

      let promotedUserId = null;
      if (wasRegistered) {
        const nextWaitlisted = await tx.registration.findFirst({
          where: {
            eventId: existing.eventId,
            status: REGISTRATION_STATUS.WAITLISTED,
          },
          orderBy: { registeredAt: 'asc' },
        });

        if (nextWaitlisted) {
          await tx.registration.update({
            where: { id: nextWaitlisted.id },
            data: { status: REGISTRATION_STATUS.REGISTERED },
          });
          await tx.notification.create({
            data: {
              userId: nextWaitlisted.userId,
              title: 'Waitlist Spot Confirmed!',
              message: `A seat opened up for "${existing.event.title}" and your registration is now confirmed.`,
              type: NOTIFICATION_TYPES.WAITLIST_PROMOTED,
              link: `/events/${existing.eventId}`,
            },
          });
          promotedUserId = nextWaitlisted.userId;
        }
      }

      return { promotedUserId };
    });

    res.json({ cancelled: true, promotedUserId: outcome.promotedUserId });
  })
);

router.get(
  '/me/registrations',
  requireAuth,
  asyncHandler(async (req, res) => {
    const registrations = await prisma.registration.findMany({
      where: {
        userId: req.user.id,
        status: { not: REGISTRATION_STATUS.CANCELLED },
      },
      orderBy: { event: { startTime: 'asc' } },
      include: {
        event: {
          include: {
            club: { select: { id: true, name: true, category: true } },
            venue: { select: { id: true, name: true, building: true } },
          },
        },
      },
    });

    res.json({ registrations });
  })
);

router.get(
  '/me/organizer-data',
  requireAuth,
  requireRole(ROLES.ORGANIZER, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const officerMemberships = await prisma.clubMembership.findMany({
      where: { userId: req.user.id, role: 'OFFICER' },
      include: {
        club: true,
      },
    });

    const managedClubs =
      req.user.role === ROLES.ADMIN
        ? await prisma.club.findMany({ orderBy: { name: 'asc' } })
        : officerMemberships.map((m) => m.club);

    const clubIds = managedClubs.map((c) => c.id);

    const events = await prisma.event.findMany({
      where:
        req.user.role === ROLES.ADMIN
          ? {}
          : {
              OR: [{ createdById: req.user.id }, { clubId: { in: clubIds } }],
            },
      orderBy: { startTime: 'desc' },
      include: {
        club: { select: { id: true, name: true } },
        venue: { select: { id: true, name: true, building: true, capacity: true } },
        _count: {
          select: {
            registrations: { where: { status: REGISTRATION_STATUS.REGISTERED } },
          },
        },
      },
    });

    res.json({
      clubs: managedClubs,
      events: events.map((ev) => ({
        ...ev,
        registeredCount: ev._count.registrations,
      })),
    });
  })
);

export default router;
