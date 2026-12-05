import { supabase } from '@/integrations/supabase/client';
import type { MenuItem } from '@/lib/store';

export type CalendarDietaryRule =
  | 'normal'
  | 'reduced-qty'
  | 'fasting-vrat'
  | 'pure-veg'
  | 'jain-only'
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
  /** Keep items visible on menu, just reduce their daily stock quantity */
  nonVegQtyPercent: number;       // 0..100 (e.g. 20 means keep 20% daily qty, don't remove completely)
  normalSnacksQtyPercent: number; // 0..100 (e.g. 60 means reduce normal snacks prep to 60%)
  hideNonVeg: boolean;            // Optional hard-hide toggle (false by default — reduces qty instead)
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
  nonVegQtyPercent: number;
  normalSnacksQtyPercent: number;
  hideNonVeg: boolean;
  jainOnlyMode: boolean;
  enableFastingMenu: boolean;
  featuredItemIds: Set<string>;
  pausedItemIds: Set<string>;
  activeModeLabel: string;
}

const CALENDAR_STORAGE_KEY = 'canteen_festival_calendar_v2';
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
  nonVegQtyPercent: number;
  normalSnacksQtyPercent: number;
  hideNonVeg: boolean;
  enableFastingMenu: boolean;
  defaultDurationDays: number;
  expectedCrowdImpact: string;
  kitchenPrepNotes: string;
}

export const FESTIVAL_PRESETS: FestivalPresetTemplate[] = [
  {
    key: 'navratri',
    label: 'Navratri (9 Days • Reduce Qty + Vrat)',
    title: 'Navratri Low-Prep & Vrat Menu',
    category: 'fasting',
    dietaryRule: 'fasting-vrat',
    nonVegQtyPercent: 20,
    normalSnacksQtyPercent: 55,
    hideNonVeg: false,
    enableFastingMenu: true,
    defaultDurationDays: 9,
    expectedCrowdImpact: '90% prefer Veg/Vrat — normal snacks & non-veg kept in reduced quantity',
    kitchenPrepNotes:
      'Keep normal snacks & menu available, reduce Non-Veg batch to 20% and normal snacks to 55% daily qty. Add Sabudana Khichdi, Vada, Fruit Bowl & Lassi.',
  },
  {
    key: 'shravan',
    label: 'Shravan / Somvar (Reduce Non-Veg Qty)',
    title: 'Shravan Reduced Quantity Mode',
    category: 'festival',
    dietaryRule: 'reduced-qty',
    nonVegQtyPercent: 25,
    normalSnacksQtyPercent: 75,
    hideNonVeg: false,
    enableFastingMenu: true,
    defaultDurationDays: 1,
    expectedCrowdImpact: 'Lower non-veg orders — keep limited stock so zero wastage happens',
    kitchenPrepNotes:
      'Keep all regular snacks on menu with 75% prep qty; reduce Non-Veg items to 25% daily qty + enable Vrat specials.',
  },
  {
    key: 'mahashivratri',
    label: 'Maha Shivratri / Ekadashi (Upwas + Low Snacks)',
    title: 'Maha Shivratri / Ekadashi Upwas Menu',
    category: 'fasting',
    dietaryRule: 'fasting-vrat',
    nonVegQtyPercent: 15,
    normalSnacksQtyPercent: 50,
    hideNonVeg: false,
    enableFastingMenu: true,
    defaultDurationDays: 1,
    expectedCrowdImpact: 'Heavy demand for Sabudana & Fruits; normal snacks demand cut in half',
    kitchenPrepNotes:
      'Keep normal snacks at 50% daily qty and Non-Veg at 15% qty instead of removing them. Prep Sabudana Khichdi & Lassi.',
  },
  {
    key: 'paryushan',
    label: 'Paryushan (Low Non-Veg + Jain Highlight)',
    title: 'Paryushan Low-Stock & Jain Friendly',
    category: 'fasting',
    dietaryRule: 'reduced-qty',
    nonVegQtyPercent: 20,
    normalSnacksQtyPercent: 70,
    hideNonVeg: false,
    enableFastingMenu: false,
    defaultDurationDays: 8,
    expectedCrowdImpact: 'Higher Jain & Veg orders; normal snacks kept at 70% stock',
    kitchenPrepNotes:
      'Keep normal snacks & menu available at reduced daily stock (70%) and keep Non-Veg at 20% limited batch.',
  },
  {
    key: 'festive-veg',
    label: 'Ganeshotsav / Diwali (Festive Qty Balance)',
    title: 'Campus Festive Balanced Prep',
    category: 'festival',
    dietaryRule: 'reduced-qty',
    nonVegQtyPercent: 30,
    normalSnacksQtyPercent: 80,
    hideNonVeg: false,
    enableFastingMenu: true,
    defaultDurationDays: 3,
    expectedCrowdImpact: 'High Veg snack & combo rush; limited non-veg qty',
    kitchenPrepNotes:
      'Keep normal snacks available (80% batch) and Non-Veg at 30% batch so every student gets options without kitchen waste.',
  },
  {
    key: 'holiday',
    label: 'College / Gazetted Holiday (Canteen Closed)',
    title: 'College Holiday — Canteen Closed',
    category: 'holiday',
    dietaryRule: 'closed-holiday',
    nonVegQtyPercent: 0,
    normalSnacksQtyPercent: 0,
    hideNonVeg: false,
    enableFastingMenu: false,
    defaultDurationDays: 1,
    expectedCrowdImpact: 'Campus closed — zero dine-in orders expected',
    kitchenPrepNotes:
      'Do not order perishable stock for this date. Canteen automatically switches to Holiday Closed notice.',
  },
];

function normalizeEvent(raw: any): FestivalCalendarEvent {
  return {
    id: raw.id || `fest_${Date.now()}`,
    title: raw.title || 'Festival Rule',
    startDate: raw.startDate,
    endDate: raw.endDate || raw.startDate,
    category: raw.category || 'festival',
    dietaryRule: raw.dietaryRule || 'reduced-qty',
    nonVegQtyPercent:
      typeof raw.nonVegQtyPercent === 'number'
        ? raw.nonVegQtyPercent
        : raw.dietaryRule === 'closed-holiday'
        ? 0
        : raw.dietaryRule === 'pure-veg' || raw.dietaryRule === 'fasting-vrat'
        ? 20
        : 100,
    normalSnacksQtyPercent:
      typeof raw.normalSnacksQtyPercent === 'number'
        ? raw.normalSnacksQtyPercent
        : raw.dietaryRule === 'closed-holiday'
        ? 0
        : raw.dietaryRule === 'fasting-vrat'
        ? 55
        : raw.dietaryRule === 'pure-veg' || raw.dietaryRule === 'reduced-qty'
        ? 70
        : 100,
    hideNonVeg: Boolean(raw.hideNonVeg) && raw.dietaryRule === 'pure-veg' && raw.nonVegQtyPercent === 0,
    enableFastingMenu: Boolean(raw.enableFastingMenu),
    featuredItemIds: Array.isArray(raw.featuredItemIds) ? raw.featuredItemIds : [],
    pausedItemIds: Array.isArray(raw.pausedItemIds) ? raw.pausedItemIds : [],
    kitchenPrepNotes: raw.kitchenPrepNotes || '',
    expectedCrowdImpact: raw.expectedCrowdImpact || '',
    isActive: raw.isActive !== false,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

function buildDefaultFestivalEvents(): FestivalCalendarEvent[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'fest_mokshada_ekadashi_2026',
      title: 'Mokshada Ekadashi (Reduced Snacks + Vrat)',
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      category: 'fasting',
      dietaryRule: 'fasting-vrat',
      nonVegQtyPercent: 20,
      normalSnacksQtyPercent: 55,
      hideNonVeg: false,
      enableFastingMenu: true,
      featuredItemIds: ['29', '30', '31', '32'],
      pausedItemIds: [],
      kitchenPrepNotes:
        'Keep normal snacks on menu at 55% daily qty and Non-Veg at 20% qty. Auto-enable Sabudana Khichdi, Vada, Fruit Bowl & Lassi.',
      expectedCrowdImpact: 'Many students fast — reduced regular batch prevents leftover waste',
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
      nonVegQtyPercent: 0,
      normalSnacksQtyPercent: 0,
      hideNonVeg: false,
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
      title: 'Makar Sankranti Festive Menu',
      startDate: '2027-01-14',
      endDate: '2027-01-14',
      category: 'festival',
      dietaryRule: 'reduced-qty',
      nonVegQtyPercent: 25,
      normalSnacksQtyPercent: 75,
      hideNonVeg: false,
      enableFastingMenu: false,
      featuredItemIds: ['13', '25', '19'],
      pausedItemIds: [],
      kitchenPrepNotes: 'Keep normal snacks at 75% qty and Non-Veg at 25% qty; highlight Veg Thali & Masala Chai.',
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
      nonVegQtyPercent: 0,
      normalSnacksQtyPercent: 0,
      hideNonVeg: false,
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
      title: 'Maha Shivratri (Upwas + Reduced Snacks Qty)',
      startDate: '2027-03-06',
      endDate: '2027-03-06',
      category: 'fasting',
      dietaryRule: 'fasting-vrat',
      nonVegQtyPercent: 15,
      normalSnacksQtyPercent: 50,
      hideNonVeg: false,
      enableFastingMenu: true,
      featuredItemIds: ['29', '30', '31', '32'],
      pausedItemIds: [],
      kitchenPrepNotes:
        'Keep normal snacks at 50% daily qty & Non-Veg at 15% qty instead of removing them. Prep Sabudana Khichdi & Vada.',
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
      nonVegQtyPercent: 0,
      normalSnacksQtyPercent: 0,
      hideNonVeg: false,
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
      title: 'Chaitra Navratri (9 Days • Reduced Qty + Vrat)',
      startDate: '2027-04-07',
      endDate: '2027-04-15',
      category: 'fasting',
      dietaryRule: 'fasting-vrat',
      nonVegQtyPercent: 20,
      normalSnacksQtyPercent: 55,
      hideNonVeg: false,
      enableFastingMenu: true,
      featuredItemIds: ['29', '30', '31', '32', '13'],
      pausedItemIds: [],
      kitchenPrepNotes:
        '9-day Navratri schedule: Normal snacks kept at 55% daily qty, Non-Veg kept at 20% qty, Vrat dishes auto-enabled.',
      expectedCrowdImpact: '90%+ prefer Veg/Vrat — reduced qty eliminates waste',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_ganesh_chaturthi_2027',
      title: 'Ganesh Chaturthi Festive Balanced Qty',
      startDate: '2027-09-04',
      endDate: '2027-09-08',
      category: 'festival',
      dietaryRule: 'reduced-qty',
      nonVegQtyPercent: 25,
      normalSnacksQtyPercent: 80,
      hideNonVeg: false,
      enableFastingMenu: true,
      featuredItemIds: ['1', '2', '4', '13', '25'],
      pausedItemIds: [],
      kitchenPrepNotes: 'Keep snacks at 80% & Non-Veg at 25% daily qty during Ganeshotsav.',
      expectedCrowdImpact: '90% Pure Veg preference across campus',
      isActive: true,
      updatedAt: nowIso,
    },
    {
      id: 'fest_sharad_navratri_2027',
      title: 'Sharad Navratri (9 Days • Reduced Qty + Vrat)',
      startDate: '2027-09-30',
      endDate: '2027-10-08',
      category: 'fasting',
      dietaryRule: 'fasting-vrat',
      nonVegQtyPercent: 20,
      normalSnacksQtyPercent: 55,
      hideNonVeg: false,
      enableFastingMenu: true,
      featuredItemIds: ['29', '30', '31', '32', '13'],
      pausedItemIds: [],
      kitchenPrepNotes:
        'Major 9-day Navratri: Normal snacks at 55% qty, Non-Veg at 20% qty, Vrat items live daily.',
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
      nonVegQtyPercent: 0,
      normalSnacksQtyPercent: 0,
      hideNonVeg: false,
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
    if (Array.isArray(parsed)) return parsed.map(normalizeEvent);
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
      const remoteEvents = ((data.value as any).events as any[]).map(normalizeEvent);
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
  const sorted = [...events]
    .map(normalizeEvent)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  writeLocalEvents(sorted);

  // Notify current browser tabs immediately
  window.dispatchEvent(new CustomEvent('festivalCalendarUpdated', { detail: sorted }));
  window.dispatchEvent(new Event('menuUpdated'));
  window.dispatchEvent(new Event('inventoryUpdated'));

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
  let nonVegQtyPercent = 100;
  let normalSnacksQtyPercent = 100;
  let hideNonVeg = false;
  let jainOnlyMode = false;
  let enableFastingMenu = false;
  const featuredItemIds = new Set<string>();
  const pausedItemIds = new Set<string>();

  for (const ev of activeEvents) {
    if (ev.dietaryRule === 'closed-holiday') {
      isHolidayClosed = true;
      closedReason = `${ev.title} — Kitchen Closed Today`;
      nonVegQtyPercent = 0;
      normalSnacksQtyPercent = 0;
    } else {
      nonVegQtyPercent = Math.min(nonVegQtyPercent, ev.nonVegQtyPercent ?? 100);
      normalSnacksQtyPercent = Math.min(normalSnacksQtyPercent, ev.normalSnacksQtyPercent ?? 100);
    }

    if (ev.hideNonVeg || nonVegQtyPercent === 0) {
      if (ev.dietaryRule !== 'closed-holiday' && ev.hideNonVeg) {
        hideNonVeg = true;
      }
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

  let activeModeLabel = 'Normal Daily Menu (100% Standard Stock)';
  if (isHolidayClosed) {
    activeModeLabel = `Holiday Closed (${activeEvents.find((e) => e.dietaryRule === 'closed-holiday')?.title})`;
  } else if (activeEvents.length > 0) {
    const parts: string[] = [];
    if (normalSnacksQtyPercent < 100) parts.push(`Snacks ${normalSnacksQtyPercent}% Qty`);
    if (nonVegQtyPercent < 100) parts.push(`Non-Veg ${nonVegQtyPercent}% Qty`);
    if (enableFastingMenu) parts.push('Vrat Specials ON');
    activeModeLabel = parts.length > 0
      ? `${activeEvents[0].title}: ${parts.join(' • ')}`
      : activeEvents[0].title;
  }

  return {
    date: dateStr,
    activeEvents,
    upcomingEvents,
    isHolidayClosed,
    closedReason,
    nonVegQtyPercent,
    normalSnacksQtyPercent,
    hideNonVeg,
    jainOnlyMode,
    enableFastingMenu,
    featuredItemIds,
    pausedItemIds,
    activeModeLabel,
  };
}

/** Determine what daily quantity % applies to a single MenuItem under today's rules. */
export function getItemDailyQtyPercent(
  item: Pick<MenuItem, 'id' | 'category' | 'dietary' | 'isCombo'>,
  state: CalendarAutomationState
): number {
  if (state.isHolidayClosed || state.pausedItemIds.has(item.id)) return 0;
  if (item.dietary === 'non-veg') {
    return state.hideNonVeg ? 0 : state.nonVegQtyPercent;
  }
  if (item.category === 'Snacks' || item.category === 'Sandwich/Burger' || item.category === 'Chinese') {
    return item.dietary === 'fasting' ? 100 : state.normalSnacksQtyPercent;
  }
  return 100;
}

/** Compute today's effective available stock quantity without overwriting permanent base stock. */
export function computeFestivalAdjustedStock(
  baseStock: number,
  qtyPercent: number,
  defaultBatchSize: number = 100
): number {
  if (qtyPercent >= 100) return baseStock;
  if (qtyPercent <= 0) return 0;
  const baseline = Math.max(baseStock, defaultBatchSize);
  const reservedReduction = Math.round(baseline * (1 - qtyPercent / 100));
  return Math.max(0, baseStock - reservedReduction);
}

/**
 * Automatically updates daily menu quantities according to today's festival calendar rules:
 * - Normal snacks & regular menu items STAY ON THE MENU (never removed daily).
 * - Their daily `stock_quantity` is automatically scaled down by the festival percentage (e.g., 55% or 20%).
 * - Seasonal Vrat/Fasting items (`dietary === 'fasting'`) auto-activate when a Fasting event is active.
 */
export function applyCalendarRulesToMenu(
  items: MenuItem[],
  events: FestivalCalendarEvent[] = getCachedCalendarEvents(),
  dateStr: string = toLocalDateString(),
  localStockMap: Record<string, { stock: number; threshold: number }> = {}
): MenuItem[] {
  const state = getCalendarAutomationState(events, dateStr);

  return items.map((item) => {
    const baseStock =
      typeof item.stock_quantity === 'number'
        ? item.stock_quantity
        : (localStockMap[item.id]?.stock ?? 100);

    const qtyPercent = getItemDailyQtyPercent(item, state);
    const effectiveStock = computeFestivalAdjustedStock(baseStock, qtyPercent);

    let nextAvailable = item.isAvailable;

    // Seasonal fasting items stay hidden on normal days unless enabled by calendar
    if (item.dietary === 'fasting') {
      nextAvailable = state.enableFastingMenu || state.featuredItemIds.has(item.id);
    }

    // Only hide if quantity percentage was explicitly set to 0% or hard-hide checked or sold out
    if (qtyPercent <= 0) {
      nextAvailable = false;
    } else if (item.dietary !== 'fasting') {
      nextAvailable = effectiveStock > 0 ? item.isAvailable : false;
    }

    // Event-level explicit featured / paused overrides
    if (state.featuredItemIds.has(item.id)) {
      nextAvailable = true;
    }
    if (state.pausedItemIds.has(item.id)) {
      nextAvailable = false;
    }

    return {
      ...item,
      isAvailable: nextAvailable,
      stock_quantity: nextAvailable ? effectiveStock : 0,
      dailyQtyPercent: qtyPercent,
    };
  });
}
