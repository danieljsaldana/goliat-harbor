import pg from 'pg';
import { Redis } from 'ioredis';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { migrate, postgresQueue } from './queue.mjs';
import { reports } from './reports.mjs';

function required(env, name) {
  if (!env[name]?.trim()) throw new Error('Missing ' + name);
  return env[name].trim();
}

function tlsOptions(hostname, ca) {
  return {
    servername: hostname,
    rejectUnauthorized: true,
    minVersion: 'TLSv1.2',
    ...(ca && { ca: ca.replaceAll('\\n', '\n') })
  };
}

function credentials(url) {
  return {
    host: url.hostname,
    port: Number(url.port) || undefined,
    username: decodeURIComponent(url.username) || undefined,
    password: decodeURIComponent(url.password) || undefined
  };
}

export function databaseOptions(env) {
  const url = new URL(required(env, 'DATABASE_URL'));
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Invalid database URL');
  const { host, port, username, password } = credentials(url);
  const local = env.MAREA_COMPOSE === '1' && host === 'db';
  // Pass fields explicitly. URL sslmode and other query parameters cannot override TLS.
  return {
    host, port, user: username, password, database: decodeURIComponent(url.pathname.slice(1)),
    ssl: local ? false : tlsOptions(host, env.DATABASE_CA_CERT),
    max: 3, connectionTimeoutMillis: 3000, statement_timeout: 5000,
    keepAlive: true, keepAliveInitialDelayMillis: 30_000
  };
}

export function cacheOptions(env) {
  const url = new URL(required(env, 'VALKEY_URL'));
  const local = env.MAREA_COMPOSE === '1' && url.hostname === 'cache';
  if (url.protocol !== (local ? 'redis:' : 'rediss:')) throw new Error('Invalid cache URL');
  return {
    ...credentials(url),
    ...(local ? {} : { tls: tlsOptions(url.hostname, env.VALKEY_CA_CERT) }),
    keepAlive: 30_000, enableOfflineQueue: false, connectTimeout: 1500, commandTimeout: 750,
    maxRetriesPerRequest: 1
  };
}

export function storageOptions(env) {
  if (env.MAREA_COMPOSE === '1') {
    // The local emulator never receives real Spaces credentials.
    return {
      endpoint: 'http://objects:9090', region: 'us-east-1', forcePathStyle: true,
      credentials: { accessKeyId: 'local', secretAccessKey: 'local' }
    };
  }
  const region = required(env, 'SPACES_REGION');
  if (!/^[a-z0-9-]+$/.test(region)) throw new Error('Invalid Spaces region');
  return {
    endpoint: 'https://' + region + '.digitaloceanspaces.com',
    region: 'us-east-1',
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: required(env, 'SPACES_ACCESS_KEY_ID'),
      secretAccessKey: required(env, 'SPACES_SECRET_ACCESS_KEY')
    }
  };
}

function storage(client, Bucket) {
  const send = command => client.send(command, { abortSignal: AbortSignal.timeout(6000) });
  return {
    put: (Key, Body) => send(new PutObjectCommand({ Bucket, Key, Body, ContentType: 'text/csv' })),
    remove: Key => send(new DeleteObjectCommand({ Bucket, Key })),
    get: async Key => {
      const result = await send(new GetObjectCommand({ Bucket, Key }));
      return result.Body.transformToString();
    }
  };
}

export function managed(role, env) {
  const pool = new pg.Pool(databaseOptions(env));
  pool.on('error', () => console.warn('Idle database connection closed'));
  let s3, cache;
  if (role !== 'migrate') {
    const bucket = required(env, 'SPACES_BUCKET');
    s3 = new S3Client(storageOptions(env));
    if (role === 'api') {
      cache = new Redis(cacheOptions(env));
      cache.on('error', () => console.warn('Cache connection unavailable'));
    }
    const service = reports(postgresQueue(pool), storage(s3, bucket), cache);
    return { service, close };
  }
  return { migrate: () => migrate(pool), close };

  async function close() {
    cache?.disconnect();
    s3?.destroy();
    await pool.end();
  }
}
