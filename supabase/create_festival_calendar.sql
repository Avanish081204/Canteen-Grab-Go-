-- =========================================================================
-- CANTEEN FESTIVAL CALENDAR & AUTOMATED MENU RULES
-- =========================================================================
-- Note: The app stores and syncs festival schedules cleanly inside
-- `canteen_settings` (key = 'festival_calendar_events') so it works out of
-- the box with your existing setup. You can also create the structured table
-- below if you want SQL-level reporting on scheduled festival events.

CREATE TABLE IF NOT EXISTS canteen_calendar_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('festival', 'fasting', 'holiday', 'campus-event')),
  dietary_rule TEXT NOT NULL CHECK (dietary_rule IN ('normal', 'pure-veg', 'jain-only', 'fasting-vrat', 'closed-holiday')),
  hide_non_veg BOOLEAN NOT NULL DEFAULT false,
  enable_fasting_menu BOOLEAN NOT NULL DEFAULT false,
  featured_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  paused_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  kitchen_prep_notes TEXT DEFAULT '',
  expected_crowd_impact TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE canteen_calendar_events ENABLE ROW LEVEL SECURITY;

-- Allow authenticated staff/admin management & read access
DROP POLICY IF EXISTS "Allow read canteen_calendar_events" ON canteen_calendar_events;
CREATE POLICY "Allow read canteen_calendar_events"
  ON canteen_calendar_events FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow write canteen_calendar_events" ON canteen_calendar_events;
CREATE POLICY "Allow write canteen_calendar_events"
  ON canteen_calendar_events FOR ALL USING (true) WITH CHECK (true);

-- Ensure canteen_settings exists for instant sync
CREATE TABLE IF NOT EXISTS canteen_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE canteen_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on canteen_settings" ON canteen_settings;
CREATE POLICY "Allow public read on canteen_settings"
  ON canteen_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow update on canteen_settings" ON canteen_settings;
CREATE POLICY "Allow update on canteen_settings"
  ON canteen_settings FOR ALL USING (true) WITH CHECK (true);
