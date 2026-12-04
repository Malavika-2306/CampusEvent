import { prisma } from '../lib/prisma.js';
import { EVENT_STATUS } from '../lib/constants.js';

/**
 * Checks whether an approved event already occupies the given venue
 * during [startTime, endTime], optionally excluding one event ID (for edits/approvals).
 */
export async function findVenueConflict({ venueId, startTime, endTime, excludeEventId = null }) {
  return prisma.event.findFirst({
    where: {
      venueId,
      status: EVENT_STATUS.APPROVED,
      ...(excludeEventId ? { id: { not: excludeEventId } } : {}),
      startTime: { lt: endTime },
      endTime: { gt: startTime },
    },
    select: {
      id: true,
      title: true,
      startTime: true,
      endTime: true,
    },
  });
}
