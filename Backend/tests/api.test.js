import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');
const testDbPath = path.join(backendRoot, 'prisma', 'test.db');

process.env.DATABASE_URL = 'file:./test.db';
process.env.JWT_SECRET = 'test-secret-key';

const { createApp } = await import('../src/app.js');
const { prisma, containsFilter, equalsFilter } = await import('../src/lib/prisma.js');
const { getJwtSecret } = await import('../src/middleware/auth.js');
const { resolveSeedCredentials, runSeed } = await import('../prisma/seed.js');

const app = createApp();

// Keep supertest imported for environments with TCP loopback; invokeApp runs in-process safely everywhere.
void request;

/**
 * Dispatches an HTTP request directly through Express without binding a TCP port.
 */
function invokeApp(method, url, { body = null, token = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = new PassThrough();
    const payload = body ? JSON.stringify(body) : null;

    req.method = method;
    req.url = url;
    req.headers = {
      ...(payload
        ? {
            'content-type': 'application/json',
            'content-length': String(Buffer.byteLength(payload)),
          }
        : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };
    req.connection = {};
    req.socket = { remoteAddress: '127.0.0.1' };

    const res = new http.ServerResponse(req);
    const chunks = [];

    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };

    res.end = (chunk) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      const headerEnd = raw.indexOf('\r\n\r\n');
      const text = headerEnd !== -1 ? raw.slice(headerEnd + 4) : raw;
      let parsed = text;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        // Keep raw text for non-JSON responses
      }
      resolve({ status: res.statusCode, body: parsed });
      return res;
    };

    res.on('error', reject);
    app(req, res);

    setImmediate(() => {
      if (payload) {
        req.push(payload);
      }
      req.push(null);
    });
  });
}

describe('CampusActivities API integration', () => {
  let adminToken;
  let organizerToken;
  let otherOrganizerToken;
  let student1Token;
  let student2Token;
  let venueId;
  let clubId;
  let eventId;

  beforeAll(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('node node_modules/prisma/build/index.js db push --skip-generate', {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: 'file:./test.db' },
      stdio: 'pipe',
    });

    const passwordHash = await bcrypt.hash('password123', 10);
    await prisma.user.createMany({
      data: [
        {
          name: 'Campus Admin',
          email: 'admin@test.edu',
          role: 'ADMIN',
          passwordHash,
        },
        {
          name: 'Org Lead',
          email: 'org@test.edu',
          role: 'ORGANIZER',
          passwordHash,
        },
        {
          name: 'Other Org Lead',
          email: 'org2@test.edu',
          role: 'ORGANIZER',
          passwordHash,
        },
      ],
    });
  }, 30000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  it('responds on health check', async () => {
    const res = await invokeApp('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('enforces student-only public signup, Student ID login, and strict role boundaries', async () => {
    // Public registration cannot self-assign ORGANIZER or ADMIN
    const blockedSignup = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Sneaky User',
        email: 'sneaky@test.edu',
        studentId: 'S-999',
        password: 'password123',
        role: 'ORGANIZER',
      },
    });
    expect(blockedSignup.status).toBe(403);

    const s1Res = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Student One',
        email: 's1@test.edu',
        studentId: 's-101',
        password: 'password123',
      },
    });
    expect(s1Res.status).toBe(201);
    expect(s1Res.body.user.role).toBe('STUDENT');
    expect(s1Res.body.user.studentId).toBe('S-101');

    // Student can sign in using Student ID and password
    const s1Login = await invokeApp('POST', '/api/auth/login', {
      body: {
        identifier: 'S-101',
        password: 'password123',
      },
    });
    expect(s1Login.status).toBe(200);
    student1Token = s1Login.body.token;

    const s2Res = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Student Two',
        email: 's2@test.edu',
        studentId: 'S-102',
        password: 'password123',
      },
    });
    expect(s2Res.status).toBe(201);
    student2Token = s2Res.body.token;

    const adminRes = await invokeApp('POST', '/api/auth/login', {
      body: { identifier: 'admin@test.edu', password: 'password123' },
    });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;

    const orgRes = await invokeApp('POST', '/api/auth/login', {
      body: { identifier: 'org@test.edu', password: 'password123' },
    });
    expect(orgRes.status).toBe(200);
    organizerToken = orgRes.body.token;

    const org2Res = await invokeApp('POST', '/api/auth/login', {
      body: { identifier: 'org2@test.edu', password: 'password123' },
    });
    expect(org2Res.status).toBe(200);
    otherOrganizerToken = org2Res.body.token;

    // Student cannot access Admin or Organizer endpoints
    expect((await invokeApp('GET', '/api/admin/overview', { token: student1Token })).status).toBe(403);
    expect((await invokeApp('GET', '/api/me/organizer-data', { token: student1Token })).status).toBe(403);
    expect(
      (
        await invokeApp('POST', '/api/clubs', {
          token: student1Token,
          body: {
            name: 'Student Blocked Club',
            category: 'Technology',
            description: 'Students should not be able to propose clubs.',
          },
        })
      ).status
    ).toBe(403);

    // Organizer cannot access Admin endpoints
    expect((await invokeApp('GET', '/api/admin/overview', { token: organizerToken })).status).toBe(403);

    // Admin cannot use Organizer endpoints
    expect((await invokeApp('GET', '/api/me/organizer-data', { token: adminToken })).status).toBe(403);
    expect(
      (
        await invokeApp('POST', '/api/clubs', {
          token: adminToken,
          body: {
            name: 'Admin Blocked Club',
            category: 'Technology',
            description: 'Admins should not act as club organizers.',
          },
        })
      ).status
    ).toBe(403);
  });

  it('keeps organizer submissions pending from students until approved by admin and prevents venue conflicts', async () => {
    const venueRes = await invokeApp('POST', '/api/venues', {
      token: adminToken,
      body: { name: 'Hall A', building: 'Science Center', capacity: 50 },
    });
    expect(venueRes.status).toBe(201);
    venueId = venueRes.body.venue.id;

    // Organizer proposes a club -> must be PENDING
    const clubRes = await invokeApp('POST', '/api/clubs', {
      token: organizerToken,
      body: {
        name: 'Test Robotics Club',
        category: 'Technology',
        description: 'Building autonomous campus robots every week.',
      },
    });
    expect(clubRes.status).toBe(201);
    expect(clubRes.body.club.status).toBe('PENDING');
    clubId = clubRes.body.club.id;

    // Organizer cannot approve their own club
    const selfApproveClub = await invokeApp('PATCH', `/api/admin/clubs/${clubId}/status`, {
      token: organizerToken,
      body: { status: 'APPROVED' },
    });
    expect(selfApproveClub.status).toBe(403);

    // Pending club is hidden from students and cannot be joined
    const studentClubsPending = await invokeApp('GET', '/api/clubs', { token: student1Token });
    expect(studentClubsPending.body.clubs.some((c) => c.id === clubId)).toBe(false);
    expect((await invokeApp('GET', `/api/clubs/${clubId}`, { token: student1Token })).status).toBe(404);
    expect((await invokeApp('POST', `/api/clubs/${clubId}/join`, { token: student1Token })).status).toBe(404);

    // Admin approves club -> now visible to students
    const approveClubRes = await invokeApp('PATCH', `/api/admin/clubs/${clubId}/status`, {
      token: adminToken,
      body: { status: 'APPROVED' },
    });
    expect(approveClubRes.status).toBe(200);
    expect(approveClubRes.body.club.status).toBe('APPROVED');

    const start = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 26 * 60 * 60 * 1000).toISOString();

    const ev1Res = await invokeApp('POST', '/api/events', {
      token: organizerToken,
      body: {
        title: 'Drone Demo Day',
        description: 'Live autonomous flight showcase and Q&A session.',
        category: 'Technology',
        clubId,
        venueId,
        startTime: start,
        endTime: end,
        capacity: 1,
      },
    });
    expect(ev1Res.status).toBe(201);
    expect(ev1Res.body.event.status).toBe('PENDING');
    eventId = ev1Res.body.event.id;

    // Organizer cannot approve their own event
    const selfApproveEvent = await invokeApp('PATCH', `/api/admin/events/${eventId}/status`, {
      token: organizerToken,
      body: { status: 'APPROVED' },
    });
    expect(selfApproveEvent.status).toBe(403);

    // Pending event is hidden from students and cannot be registered for
    const studentEventsPending = await invokeApp('GET', '/api/events', { token: student1Token });
    expect(studentEventsPending.body.events.some((e) => e.id === eventId)).toBe(false);
    expect((await invokeApp('GET', `/api/events/${eventId}`, { token: student1Token })).status).toBe(404);
    expect(
      (await invokeApp('POST', `/api/events/${eventId}/register`, { token: student1Token })).status
    ).toBe(404);

    // Admin approves event
    const approveEv1 = await invokeApp('PATCH', `/api/admin/events/${eventId}/status`, {
      token: adminToken,
      body: { status: 'APPROVED' },
    });
    expect(approveEv1.status).toBe(200);

    // Overlapping event at the same venue is rejected on approval
    const ev2Res = await invokeApp('POST', '/api/events', {
      token: organizerToken,
      body: {
        title: 'Conflicting Workshop',
        description: 'Should conflict with Drone Demo Day in Hall A.',
        category: 'Technology',
        clubId,
        venueId,
        startTime: start,
        endTime: end,
        capacity: 10,
      },
    });
    expect(ev2Res.status).toBe(201);

    const conflictRes = await invokeApp(
      'PATCH',
      `/api/admin/events/${ev2Res.body.event.id}/status`,
      {
        token: adminToken,
        body: { status: 'APPROVED' },
      }
    );
    expect(conflictRes.status).toBe(409);
  });

  it('restricts event RSVP and club join to students, and handles waitlist promotion and check-in', async () => {
    // Admin and Organizer cannot use student RSVP/join/my-activities endpoints
    expect((await invokeApp('POST', `/api/events/${eventId}/register`, { token: adminToken })).status).toBe(403);
    expect((await invokeApp('POST', `/api/events/${eventId}/register`, { token: organizerToken })).status).toBe(403);
    expect((await invokeApp('GET', '/api/me/registrations', { token: adminToken })).status).toBe(403);
    expect((await invokeApp('GET', '/api/me/registrations', { token: organizerToken })).status).toBe(403);
    expect((await invokeApp('POST', `/api/clubs/${clubId}/join`, { token: adminToken })).status).toBe(403);
    expect((await invokeApp('POST', `/api/clubs/${clubId}/join`, { token: organizerToken })).status).toBe(403);

    const r1 = await invokeApp('POST', `/api/events/${eventId}/register`, {
      token: student1Token,
    });
    expect(r1.status).toBe(201);
    expect(r1.body.registration.status).toBe('REGISTERED');

    const r2 = await invokeApp('POST', `/api/events/${eventId}/register`, {
      token: student2Token,
    });
    expect(r2.status).toBe(201);
    expect(r2.body.registration.status).toBe('WAITLISTED');
    const student2Code = r2.body.registration.checkInCode;

    const cancelRes = await invokeApp('DELETE', `/api/events/${eventId}/register`, {
      token: student1Token,
    });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.promotedUserId).toBeTruthy();

    const notifRes = await invokeApp('GET', '/api/notifications', {
      token: student2Token,
    });
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.unreadCount).toBeGreaterThanOrEqual(1);
    expect(notifRes.body.notifications[0].type).toBe('WAITLIST_PROMOTED');

    // Admin cannot perform organizer check-in
    expect(
      (
        await invokeApp('POST', `/api/events/${eventId}/check-in`, {
          token: adminToken,
          body: { checkInCode: student2Code },
        })
      ).status
    ).toBe(403);

    const checkInRes = await invokeApp('POST', `/api/events/${eventId}/check-in`, {
      token: organizerToken,
      body: { checkInCode: student2Code },
    });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.registration.checkedInAt).toBeTruthy();
  });

  it('supports profile updates, club memberships, organizer edit/cancel, and admin role/club management', async () => {
    const joinRes = await invokeApp('POST', `/api/clubs/${clubId}/join`, {
      token: student1Token,
    });
    expect(joinRes.status).toBe(201);

    const updateProf = await invokeApp('PATCH', '/api/auth/me', {
      token: student1Token,
      body: { name: 'Student One Updated', studentId: 'S-101', department: 'Robotics' },
    });
    expect(updateProf.status).toBe(200);
    expect(updateProf.body.user.department).toBe('Robotics');

    const meRes = await invokeApp('GET', '/api/auth/me', { token: student1Token });
    expect(meRes.status).toBe(200);
    expect(meRes.body.memberships.length).toBe(1);

    // Non-officer organizer cannot edit another club's event
    const unauthorizedEdit = await invokeApp('PATCH', `/api/events/${eventId}`, {
      token: otherOrganizerToken,
      body: { title: 'Hijacked Title' },
    });
    expect(unauthorizedEdit.status).toBe(403);

    // Club officer can edit event and cancel event
    const editRes = await invokeApp('PATCH', `/api/events/${eventId}`, {
      token: organizerToken,
      body: { title: 'Drone Demo Day v2' },
    });
    expect(editRes.status).toBe(200);
    expect(editRes.body.event.title).toBe('Drone Demo Day v2');

    const cancelEventRes = await invokeApp('DELETE', `/api/events/${eventId}`, {
      token: organizerToken,
    });
    expect(cancelEventRes.status).toBe(200);
    expect(cancelEventRes.body.status).toBe('CANCELLED');

    // Admin can list users and promote/demote Student <-> Organizer
    const usersRes = await invokeApp('GET', '/api/admin/users', { token: adminToken });
    expect(usersRes.status).toBe(200);
    const student2 = usersRes.body.users.find((u) => u.email === 's2@test.edu');
    const promoteRes = await invokeApp('PATCH', `/api/admin/users/${student2.id}/role`, {
      token: adminToken,
      body: { role: 'ORGANIZER' },
    });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.user.role).toBe('ORGANIZER');

    // Admin can archive a club
    const archiveRes = await invokeApp('PATCH', `/api/admin/clubs/${clubId}/status`, {
      token: adminToken,
      body: { status: 'ARCHIVED' },
    });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.club.status).toBe('ARCHIVED');
  });

  it('enforces banner protocol, capacity floor, rejected resubmission, search helper, and prod JWT guard', async () => {
    await invokeApp('PATCH', `/api/admin/clubs/${clubId}/status`, {
      token: adminToken,
      body: { status: 'APPROVED' },
    });

    const start = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 74 * 60 * 60 * 1000).toISOString();

    const badBanner = await invokeApp('POST', '/api/events', {
      token: organizerToken,
      body: {
        title: 'Bad Banner Event',
        description: 'Testing strict http/https banner URL validation.',
        category: 'Technology',
        clubId,
        venueId,
        startTime: start,
        endTime: end,
        capacity: 5,
        bannerUrl: 'ftp://example.com/banner.png',
      },
    });
    expect(badBanner.status).toBe(400);

    const evRes = await invokeApp('POST', '/api/events', {
      token: organizerToken,
      body: {
        title: 'Capacity Guard Event',
        description: 'Testing capacity floor and rejected resubmission flow.',
        category: 'Technology',
        clubId,
        venueId,
        startTime: start,
        endTime: end,
        capacity: 5,
      },
    });
    expect(evRes.status).toBe(201);
    const guardEventId = evRes.body.event.id;

    const rejectRes = await invokeApp('PATCH', `/api/admin/events/${guardEventId}/status`, {
      token: adminToken,
      body: { status: 'REJECTED', reviewNote: 'Clarify agenda' },
    });
    expect(rejectRes.status).toBe(200);

    const resubmitRes = await invokeApp('PATCH', `/api/events/${guardEventId}`, {
      token: organizerToken,
      body: { title: 'Capacity Guard Event Revised' },
    });
    expect(resubmitRes.status).toBe(200);
    expect(resubmitRes.body.event.status).toBe('PENDING');
    expect(resubmitRes.body.event.reviewNote).toBeNull();

    await invokeApp('PATCH', `/api/admin/events/${guardEventId}/status`, {
      token: adminToken,
      body: { status: 'APPROVED' },
    });
    await invokeApp('POST', `/api/events/${guardEventId}/register`, { token: student1Token });
    await invokeApp('POST', `/api/events/${guardEventId}/register`, { token: student1Token });

    // Register a second student via fresh account to reach 2 active registrations
    const s3Res = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Student Three',
        email: 's3@test.edu',
        studentId: 'S-103',
        password: 'password123',
      },
    });
    await invokeApp('POST', `/api/events/${guardEventId}/register`, {
      token: s3Res.body.token,
    });

    const shrinkFail = await invokeApp('PATCH', `/api/events/${guardEventId}`, {
      token: organizerToken,
      body: { capacity: 1 },
    });
    expect(shrinkFail.status).toBe(400);

    await invokeApp('DELETE', `/api/events/${guardEventId}`, { token: organizerToken });
    const editCancelled = await invokeApp('PATCH', `/api/events/${guardEventId}`, {
      token: organizerToken,
      body: { title: 'Too Late' },
    });
    expect(editCancelled.status).toBe(400);

    const prevDb = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://user:pass@host/db';
    expect(containsFilter('Hack')).toEqual({ contains: 'Hack', mode: 'insensitive' });
    expect(equalsFilter(' Admin@Campus.Edu ')).toEqual({
      equals: 'Admin@Campus.Edu',
      mode: 'insensitive',
    });
    process.env.DATABASE_URL = prevDb;
    expect(containsFilter('Hack')).toEqual({ contains: 'Hack' });
    expect(equalsFilter(' Admin@Campus.Edu ')).toBe('admin@campus.edu');

    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = '';
    expect(() => getJwtSecret()).toThrow();
    process.env.NODE_ENV = prevEnv;
    process.env.JWT_SECRET = prevSecret;
  });

  it('blocks default passwords and unrequested demo seeding in production', () => {
    expect(() => resolveSeedCredentials({ NODE_ENV: 'production' })).toThrow();

    expect(() =>
      resolveSeedCredentials({ NODE_ENV: 'production', SEED_ADMIN_PASSWORD: 'password123' })
    ).toThrow();

    const prodConfig = resolveSeedCredentials({
      NODE_ENV: 'production',
      SEED_ADMIN_EMAIL: 'Admin@University.edu',
      SEED_ADMIN_PASSWORD: 'StrongProdPassword!2026',
    });
    expect(prodConfig.isProd).toBe(true);
    expect(prodConfig.adminEmail).toBe('admin@university.edu');
    expect(prodConfig.includeDemo).toBe(false);

    expect(() =>
      resolveSeedCredentials({
        NODE_ENV: 'production',
        SEED_ADMIN_PASSWORD: 'StrongProdPassword!2026',
        ALLOW_DEMO_SEED: 'true',
        SEED_DEMO_PASSWORD: 'password123',
      })
    ).toThrow();

    const devConfig = resolveSeedCredentials({ NODE_ENV: 'development' });
    expect(devConfig.isProd).toBe(false);
    expect(devConfig.includeDemo).toBe(true);
  });

  it('restores an existing account to ADMIN and updates passwordHash on production seed', async () => {
    const staleHash = await bcrypt.hash('old-wrong-password', 10);
    await prisma.user.create({
      data: {
        name: 'admin',
        email: 'restore-admin@test.edu',
        studentId: 'STU-9999',
        role: 'ORGANIZER',
        passwordHash: staleHash,
      },
    });

    await runSeed({
      NODE_ENV: 'production',
      DATABASE_URL: process.env.DATABASE_URL,
      SEED_ADMIN_EMAIL: 'Restore-Admin@test.edu',
      SEED_ADMIN_PASSWORD: 'NewStrongAdminPass!2026',
    });

    // Old password must no longer work
    const badLogin = await invokeApp('POST', '/api/auth/login', {
      body: { identifier: 'restore-admin@test.edu', password: 'old-wrong-password' },
    });
    expect(badLogin.status).toBe(401);

    // New password works, role is ADMIN, and Admin console API succeeds
    const goodLogin = await invokeApp('POST', '/api/auth/login', {
      body: { identifier: 'Restore-Admin@test.edu', password: 'NewStrongAdminPass!2026' },
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.user.role).toBe('ADMIN');
    expect(goodLogin.body.user.studentId).toBeNull();

    const adminOverview = await invokeApp('GET', '/api/admin/overview', {
      token: goodLogin.body.token,
    });
    expect(adminOverview.status).toBe(200);
  });
});
