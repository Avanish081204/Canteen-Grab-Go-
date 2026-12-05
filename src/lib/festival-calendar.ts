import { supabase } from '@/integrations/supabase/client';
import type { MenuItem } from '@/lib/store';

export type CalendarDietaryRule =
  | 'normal'
  | 'pure-veg'
  | 'jain-only'
  | 'fasting-vrat'
  | 'closed-holiday';

export type FestivalCategory =
  | 'festival'
  | 'fasting'
  | 'holiday'
  | 'campus-event';

export interface FestivalCalendarEvent {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD (local date)
  endDate: string;   // YYYY-MM-DD (local date)
  category: FestivalCategory;
  dietaryRule: CalendarDietaryRule;
  hideNonVeg: boolean;
  enableFastingMenu: boolean;
  featuredItemIds: string[];
  pausedItemIds: string[];
  kitchenPrepNotes: string;
  expectedCrowdImpact: string;
  isActive: boolean;
  updatedAt: string;
}

export interface CalendarAutomationState {
  date: string;
  activeEvents: FestivalCalendarEvent[];
  upcomingEvents: Array<FestivalCalendarEvent & { daysUntil: number }>;
  isHolidayClosed: boolean;
  closedReason: string;
  hideNonVeg: boolean;
  jainOnlyMode: boolean;
  enableFastingMenu: boolean;
  featuredItemIds: Set<string>;
  pausedItemIds: Set<string>;
  activeModeLabel: string;
}

const CALENDAR_STORAGE_KEY = 'canteen_festival_calendar_v1';
const SETTINGS_KEY = 'festival_calendar_events';

/** Format a Date as local YYYY-MM-DD (avoids IST midnight UTC shift). */
export function toLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Add days to a YYYY-MM-DD string in local time. */
export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return toLocalDateString(dt);
}

/** Difference in whole calendar days (target - base). */
export function diffDaysLocal(targetDateStr: string, baseDateStr: string = toLocalDateString()): number {
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const [by, bm, bd] = baseDateStr.split('-').map(Number);
  const targetMs = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  const baseMs = new Date(by, (bm || 1) - 1, bd || 1).getTime();
  return Math.round((targetMs - baseMs) / (1000 * 60 * 60 * 24));
}

export interface FestivalPresetTemplate {
  key: string;
  label: string;
  title: string;
  category: FestivalCategory;
  dietaryRule: CalendarDietaryRule;
  hideNonVeg: boolean;
  enableFastingMenu: boolean;
  defaultDurationDays: number;
  expectedCrowdImpact: string;
  kitchenPrepNotes: string;
}

export const FESTIVAL_PRESETS: FestivalPresetTemplate[] = [
  {
    key: 'navratri',
    label: 'Navratri (9 Days Pure Veg + Vrat)',
    title: 'Navratri Pure Veg & Vrat Special',
    category: 'fasting',
    dietaryRule: 'fasting-vrat',
    hideNonVeg: true,
    enableFastingMenu: true,
    defaultDurationDays: 9,
    expectedCrowdImpact: '90%+ students fast or avoid non-veg',
    kitchenPrepNotes:
      'Auto-hide all non-veg items. Stock Sabudana, roasted peanuts, sendha namak, curd, potatoes & fresh fruits for Vrat items.',
  },
  {
    key: 'shravan',
    label: 'Shravan / Somvar (Pure Veg Only)',
    title: 'Shravan Pure Veg Menu',
    category: 'festival',
    dietaryRule: 'pure-veg',
    hideNonVeg: true,
    enableFastingMenu: true,
    defaultDurationDays: 1,
    expectedCrowdImpact: 'High demand for Pure Veg thali & Vrat snacks',
    kitchenPrepNotes:
      'Pause non-veg prep completely to prevent spoilage. Keep extra Veg Thali, Samosa & Vrat snacks ready.',
  },
  {
    key: 'mahashivratri',
    label: 'Maha Shivratri / Ekadashi (Upwas)',
    title: 'Maha Shivratri / Ekadashi Fasting Special',
    category: 'fasting',
    dietaryRule: 'fasting-vrat',
    hideNonVeg: true,
    enableFastingMenu: true,
    defaultDurationDays: 1,
    expectedCrowdImpact: 'Heavy demand for Sabudana Khichdi, Vada, Lassi & Fruit Bowl',
    kitchenPrepNotes:
      'Prepare Sabudana Khichdi & Vada batches before 9 AM rush. Non-veg items automatically hidden.',
  },
  {
    key: 'paryushan',
    label: 'Paryushan / Jain Friendly Day',
    title: 'Paryushan Satvik & Jain Menu',
    category: 'fasting',
    dietaryRule: 'jain-only',
    hideNonVeg: true,
    enableFastingMenu: false,
    defaultDurationDays: 8,
    expectedCrowdImpact: 'Students prefer Jain & Satvik options without root veggies/non-veg',
    kitchenPrepNotes:
      'Highlight Jain Friendly items & keep separate preparation utensils clean. Non-veg automatically paused.',
  },
  {
    key: 'festive-veg',
    label: 'Ganeshotsav / Diwali / Holi (Pure Veg Festive)',
    title: 'Campus Festive Pure Veg Menu',
    category: 'festival',
    dietaryRule: 'pure-veg',
    hideNonVeg: true,
    enableFastingMenu: false,
    defaultDurationDays: 3,
    expectedCrowdImpact: 'High snack & sweet beverage rush between college events',
    kitchenPrepNotes:
      'Focus on Veg Combos, Samosa, Pav Bhaji, Cold Coffee & Festive sweets. Non-veg paused automatically.',
  },
  {
    key: 'holiday',
    label: 'College / Gazetted Holiday (Canteen Closed)',
    title: 'College Holiday — Canteen Closed',
    category: 'holiday',
    dietaryRule: 'closed-holiday',
    hideNonVeg: true,
    enableFastingMenu: false,
    defaultDurationDays: 1,
    expectedCrowdImpact: 'Campus closed — zero dine-in orders expected',
    kitchenPrepNotes:
      'Do not order perishable stock for this date. Canteen automatically switches to Holiday Closed notice.',
  },
];

function buildDefaultFestivalEvents(): FestivalCalendarEvent[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'fest_mokshada_ekadashi_2026',
      title: 'Mokshada Ekadashi (Vrat & Pure Veg)',
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      category: 'fasting',
      dietaryRule: 'fasting-vrat',
      hideNonVeg: true,
      enableFastingMenu: true,
      featuredItemIds: ['29', '30', '31', '32'],
      pausedItemIds: [],
      kitchenPrepNotes:
        'Many students & faculty observe Ekadashi fast. Auto-enable Sabudana Khichdi, Sabudana Vada, Fruit Bowl & Lassi. Pause non-veg prep.',
      expectedCrowdImpact: '80% Veg & Upwas preference',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_christmas_holiday_2026',
      title: 'Christmas Gazetted Holiday',
      startDate: '2026-12-25',
      endDate: '2026-12-25',
      category: 'holiday',
      dietaryRule: 'closed-holiday',
      hideNonVeg: true,
      enableFastingMenu: false,
      featuredItemIds: [],
      pausedItemIds: [],
      kitchenPrepNotes: 'College closed for Christmas. Keep perishables inventory at zero.',
      expectedCrowdImpact: 'Campus Holiday — Canteen Closed',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_makar_sankranti_2027',
      title: 'Makar Sankranti Pure Veg Special',
      startDate: '2027-01-14',
      endDate: '2027-01-14',
      category: 'festival',
      dietaryRule: 'pure-veg',
      hideNonVeg: true,
      enableFastingMenu: false,
      featuredItemIds: ['13', '25', '19'],
      pausedItemIds: [],
      kitchenPrepNotes: 'Serve Pure Veg Thali & Masala Chai specials; non-veg paused for the day.',
      expectedCrowdImpact: '85% Pure Veg preference',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_republic_day_2027',
      title: 'Republic Day Holiday',
      startDate: '2027-01-26',
      endDate: '2027-01-26',
      category: 'holiday',
      dietaryRule: 'closed-holiday',
      hideNonVeg: true,
      enableFastingMenu: false,
      featuredItemIds: [],
      pausedItemIds: [],
      kitchenPrepNotes: 'National holiday — canteen automatically marked closed.',
      expectedCrowdImpact: 'College Holiday',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_mahashivratri_2027',
      title: 'Maha Shivratri Upwas Menu',
      startDate: '2027-03-06',
      endDate: '2027-03-06',
      category: 'fasting',
      dietaryRule: 'fasting-vrat',
      hideNonVeg: true,
      enableFastingMenu: true,
      featuredItemIds: ['29', '30', '31', '32'],
      pausedItemIds: [],
      kitchenPrepNotes:
        'High fasting turnout. Prep double batch of Sabudana Khichdi & Vada. Keep non-veg inventory paused.',
      expectedCrowdImpact: '90% students observe fast / Pure Veg',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_holi_2027',
      title: 'Holi & Dhulivandan Campus Break',
      startDate: '2027-03-22',
      endDate: '2027-03-22',
      category: 'holiday',
      dietaryRule: 'closed-holiday',
      hideNonVeg: true,
      enableFastingMenu: false,
      featuredItemIds: [],
      pausedItemIds: [],
      kitchenPrepNotes: 'Holi festival holiday — zero fresh stock purchase required.',
      expectedCrowdImpact: 'Campus Holiday',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_chaitra_navratri_2027',
      title: 'Chaitra Navratri (9 Days Pure Veg & Vrat)',
      startDate: '2027-04-07',
      endDate: '2027-04-15',
      category: 'fasting',
      dietaryRule: 'fasting-vrat',
      hideNonVeg: true,
      enableFastingMenu: true,
      featuredItemIds: ['29', '30', '31', '32', '13'],
      pausedItemIds: [],
      kitchenPrepNotes:
        '9-day Navratri schedule: Non-veg auto-hidden daily. Stock Sabudana, Fruits, Curd, Peanuts & Paneer.',
      expectedCrowdImpact: '90%+ students avoid non-veg & prefer Vrat/Veg meals',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_ganesh_chaturthi_2027',
      title: 'Ganesh Chaturthi Festive Pure Veg',
      startDate: '2027-09-04',
      endDate: '2027-09-08',
      category: 'festival',
      dietaryRule: 'pure-veg',
      hideNonVeg: true,
      enableFastingMenu: true,
      featuredItemIds: ['1', '2', '4', '13', '25'],
      pausedItemIds: [],
      kitchenPrepNotes: 'Pure Veg + Festive snacks mode during Ganeshotsav.',
      expectedCrowdImpact: '90% Pure Veg preference across campus',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_sharad_navratri_2027',
      title: 'Sharad Navratri (9 Days Vrat & Pure Veg)',
      startDate: '2027-09-30',
      endDate: '2027-10-08',
      category: 'fasting',
      dietaryRule: 'fasting-vrat',
      hideNonVeg: true,
      enableFastingMenu: true,
      featuredItemIds: ['29', '30', '31', '32', '13'],
      pausedItemIds: [],
      kitchenPrepNotes:
        'Major 9-day Navratri festival: Auto-hide all non-veg, enable all Vrat dishes & Pure Veg meals.',
      expectedCrowdImpact: '92% students eat Pure Veg or Upwas food',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_diwali_2027',
      title: 'Diwali Vacation Break',
      startDate: '2027-10-28',
      endDate: '2027-11-01',
      category: 'holiday',
      dietaryRule: 'closed-holiday',
      hideNonVeg: true,
      enableFastingMenu: false,
      featuredItemIds: [],
      pausedItemIds: [],
      kitchenPrepNotes: 'Diwali campus vacation — canteen automatically closed.',
      expectedCrowdImpact: 'Campus Vacation — Closed',
      isActive: true,
      updatedAt: nowIso,
    },
  ];
}

function readLocalEvents(): FestivalCalendarEvent[] | null {
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    return null;
  } catch {
    return null;
  }
}

function writeLocalEvents(events: FestivalCalendarEvent[]) {
  try {
    localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(events));
  } catch (err) {
    console.warn('Could not persist festival calendar locally:', err);
  }
}

/** Synchronous fast read (used for initial state & zero-latency menu filtering). */
export function getCachedCalendarEvents(): FestivalCalendarEvent[] {
  const local = readLocalEvents();
  if (local && local.length > 0) return local;
  const seeded = buildDefaultFestivalEvents();
  writeLocalEvents(seeded);
  return seeded;
}

/** Async fetch from Supabase canteen_settings (key: festival_calendar_events) with local fallback. */
export async function fetchCalendarEvents(): Promise<FestivalCalendarEvent[]> {
  try {
    const { data, error } = await supabase
      .from('canteen_settings')
      .select('value')
      .eq('key', SETTINGS_KEY)
      .maybeSingle();

    if (!error && data?.value && Array.isArray((data.value as any).events)) {
      const remoteEvents = (data.value as any).events as FestivalCalendarEvent[];
      writeLocalEvents(remoteEvents);
      return remoteEvents;
    }
  } catch (err) {
    console.warn('Calendar Supabase read skipped, using local schedule:', err);
  }
  return getCachedCalendarEvents();
}

/** Save updated festival calendar events to localStorage + Supabase + live broadcast. */
export async function saveCalendarEvents(
  events: FestivalCalendarEvent[]
): Promise<{ success: boolean; error?: string }> {
  const sorted = [...events].sort((a, b) => a.startDate.localeCompare(b.startDate));
  writeLocalEvents(sorted);

  // Notify current browser tabs immediately
  window.dispatchEvent(new CustomEvent('festivalCalendarUpdated', { detail: sorted }));
  window.dispatchEvent(new Event('menuUpdated'));

  try {
    const { error } = await supabase.from('canteen_settings').upsert({
      key: SETTINGS_KEY,
      value: {
        events: sorted,
        updated_at: new Date().toISOString(),
      } as any,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      console.warn('Supabase calendar save warning (saved locally):', error.message);
    }

    const broadcastChannel = supabase.channel('canteen-realtime-broadcast');
    broadcastChannel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        broadcastChannel.send({
          type: 'broadcast',
          event: 'festival_calendar_updated',
          payload: { updatedAt: new Date().toISOString() },
        });
      }
    });

    return { success: true };
  } catch (err: any) {
    return { success: true, error: err?.message };
  }
}

export function getActiveCalendarEventsForDate(
  events: FestivalCalendarEvent[],
  dateStr: string = toLocalDateString()
): FestivalCalendarEvent[] {
  return events.filter(
    (ev) => ev.isActive && ev.startDate <= dateStr && dateStr <= ev.endDate
  );
}

/** Compute combined daily automation rules for a given date (defaults to today). */
export function getCalendarAutomationState(
  events: FestivalCalendarEvent[] = getCachedCalendarEvents(),
  dateStr: string = toLocalDateString()
): CalendarAutomationState {
  const activeEvents = getActiveCalendarEventsForDate(events, dateStr);

  let isHolidayClosed = false;
  let closedReason = '';
  let hideNonVeg = false;
  let jainOnlyMode = false;
  let enableFastingMenu = false;
  const featuredItemIds = new Set<string>();
  const pausedItemIds = new Set<string>();

  for (const ev of activeEvents) {
    if (ev.dietaryRule === 'closed-holiday') {
      isHolidayClosed = true;
      closedReason = `${ev.title} — Kitchen Closed Today`;
    }
    if (
      ev.hideNonVeg ||
      ev.dietaryRule === 'pure-veg' ||
      ev.dietaryRule === 'jain-only' ||
      ev.dietaryRule === 'fasting-vrat'
    ) {
      hideNonVeg = true;
    }
    if (ev.dietaryRule === 'jain-only') {
      jainOnlyMode = true;
    }
    if (ev.enableFastingMenu || ev.dietaryRule === 'fasting-vrat') {
      enableFastingMenu = true;
    }
    for (const id of ev.featuredItemIds || []) featuredItemIds.add(id);
    for (const id of ev.pausedItemIds || []) pausedItemIds.add(id);
  }

  const upcomingEvents = events
    .filter((ev) => ev.isActive && ev.startDate > dateStr)
    .map((ev) => ({
      ...ev,
      daysUntil: diffDaysLocal(ev.startDate, dateStr),
    }))
    .filter((ev) => ev.daysUntil >= 1 && ev.daysUntil <= 21)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  let activeModeLabel = 'Normal Daily Menu (All Items)';
  if (isHolidayClosed) {
    activeModeLabel = `Holiday Closed (${activeEvents.find((e) => e.dietaryRule === 'closed-holiday')?.title})`;
  } else if (jainOnlyMode) {
    activeModeLabel = 'Jain / Satvik Only Mode Active';
  } else if (enableFastingMenu && hideNonVeg) {
    activeModeLabel = 'Pure Veg + Vrat / Fasting Menu Auto-Active';
  } else if (hideNonVeg) {
    activeModeLabel = 'Pure Veg Mode Auto-Active (Non-Veg Paused)';
  } else if (enableFastingMenu) {
    activeModeLabel = 'Vrat / Fasting Specials Enabled';
  } else if (activeEvents.length > 0) {
    activeModeLabel = `Event Active: ${activeEvents[0].title}`;
  }

  return {
    date: dateStr,
    activeEvents,
    upcomingEvents,
    isHolidayClosed,
    closedReason,
    hideNonVeg,
    jainOnlyMode,
    enableFastingMenu,
    featuredItemIds,
    pausedItemIds,
    activeModeLabel,
  };
}

/**
 * Automatically updates daily menu availability according to today's festival calendar rules.
 * - Seasonal fasting items (`dietary === 'fasting'`) are hidden on normal days and auto-enabled on Vrat/Fasting days.
 * - Non-veg items (`dietary === 'non-veg'`) are auto-hidden on Pure Veg / Fasting / Jain festival days.
 * - Jain-only days filter down to Jain/Fasting dishes.
 * - Custom featured/paused item IDs on active events are automatically applied.
 */
export function applyCalendarRulesToMenu(
  items: MenuItem[],
  events: FestivalCalendarEvent[] = getCachedCalendarEvents(),
  dateStr: string = toLocalDateString()
): MenuItem[] {
  const state = getCalendarAutomationState(events, dateStr);

  return items.map((item) => {
    let nextAvailable = item.isAvailable;

    // 1. Seasonal fasting items stay hidden on normal days unless enabled by calendar
    if (item.dietary === 'fasting') {
      nextAvailable = state.enableFastingMenu || state.featuredItemIds.has(item.id);
    }

    // 2. Non-veg items automatically pause on Pure Veg / Navratri / Shravan / Jain days
    if (state.hideNonVeg && item.dietary === 'non-veg') {
      nextAvailable = false;
    }

    // 3. Jain-only days restrict menu to Jain / Fasting / explicitly featured dishes
    if (
      state.jainOnlyMode &&
      item.dietary !== 'jain' &&
      item.dietary !== 'fasting' &&
      !state.featuredItemIds.has(item.id)
    ) {
      nextAvailable = false;
    }

    // 4. Event-level explicit featured / paused overrides (respecting hideNonVeg)
    if (state.featuredItemIds.has(item.id)) {
      if (!(state.hideNonVeg && item.dietary === 'non-veg')) {
        nextAvailable = true;
      }
    }
    if (state.pausedItemIds.has(item.id)) {
      nextAvailable = false;
    }

    return nextAvailable === item.isAvailable
      ? item
      : { ...item, isAvailable: nextAvailable };
  });
}
