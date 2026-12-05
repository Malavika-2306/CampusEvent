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
const { prisma, containsFilter } = await import('../src/lib/prisma.js');
const { getJwtSecret } = await import('../src/middleware/auth.js');
const { resolveSeedCredentials } = await import('../prisma/seed.js');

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
    execSync('npx prisma db push --skip-generate', {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: 'file:./test.db' },
      stdio: 'pipe',
    });

    const passwordHash = await bcrypt.hash('password123', 10);
    await prisma.user.create({
      data: {
        name: 'Campus Admin',
        email: 'admin@test.edu',
        role: 'ADMIN',
        passwordHash,
      },
    });
  });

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

  it('registers users, enforces RBAC, and authenticates admin', async () => {
    const orgRes = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Org Lead',
        email: 'org@test.edu',
        password: 'password123',
        role: 'ORGANIZER',
      },
    });
    expect(orgRes.status).toBe(201);
    organizerToken = orgRes.body.token;

    const org2Res = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Other Org Lead',
        email: 'org2@test.edu',
        password: 'password123',
        role: 'ORGANIZER',
      },
    });
    expect(org2Res.status).toBe(201);
    otherOrganizerToken = org2Res.body.token;

    const s1Res = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Student One',
        email: 's1@test.edu',
        studentId: 'S-101',
        password: 'password123',
      },
    });
    expect(s1Res.status).toBe(201);
    student1Token = s1Res.body.token;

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
      body: {
        email: 'admin@test.edu',
        password: 'password123',
      },
    });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;

    const forbidden = await invokeApp('GET', '/api/admin/overview', {
      token: student1Token,
    });
    expect(forbidden.status).toBe(403);
  });

  it('supports club proposal, venue creation, event approval, and venue conflict prevention', async () => {
    const venueRes = await invokeApp('POST', '/api/venues', {
      token: adminToken,
      body: { name: 'Hall A', building: 'Science Center', capacity: 50 },
    });
    expect(venueRes.status).toBe(201);
    venueId = venueRes.body.venue.id;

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
    eventId = ev1Res.body.event.id;

    const approveEv1 = await invokeApp('PATCH', `/api/admin/events/${eventId}/status`, {
      token: adminToken,
      body: { status: 'APPROVED' },
    });
    expect(approveEv1.status).toBe(200);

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

  it('handles capacity waitlist, auto-promotion on cancellation, notifications, and check-in', async () => {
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

    const checkInRes = await invokeApp('POST', `/api/events/${eventId}/check-in`, {
      token: organizerToken,
      body: { checkInCode: student2Code },
    });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.registration.checkedInAt).toBeTruthy();
  });

  it('supports profile updates, club memberships, organizer edit/cancel, and admin archiving', async () => {
    // Student joins club and sees it in /api/auth/me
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

    // Admin can archive and restore a club
    const archiveRes = await invokeApp('PATCH', `/api/admin/clubs/${clubId}/status`, {
      token: adminToken,
      body: { status: 'ARCHIVED' },
    });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.club.status).toBe('ARCHIVED');
  });

  it('enforces banner protocol, capacity floor, rejected resubmission, search helper, and prod JWT guard', async () => {
    // Restore club so we can create events under it
    await invokeApp('PATCH', `/api/admin/clubs/${clubId}/status`, {
      token: adminToken,
      body: { status: 'APPROVED' },
    });

    const start = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 74 * 60 * 60 * 1000).toISOString();

    // Non-http(s) bannerUrl must be rejected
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

    // Create valid pending event, reject it, then verify edit resets to PENDING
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

    // Approve and register 2 students, then verify capacity cannot be lowered below 2
    await invokeApp('PATCH', `/api/admin/events/${guardEventId}/status`, {
      token: adminToken,
      body: { status: 'APPROVED' },
    });
    await invokeApp('POST', `/api/events/${guardEventId}/register`, { token: student1Token });
    await invokeApp('POST', `/api/events/${guardEventId}/register`, { token: student2Token });

    const shrinkFail = await invokeApp('PATCH', `/api/events/${guardEventId}`, {
      token: organizerToken,
      body: { capacity: 1 },
    });
    expect(shrinkFail.status).toBe(400);

    // Cancel event, then verify cancelled event cannot be edited
    await invokeApp('DELETE', `/api/events/${guardEventId}`, { token: organizerToken });
    const editCancelled = await invokeApp('PATCH', `/api/events/${guardEventId}`, {
      token: organizerToken,
      body: { title: 'Too Late' },
    });
    expect(editCancelled.status).toBe(400);

    // Search helper adapts to PostgreSQL vs SQLite
    const prevDb = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://user:pass@host/db';
    expect(containsFilter('Hack')).toEqual({ contains: 'Hack', mode: 'insensitive' });
    process.env.DATABASE_URL = prevDb;
    expect(containsFilter('Hack')).toEqual({ contains: 'Hack' });

    // Production JWT guard throws when secret is missing
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = '';
    expect(() => getJwtSecret()).toThrow();
    process.env.NODE_ENV = prevEnv;
    process.env.JWT_SECRET = prevSecret;
  });

  it('blocks default passwords and unrequested demo seeding in production', () => {
    expect(() =>
      resolveSeedCredentials({ NODE_ENV: 'production' })
    ).toThrow();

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
});
