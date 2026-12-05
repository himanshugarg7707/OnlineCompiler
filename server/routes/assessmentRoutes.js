import { randomUUID } from 'node:crypto';
import { Router, json } from 'express';
import { pool } from '../database.js';
import { runMigrations } from '../migrations.js';
import { requireAuth } from './authRoutes.js';

const router = Router();
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const languages = new Set(['python', 'javascript', 'cpp', 'java']);
const record = (value) => value && typeof value === 'object' && !Array.isArray(value);

function requireAuthor(req, res, next) {
  if (!req.authUser.canAuthorAssessments) {
    return res.status(403).json({ error: 'An approved author account is required.' });
  }
  return next();
}

function validDefinition(kind, definition) {
  if (!record(definition) || typeof definition.title !== 'string' ||
      !definition.title.trim() || definition.title.length > 200 ||
      !Array.isArray(definition.questions) || !definition.questions.length ||
      definition.questions.length > 50) return false;
  const ids = new Set();
  for (const question of definition.questions) {
    if (!record(question) || typeof question.id !== 'string' || !question.id ||
        ids.has(question.id) || typeof question.title !== 'string' || !question.title.trim()) return false;
    ids.add(question.id);
    if (question.type === 'mcq' && kind === 'exam') {
      if (!Array.isArray(question.options) || question.options.length < 2 ||
          question.options.some((option) => !record(option) || typeof option.id !== 'string' || typeof option.text !== 'string') ||
          !question.options.some((option) => option.id === question.correctAnswer)) return false;
      continue;
    }
    if (question.type && question.type !== 'coding') return false;
    if (!Array.isArray(question.testCases) || question.testCases.some((test) => !record(test)) ||
        (kind === 'assignment' && !question.testCases.some((test) =>
          record(test) && !test.isHidden && typeof test.expectedOutput === 'string'))) return false;
  }
  return true;
}

router.get('/mine', requireAuth, requireAuthor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, kind, definition->>'title' AS title, created_at AS "createdAt"
     FROM published_assessments WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
    [req.authUser.id]
  );
  res.json({ assessments: rows });
});

router.post('/', requireAuth, requireAuthor, json({ limit: '2mb' }), async (req, res) => {
  const { kind, definition } = req.body || {};
  if (!['exam', 'assignment'].includes(kind) || !validDefinition(kind, definition)) {
    return res.status(400).json({ error: 'Enter a title and valid questions. Assignments require coding questions with expected test output.' });
  }
  const id = randomUUID();
  const { publicationId: _publicationId, kind: _kind, ...content } = definition;
  content.title = content.title.trim();
  if (kind === 'assignment') {
    content.unlockCode = '';
    content.durationMinutes = 0;
    content.strictnessLimit = 0;
  }
  await pool.query(
    'INSERT INTO published_assessments (id, owner_id, kind, definition) VALUES ($1, $2, $3, $4)',
    [id, req.authUser.id, kind, content]
  );
  res.status(201).json({ id });
});

router.param('id', (req, res, next, id) => uuid.test(id)
  ? next()
  : res.status(404).json({ error: 'Published assessment could not be found.' }));

router.get('/:id', async (req, res) => {
  await runMigrations();
  const { rows: [row] } = await pool.query(
    'SELECT id, kind, definition FROM published_assessments WHERE id = $1', [req.params.id]
  );
  if (!row) return res.status(404).json({ error: 'Published assessment could not be found.' });
  const definition = row.definition;
  if (row.kind === 'assignment') {
    definition.questions = definition.questions.map(({ solution: _solution, ...question }) => ({
      ...question,
      testCases: question.testCases.filter((test) => record(test) && !test.isHidden),
    }));
  }
  res.json({ assessment: { ...definition, publicationId: row.id, kind: row.kind } });
});

router.post('/:id/submissions', requireAuth, json({ limit: '512kb' }), async (req, res) => {
  const { attemptId, expectedUserId, answers, selectedLangs, percentage } = req.body || {};
  if (typeof attemptId !== 'string' || !uuid.test(attemptId) || !record(answers) || !record(selectedLangs) ||
      !Number.isInteger(percentage) || percentage < 0 || percentage > 100) {
    return res.status(400).json({ error: 'Invalid submission.' });
  }
  if (expectedUserId !== req.authUser.id) {
    return res.status(409).json({ error: 'Your active account changed. Sign in with the account that started the assignment.' });
  }
  const { rows: [row] } = await pool.query(
    "SELECT definition FROM published_assessments WHERE id = $1 AND kind = 'assignment'", [req.params.id]
  );
  if (!row) return res.status(404).json({ error: 'Coding assignment could not be found.' });
  const cleanAnswers = Object.create(null);
  const cleanLanguages = Object.create(null);
  for (const question of row.definition.questions) {
    const code = Object.hasOwn(answers, question.id) ? answers[question.id] : '';
    const language = Object.hasOwn(selectedLangs, question.id) ? selectedLangs[question.id] : question.language;
    if (typeof code !== 'string' || code.length > 100_000 || (language && !languages.has(language))) {
      return res.status(400).json({ error: 'Invalid code or language in submission.' });
    }
    cleanAnswers[question.id] = code;
    cleanLanguages[question.id] = language || 'python';
  }
  await pool.query(
    `INSERT INTO assessment_submissions (assessment_id, user_id, attempt_id, answers, languages, practice_score)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
    [req.params.id, req.authUser.id, attemptId, cleanAnswers, cleanLanguages, percentage]
  );
  res.status(201).json({ saved: true });
});

router.get('/:id/submissions', requireAuth, requireAuthor, async (req, res) => {
  const { rows: [row] } = await pool.query(
    "SELECT id, definition FROM published_assessments WHERE id = $1 AND owner_id = $2 AND kind = 'assignment'",
    [req.params.id, req.authUser.id]
  );
  if (!row) return res.status(404).json({ error: 'Coding assignment could not be found.' });
  const before = typeof req.query.before === 'string' ? req.query.before : null;
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
  const cursorUser = typeof req.query.cursorUser === 'string' ? req.query.cursorUser : null;
  if (before && (!Number.isFinite(Date.parse(before)) || !uuid.test(cursor || '') || !uuid.test(cursorUser || ''))) {
    return res.status(400).json({ error: 'Invalid submission cursor.' });
  }
  const { rows } = await pool.query(
    `SELECT u.username, s.user_id AS "userId", s.attempt_id AS id, s.answers, s.languages,
            s.practice_score AS percentage, s.created_at::text AS "createdAt"
     FROM assessment_submissions s JOIN users u ON u.id = s.user_id
     WHERE s.assessment_id = $1 AND
       ($2::timestamptz IS NULL OR (s.created_at, s.attempt_id, s.user_id) < ($2::timestamptz, $3::uuid, $4::uuid))
     ORDER BY s.created_at DESC, s.attempt_id DESC, s.user_id DESC LIMIT 21`,
    [row.id, before, cursor, cursorUser]
  );
  const submissions = rows.slice(0, 20);
  const last = submissions.at(-1);
  res.json({
    questions: row.definition.questions.map(({ id, title }) => ({ id, title })),
    submissions,
    next: rows.length > 20 ? { before: last.createdAt, cursor: last.id, cursorUser: last.userId } : null,
  });
});

router.use((err, _req, res, next) => {
  if (err.status) return next(err);
  console.error('[Assessments] Request failed:', err.code || err.name);
  res.status(503).json({ error: 'The assessment service is temporarily unavailable.' });
});

export default router;
