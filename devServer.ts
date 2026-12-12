if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
  throw new Error('Local development access cannot be started with a non-development NODE_ENV.');
}

process.env.NODE_ENV = 'development';
process.env.TALENTTRACK_ENV = 'local';
process.env.TALENTTRACK_LOCAL_DEV_ACCESS = 'true';
delete process.env.DATABASE_URL;
delete process.env.DATABASE_URL_UNPOOLED;

await import('./server.ts');
