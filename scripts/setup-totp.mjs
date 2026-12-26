import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { generateTotpSecret } from '../netlify/functions/_lib/authService.mjs';

async function main() {
  const totpSecret = generateTotpSecret(20);
  const sessionSecret = crypto.randomBytes(32).toString('hex');
  const issuer = 'Portfolio Studio';
  const account = 'admin';
  const otpauthUri =
    `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}` +
    `?secret=${totpSecret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

  const qrTerminal = await QRCode.toString(otpauthUri, {
    type: 'terminal',
    small: true,
  });

  console.log('\n=== Portfolio Studio 2FA (TOTP) Setup ===\n');
  console.log('1. Scan this QR code in Google Authenticator, Apple Passwords, or Authy:\n');
  console.log(qrTerminal);
  console.log(`Manual setup key (Base32): ${totpSecret}\n`);
  console.log('2. Add these variables to your .env file AND Netlify Environment Variables:\n');
  console.log(`ADMIN_TOTP_SECRET=${totpSecret}`);
  console.log(`ADMIN_SESSION_SECRET=${sessionSecret}\n`);
  console.log('Keep ADMIN_PASSWORD set as well. Both password + 6-digit code will be required at /admin.\n');
}

main().catch((err) => {
  console.error('Failed to generate TOTP setup:', err);
  process.exit(1);
});
