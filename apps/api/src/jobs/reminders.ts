import cron from 'node-cron';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';
import { sendMail } from '../lib/mailer.js';
import { env } from '../config/env.js';
import { dueState } from '../modules/compliance/routes.js';
import { getFlags } from '../modules/features/service.js';

const LOCK_ID = 74_210_001; // any constant; identifies this job's Postgres advisory lock
const REMIND_AGAIN_AFTER_DAYS = 7;

/**
 * Finds compliance items that are overdue or inside their reminder window and notifies
 * managers/admins (in-app always, email when SMTP is set). Each item is reminded at most
 * once a week.
 *
 * Runs safely with many replicas: only the replica holding the advisory lock does the work.
 */
export async function runComplianceReminders(now = new Date()) {
  // A transaction-scoped lock lives on one pooled connection and is released at commit,
  // so it can never leak even if the process crashes mid-job.
  return prisma.$transaction(
    async (tx) => {
      const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${LOCK_ID}) AS locked`;
      if (!locked) return { skipped: true, reminded: 0 };
      return sendDueReminders(now);
    },
    { maxWait: 10_000, timeout: 120_000 },
  );
}

async function sendDueReminders(now: Date) {
  if (!(await getFlags()).compliance) return { skipped: true, reminded: 0 };

  const remindBefore = new Date(now.getTime() - REMIND_AGAIN_AFTER_DAYS * 86_400_000);
  const candidates = await prisma.complianceItem.findMany({
    where: {
      status: 'PENDING',
      dueDate: { lte: new Date(now.getTime() + 365 * 86_400_000) },
      OR: [{ lastRemindedAt: null }, { lastRemindedAt: { lt: remindBefore } }],
    },
    include: { client: { select: { name: true } } },
  });
  const due = candidates.filter((c) => ['OVERDUE', 'DUE_SOON'].includes(dueState(c, now)));
  if (due.length === 0) return { skipped: false, reminded: 0 };

  const recipients = await prisma.user.findMany({ where: { active: true, role: { in: ['ADMIN', 'MANAGER'] } } });

  for (const item of due) {
    const days = Math.ceil((item.dueDate.getTime() - now.getTime()) / 86_400_000);
    const when = days < 0 ? `${-days} day(s) OVERDUE` : `due in ${days} day(s)`;
    const title = `${item.client.name}: ${item.title}`;
    const body = `${item.title} for ${item.client.name} is ${when} (${item.dueDate.toISOString().slice(0, 10)}).`;
    await prisma.notification.createMany({
      data: recipients.map((u) => ({ userId: u.id, title, body, link: '/compliance' })),
    });
    for (const u of recipients) await sendMail(u.email, `[Envirotech] ${title} ${when}`, `${body}\n\nOpen: ${env.APP_URL}/compliance`);
    await prisma.complianceItem.update({ where: { id: item.id }, data: { lastRemindedAt: now } });
  }
  logger.info({ count: due.length }, 'compliance reminders sent');
  return { skipped: false, reminded: due.length };
}

export function startJobs() {
  if (!env.JOBS_ENABLED) return () => undefined;
  const task = cron.schedule(env.REMINDER_CRON, () => {
    runComplianceReminders().catch((err) => logger.error({ err }, 'compliance reminder job failed'));
  });
  logger.info({ cron: env.REMINDER_CRON }, 'background jobs scheduled');
  return () => task.stop();
}
