import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate } from 'react-router-dom';
import { Dumbbell, ChevronRight } from 'lucide-react';
import { db } from '@/lib/db';

/** Shown on every screen while a workout is open, so you can check the dashboard mid-session and jump back in. */
export function WorkoutBar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const open = useLiveQuery(() => db.sessions.filter((s) => s.completedAt === null).first(), []);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [open]);
  if (!open || pathname.startsWith('/session/')) return null;
  const mins = Math.max(0, Math.floor((now - open.startedAt) / 60000));
  return (
    <button
      onClick={() => navigate(`/session/${open.id}`)}
      className="fixed left-1/2 -translate-x-1/2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 w-[calc(100%-2rem)] max-w-md flex items-center gap-2.5 rounded-2xl bg-accent text-base-950 px-4 py-2.5 shadow-2xl"
      aria-label={`Resume ${open.workoutName}`}
    >
      <span className="relative flex h-2.5 w-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-base-950/40" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-base-950" />
      </span>
      <Dumbbell size={16} />
      <span className="flex-1 text-left text-sm font-semibold truncate">
        {open.workoutName} · {mins} min
      </span>
      <span className="text-xs font-semibold flex items-center">
        Resume <ChevronRight size={14} />
      </span>
    </button>
  );
}
