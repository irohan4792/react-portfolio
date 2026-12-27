import dns from 'node:dns';
import net from 'node:net';
import { neon, Pool } from '@neondatabase/serverless';

// Node 20/22 Happy Eyeballs (250ms default) causes ConnectTimeoutError on networks
// with broken/slow IPv6 routes to Neon; prefer IPv4 cleanly.
if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false);
}
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

export function createNeonSql(databaseUrl) {
  return neon(databaseUrl);
}

export function createNeonPool(databaseUrl) {
  return new Pool({ connectionString: databaseUrl });
}
