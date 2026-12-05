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

const CALENDAR_STORAGE_KEY = 'canteen_festival_calendar_v3';
const SETTINGS_KEY = 'festival_calendar_events';
const CATALOG_VERSION = 3;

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
  const make = (
    id: string,
    title: string,
    startDate: string,
    endDate: string,
    category: FestivalCategory,
    dietaryRule: CalendarDietaryRule,
    normalSnacksQtyPercent: number,
    nonVegQtyPercent: number,
    enableFastingMenu: boolean,
    expectedCrowdImpact: string,
    kitchenPrepNotes: string,
    featuredItemIds: string[] = []
  ): FestivalCalendarEvent => ({
    id,
    title,
    startDate,
    endDate,
    category,
    dietaryRule,
    nonVegQtyPercent,
    normalSnacksQtyPercent,
    hideNonVeg: false,
    enableFastingMenu,
    featuredItemIds,
    pausedItemIds: [],
    kitchenPrepNotes,
    expectedCrowdImpact,
    isActive: true,
    updatedAt: nowIso,
  });

  return [
    // ── December 2026 ─────────────────────────────────────────────────────
    make(
      'fest_mokshada_ekadashi_2026',
      'Mokshada Ekadashi & Gita Jayanti (Vrat + Reduced Qty)',
      '2026-12-20',
      '2026-12-20',
      'fasting',
      'fasting-vrat',
      55,
      20,
      true,
      'Many students & faculty fast — keep normal snacks at 55% & Non-Veg at 20% batch',
      'Keep Samosa/Vada Pav at 55% qty & Non-Veg at 20% qty. Auto-enable Sabudana Khichdi, Vada, Fruit Bowl & Lassi.',
      ['29', '30', '31', '32']
    ),
    make(
      'fest_christmas_holiday_2026',
      'Christmas Day (Campus Holiday)',
      '2026-12-25',
      '2026-12-25',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Campus closed for Christmas — zero canteen rush',
      'College closed for Christmas. Keep perishables inventory at zero.'
    ),
    make(
      'fest_new_year_eve_2026',
      'New Year Eve & Year-End Light Attendance',
      '2026-12-31',
      '2027-01-01',
      'campus-event',
      'reduced-qty',
      50,
      35,
      false,
      'Lower college attendance during New Year transition',
      'Keep all regular snacks & meals live on menu at 50% batch and Non-Veg at 35% batch to avoid leftover waste.'
    ),

    // ── January 2027 ──────────────────────────────────────────────────────
    make(
      'fest_lohri_makar_sankranti_2027',
      'Lohri, Makar Sankranti & Pongal Festive Menu',
      '2027-01-13',
      '2027-01-14',
      'festival',
      'reduced-qty',
      75,
      25,
      false,
      '85% students prefer Pure Veg snacks, Chikki & festive meals',
      'Keep normal snacks at 75% qty and Non-Veg at 25% qty; highlight Veg Thali, Samosa & Masala Chai.',
      ['13', '25', '19']
    ),
    make(
      'fest_republic_day_2027',
      'Republic Day (National Holiday)',
      '2027-01-26',
      '2027-01-26',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'National holiday — college closed',
      'National holiday — canteen automatically marked closed.'
    ),

    // ── February 2027 ─────────────────────────────────────────────────────
    make(
      'fest_vasant_panchami_2027',
      'Vasant Panchami (Saraswati Puja)',
      '2027-02-11',
      '2027-02-11',
      'festival',
      'reduced-qty',
      80,
      25,
      false,
      'Campus Saraswati Puja & yellow sweet demand; reduced non-veg batch',
      'Keep normal snacks at 80% qty, Non-Veg at 25% qty, highlight Thali & Kesariya beverages.',
      ['13', '25']
    ),
    make(
      'fest_shivaji_jayanti_2027',
      'Chhatrapati Shivaji Maharaj Jayanti (Maharashtra)',
      '2027-02-19',
      '2027-02-19',
      'campus-event',
      'reduced-qty',
      70,
      35,
      false,
      'Maharashtra state public holiday / campus cultural observance',
      'Adjusted attendance batch: normal snacks 70% qty & Non-Veg 35% qty.'
    ),

    // ── March 2027 ────────────────────────────────────────────────────────
    make(
      'fest_mahashivratri_2027',
      'Maha Shivratri (Upwas + Reduced Snacks Qty)',
      '2027-03-06',
      '2027-03-06',
      'fasting',
      'fasting-vrat',
      50,
      15,
      true,
      '90% students observe Upwas / Pure Veg — heavy Vrat snack demand',
      'Keep normal snacks at 50% qty & Non-Veg at 15% qty instead of removing them. Prep extra Sabudana Khichdi, Vada & Lassi.',
      ['29', '30', '31', '32']
    ),
    make(
      'fest_eid_ul_fitr_2027',
      'Eid al-Fitr / Ramzan Eid (Gazetted Holiday)',
      '2027-03-10',
      '2027-03-10',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Campus holiday for Eid-ul-Fitr (subject to moon sighting)',
      'Gazetted holiday — canteen automatically paused for the day.'
    ),
    make(
      'fest_holi_2027',
      'Holika Dahan & Holi / Dhulivandan Break',
      '2027-03-21',
      '2027-03-22',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Holi campus holiday — zero fresh stock needed',
      'Holi festival holiday — zero perishable raw material purchase required.'
    ),
    make(
      'fest_good_friday_2027',
      'Good Friday (Campus Holiday)',
      '2027-03-26',
      '2027-03-26',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Public holiday — campus closed',
      'Good Friday holiday — canteen automatically marked closed.'
    ),

    // ── April 2027 ────────────────────────────────────────────────────────
    make(
      'fest_chaitra_navratri_gudi_padwa_2027',
      'Gudi Padwa, Ugadi & Chaitra Navratri to Ram Navami (9 Days)',
      '2027-04-07',
      '2027-04-15',
      'fasting',
      'fasting-vrat',
      55,
      20,
      true,
      '90%+ prefer Veg/Vrat — normal snacks & non-veg kept in reduced quantity',
      'Keep normal snacks live at 55% qty & Non-Veg at 20% qty daily. Auto-enable Vrat specials across all 9 days till Ram Navami.',
      ['29', '30', '31', '32', '13']
    ),
    make(
      'fest_ambedkar_jayanti_2027',
      'Dr. B.R. Ambedkar Jayanti Observance',
      '2027-04-14',
      '2027-04-14',
      'campus-event',
      'reduced-qty',
      70,
      30,
      false,
      'Lower college attendance on Ambedkar Jayanti',
      'Keep snacks at 70% & Non-Veg at 30% qty to match campus turnout.'
    ),
    make(
      'fest_mahavir_jayanti_2027',
      'Mahavir Jayanti (Jain & Pure Veg Focus)',
      '2027-04-19',
      '2027-04-19',
      'fasting',
      'jain-only',
      65,
      15,
      false,
      'High Jain Friendly & Pure Veg demand; minimal non-veg batch',
      'Keep normal snacks at 65% qty & Non-Veg at 15% qty. Highlight Jain French Fries, Grilled Sandwich & Shakes.',
      ['3', '7', '16', '17', '18', '27']
    ),
    make(
      'fest_hanuman_jayanti_2027',
      'Hanuman Jayanti (Pure Veg + Vrat Batch)',
      '2027-04-20',
      '2027-04-20',
      'fasting',
      'fasting-vrat',
      65,
      15,
      true,
      'High Pure Veg & Tuesday/Purnima fasting orders',
      'Keep normal snacks at 65% qty, Non-Veg at 15% qty, and Vrat snacks/Lassi available.',
      ['29', '30', '32']
    ),

    // ── May 2027 ──────────────────────────────────────────────────────────
    make(
      'fest_maharashtra_day_2027',
      'Maharashtra Day & Labour Day (Holiday)',
      '2027-05-01',
      '2027-05-01',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'State holiday — campus closed',
      'Maharashtra Day holiday — canteen marked closed.'
    ),
    make(
      'fest_eid_ul_adha_2027',
      'Eid al-Adha / Bakrid (Gazetted Holiday)',
      '2027-05-16',
      '2027-05-16',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Bakrid festival holiday (tentative moon sighting)',
      'Gazetted holiday — canteen automatically paused.'
    ),
    make(
      'fest_buddha_purnima_2027',
      'Buddha Purnima (Satvik & Reduced Non-Veg)',
      '2027-05-20',
      '2027-05-20',
      'festival',
      'reduced-qty',
      70,
      20,
      false,
      'Peaceful Satvik/Veg preference on Buddha Purnima',
      'Keep normal snacks at 70% qty and Non-Veg at 20% qty.'
    ),

    // ── June 2027 ─────────────────────────────────────────────────────────
    make(
      'fest_muharram_2027',
      'Muharram / Ashura (Public Holiday)',
      '2027-06-15',
      '2027-06-15',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Muharram holiday — campus closed',
      'Public holiday — canteen closed for the day.'
    ),

    // ── July 2027 ─────────────────────────────────────────────────────────
    make(
      'fest_ashadhi_ekadashi_2027',
      'Ashadhi Ekadashi / Devshayani Ekadashi (Major Maharashtra Vrat)',
      '2027-07-14',
      '2027-07-14',
      'fasting',
      'fasting-vrat',
      50,
      15,
      true,
      'Huge Upwas rush across Maharashtra colleges; Vrat snacks sell fast',
      'Keep normal snacks at 50% & Non-Veg at 15% qty. Double Sabudana Khichdi, Sabudana Vada & Fruit Bowl prep.',
      ['29', '30', '31', '32']
    ),
    make(
      'fest_sawan_first_monday_2027',
      'North Sawan Start & Guru Purnima Week',
      '2027-07-18',
      '2027-07-19',
      'fasting',
      'fasting-vrat',
      65,
      20,
      true,
      'Guru Purnima & Sawan Monday fasting preference',
      'Keep normal snacks at 65% qty, Non-Veg at 20% qty & Vrat items active.',
      ['29', '30', '31', '32']
    ),

    // ── August 2027 ───────────────────────────────────────────────────────
    make(
      'fest_shravan_somvar_1_2027',
      'Maharashtra Shravan Month & Somvar 1 + Nag Panchami',
      '2027-08-03',
      '2027-08-09',
      'fasting',
      'fasting-vrat',
      65,
      20,
      true,
      'Shravan observance: most students avoid non-veg',
      'Keep normal snacks at 65% qty and Non-Veg at 20% qty; enable Vrat specials all week.',
      ['29', '30', '31', '32']
    ),
    make(
      'fest_independence_day_2027',
      'Independence Day (National Holiday)',
      '2027-08-15',
      '2027-08-15',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'National holiday — college closed',
      '15 August Independence Day — canteen closed.'
    ),
    make(
      'fest_shravan_raksha_bandhan_2027',
      'Shravan Somvar 2 & Raksha Bandhan',
      '2027-08-16',
      '2027-08-17',
      'festival',
      'reduced-qty',
      75,
      20,
      true,
      'Festive rush on Raksha Bandhan + Shravan Veg preference',
      'Keep regular snacks at 75% qty, Non-Veg at 20% qty & Vrat sweets/drinks active.',
      ['29', '30', '32', '26']
    ),
    make(
      'fest_shravan_somvar_3_janmashtami_2027',
      'Shravan Somvar 3 & Krishna Janmashtami (Vrat + Dahi Handi)',
      '2027-08-23',
      '2027-08-26',
      'fasting',
      'fasting-vrat',
      55,
      15,
      true,
      '90% students observe Janmashtami fast / Pure Veg',
      'Keep snacks at 55% qty & Non-Veg at 15% qty. Stock extra Fruit Bowl, Sweet Lassi & Sabudana Vada.',
      ['29', '30', '31', '32']
    ),
    make(
      'fest_paryushan_parva_2027',
      'Paryushan Parva & Samvatsari (Jain Friendly + Reduced Qty)',
      '2027-08-28',
      '2027-09-04',
      'fasting',
      'jain-only',
      70,
      15,
      true,
      'High Jain & Pure Veg demand across campus',
      'Keep regular snacks at 70% qty & Non-Veg at 15% qty. Keep Jain Sandwich, Fries & Cold Coffee stocked.',
      ['3', '7', '16', '17', '18', '27']
    ),

    // ── September 2027 ────────────────────────────────────────────────────
    make(
      'fest_ganesh_chaturthi_10days_2027',
      'Ganesh Chaturthi to Anant Chaturdashi (10 Days Ganeshotsav)',
      '2027-09-04',
      '2027-09-14',
      'festival',
      'reduced-qty',
      80,
      20,
      true,
      '90% Pure Veg preference across Mumbai campus during Ganeshotsav',
      'Keep normal snacks at 80% qty & Non-Veg at 20% qty daily across the 10-day festival.',
      ['1', '2', '4', '13', '25']
    ),
    make(
      'fest_onam_2027',
      'Onam (Thiruvonam Festive Special)',
      '2027-09-12',
      '2027-09-12',
      'festival',
      'reduced-qty',
      80,
      30,
      false,
      'Festive vegetarian meal & South Indian combo rush',
      'Keep snacks at 80% & highlight South Indian Feast Combo & Veg Thali.',
      ['24', '13', '25']
    ),
    make(
      'fest_sharad_navratri_2027',
      'Sharad Navratri (9 Days • Reduced Snacks + Vrat)',
      '2027-09-30',
      '2027-10-08',
      'fasting',
      'fasting-vrat',
      55,
      20,
      true,
      '92% students eat Pure Veg or Upwas food during Navratri',
      'Keep normal snacks live at 55% qty & Non-Veg at 20% qty daily. Auto-enable Sabudana Khichdi, Vada, Fruit Bowl & Lassi.',
      ['29', '30', '31', '32', '13']
    ),

    // ── October 2027 ──────────────────────────────────────────────────────
    make(
      'fest_gandhi_jayanti_2027',
      'Gandhi Jayanti (National Holiday)',
      '2027-10-02',
      '2027-10-02',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'National holiday — campus closed',
      '2 October Gandhi Jayanti — canteen closed.'
    ),
    make(
      'fest_dussehra_2027',
      'Dussehra / Vijayadashami (Festival Holiday)',
      '2027-10-09',
      '2027-10-09',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Vijayadashami holiday — campus closed',
      'Dussehra holiday — canteen marked closed.'
    ),
    make(
      'fest_karwa_chauth_2027',
      'Karwa Chauth (Fasting & Veg Focus)',
      '2027-10-18',
      '2027-10-18',
      'fasting',
      'fasting-vrat',
      65,
      20,
      true,
      'Faculty & student fasting preference; lower non-veg demand',
      'Keep snacks at 65% qty, Non-Veg at 20% qty & Fruit/Lassi Vrat items ON.',
      ['31', '32']
    ),
    make(
      'fest_diwali_break_2027',
      'Dhanteras, Diwali, Laxmi Puja & Bhai Dooj Vacation',
      '2027-10-27',
      '2027-11-01',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Diwali campus vacation — zero college attendance',
      'Diwali vacation break — canteen automatically closed.'
    ),

    // ── November 2027 ─────────────────────────────────────────────────────
    make(
      'fest_chhath_puja_2027',
      'Chhath Puja (Satvik / Pure Veg + Fasting)',
      '2027-11-02',
      '2027-11-05',
      'fasting',
      'fasting-vrat',
      65,
      20,
      true,
      'Satvik Pure Veg & Fruit fasting orders across students',
      'Keep normal snacks at 65% qty, Non-Veg at 20% qty & Fresh Fruit Bowl active.',
      ['31', '32', '18']
    ),
    make(
      'fest_guru_nanak_jayanti_2027',
      'Guru Nanak Jayanti / Gurpurab (Pure Veg + Langar Style)',
      '2027-11-14',
      '2027-11-14',
      'festival',
      'reduced-qty',
      75,
      20,
      false,
      'Pure Veg meal & Lassi preference on Gurpurab',
      'Keep snacks at 75% qty & Non-Veg at 20% qty; highlight Deluxe Thali & Rajma Chawal.',
      ['13', '14', '25', '32']
    ),

    // ── December 2027 ─────────────────────────────────────────────────────
    make(
      'fest_mokshada_ekadashi_2027',
      'Mokshada Ekadashi & Gita Jayanti 2027 (Vrat + Reduced Qty)',
      '2027-12-10',
      '2027-12-10',
      'fasting',
      'fasting-vrat',
      55,
      20,
      true,
      'Ekadashi fasting & reduced regular snacks batch',
      'Keep normal snacks at 55% qty, Non-Veg at 20% qty & Vrat specials ON.',
      ['29', '30', '31', '32']
    ),
    make(
      'fest_christmas_2027',
      'Christmas Day 2027 (Campus Holiday)',
      '2027-12-25',
      '2027-12-25',
      'holiday',
      'closed-holiday',
      0,
      0,
      false,
      'Christmas campus holiday',
      'College closed for Christmas 2027 — zero perishables stock.'
    ),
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

/** Merge newly added built-in 2026-2027 festivals into an existing list without losing custom edits. */
export function mergeMissingDefaultFestivals(existing: FestivalCalendarEvent[]): FestivalCalendarEvent[] {
  const defaults = buildDefaultFestivalEvents();
  const byId = new Map(existing.map((e) => [e.id, normalizeEvent(e)]));
  for (const def of defaults) {
    if (!byId.has(def.id)) {
      byId.set(def.id, def);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.startDate.localeCompare(b.startDate));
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
      const val = data.value as any;
      const remoteEvents = (val.events as any[]).map(normalizeEvent);
      // If DB holds an older catalog version (< 3), merge all full-year 2026-2027 festivals automatically
      if ((val.catalogVersion ?? 1) < CATALOG_VERSION) {
        const upgraded = mergeMissingDefaultFestivals(remoteEvents);
        writeLocalEvents(upgraded);
        return upgraded;
      }
      writeLocalEvents(remoteEvents);
      return remoteEvents;
    }
  } catch (err) {
    console.warn('Calendar Supabase read skipped, using local schedule:', err);
  }
  return getCachedCalendarEvents();
}

/** Reset/sync full 2026-2027 Indian festival pack and persist everywhere. */
export async function syncFullFestivalPack(): Promise<FestivalCalendarEvent[]> {
  const current = getCachedCalendarEvents();
  const merged = mergeMissingDefaultFestivals(current);
  await saveCalendarEvents(merged);
  return merged;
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
        catalogVersion: CATALOG_VERSION,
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
