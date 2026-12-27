import { useEffect } from 'react';
import { autoEndStaleSessions } from '@/lib/cleanup';
import { syncCheckin } from '@/lib/life/sync';
import { useToast } from '@/components/ui/Toaster';
import { todayStr } from '@/lib/id';

/** Ends forgotten workouts (5 min after the last set) while the app is open and whenever you return to it. */
export function SessionWatcher() {
  const toast = useToast();
  useEffect(() => {
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await autoEndStaleSessions();
        if (r.ended) {
          await syncCheckin(todayStr()).catch(() => {});
          toast(`${r.names.join(', ')} ended 5 min after your last set (left running)`, 'info');
        }
      } finally {
        busy = false;
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && check();
    check();
    const t = setInterval(check, 60000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, [toast]);
  return null;
}
