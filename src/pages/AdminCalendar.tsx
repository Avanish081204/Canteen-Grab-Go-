import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Leaf,
  Ban,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Edit3,
  Trash2,
  ShieldCheck,
  UtensilsCrossed,
  Flame,
  Eye,
} from 'lucide-react';
import AdminSubNav from '@/components/AdminSubNav';
import { fetchMenuItems, MenuItem } from '@/lib/store';
import {
  FestivalCalendarEvent,
  CalendarDietaryRule,
  FestivalCategory,
  FESTIVAL_PRESETS,
  fetchCalendarEvents,
  saveCalendarEvents,
  getCalendarAutomationState,
  getActiveCalendarEventsForDate,
  applyCalendarRulesToMenu,
  toLocalDateString,
  addDaysToDateStr,
} from '@/lib/festival-calendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

const CATEGORY_STYLES: Record<
  FestivalCategory,
  { label: string; dot: string; badge: string }
> = {
  fasting: {
    label: 'Fasting / Vrat',
    dot: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  festival: {
    label: 'Festival',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  holiday: {
    label: 'Holiday (Closed)',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  'campus-event': {
    label: 'Campus Event',
    dot: 'bg-sky-500',
    badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
};

const RULE_LABELS: Record<CalendarDietaryRule, string> = {
  normal: 'Normal Menu (All Items)',
  'pure-veg': 'Pure Veg Only (Hide Non-Veg)',
  'fasting-vrat': 'Vrat / Fasting + Pure Veg',
  'jain-only': 'Jain / Satvik Only',
  'closed-holiday': 'Holiday (Auto-Close Canteen)',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type EventDraft = {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  category: FestivalCategory;
  dietaryRule: CalendarDietaryRule;
  hideNonVeg: boolean;
  enableFastingMenu: boolean;
  featuredItemIds: string[];
  pausedItemIds: string[];
  kitchenPrepNotes: string;
  expectedCrowdImpact: string;
  isActive: boolean;
};

function createEmptyDraft(dateStr: string): EventDraft {
  return {
    id: `fest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    startDate: dateStr,
    endDate: dateStr,
    category: 'festival',
    dietaryRule: 'pure-veg',
    hideNonVeg: true,
    enableFastingMenu: false,
    featuredItemIds: [],
    pausedItemIds: [],
    kitchenPrepNotes: '',
    expectedCrowdImpact: 'Most students prefer Pure Veg / Fasting meals',
    isActive: true,
  };
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function AdminCalendar() {
  const todayStr = toLocalDateString();
  const [events, setEvents] = useState<FestivalCalendarEvent[]>([]);
  const [rawMenu, setRawMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Calendar view state
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayStr);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EventDraft>(() => createEmptyDraft(todayStr));
  const [showAllMenuPreview, setShowAllMenuPreview] = useState(false);

  const loadData = async () => {
    setLoading(true);
    const [calEvents, menuData] = await Promise.all([
      fetchCalendarEvents(),
      fetchMenuItems(true),
    ]);
    setEvents(calEvents);
    setRawMenu(menuData);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
    const onUpdate = () => {
      fetchCalendarEvents().then(setEvents);
    };
    window.addEventListener('festivalCalendarUpdated', onUpdate);
    return () => window.removeEventListener('festivalCalendarUpdated', onUpdate);
  }, []);

  // Today's live state
  const todayState = useMemo(
    () => getCalendarAutomationState(events, todayStr),
    [events, todayStr]
  );
  const todayEffectiveMenu = useMemo(
    () => applyCalendarRulesToMenu(rawMenu, events, todayStr),
    [rawMenu, events, todayStr]
  );

  // Selected date simulation state
  const selectedState = useMemo(
    () => getCalendarAutomationState(events, selectedDate),
    [events, selectedDate]
  );
  const selectedDayEventsAll = useMemo(
    () =>
      events.filter(
        (ev) => ev.startDate <= selectedDate && selectedDate <= ev.endDate
      ),
    [events, selectedDate]
  );
  const selectedEffectiveMenu = useMemo(
    () => applyCalendarRulesToMenu(rawMenu, events, selectedDate),
    [rawMenu, events, selectedDate]
  );

  const liveTodayCount = todayEffectiveMenu.filter((i) => i.isAvailable).length;
  const pausedNonVegTodayCount = todayEffectiveMenu.filter(
    (i) => i.dietary === 'non-veg' && !i.isAvailable
  ).length;
  const activeFastingTodayCount = todayEffectiveMenu.filter(
    (i) => i.dietary === 'fasting' && i.isAvailable
  ).length;

  // Month grid cells
  const monthDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ dateStr: string; dayNum: number } | null> = [];
    for (let i = 0; i < firstDayOfMonth; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthTitle = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const d = new Date();
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(todayStr);
  };

  const openAddModal = (dateStr: string = selectedDate) => {
    setEditingId(null);
    setDraft(createEmptyDraft(dateStr));
    setIsModalOpen(true);
  };

  const openEditModal = (ev: FestivalCalendarEvent) => {
    setEditingId(ev.id);
    setDraft({
      id: ev.id,
      title: ev.title,
      startDate: ev.startDate,
      endDate: ev.endDate,
      category: ev.category,
      dietaryRule: ev.dietaryRule,
      hideNonVeg: ev.hideNonVeg,
      enableFastingMenu: ev.enableFastingMenu,
      featuredItemIds: ev.featuredItemIds || [],
      pausedItemIds: ev.pausedItemIds || [],
      kitchenPrepNotes: ev.kitchenPrepNotes || '',
      expectedCrowdImpact: ev.expectedCrowdImpact || '',
      isActive: ev.isActive,
    });
    setIsModalOpen(true);
  };

  const applyPresetToDraft = (presetKey: string) => {
    const preset = FESTIVAL_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    const endDate = addDaysToDateStr(draft.startDate, Math.max(0, preset.defaultDurationDays - 1));
    setDraft((prev) => ({
      ...prev,
      title: preset.title,
      category: preset.category,
      dietaryRule: preset.dietaryRule,
      hideNonVeg: preset.hideNonVeg,
      enableFastingMenu: preset.enableFastingMenu,
      endDate,
      expectedCrowdImpact: preset.expectedCrowdImpact,
      kitchenPrepNotes: preset.kitchenPrepNotes,
    }));
  };

  const handleRuleChange = (rule: CalendarDietaryRule) => {
    setDraft((prev) => ({
      ...prev,
      dietaryRule: rule,
      hideNonVeg:
        rule === 'pure-veg' ||
        rule === 'fasting-vrat' ||
        rule === 'jain-only' ||
        rule === 'closed-holiday',
      enableFastingMenu: rule === 'fasting-vrat' ? true : prev.enableFastingMenu,
      category: rule === 'closed-holiday' ? 'holiday' : prev.category,
    }));
  };

  const toggleItemInList = (
    field: 'featuredItemIds' | 'pausedItemIds',
    itemId: string
  ) => {
    setDraft((prev) => {
      const current = new Set(prev[field]);
      if (current.has(itemId)) current.delete(itemId);
      else current.add(itemId);
      return { ...prev, [field]: Array.from(current) };
    });
  };

  const handleSaveEvent = async () => {
    if (!draft.title.trim()) {
      toast.error('Please enter festival or event name.');
      return;
    }
    if (!draft.startDate || !draft.endDate || draft.endDate < draft.startDate) {
      toast.error('End date must be on or after start date.');
      return;
    }

    setSaving(true);
    const nextEvent: FestivalCalendarEvent = {
      ...draft,
      title: draft.title.trim(),
      updatedAt: new Date().toISOString(),
    };

    const nextList = editingId
      ? events.map((e) => (e.id === editingId ? nextEvent : e))
      : [...events, nextEvent];

    await saveCalendarEvents(nextList);
    setEvents(nextList);
    setSaving(false);
    setIsModalOpen(false);
    setSelectedDate(nextEvent.startDate);

    // Jump view month to startDate if adding/editing
    const [sy, sm] = nextEvent.startDate.split('-').map(Number);
    if (sy && sm) {
      setViewYear(sy);
      setViewMonth(sm - 1);
    }

    toast.success(
      editingId
        ? `Updated "${nextEvent.title}" — Daily menu automation synced!`
        : `Scheduled "${nextEvent.title}" — Menu will auto-update on those dates!`
    );
  };

  const handleToggleEventActive = async (ev: FestivalCalendarEvent) => {
    const nextList = events.map((e) =>
      e.id === ev.id ? { ...e, isActive: !e.isActive, updatedAt: new Date().toISOString() } : e
    );
    setEvents(nextList);
    await saveCalendarEvents(nextList);
    toast.success(
      !ev.isActive
        ? `"${ev.title}" rule activated`
        : `"${ev.title}" rule paused`
    );
  };

  const handleDeleteEvent = async (ev: FestivalCalendarEvent) => {
    const nextList = events.filter((e) => e.id !== ev.id);
    setEvents(nextList);
    await saveCalendarEvents(nextList);
    toast.success(`Removed "${ev.title}" from calendar`);
  };

  const sortedAllEvents = useMemo(
    () => [...events].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [events]
  );

  return (
    <div className="min-h-screen bg-muted/30 pb-28 md:pb-16">
      <AdminSubNav title="Festival & Menu Calendar" icon={<CalendarDays className="w-5 h-5" />}>
        <Button
          size="sm"
          onClick={() => openAddModal(selectedDate)}
          className="h-8 text-xs font-bold gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Festival</span>
        </Button>
      </AdminSubNav>

      <main className="container mx-auto px-3 sm:px-4 py-4 sm:py-6 max-w-7xl space-y-5">
        {/* ── Internal Visibility Notice (Admin & Staff Only) ─────────── */}
        <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center flex-shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-extrabold text-foreground">
                Admin &amp; Staff Only — Automated Daily Menu Controller
              </p>
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">
                Festival details, prep checklists, and rules stay hidden from students. Student menus auto-update every day based on these dates.
              </p>
            </div>
          </div>
          <Badge className="bg-background text-foreground border border-border text-[11px] font-bold self-start sm:self-center whitespace-nowrap">
            Auto-Sync Active
          </Badge>
        </div>

        {/* ── Today's Live Automation Summary ─────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 rounded-2xl bg-card border border-border p-4 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Today ({formatReadableDate(todayStr)})
              </span>
              <span
                className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                  todayState.isHolidayClosed
                    ? 'bg-rose-500/10 text-rose-600 border-rose-500/30'
                    : todayState.hideNonVeg
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                    : 'bg-muted text-muted-foreground border-border'
                }`}
              >
                {todayState.activeEvents.length > 0 ? 'Festival Rule Active' : 'Normal Schedule'}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-foreground">
              {todayState.activeModeLabel}
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              {todayState.activeEvents.length > 0
                ? todayState.activeEvents.map((e) => e.kitchenPrepNotes || e.title).join(' • ')
                : 'No festival rule scheduled for today. Regular Veg, Jain, and Non-Veg menu is live.'}
            </p>
          </div>

          <div className="rounded-2xl bg-card border border-border p-4 shadow-xs flex flex-col justify-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Live Dishes Today
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-primary">{liveTodayCount}</span>
              <span className="text-xs text-muted-foreground">of {rawMenu.length} total</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {activeFastingTodayCount > 0
                ? `${activeFastingTodayCount} Vrat/Fasting items live`
                : 'Vrat items stand-by'}
            </p>
          </div>

          <div className="rounded-2xl bg-card border border-border p-4 shadow-xs flex flex-col justify-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Non-Veg Auto-Paused
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span
                className={`text-2xl font-black ${
                  todayState.hideNonVeg ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
                }`}
              >
                {pausedNonVegTodayCount}
              </span>
              <span className="text-xs text-muted-foreground">
                {todayState.hideNonVeg ? 'hidden today' : 'all active'}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {todayState.hideNonVeg
                ? 'Prevents waste on Veg/Fasting days'
                : 'Normal non-veg availability'}
            </p>
          </div>
        </div>

        {/* ── Upcoming Festival Prep Alerts (Next 21 Days) ─────────────── */}
        {todayState.upcomingEvents.length > 0 && (
          <div className="rounded-2xl bg-card border border-amber-500/30 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />
                <h3 className="text-xs sm:text-sm font-extrabold text-foreground">
                  Upcoming Kitchen &amp; Stock Alerts (Next 21 Days)
                </h3>
              </div>
              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                {todayState.upcomingEvents.length} scheduled
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {todayState.upcomingEvents.slice(0, 3).map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => {
                    setSelectedDate(ev.startDate);
                    const [sy, sm] = ev.startDate.split('-').map(Number);
                    if (sy && sm) {
                      setViewYear(sy);
                      setViewMonth(sm - 1);
                    }
                  }}
                  className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 hover:border-amber-500/50 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-extrabold text-foreground truncate">
                      {ev.title}
                    </span>
                    <span className="text-[10px] font-black bg-amber-500 text-white px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0">
                      In {ev.daysUntil}d
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-primary">
                    {formatReadableDate(ev.startDate)}
                    {ev.endDate !== ev.startDate ? ` → ${formatReadableDate(ev.endDate)}` : ''}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                    {ev.kitchenPrepNotes || RULE_LABELS[ev.dietaryRule]}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Interactive Monthly Calendar + Selected Date Inspector ──── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Calendar Grid (7 cols) */}
          <div className="lg:col-span-7 bg-card rounded-2xl border border-border p-3.5 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base sm:text-lg font-black text-foreground">{monthTitle}</h2>
                <p className="text-[11px] text-muted-foreground">
                  Tap any date to inspect rules or add a festival schedule
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={handlePrevMonth} className="h-8 w-8 p-0">
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={handleJumpToday} className="h-8 text-xs px-2.5 font-bold">
                  Today
                </Button>
                <Button variant="outline" size="sm" onClick={handleNextMonth} className="h-8 w-8 p-0">
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground mb-3 pb-2.5 border-b border-border/60">
              {Object.entries(CATEGORY_STYLES).map(([k, style]) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                  <span>{style.label}</span>
                </span>
              ))}
            </div>

            {/* Weekday headers */}
            <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground py-1"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Day Cells */}
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {monthDays.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty_${idx}`} className="h-12 sm:h-16 rounded-xl bg-muted/20" />;
                }

                const dayEvents = getActiveCalendarEventsForDate(events, cell.dateStr);
                const isToday = cell.dateStr === todayStr;
                const isSelected = cell.dateStr === selectedDate;
                const firstEvent = dayEvents[0];

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateStr)}
                    className={`h-12 sm:h-16 rounded-xl p-1 sm:p-1.5 flex flex-col items-start justify-between border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                        : dayEvents.length > 0
                        ? 'border-border bg-muted/40 hover:border-primary/50'
                        : 'border-border/50 bg-background hover:bg-muted/40'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between">
                      <span
                        className={`text-[11px] sm:text-xs font-extrabold leading-none px-1.5 py-0.5 rounded-md ${
                          isToday
                            ? 'bg-primary text-primary-foreground'
                            : 'text-foreground'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="flex items-center gap-0.5">
                          {dayEvents.slice(0, 2).map((ev) => (
                            <span
                              key={ev.id}
                              className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
                                CATEGORY_STYLES[ev.category]?.dot || 'bg-primary'
                              }`}
                            />
                          ))}
                        </span>
                      )}
                    </div>

                    {firstEvent && (
                      <span className="w-full truncate text-[9px] sm:text-[10px] font-bold text-foreground/90 leading-tight hidden sm:block">
                        {firstEvent.title}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Date Inspector & Menu Simulation (5 cols) */}
          <div className="lg:col-span-5 bg-card rounded-2xl border border-border p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/60">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Selected Date Details
                  </span>
                  <h3 className="text-sm sm:text-base font-black text-foreground">
                    {formatReadableDate(selectedDate)}
                    {selectedDate === todayStr && (
                      <span className="ml-2 text-[10px] font-extrabold bg-primary text-primary-foreground px-2 py-0.5 rounded-full">
                        TODAY
                      </span>
                    )}
                  </h3>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openAddModal(selectedDate)}
                  className="h-8 text-xs font-bold gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Rule</span>
                </Button>
              </div>

              {/* Active rule badge */}
              <div className="p-3 rounded-xl bg-muted/50 border border-border/70">
                <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                  Automated Menu Mode on This Date
                </p>
                <p className="text-xs sm:text-sm font-extrabold text-foreground mt-0.5">
                  {selectedState.activeModeLabel}
                </p>
              </div>

              {/* Events matching this date */}
              {selectedDayEventsAll.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                  No festival or holiday scheduled on this date. Full regular menu will be served automatically.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedDayEventsAll.map((ev) => (
                    <div
                      key={ev.id}
                      className={`p-3.5 rounded-xl border transition-all ${
                        ev.isActive
                          ? 'bg-background border-border'
                          : 'bg-muted/30 border-border/50 opacity-65'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                                CATEGORY_STYLES[ev.category]?.badge
                              }`}
                            >
                              {CATEGORY_STYLES[ev.category]?.label}
                            </span>
                            {!ev.isActive && (
                              <span className="text-[10px] font-bold text-muted-foreground">
                                (Paused)
                              </span>
                            )}
                          </div>
                          <h4 className="text-xs sm:text-sm font-extrabold text-foreground mt-1.5">
                            {ev.title}
                          </h4>
                          <p className="text-[11px] font-semibold text-primary mt-0.5">
                            {RULE_LABELS[ev.dietaryRule]}
                          </p>
                        </div>

                        <Switch
                          checked={ev.isActive}
                          onCheckedChange={() => handleToggleEventActive(ev)}
                          title="Enable/Pause this festival rule"
                        />
                      </div>

                      {ev.expectedCrowdImpact && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold mt-2">
                          Crowd Insight: {ev.expectedCrowdImpact}
                        </p>
                      )}
                      {ev.kitchenPrepNotes && (
                        <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                          Kitchen Note: {ev.kitchenPrepNotes}
                        </p>
                      )}

                      <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-border/50">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditModal(ev)}
                          className="h-7 px-2 text-xs font-semibold gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteEvent(ev)}
                          className="h-7 px-2 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Daily Menu Simulation Preview */}
              <div className="pt-2 border-t border-border/60">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-primary" />
                    <span className="text-xs font-extrabold text-foreground">
                      Daily Menu Output ({selectedEffectiveMenu.filter((i) => i.isAvailable).length} Live)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllMenuPreview((v) => !v)}
                    className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                  >
                    {showAllMenuPreview ? 'Compact' : 'Show All'}
                  </button>
                </div>

                {loading ? (
                  <p className="text-xs text-muted-foreground">Loading menu preview...</p>
                ) : selectedState.isHolidayClosed ? (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                    <Ban className="w-4 h-4 flex-shrink-0" />
                    <span>Orders automatically paused — Canteen displays Holiday Closed notice.</span>
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {(showAllMenuPreview
                      ? selectedEffectiveMenu
                      : selectedEffectiveMenu.filter(
                          (i) => i.dietary === 'non-veg' || i.dietary === 'fasting' || !i.isAvailable
                        ).slice(0, 8)
                    ).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-muted/40 border border-border/40"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full flex-shrink-0 ${
                              item.dietary === 'non-veg'
                                ? 'bg-rose-500'
                                : item.dietary === 'fasting'
                                ? 'bg-amber-500'
                                : item.dietary === 'jain'
                                ? 'bg-teal-500'
                                : 'bg-emerald-500'
                            }`}
                          />
                          <span className="truncate font-medium text-foreground">{item.name}</span>
                        </div>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${
                            item.isAvailable
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {item.isAvailable ? 'LIVE' : 'AUTO-HIDDEN'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Full Festival & Holiday Schedule Directory ──────────────── */}
        <div className="bg-card rounded-2xl border border-border p-4 sm:p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm sm:text-base font-black text-foreground flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-primary" />
                <span>All Scheduled Festivals, Fasting Days &amp; Holidays ({sortedAllEvents.length})</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Automatic daily schedule visible only to Admin and Kitchen Staff
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => openAddModal(todayStr)}
              className="h-8 text-xs font-bold self-start sm:self-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Schedule Event</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {sortedAllEvents.map((ev) => (
              <div
                key={ev.id}
                className={`rounded-2xl border p-3.5 transition-all flex flex-col justify-between ${
                  ev.isActive
                    ? 'bg-background border-border hover:border-primary/40'
                    : 'bg-muted/30 border-border/50 opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                        CATEGORY_STYLES[ev.category]?.badge
                      }`}
                    >
                      {CATEGORY_STYLES[ev.category]?.label}
                    </span>
                    <Switch
                      checked={ev.isActive}
                      onCheckedChange={() => handleToggleEventActive(ev)}
                    />
                  </div>

                  <h3 className="text-sm font-extrabold text-foreground leading-snug">
                    {ev.title}
                  </h3>
                  <p className="text-xs font-semibold text-primary mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>
                      {formatReadableDate(ev.startDate)}
                      {ev.endDate !== ev.startDate ? ` — ${formatReadableDate(ev.endDate)}` : ''}
                    </span>
                  </p>

                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-[10px] font-bold bg-muted px-2 py-0.5 rounded-md text-foreground">
                      {RULE_LABELS[ev.dietaryRule]}
                    </span>
                    {ev.hideNonVeg && (
                      <span className="text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2 py-0.5 rounded-md">
                        Non-Veg OFF
                      </span>
                    )}
                    {ev.enableFastingMenu && (
                      <span className="text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-md">
                        Vrat Items ON
                      </span>
                    )}
                  </div>

                  {ev.kitchenPrepNotes && (
                    <p className="text-[11px] text-muted-foreground mt-2 line-clamp-2">
                      {ev.kitchenPrepNotes}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-border/50">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate(ev.startDate);
                      const [sy, sm] = ev.startDate.split('-').map(Number);
                      if (sy && sm) {
                        setViewYear(sy);
                        setViewMonth(sm - 1);
                      }
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                  >
                    Inspect Date
                  </button>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditModal(ev)}
                      className="h-7 px-2 text-xs"
                    >
                      <Edit3 className="w-3 h-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteEvent(ev)}
                      className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* ── Add / Edit Festival Rule Modal ─────────────────────────────── */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg font-black flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-primary" />
              <span>{editingId ? 'Edit Festival Menu Rule' : 'Schedule Festival / Food Rule'}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Canteen menu will automatically update on these dates. Details are visible only to Admin &amp; Staff.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {/* 1-Click Festival Templates */}
            {!editingId && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>1-Click Indian Festival Presets</span>
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {FESTIVAL_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => applyPresetToDraft(preset.key)}
                      className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-muted hover:bg-primary/10 hover:text-primary border border-border transition-all cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs font-bold">Festival / Event Name</Label>
                <Input
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="e.g. Sharad Navratri (9 Days Pure Veg + Vrat)"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Start Date</Label>
                <Input
                  type="date"
                  value={draft.startDate}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      startDate: e.target.value,
                      endDate: d.endDate < e.target.value ? e.target.value : d.endDate,
                    }))
                  }
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">End Date</Label>
                <Input
                  type="date"
                  value={draft.endDate}
                  onChange={(e) => setDraft((d) => ({ ...d, endDate: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Category</Label>
                <Select
                  value={draft.category}
                  onValueChange={(val: FestivalCategory) =>
                    setDraft((d) => ({ ...d, category: val }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fasting" className="text-xs">Fasting / Vrat</SelectItem>
                    <SelectItem value="festival" className="text-xs">Festival</SelectItem>
                    <SelectItem value="holiday" className="text-xs">Holiday (Canteen Closed)</SelectItem>
                    <SelectItem value="campus-event" className="text-xs">Campus Event</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Automatic Daily Menu Mode</Label>
                <Select
                  value={draft.dietaryRule}
                  onValueChange={(val: CalendarDietaryRule) => handleRuleChange(val)}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pure-veg" className="text-xs">Pure Veg Only (Auto-Hide Non-Veg)</SelectItem>
                    <SelectItem value="fasting-vrat" className="text-xs">Vrat / Fasting + Pure Veg</SelectItem>
                    <SelectItem value="jain-only" className="text-xs">Jain / Satvik Only</SelectItem>
                    <SelectItem value="closed-holiday" className="text-xs">Holiday (Auto-Close Canteen)</SelectItem>
                    <SelectItem value="normal" className="text-xs">Normal Menu (Custom Items Only)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Automation Switches */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border p-3">
                <div>
                  <p className="text-xs font-bold text-foreground flex items-center gap-1">
                    <Leaf className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Auto-Hide Non-Veg</span>
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Automatically pauses all non-veg items
                  </p>
                </div>
                <Switch
                  checked={draft.hideNonVeg}
                  onCheckedChange={(checked) => setDraft((d) => ({ ...d, hideNonVeg: checked }))}
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-border p-3">
                <div>
                  <p className="text-xs font-bold text-foreground flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-amber-500" />
                    <span>Auto-Enable Vrat Menu</span>
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Activates Sabudana Khichdi, Vada, Lassi
                  </p>
                </div>
                <Switch
                  checked={draft.enableFastingMenu}
                  onCheckedChange={(checked) =>
                    setDraft((d) => ({ ...d, enableFastingMenu: checked }))
                  }
                />
              </div>
            </div>

            {/* Internal Staff Insights */}
            <div className="space-y-1">
              <Label className="text-xs font-bold">Expected Crowd Impact (Staff Only)</Label>
              <Input
                value={draft.expectedCrowdImpact}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, expectedCrowdImpact: e.target.value }))
                }
                placeholder="e.g. 90% students prefer Veg / Fasting food"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Kitchen Stock &amp; Prep Notes (Staff Only)</Label>
              <textarea
                rows={2}
                value={draft.kitchenPrepNotes}
                onChange={(e) => setDraft((d) => ({ ...d, kitchenPrepNotes: e.target.value }))}
                placeholder="e.g. Pause non-veg raw stock 2 days earlier. Prep Sabudana & Fruit bowls."
                className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            {/* Optional Custom Dish Overrides */}
            {rawMenu.length > 0 && (
              <div className="space-y-2 border-t border-border/60 pt-3">
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Force Enable Specific Dishes on These Dates (Optional)</span>
                </Label>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-xl border border-border bg-muted/20">
                  {rawMenu.map((item) => {
                    const selected = draft.featuredItemIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleItemInList('featuredItemIds', item.id)}
                        className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition-all cursor-pointer ${
                          selected
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-background text-muted-foreground border-border hover:text-foreground'
                        }`}
                      >
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSaveEvent}
              disabled={saving}
              className="text-xs font-bold"
            >
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Schedule Festival Rule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
