import 'express-async-errors';
import express from 'express';
import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomBytes } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { ASSESSMENT_SCORING_KEY_EXPECTATION } from './src/lib/assessmentScoring';
import { getRiasecV2QuestionIdentity } from './src/lib/riasecScoring';
import { Question, TestId } from './src/types';
import { validateAssessmentScoringKey } from './src/lib/assessmentScoringKey';
import { createAssessmentApiRouter } from './src/server/apiRoutes';
import { createDatabasePool } from './src/server/database';
import { createPostgresIntegratedAuthRouter } from './src/server/auth/integration';
import { createAdminApiRouter } from './src/server/adminRoutes';
import { createAssessmentWorkflowRouter } from './src/server/assessmentRoutes';
import { attachApiDiagnostics, recordDiagnosticEvent } from './src/server/diagnostics';
import { isAssessmentScoringReady } from './src/lib/assessmentScoringKey';
import { createFirebaseAdminTokenVerifier } from './src/server/firebaseAdmin';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isTestId(value: string): value is TestId {
  return ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'].includes(value);
}

function getQuestions(): Question[] {
  const csvPath = path.join(__dirname, 'data', 'questions.csv');
  const fileContent = fs.readFileSync(csvPath, 'utf-8');
  const records = parse(fileContent, {
    columns: true,
    skip_empty_lines: true,
  }) as Record<string, string>[];

  return records.map(record => {
    const id = Number.parseInt(record.id, 10);
    if (!Number.isInteger(id) || !isTestId(record.testId)) {
      throw new Error(`Invalid question row for question ID ${record.id || 'unknown'}.`);
    }

    const question: Question = {
      id,
      testId: record.testId,
      text: record.text,
      options: record.options.split(';'),
      category: record.category,
      image: record.image || undefined,
    };

    if (question.testId !== 'interest') return question;

    const identity = getRiasecV2QuestionIdentity(question.id);
    return {
      ...question,
      questionKey: identity.questionId,
      optionIds: identity.optionIds,
    };
  });
}

async function startServer() {
  const questions = getQuestions();
  const scoringKeyPath = path.join(__dirname, 'data', 'scoring-key-v2.json');
  const rawScoringKey: unknown = JSON.parse(fs.readFileSync(scoringKeyPath, 'utf-8'));
  const scoringKeyValidation = validateAssessmentScoringKey(
    rawScoringKey,
    questions,
    ASSESSMENT_SCORING_KEY_EXPECTATION,
  );
  if (!scoringKeyValidation.valid) {
    const details = scoringKeyValidation.issues.map(issue => `${issue.path}: ${issue.message}`).join('; ');
    throw new Error(`V2 scoring key validation failed: ${details}`);
  }
  const scoringAvailable = isAssessmentScoringReady(scoringKeyValidation);
  if (!scoringAvailable) {
    console.warn('Assessment scoring is unavailable: the configured scoring key is not approved and ready.');
  }

  const isProduction = process.env.NODE_ENV !== 'development';
  if (!isProduction && process.env.TALENTTRACK_LOCAL_DEV_ACCESS !== 'true') {
    throw new Error('Development startup must use `npm run dev`; local development access was not enabled.');
  }
  const configuredSessionSecret = process.env.SESSION_SECRET;
  if (isProduction && (!configuredSessionSecret || configuredSessionSecret.length < 32)) {
    throw new Error('Production requires a SESSION_SECRET with at least 32 characters.');
  }
  const authConfig = {
    sessionSecret: configuredSessionSecret || randomBytes(32).toString('base64url'),
    secureCookies: isProduction,
  };

  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const databasePool = createDatabasePool();
  const firebaseAdminVerifier = createFirebaseAdminTokenVerifier();

  if (isProduction) app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(attachApiDiagnostics(databasePool));
  app.use(createPostgresIntegratedAuthRouter(databasePool, authConfig, firebaseAdminVerifier ?? undefined));
  app.use(createAdminApiRouter(databasePool, authConfig, async () => {
    await databasePool.query('SELECT 1');
  }, questions, scoringKeyValidation));
  app.use(createAssessmentWorkflowRouter(databasePool, authConfig, questions, scoringKeyValidation));
  app.use(createAssessmentApiRouter(questions, scoringKeyValidation, async () => {
    await databasePool.query('SELECT 1');
  }, databasePool));
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });
  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    const invalidJson = error instanceof SyntaxError;
    if (!invalidJson) {
      void recordDiagnosticEvent(databasePool, {
        service: 'api',
        category: 'API',
        severity: 'critical',
        errorCode: 'unexpected_backend_error',
        safeMessage: 'An unexpected backend error occurred.',
        details: { method: req.method, route: '<express-error-handler>' },
      });
    }
    res.status(invalidJson ? 400 : 500).json({
      error: invalidJson ? 'invalid_json' : 'internal_server_error',
    });
  });

  if (isProduction) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, isProduction ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(`TalentTrack server listening on port ${PORT}`);
  });
  const shutdown = () => {
    server.close(() => {
      void databasePool.end().then(() => process.exit(0));
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startServer();
