import { supabase } from '@/integrations/supabase/client';

export interface TableCleanRequest {
  id: string;
  tableName: string;
  note?: string;
  status: 'pending' | 'cleaned';
  requestedAt: string;
  cleanedAt?: string;
  cleanedBy?: string;
}

const STORAGE_KEY = 'canteen_table_clean_requests_v1';
const SETTINGS_KEY = 'table_clean_requests';
const MAX_STORED_REQUESTS = 30;

function readLocal(): TableCleanRequest[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(requests: TableCleanRequest[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(requests.slice(0, MAX_STORED_REQUESTS)));
  } catch {}
}

export async function fetchTableCleanRequests(): Promise<TableCleanRequest[]> {
  try {
    const { data, error } = await supabase
      .from('canteen_settings')
      .select('value')
      .eq('key', SETTINGS_KEY)
      .maybeSingle();

    if (!error && data?.value && Array.isArray((data.value as any).requests)) {
      const list = (data.value as any).requests as TableCleanRequest[];
      writeLocal(list);
      return list;
    }
  } catch (err) {
    console.warn('Could not read table_clean_requests from Supabase, using local cache:', err);
  }
  return readLocal();
}

async function persistRequests(requests: TableCleanRequest[]) {
  const trimmed = requests.slice(0, MAX_STORED_REQUESTS);
  writeLocal(trimmed);
  window.dispatchEvent(new CustomEvent('tableCleanRequestsUpdated', { detail: trimmed }));

  try {
    await supabase.from('canteen_settings').upsert({
      key: SETTINGS_KEY,
      value: {
        requests: trimmed,
        updated_at: new Date().toISOString(),
      } as any,
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Supabase table_clean_requests upsert notice:', err);
  }
}

export async function requestTableClean(
  tableName: string,
  note?: string
): Promise<{ success: boolean; alreadyRequested?: boolean; request: TableCleanRequest }> {
  const cleanTableName = tableName.trim() || 'Table';
  const current = await fetchTableCleanRequests();

  // Check if there's already an active pending request for this table in the last 2 minutes
  const recentPending = current.find(
    (r) =>
      r.status === 'pending' &&
      r.tableName.toLowerCase() === cleanTableName.toLowerCase() &&
      Date.now() - new Date(r.requestedAt).getTime() < 120_000
  );

  if (recentPending) {
    return { success: true, alreadyRequested: true, request: recentPending };
  }

  const newReq: TableCleanRequest = {
    id: `tclean_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    tableName: cleanTableName,
    note: note?.trim() || undefined,
    status: 'pending',
    requestedAt: new Date().toISOString(),
  };

  const nextList = [newReq, ...current];
  await persistRequests(nextList);

  // Instant broadcast so Staff & Admin bells/toasts fire immediately across devices
  try {
    const channel = supabase.channel('canteen-realtime-broadcast');
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        channel.send({
          type: 'broadcast',
          event: 'table_clean_requested',
          payload: newReq,
        });
      }
    });
  } catch {}

  window.dispatchEvent(new CustomEvent('tableCleanNotificationEvent', { detail: newReq }));
  return { success: true, request: newReq };
}

export async function markTableCleaned(
  requestId: string,
  cleanedBy: string = 'Staff'
): Promise<TableCleanRequest[]> {
  const current = await fetchTableCleanRequests();
  const next = current.map((r) =>
    r.id === requestId
      ? {
          ...r,
          status: 'cleaned' as const,
          cleanedAt: new Date().toISOString(),
          cleanedBy,
        }
      : r
  );
  await persistRequests(next);

  try {
    const channel = supabase.channel('canteen-realtime-broadcast');
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        channel.send({
          type: 'broadcast',
          event: 'table_clean_resolved',
          payload: { id: requestId },
        });
      }
    });
  } catch {}

  return next;
}
