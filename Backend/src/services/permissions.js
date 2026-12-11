import { prisma } from '../lib/prisma.js';
import { ROLES } from '../lib/constants.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Verifies that the user is an ORGANIZER and an OFFICER of the specified club.
 */
export async function assertClubManager(user, clubId) {
  if (user.role !== ROLES.ORGANIZER) {
    throw new AppError(403, 'Only organizers who are officers of this club can manage it');
  }
  const membership = await prisma.clubMembership.findUnique({
    where: {
      userId_clubId: { userId: user.id, clubId },
    },
  });
  if (!membership || membership.role !== 'OFFICER') {
    throw new AppError(403, 'Only officers of this club can manage this club or its events');
  }
  return true;
}
