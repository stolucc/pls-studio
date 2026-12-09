-- Ending a user's sessions (password change or reset, account claimed) finds
-- them by the user id inside the session: without an index that reads every
-- session row.
CREATE INDEX session_user_idx ON session ((sess->>'userId'));
