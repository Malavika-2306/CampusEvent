import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const DEV_DEFAULT_PASSWORD = 'password123';

/**
 * Resolves and validates seed credentials.
 * In production, refuses to use default demo passwords and skips demo accounts
 * unless explicitly opted in with non-default passwords.
 */
export function resolveSeedCredentials(env = process.env) {
  const isProd = env.NODE_ENV === 'production';
  const adminEmail = (env.SEED_ADMIN_EMAIL || 'admin@campus.edu').trim().toLowerCase();

  if (isProd) {
    const adminPassword = env.SEED_ADMIN_PASSWORD?.trim();
    if (!adminPassword || adminPassword.length < 12 || adminPassword === DEV_DEFAULT_PASSWORD) {
      throw new Error(
        'In production, SEED_ADMIN_PASSWORD must be set (at least 12 characters) and cannot use the default password.'
      );
    }

    const includeDemo = env.ALLOW_DEMO_SEED === 'true';
    let demoPassword = null;
    if (includeDemo) {
      demoPassword = env.SEED_DEMO_PASSWORD?.trim() || '';
      if (demoPassword.length < 8 || demoPassword === DEV_DEFAULT_PASSWORD) {
        throw new Error(
          'When ALLOW_DEMO_SEED=true in production, SEED_DEMO_PASSWORD must be set (at least 8 characters) and cannot use the default password.'
        );
      }
    }

    return { isProd: true, adminEmail, adminPassword, includeDemo, demoPassword };
  }

  return {
    isProd: false,
    adminEmail,
    adminPassword: env.SEED_ADMIN_PASSWORD?.trim() || DEV_DEFAULT_PASSWORD,
    includeDemo: true,
    demoPassword: env.SEED_DEMO_PASSWORD?.trim() || DEV_DEFAULT_PASSWORD,
  };
}

export async function runSeed(env = process.env) {
  const creds = resolveSeedCredentials(env);
  const prisma = new PrismaClient();

  try {
    const adminHash = await bcrypt.hash(creds.adminPassword, 10);

    await prisma.user.upsert({
      where: { email: creds.adminEmail },
      update: {
        role: 'ADMIN',
        studentId: null,
        passwordHash: adminHash,
      },
      create: {
        name: 'Dr. Maya Lin',
        email: creds.adminEmail,
        studentId: null,
        department: 'Student Affairs',
        role: 'ADMIN',
        passwordHash: adminHash,
      },
    });

    const venuesData = [
      { name: 'Main Auditorium', building: 'Student Union', capacity: 300 },
      { name: 'Innovation Lab 204', building: 'Engineering Hall', capacity: 45 },
      { name: 'Quad Amphitheater', building: 'Central Lawn', capacity: 180 },
      { name: 'Seminar Room B12', building: 'Arts & Humanities', capacity: 35 },
    ];

    const venues = {};
    for (const v of venuesData) {
      venues[v.name] = await prisma.venue.upsert({
        where: { name: v.name },
        update: { building: v.building, capacity: v.capacity },
        create: v,
      });
    }

    if (!creds.includeDemo) {
      console.log(`Seeded production admin (${creds.adminEmail}) and ${venuesData.length} venues.`);
      return;
    }

    const demoHash = await bcrypt.hash(creds.demoPassword, 10);

    const organizer = await prisma.user.upsert({
      where: { email: 'organizer@campus.edu' },
      update: {},
      create: {
        name: 'Alex Rivera',
        email: 'organizer@campus.edu',
        studentId: null,
        department: 'Computer Science',
        role: 'ORGANIZER',
        passwordHash: demoHash,
      },
    });

    const student = await prisma.user.upsert({
      where: { email: 'student@campus.edu' },
      update: {},
      create: {
        name: 'Priya Sharma',
        email: 'student@campus.edu',
        studentId: 'STU-3190',
        department: 'Design & Media',
        role: 'STUDENT',
        passwordHash: demoHash,
      },
    });

    const clubsData = [
      {
        name: 'ACM Computing Society',
        category: 'Technology',
        description:
          'Workshops, hackathons, and technical interview prep for builders across all majors.',
        status: 'APPROVED',
        createdById: organizer.id,
      },
      {
        name: 'Campus Outdoor Collective',
        category: 'Sports & Recreation',
        description:
          'Weekend trail hikes, bouldering meetups, and sustainability stewardship on campus.',
        status: 'APPROVED',
        createdById: organizer.id,
      },
      {
        name: 'Studio & Film Guild',
        category: 'Arts & Culture',
        description:
          'Weekly indie film screenings, photography walks, and collaborative short-film sprints.',
        status: 'APPROVED',
        createdById: organizer.id,
      },
    ];

    const clubs = {};
    for (const c of clubsData) {
      clubs[c.name] = await prisma.club.upsert({
        where: { name: c.name },
        update: {},
        create: c,
      });
      await prisma.clubMembership.upsert({
        where: {
          userId_clubId: { userId: c.createdById, clubId: clubs[c.name].id },
        },
        update: { role: 'OFFICER' },
        create: {
          userId: c.createdById,
          clubId: clubs[c.name].id,
          role: 'OFFICER',
        },
      });
    }

    const existingEvents = await prisma.event.count();
    if (existingEvents === 0) {
      const now = new Date();
      const hoursFromNow = (h) => new Date(now.getTime() + h * 60 * 60 * 1000);

      const hackathon = await prisma.event.create({
        data: {
          title: 'AI & Campus Hacks Kickoff',
          description:
            'Build practical tools for campus life in 24 hours. Teams of 2-4, mentors, and pizza provided.',
          category: 'Technology',
          clubId: clubs['ACM Computing Society'].id,
          venueId: venues['Innovation Lab 204'].id,
          createdById: organizer.id,
          startTime: hoursFromNow(48),
          endTime: hoursFromNow(54),
          capacity: 40,
          status: 'APPROVED',
        },
      });

      const filmNight = await prisma.event.create({
        data: {
          title: 'Under the Stars Indie Screening',
          description:
            'Student-directed short films followed by an open Q&A with the cinematographers.',
          category: 'Arts & Culture',
          clubId: clubs['Studio & Film Guild'].id,
          venueId: venues['Quad Amphitheater'].id,
          createdById: organizer.id,
          startTime: hoursFromNow(72),
          endTime: hoursFromNow(75),
          capacity: 120,
          status: 'APPROVED',
        },
      });

      await prisma.event.create({
        data: {
          title: 'Sunrise Ridge Hike Orientation',
          description:
            'Gear checklist, carpool sign-ups, and trail safety briefing for Saturday morning hike.',
          category: 'Sports & Recreation',
          clubId: clubs['Campus Outdoor Collective'].id,
          venueId: venues['Seminar Room B12'].id,
          createdById: organizer.id,
          startTime: hoursFromNow(96),
          endTime: hoursFromNow(98),
          capacity: 30,
          status: 'PENDING',
        },
      });

      await prisma.registration.create({
        data: {
          eventId: hackathon.id,
          userId: student.id,
          status: 'REGISTERED',
          checkInCode: 'CA-DEMO01',
        },
      });

      await prisma.announcement.create({
        data: {
          title: 'Bring Your Student ID & Laptop',
          body: 'Doors open 15 minutes early for team formation and Wi-Fi onboarding.',
          eventId: hackathon.id,
          clubId: clubs['ACM Computing Society'].id,
          authorId: organizer.id,
        },
      });

      await prisma.notification.create({
        data: {
          userId: student.id,
          title: 'Welcome to CampusActivities!',
          message: `You are registered for "${hackathon.title}". View your check-in pass in My Activities.`,
          type: 'INFO',
          link: `/events/${hackathon.id}`,
        },
      });

      await prisma.registration.create({
        data: {
          eventId: filmNight.id,
          userId: student.id,
          status: 'REGISTERED',
          checkInCode: 'CA-DEMO02',
        },
      });
    }

    console.log('Seeded CampusActivities database successfully.');
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runSeed().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
