import { Router } from 'express';
import { Pool } from 'pg';
import { getCareerRecommendations } from '../lib/careerRecommendations';
import {
  AssessmentScoringError,
  scoreAssessmentAnswers,
} from '../lib/assessmentScoring';
import {
  AssessmentScoringKeyValidationResult,
  AssessmentScoringUnavailableError,
  isAssessmentScoringReady,
} from '../lib/assessmentScoringKey';
import {
  EducationContext,
  Question,
} from '../types';
import { parseEducationContext } from '../lib/educationContext';

const SAFE_REFERENCE_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export type DatabaseHealthCheck = () => Promise<void>;

export function createAssessmentApiRouter(
  questions: readonly Question[],
  scoringKeyValidation: AssessmentScoringKeyValidationResult,
  checkDatabase: DatabaseHealthCheck,
  pool?: Pool,
): Router {
  const router = Router();

  router.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      scoringAvailable: isAssessmentScoringReady(scoringKeyValidation),
    });
  });

  router.get('/api/health/database', async (_req, res) => {
    try {
      await checkDatabase();
      res.json({ status: 'ok', database: 'connected' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown database health check error';
      console.error(`Database health check failed: ${message}`);
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });

  router.get('/api/questions', (_req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (questions.length === 0) {
      res.status(500).json({ error: 'Failed to fetch questions' });
      return;
    }
    res.json(questions);
  });

  router.post('/api/predict', async (req, res) => {
    const cookieHeader = req.get('cookie');
    if (pool && cookieHeader) {
      const match = cookieHeader
        .split(';')
        .map(part => part.trim())
        .find(part => part.startsWith('tt_session='));
      if (match) {
        const token = match.slice('tt_session='.length);
        if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
          const { createHash } = await import('node:crypto');
          const digest = createHash('sha256').update(token).digest();
          try {
            const session = await pool.query(
              `SELECT 1
                 FROM talenttrack.auth_sessions s
                 JOIN talenttrack.app_users u ON u.user_id = s.user_id
                WHERE s.token_digest = $1
                  AND s.revoked_at IS NULL
                  AND s.expires_at > CURRENT_TIMESTAMP
                  AND u.account_status = 'active'
                LIMIT 1`,
              [digest],
            );
            if (session.rows.length > 0) {
              res.status(403).json({ error: 'authenticated_assessment_required' });
              return;
            }
          } catch {
            res.status(503).json({ error: 'authentication_unavailable' });
            return;
          }
        }
      }
    }
    if (typeof req.body?.guest !== 'boolean' || req.body.guest !== true) {
      res.status(403).json({ error: 'guest_assessment_only' });
      return;
    }
    const answers = req.body?.answers;
    if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) {
      res.status(400).json({ error: 'Assessment answers are required' });
      return;
    }
    const studentRef = req.body?.studentRef;
    const responseSetId = req.body?.responseSetId;
    if (
      typeof studentRef !== 'string'
      || !SAFE_REFERENCE_PATTERN.test(studentRef.trim())
      || typeof responseSetId !== 'string'
      || !SAFE_REFERENCE_PATTERN.test(responseSetId.trim())
    ) {
      res.status(400).json({ error: 'A valid student reference and assessment attempt ID are required' });
      return;
    }
    const normalizedStudentRef = studentRef.trim();
    const normalizedResponseSetId = responseSetId.trim();
    let educationContext: EducationContext | undefined;
    try {
      educationContext = parseEducationContext(req.body?.educationContext);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      res.status(400).json({ error: 'invalid_education_context', message: error.message });
      return;
    }

    let scoringResult: ReturnType<typeof scoreAssessmentAnswers>;
    try {
      scoringResult = scoreAssessmentAnswers(answers, questions, scoringKeyValidation);
    } catch (error) {
      if (error instanceof AssessmentScoringUnavailableError) {
        res.status(503).json({ error: error.code, message: error.message });
        return;
      }
      if (!(error instanceof AssessmentScoringError)) throw error;
      const status = error.code === 'insufficient_interest_answers' ? 422 : 400;
      res.status(status).json({ error: error.code, message: error.message });
      return;
    }

    const careerResults = getCareerRecommendations(scoringResult.featureScores, undefined, educationContext);
    res.json({
      studentRef: normalizedStudentRef,
      responseSetId: normalizedResponseSetId,
      educationContext,
      riasecRawScores: scoringResult.riasecRawScores,
      riasecScores: scoringResult.riasecScores,
      riasecAnsweredCount: scoringResult.riasecAnsweredCount,
      riasecUnansweredCount: scoringResult.riasecUnansweredCount,
      riasecInvalidCount: scoringResult.riasecInvalidCount,
      riasecTopDimensions: scoringResult.riasecTopDimensions,
      featureScores: scoringResult.featureScores,
      scoringKeyStatus: scoringResult.scoringKeyStatus,
      scoringKeyVersion: scoringResult.scoringKeyVersion,
      questionBankVersion: scoringResult.questionBankVersion,
      topCareers: careerResults.recommendations,
      careerRecommendationStatus: careerResults.status,
      careerRecommendationMessage: careerResults.message,
      eligibleCareerCount: careerResults.eligibleCareerCount,
      pathwayRecommendations: careerResults.pathwayRecommendations,
    });
  });

  return router;
}
