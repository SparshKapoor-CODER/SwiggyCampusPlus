// One-off check that Neon and Gmail work. Run from the project root: node scripts/checkSetup.mjs
// Never prints the connection string or the app password.
import pg from 'pg';
import nodemailer from 'nodemailer';

try { process.loadEnvFile('.env'); } catch { console.error('No .env found. Run this from the project root.'); process.exit(1); }
const { DATABASE_URL, SMTP_USER, SMTP_PASS, OWNER_EMAIL } = process.env;

async function checkDb() {
  if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
  const client = new pg.Client({ connectionString: DATABASE_URL, connectionTimeoutMillis: 15000 });
  await client.connect();
  try { await client.query('select 1'); } finally { await client.end(); }
}

async function checkEmail() {
  if (!SMTP_USER || !SMTP_PASS || !OWNER_EMAIL) throw new Error('SMTP_USER, SMTP_PASS or OWNER_EMAIL is not set');
  const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: SMTP_USER, pass: SMTP_PASS.replace(/\s/g, '') } });
  await mail.sendMail({ from: SMTP_USER, to: OWNER_EMAIL, subject: 'Campus+ test email', text: 'Test code: 000000 (not a real login code).' });
}

for (const [name, check] of [['Neon database', checkDb], ['Gmail send', checkEmail]]) {
  try { await check(); console.log(`OK    ${name}`); }
  catch (e) { console.log(`FAIL  ${name}: ${e.code || ''} ${e.message}`); process.exitCode = 1; }
}