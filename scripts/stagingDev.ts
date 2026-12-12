import { assertStagingDatabaseTarget } from '../src/server/stagingDatabaseTarget';

process.env.TALENTTRACK_ENV = 'staging';
process.env.NODE_ENV = 'development';
process.env.TALENTTRACK_LOCAL_DEV_ACCESS = 'true';
process.env.VITE_TALENTTRACK_ENV = 'staging';

assertStagingDatabaseTarget();
await import('../server.ts');
