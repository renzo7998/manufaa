-- Additive, data-preserving migration: allow the existing verification workflow's revoked state.
ALTER TABLE verification_submissions
  DROP CONSTRAINT IF EXISTS verification_submissions_status_check;
ALTER TABLE verification_submissions
  ADD CONSTRAINT verification_submissions_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'revoked'));
