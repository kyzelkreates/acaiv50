-- =========================================================
-- AnxietyCore Phase 12 — Next-Gen Intelligence Schema
-- Safe to re-run: all statements use IF NOT EXISTS
-- Run in: Supabase Dashboard → SQL Editor
-- =========================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─────────────────────────────────────────────────────
-- 1. EMOTIONAL DIGITAL TWIN
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS emotional_digital_twin (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emotional_baseline    JSONB DEFAULT '{}',
  burnout_risk_score    NUMERIC(5,2) DEFAULT 0,
  panic_probability     NUMERIC(5,2) DEFAULT 0,
  resilience_score      NUMERIC(5,2) DEFAULT 0,
  recovery_velocity     NUMERIC(5,2) DEFAULT 0,
  stress_cycles         JSONB DEFAULT '[]',
  predictive_patterns   JSONB DEFAULT '{}',
  last_computed_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

ALTER TABLE emotional_digital_twin ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "twin_own_access" ON emotional_digital_twin;
CREATE POLICY "twin_own_access" ON emotional_digital_twin FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 2. EMOTIONAL INTELLIGENCE SCORES
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS emotional_intelligence_scores (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resilience_index       NUMERIC(5,2) DEFAULT 0,
  burnout_risk_index     NUMERIC(5,2) DEFAULT 0,
  calmness_stability     NUMERIC(5,2) DEFAULT 0,
  emotional_flexibility  NUMERIC(5,2) DEFAULT 0,
  overall_eq_score       NUMERIC(5,2) DEFAULT 0,
  week_number            INTEGER DEFAULT 0,
  computed_at            TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, week_number)
);

ALTER TABLE emotional_intelligence_scores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "eq_own_access" ON emotional_intelligence_scores;
CREATE POLICY "eq_own_access" ON emotional_intelligence_scores FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 3. ADAPTIVE RECOVERY PLANS
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS adaptive_recovery_plans (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  current_phase        TEXT DEFAULT 'stabilisation',
  recovery_plan        JSONB DEFAULT '{}',
  progress_score       NUMERIC(5,2) DEFAULT 0,
  next_recommendation  TEXT,
  plan_version         INTEGER DEFAULT 1,
  updated_at           TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

ALTER TABLE adaptive_recovery_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "recovery_own_access" ON adaptive_recovery_plans;
CREATE POLICY "recovery_own_access" ON adaptive_recovery_plans FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 4. INTELLIGENT JOURNAL ENTRIES
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS intelligent_journal_entries (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  journal_text        TEXT NOT NULL,
  emotional_analysis  JSONB DEFAULT '{}',
  mood_score          NUMERIC(4,1) DEFAULT 5,
  detected_patterns   JSONB DEFAULT '[]',
  ai_reflection       TEXT,
  prompt_used         TEXT,
  word_count          INTEGER DEFAULT 0,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE intelligent_journal_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "journal_own_access" ON intelligent_journal_entries;
CREATE POLICY "journal_own_access" ON intelligent_journal_entries FOR ALL USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_journal_user_created ON intelligent_journal_entries(user_id, created_at DESC);

-- ─────────────────────────────────────────────────────
-- 5. AUDIO SESSIONS
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audio_sessions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_type        TEXT,   -- 'ambient', 'breathing', 'mindfulness', 'sleep'
  audio_track         TEXT,
  duration_seconds    INTEGER DEFAULT 0,
  effectiveness_score NUMERIC(4,1) DEFAULT 0,
  emotional_state_before TEXT,
  emotional_state_after  TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE audio_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audio_own_access" ON audio_sessions;
CREATE POLICY "audio_own_access" ON audio_sessions FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 6. EMOTIONAL ENVIRONMENT STATE
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS emotional_environment_state (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  time_of_day           TEXT DEFAULT 'day',
  usage_pattern         TEXT DEFAULT 'normal',
  stimulation_mode      TEXT DEFAULT 'normal',   -- 'low', 'normal', 'high'
  emotional_environment JSONB DEFAULT '{}',
  theme_overrides       JSONB DEFAULT '{}',
  updated_at            TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

ALTER TABLE emotional_environment_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "env_own_access" ON emotional_environment_state;
CREATE POLICY "env_own_access" ON emotional_environment_state FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 7. EMOTIONAL ACHIEVEMENTS
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS emotional_achievements (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_key       TEXT NOT NULL,
  achievement_type      TEXT,
  achievement_title     TEXT,
  achievement_desc      TEXT,
  emotional_growth_score NUMERIC(5,2) DEFAULT 0,
  unlocked_at           TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, achievement_key)
);

ALTER TABLE emotional_achievements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "achieve_own_access" ON emotional_achievements;
CREATE POLICY "achieve_own_access" ON emotional_achievements FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 8. ADAPTIVE MUSIC PREFERENCES
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS adaptive_music_preferences (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_audio_state TEXT DEFAULT 'calm',
  adaptive_playlist    JSONB DEFAULT '{}',
  volume               NUMERIC(4,2) DEFAULT 0.35,
  auto_play_on_stress  BOOLEAN DEFAULT false,
  updated_at           TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

ALTER TABLE adaptive_music_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "music_own_access" ON adaptive_music_preferences;
CREATE POLICY "music_own_access" ON adaptive_music_preferences FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 9. PROACTIVE OUTREACH
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS proactive_outreach (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  outreach_reason TEXT,
  outreach_message TEXT,
  trigger_score   NUMERIC(5,2) DEFAULT 0,
  delivered       BOOLEAN DEFAULT false,
  delivered_at    TIMESTAMPTZ,
  dismissed       BOOLEAN DEFAULT false,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE proactive_outreach ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "outreach_own_access" ON proactive_outreach;
CREATE POLICY "outreach_own_access" ON proactive_outreach FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 10. HYPER PERSONALIZATION
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS hyper_personalization (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ui_profile           JSONB DEFAULT '{}',
  adaptive_layout      JSONB DEFAULT '{}',
  personalization_state JSONB DEFAULT '{}',
  color_scheme         TEXT DEFAULT 'gold',
  density              TEXT DEFAULT 'normal',  -- 'compact', 'normal', 'spacious'
  updated_at           TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

ALTER TABLE hyper_personalization ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hyper_own_access" ON hyper_personalization;
CREATE POLICY "hyper_own_access" ON hyper_personalization FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 11. MEMORY-BASED COACHING
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS memory_based_coaching (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referenced_memory JSONB DEFAULT '{}',
  coaching_context  TEXT,
  generated_response TEXT,
  session_id        UUID,
  impact_score      NUMERIC(4,1) DEFAULT 0,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE memory_based_coaching ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "memcoach_own_access" ON memory_based_coaching;
CREATE POLICY "memcoach_own_access" ON memory_based_coaching FOR ALL USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_memcoach_user ON memory_based_coaching(user_id, created_at DESC);

-- ─────────────────────────────────────────────────────
-- 12. ADAPTIVE SUBSCRIPTION LOGIC
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS adaptive_subscription_logic (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  loyalty_score    NUMERIC(5,2) DEFAULT 0,
  engagement_score NUMERIC(5,2) DEFAULT 0,
  unlock_state     JSONB DEFAULT '{}',
  rewards_earned   JSONB DEFAULT '[]',
  updated_at       TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

ALTER TABLE adaptive_subscription_logic ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sub_own_access" ON adaptive_subscription_logic;
CREATE POLICY "sub_own_access" ON adaptive_subscription_logic FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 13. WEARABLE HEALTH DATA
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wearable_health_data (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source         TEXT DEFAULT 'manual',  -- 'apple_health', 'fitbit', 'garmin', 'oura', 'manual'
  recorded_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  sleep_score    NUMERIC(5,2) DEFAULT 0,
  heart_rate     NUMERIC(5,2) DEFAULT 0,
  hrv            NUMERIC(5,2) DEFAULT 0,
  stress_level   NUMERIC(5,2) DEFAULT 0,
  activity_level NUMERIC(5,2) DEFAULT 0,
  steps          INTEGER DEFAULT 0,
  imported_data  JSONB DEFAULT '{}',
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, source, recorded_date)
);

ALTER TABLE wearable_health_data ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "health_own_access" ON wearable_health_data;
CREATE POLICY "health_own_access" ON wearable_health_data FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 14. WELLNESS MARKETPLACE ITEMS
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wellness_marketplace (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_key         TEXT UNIQUE NOT NULL,
  item_type        TEXT NOT NULL,   -- 'program', 'pack', 'session', 'tool'
  item_title       TEXT NOT NULL,
  item_description TEXT,
  item_icon        TEXT DEFAULT '📦',
  price_gbp        NUMERIC(8,2) DEFAULT 0,
  premium          BOOLEAN DEFAULT false,
  active           BOOLEAN DEFAULT true,
  tags             TEXT[] DEFAULT '{}',
  paypal_link      TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE wellness_marketplace ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "marketplace_read" ON wellness_marketplace;
CREATE POLICY "marketplace_read" ON wellness_marketplace FOR SELECT USING (active = true);

-- ─────────────────────────────────────────────────────
-- 15. USER MARKETPLACE PURCHASES
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_marketplace_purchases (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_key    TEXT NOT NULL REFERENCES wellness_marketplace(item_key),
  purchased_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, item_key)
);

ALTER TABLE user_marketplace_purchases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "purchases_own_access" ON user_marketplace_purchases;
CREATE POLICY "purchases_own_access" ON user_marketplace_purchases FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────
-- 16. WELLNESS WORLDS
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wellness_worlds (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  world_key    TEXT UNIQUE NOT NULL,
  world_name   TEXT NOT NULL,
  world_theme  TEXT,
  world_desc   TEXT,
  world_icon   TEXT DEFAULT '🌿',
  gradient     TEXT,
  premium      BOOLEAN DEFAULT false,
  active       BOOLEAN DEFAULT true,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE wellness_worlds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "worlds_read" ON wellness_worlds;
CREATE POLICY "worlds_read" ON wellness_worlds FOR SELECT USING (active = true);

-- ─────────────────────────────────────────────────────
-- SEED: Wellness Worlds
-- ─────────────────────────────────────────────────────
INSERT INTO wellness_worlds (world_key, world_name, world_theme, world_desc, world_icon, gradient, premium)
VALUES
  ('calm_forest',  'Calm Forest',   'nature',    'Ancient trees, birdsong, dappled light',   '🌿', 'linear-gradient(135deg,#1a3a2a,#0d1a0f)', false),
  ('breathing_ocean','Breathing Ocean','ocean',  'Rhythmic waves, sea air, endless horizon', '🌊', 'linear-gradient(135deg,#0a1628,#0f3460)', false),
  ('night_sky',    'Night Sky',     'cosmos',    'Stars, silence, infinite perspective',     '🌌', 'linear-gradient(135deg,#0a0a1a,#1a1040)', false),
  ('morning_light','Morning Light', 'morning',   'Golden hour, warmth, fresh possibility',   '🌅', 'linear-gradient(135deg,#1a0f00,#3d2005)', true),
  ('deep_focus',   'Deep Focus',    'focus',     'Clean space, clarity, peak performance',   '⚡', 'linear-gradient(135deg,#0a0f1a,#0f1a2d)', true),
  ('recovery_spa', 'Recovery Spa',  'wellness',  'Warmth, healing, deep restoration',        '💎', 'linear-gradient(135deg,#1a0f0a,#2d1a0a)', true)
ON CONFLICT (world_key) DO NOTHING;

-- ─────────────────────────────────────────────────────
-- SEED: Wellness Marketplace
-- ─────────────────────────────────────────────────────
INSERT INTO wellness_marketplace (item_key, item_type, item_title, item_description, item_icon, price_gbp, premium, tags)
VALUES
  ('panic_elimination',  'program', 'Panic Attack Elimination Protocol', '12-day neuroscience-backed panic interruption system',    '⚡', 97.97, true, ARRAY['panic','crisis','nervous-system']),
  ('social_confidence',  'program', 'Social Anxiety Confidence System',  '8-week confidence reconstruction program',                '🎯', 97.97, true, ARRAY['social','confidence','CBT']),
  ('deep_sleep_reset',   'program', 'Deep Sleep Reset',                  '7-night sleep restoration protocol',                     '🌙', 47.97, false, ARRAY['sleep','insomnia','recovery']),
  ('burnout_recovery',   'program', 'Burnout Recovery Protocol',         '21-day nervous system restoration for exhausted high-achievers', '🔋', 97.97, true, ARRAY['burnout','recovery','resilience']),
  ('morning_routine',    'pack',    'Morning Regulation Toolkit',        '5 premium morning nervous system calibration rituals',    '🌅', 27.97, false, ARRAY['morning','routine','regulation']),
  ('breathing_mastery',  'pack',    'Breathing Mastery Pack',            'Advanced breathwork protocols for anxiety, focus, sleep', '🫁', 27.97, false, ARRAY['breathing','focus','calm']),
  ('eq_accelerator',     'program', 'Emotional Intelligence Accelerator','6-week EQ development system for professionals',         '🧠', 127.97, true, ARRAY['EQ','professional','leadership'])
ON CONFLICT (item_key) DO NOTHING;

-- ─────────────────────────────────────────────────────
-- 17. ADD COLUMNS TO user_stats (if missing)
-- ─────────────────────────────────────────────────────
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS ai_message_count INTEGER DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS mood_log_count   INTEGER DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS journal_count    INTEGER DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS coach_sessions   INTEGER DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS wellness_xp      INTEGER DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS eq_score         NUMERIC(5,2) DEFAULT 0;

-- ─────────────────────────────────────────────────────
-- 18. ADD user_id INDEX to mood_logs (if missing)
-- ─────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_mood_logs_user_date ON mood_logs(user_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_achievements_user ON emotional_achievements(user_id, unlocked_at DESC);
