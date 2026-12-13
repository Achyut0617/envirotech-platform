import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { runComplianceReminders } from '../src/jobs/reminders.js';

const app = createApp();
const PASSWORD = 'Password@123';

async function makeUser(email: string, role: 'ADMIN' | 'MANAGER' | 'STAFF' | 'CLIENT', clientId?: string) {
  return prisma.user.create({ data: { email, name: email.split('@')[0], role, clientId, passwordHash: await bcrypt.hash(PASSWORD, 4) } });
}

async function login(email: string) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return { token: res.body.accessToken as string, cookie: res.headers['set-cookie'] as unknown as string[] };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

let admin: string;
let manager: string;
let staff: string;
let clientUser: string;
let clientA: string;
let clientB: string;

beforeAll(async () => {
  await makeUser('admin@test.local', 'ADMIN');
  await makeUser('manager@test.local', 'MANAGER');
  await makeUser('staff@test.local', 'STAFF');
  clientA = (await prisma.client.create({ data: { name: 'Client A' } })).id;
  clientB = (await prisma.client.create({ data: { name: 'Client B' } })).id;
  await makeUser('client@test.local', 'CLIENT', clientA);
  admin = (await login('admin@test.local')).token;
  manager = (await login('manager@test.local')).token;
  staff = (await login('staff@test.local')).token;
  clientUser = (await login('client@test.local')).token;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('health & errors', () => {
  it('reports liveness and readiness', async () => {
    expect((await request(app).get('/api/health')).body.status).toBe('ok');
    expect((await request(app).get('/api/ready')).body.status).toBe('ready');
  });

  it('returns the standard error shape', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: 'NOT_FOUND' });
    expect(res.body.error.requestId).toBeTruthy();
  });

  it('rejects bad input with field details', async () => {
    const res = await request(app).post('/api/projects').set(auth(manager)).send({ name: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual(expect.arrayContaining(['name', 'startDate']));
  });
});

describe('auth', () => {
  it('does not reveal whether an email exists', async () => {
    const a = await request(app).post('/api/auth/login').send({ email: 'nobody@test.local', password: 'x' });
    const b = await request(app).post('/api/auth/login').send({ email: 'admin@test.local', password: 'wrong' });
    expect(a.status).toBe(401);
    expect(b.body.error.message).toBe(a.body.error.message);
  });

  it('rotates refresh tokens and rejects reuse', async () => {
    const { cookie } = await login('staff@test.local');
    const first = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(first.status).toBe(200);
    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(reuse.status).toBe(401);
  });

  it('requires a token', async () => {
    expect((await request(app).get('/api/projects')).status).toBe(401);
    expect((await request(app).get('/api/projects').set(auth('garbage'))).status).toBe(401);
  });
});

describe('roles & permissions', () => {
  let projectId: string;
  let taskId: string;

  it('lets a manager create a project and task', async () => {
    const p = await request(app).post('/api/projects').set(auth(manager)).send({ name: 'ETP A', startDate: '2026-01-01', budget: 1000, clientId: clientA });
    expect(p.status).toBe(201);
    projectId = p.body.id;
    const t = await request(app).post(`/api/projects/${projectId}/tasks`).set(auth(manager)).send({ title: 'Civil work', type: 'ONSITE' });
    expect(t.status).toBe(201);
    taskId = t.body.id;
  });

  it('stops staff from creating projects but lets them tick tasks done', async () => {
    expect((await request(app).post('/api/projects').set(auth(staff)).send({ name: 'X', startDate: '2026-01-01' })).status).toBe(403);
    expect((await request(app).patch(`/api/projects/tasks/${taskId}`).set(auth(staff)).send({ completed: true })).status).toBe(200);
    expect((await request(app).patch(`/api/projects/tasks/${taskId}`).set(auth(staff)).send({ title: 'Renamed' })).status).toBe(403);
  });

  it('keeps fields that a PATCH does not send', async () => {
    await request(app).patch(`/api/projects/${projectId}`).set(auth(manager)).send({ status: 'ON_HOLD' });
    const res = await request(app).patch(`/api/projects/${projectId}`).set(auth(manager)).send({ name: 'ETP A (renamed)' });
    expect(res.body).toMatchObject({ name: 'ETP A (renamed)', budget: 1000, status: 'ON_HOLD' });
  });

  it('shows client users only their own company', async () => {
    const other = await prisma.project.create({ data: { name: 'Other company', startDate: new Date(), clientId: clientB } });
    const list = await request(app).get('/api/projects').set(auth(clientUser));
    expect(list.body.items.map((p: { id: string }) => p.id)).toEqual([projectId]);
    expect((await request(app).get(`/api/projects/${other.id}`).set(auth(clientUser))).status).toBe(404);
    expect((await request(app).get('/api/clients').set(auth(clientUser))).status).toBe(403);
  });

  it('only admins manage users and modules', async () => {
    expect((await request(app).get('/api/users').set(auth(manager))).status).toBe(403);
    expect((await request(app).get('/api/users').set(auth(admin))).status).toBe(200);
    expect((await request(app).patch('/api/features/om').set(auth(manager)).send({ enabled: false })).status).toBe(403);
  });
});

describe('module switches', () => {
  it('turns a module off and on without a restart', async () => {
    expect((await request(app).patch('/api/features/enquiries').set(auth(admin)).send({ enabled: false })).status).toBe(200);
    const off = await request(app).get('/api/enquiries').set(auth(manager));
    expect(off.status).toBe(403);
    expect(off.body.error.code).toBe('FEATURE_DISABLED');
    await request(app).patch('/api/features/enquiries').set(auth(admin)).send({ enabled: true });
    expect((await request(app).get('/api/enquiries').set(auth(manager))).status).toBe(200);
  });
});

describe('plant O&M', () => {
  it('flags readings outside the limits', async () => {
    const plant = await request(app).post('/api/om/plants').set(auth(manager)).send({ name: 'STP 1', type: 'STP', limits: { bod: { max: 20 } } });
    expect(plant.status).toBe(201);
    const ok = await request(app).post(`/api/om/plants/${plant.body.id}/readings`).set(auth(staff)).send({ takenAt: new Date().toISOString(), ph: 7.2, bod: 15 });
    expect(ok.body.flags).toEqual([]);
    const bad = await request(app).post(`/api/om/plants/${plant.body.id}/readings`).set(auth(staff)).send({ takenAt: new Date().toISOString(), ph: 10, bod: 25 });
    expect(bad.body.flags.map((f: { param: string }) => f.param).sort()).toEqual(['bod', 'ph']);
  });
});

describe('compliance', () => {
  it('renews an item for next year', async () => {
    const item = await request(app).post('/api/compliance').set(auth(manager))
      .send({ clientId: clientA, type: 'ENVIRONMENTAL_STATEMENT', title: 'Form V', dueDate: '2026-09-30' });
    const next = await request(app).post(`/api/compliance/${item.body.id}/renew`).set(auth(manager)).send({});
    expect(next.status).toBe(201);
    expect(next.body.dueDate.slice(0, 10)).toBe('2027-09-30');
    expect((await prisma.complianceItem.findUniqueOrThrow({ where: { id: item.body.id } })).status).toBe('DONE');
  });

  it('sends reminders once, then waits a week', async () => {
    await prisma.complianceItem.create({
      data: { clientId: clientA, type: 'CONSENT_TO_OPERATE', title: 'CTO renewal', dueDate: new Date(Date.now() + 5 * 86_400_000) },
    });
    const first = await runComplianceReminders();
    expect(first.reminded).toBeGreaterThanOrEqual(1);
    expect(await prisma.notification.count({ where: { title: { contains: 'CTO renewal' } } })).toBe(2); // admin + manager
    const second = await runComplianceReminders();
    expect(second.reminded).toBe(0);
  });
});

describe('enquiries', () => {
  it('converts a won enquiry into a project exactly once', async () => {
    const e = await request(app).post('/api/enquiries').set(auth(manager)).send({ title: '20 KLD STP', status: 'QUOTED', quoteAmount: 500000 });
    expect((await request(app).post(`/api/enquiries/${e.body.id}/convert`).set(auth(manager))).status).toBe(400);
    await request(app).patch(`/api/enquiries/${e.body.id}`).set(auth(manager)).send({ status: 'WON' });
    const p1 = await request(app).post(`/api/enquiries/${e.body.id}/convert`).set(auth(manager));
    const p2 = await request(app).post(`/api/enquiries/${e.body.id}/convert`).set(auth(manager));
    expect(p1.body.id).toBe(p2.body.id);
    expect(p1.body.budget).toBe(500000);
  });
});

describe('files', () => {
  it('uploads, links and deletes a file', async () => {
    const project = await prisma.project.create({ data: { name: 'Files', startDate: new Date(), clientId: clientA } });
    const up = await request(app).post('/api/files').set(auth(staff)).field('projectId', project.id).attach('files', Buffer.from('hello'), 'note.txt');
    expect(up.status).toBe(201);
    const link = await request(app).get(`/api/files/${up.body[0].id}/link`).set(auth(clientUser));
    expect(link.status).toBe(200);
    const raw = await request(app).get(link.body.url);
    expect(raw.text).toBe('hello');
    expect((await request(app).delete(`/api/files/${up.body[0].id}`).set(auth(staff))).status).toBe(204);
  });
});
