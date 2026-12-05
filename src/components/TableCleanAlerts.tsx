import { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, Clock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  TableCleanRequest,
  fetchTableCleanRequests,
  markTableCleaned,
} from '@/lib/table-service';
import { toast } from 'sonner';

interface TableCleanAlertsProps {
  className?: string;
  staffLabel?: string;
}

function formatTimeAgo(iso: string): string {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.floor(min / 60)}h ago`;
}

export default function TableCleanAlerts({
  className = '',
  staffLabel = 'Staff',
}: TableCleanAlertsProps) {
  const [requests, setRequests] = useState<TableCleanRequest[]>([]);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const load = async () => {
    const list = await fetchTableCleanRequests();
    setRequests(list);
  };

  useEffect(() => {
    load();

    const onLocal = (e: any) => {
      if (Array.isArray(e?.detail)) {
        setRequests(e.detail);
      } else {
        load();
      }
    };
    window.addEventListener('tableCleanRequestsUpdated', onLocal);

    const channel = supabase
      .channel('table-clean-alerts-ui')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'canteen_settings' },
        (payload: any) => {
          if (payload?.new?.key === 'table_clean_requests' && Array.isArray(payload.new?.value?.requests)) {
            setRequests(payload.new.value.requests);
          }
        }
      )
      .on('broadcast', { event: 'table_clean_requested' }, () => load())
      .on('broadcast', { event: 'table_clean_resolved' }, () => load())
      .subscribe();

    const interval = setInterval(load, 20000);

    return () => {
      window.removeEventListener('tableCleanRequestsUpdated', onLocal);
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, []);

  const pending = requests.filter((r) => r.status === 'pending');
  if (pending.length === 0) return null;

  const handleMarkCleaned = async (req: TableCleanRequest) => {
    setResolvingId(req.id);
    const updated = await markTableCleaned(req.id, staffLabel);
    setRequests(updated);
    setResolvingId(null);
    toast.success(`${req.tableName} marked as cleaned!`);
  };

  return (
    <div
      className={`rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 sm:p-4 space-y-2.5 animate-fade-in ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-foreground">
              Table Cleaning Requests ({pending.length})
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Students seated at these tables requested cleaning
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {pending.map((req) => (
          <div
            key={req.id}
            className="flex items-center justify-between gap-3 bg-card border border-border rounded-xl p-2.5 shadow-2xs"
          >
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-foreground truncate">
                {req.tableName}
              </p>
              <p className="text-[10px] sm:text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3 text-amber-500 flex-shrink-0" />
                <span>{formatTimeAgo(req.requestedAt)}</span>
                {req.note && <span className="truncate">• {req.note}</span>}
              </p>
            </div>

            <button
              type="button"
              disabled={resolvingId === req.id}
              onClick={() => handleMarkCleaned(req)}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer flex-shrink-0 disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Cleaned</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
