import bcrypt from 'bcryptjs';
import { prisma } from './lib/prisma.js';
import { MODULES } from './modules/catalog.js';

// Safe to run on every deploy: it only creates what is missing.
//   dev:  npm run db:seed        prod: node dist/seed.js

const DAY = 86_400_000;
const daysFromNow = (n: number) => new Date(Date.now() + n * DAY);

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@envirotech.local').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe@123';

  // The example password is public (it is in .env.example). Never create a production admin with it.
  const existingAdmin = await prisma.user.findUnique({ where: { email } });
  const realDeployment = process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE === 'true'; // HTTPS = public server
  if (!existingAdmin && realDeployment && (password === 'ChangeMe@123' || password.length < 10)) {
    throw new Error('Set SEED_ADMIN_PASSWORD to a private password of at least 10 characters before the first production start.');
  }

  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: 'Administrator', role: 'ADMIN', passwordHash: await bcrypt.hash(password, 12) },
  });
  console.log(`admin account: ${admin.email}`);

  for (const m of MODULES) {
    await prisma.featureFlag.upsert({ where: { key: m.key }, update: {}, create: { key: m.key, enabled: m.defaultEnabled } });
  }

  const wantDemo = ['true', '1', 'yes'].includes(String(process.env.SEED_DEMO_DATA ?? 'false').toLowerCase());
  if (!wantDemo || (await prisma.client.count()) > 0) return;

  console.log('adding demo data');
  const staff = await prisma.user.create({
    data: { email: 'engineer@envirotech.local', name: 'Site Engineer', role: 'STAFF', passwordHash: await bcrypt.hash(password, 12) },
  });

  const pharma = await prisma.client.create({
    data: { name: 'Sahyadri Pharma Pvt Ltd', contactPerson: 'Plant Head', phone: '+91 90000 00001', industry: 'Pharmaceutical', address: 'Karad MIDC, Satara' },
  });
  const society = await prisma.client.create({
    data: { name: 'Green Valley CHS', contactPerson: 'Secretary', phone: '+91 90000 00002', industry: 'Residential society', address: 'Thane West' },
  });

  const project = await prisma.project.create({
    data: {
      name: '35 KLD ETP – Karad', clientId: pharma.id, location: 'Karad', status: 'ACTIVE',
      description: 'Design, supply, erection and commissioning of a 35 KLD effluent treatment plant.',
      startDate: daysFromNow(-40), endDate: daysFromNow(50), budget: 2_400_000,
      tasks: {
        create: [
          { title: 'Process design & PFD approval', type: 'PAPER', completed: true },
          { title: 'Civil work – equalisation & aeration tanks', type: 'ONSITE', assigneeId: staff.id, dueDate: daysFromNow(10),
            subtasks: { create: [{ title: 'Excavation', completed: true }, { title: 'RCC work' }, { title: 'Leak test' }] } },
          { title: 'Electro-mechanical installation', type: 'ONSITE', assigneeId: staff.id, dueDate: daysFromNow(30) },
          { title: 'Commissioning & MPCB sampling', type: 'ONSITE', dueDate: daysFromNow(48) },
        ],
      },
      expenses: { create: [{ date: daysFromNow(-30), description: 'Blowers (2 nos.)', amount: 185_000 }, { date: daysFromNow(-12), description: 'Civil contractor – stage 1', amount: 420_000 }] },
    },
  });

  await prisma.complianceItem.createMany({
    data: [
      { clientId: pharma.id, type: 'CONSENT_TO_OPERATE', title: 'Consent to Operate renewal', authority: 'MPCB', dueDate: daysFromNow(25), remindDaysBefore: 60 },
      { clientId: pharma.id, type: 'ENVIRONMENTAL_STATEMENT', title: 'Environmental Statement (Form V)', authority: 'MPCB', dueDate: daysFromNow(120) },
      { clientId: pharma.id, type: 'HAZARDOUS_WASTE_RETURN', title: 'Hazardous waste annual return (Form 4)', authority: 'MPCB', dueDate: daysFromNow(-3) },
      { clientId: society.id, type: 'MONITORING_REPORT', title: 'Quarterly STP outlet analysis', authority: 'MPCB', dueDate: daysFromNow(12), remindDaysBefore: 15 },
    ],
  });

  const stp = await prisma.plant.create({ data: { name: 'Green Valley STP', type: 'STP', capacityKld: 150, clientId: society.id, location: 'Thane West' } });
  for (let d = 14; d >= 1; d--) {
    await prisma.reading.create({
      data: {
        plantId: stp.id, takenAt: daysFromNow(-d), recordedById: staff.id,
        flowKld: 120 + Math.round(Math.random() * 25), ph: +(7 + Math.random() * 0.8).toFixed(2),
        bod: +(14 + Math.random() * (d === 3 ? 30 : 10)).toFixed(1), cod: +(90 + Math.random() * 60).toFixed(0),
        tss: +(30 + Math.random() * 25).toFixed(0), mlss: 3000 + Math.round(Math.random() * 600), dissolvedO2: +(1.5 + Math.random()).toFixed(2),
      },
    });
  }

  await prisma.enquiry.createMany({
    data: [
      { title: '50 KLD STP for new housing project', source: 'INDIAMART', service: 'STP', capacityKld: 50, status: 'NEW', contactName: 'Builder office', followUpDate: daysFromNow(1) },
      { title: 'Stack monitoring – boiler & DG set', source: 'PHONE', service: 'Stack monitoring', status: 'QUOTED', quoteAmount: 45_000, clientId: pharma.id, followUpDate: daysFromNow(2) },
      { title: '35 KLD ETP – Karad', source: 'REFERRAL', service: 'ETP', capacityKld: 35, status: 'WON', quoteAmount: 2_400_000, clientId: pharma.id, projectId: project.id },
    ],
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
