ALTER TABLE users ADD COLUMN IF NOT EXISTS can_author_assessments BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS published_assessments (
  id UUID PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('exam', 'assignment')),
  definition JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS published_assessments_owner_idx
  ON published_assessments (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS assessment_submissions (
  assessment_id UUID NOT NULL REFERENCES published_assessments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL,
  answers JSONB NOT NULL,
  languages JSONB NOT NULL,
  practice_score INTEGER CHECK (practice_score BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (assessment_id, user_id, attempt_id)
);
