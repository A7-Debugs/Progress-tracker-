import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Mail, Save, Share2, Star, TrendingDown, TrendingUp } from 'lucide-react';
import { db } from '@/lib/db';
import { Card } from '@/components/ui/Card';
import { FlagList } from '@/components/life/FlagList';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input, Textarea } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toaster';
import { Collapsible, GoalBar, Ring, Scale5, SectionTitle } from '@/components/life/Visuals';
import { DOMAIN_LABELS, HABITS, LEVELS, MODE_LABELS, formatTarget, frequencyLabel, isUnlocked, targetFor } from '@/lib/life/habits';
import { addDaysStr, evaluateWeek, strengthTrend, targetExtras, weekStartOf, type LifeContext } from '@/lib/life/engine';
import { correlations, detectGaming, frictionReports, weekNarrative, weeklyInsights, weeklyPatterns, weeklySummaryText } from '@/lib/life/insights';
import { recommendMode, recommendProgression } from '@/lib/life/progression';
import type { Domain, Level, Mode, WeekPlan } from '@/lib/life/types';
import { cn } from '@/lib/cn';

const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}%`);
const MODE_SHORT: Record<Mode, string> = { minimum: 'Minimum', normal: 'Normal', high: 'Optimal' };
const MODE_HINT: Record<Mode, string> = {
  minimum: 'Busy or stressful week: smaller targets, keep the chain alive.',
  normal: 'Your standard targets.',
  high: 'Capacity to spare: one extra day on training, study and nutrition.',
};

/**
 * The weekly review, in three steps: see the week (30 seconds) → reflect (3 lines) → plan next week (one mode, one
 * priority, one save). The full analysis sits underneath, folded away.
 */
export function WeekReview({ ctx }: { ctx: LifeContext }) {
  const thisWeek = weekStartOf(ctx.today);
  const isSunday = parseISO(ctx.today).getDay() === 0;
  const [ws, setWs] = useState(isSunday ? thisWeek : addDaysStr(thisWeek, -7));
  const canNext = addDaysStr(ws, 7) <= thisWeek;

  const d = useMemo(() => {
    const week = evaluateWeek(ctx, ws);
    const prevStart = addDaysStr(ws, -7);
    const prev = prevStart >= weekStartOf(ctx.firstDate) ? evaluateWeek(ctx, prevStart) : null;
    const insights = weeklyInsights(ctx, week, prev);
    return {
      week,
      prev,
      narrative: weekNarrative(week, prev),
      patterns: weeklyPatterns(ctx, week, prev),
      summary: weeklySummaryText(ctx, week, prev),
      insights,
      rec: insights.find((i) => i.key === 'recommendation')!.body,
      win: insights.find((i) => i.key === 'win')?.body ?? null,
      bottleneck: insights.find((i) => i.key === 'bottleneck')?.body ?? null,
      corr: correlations(ctx),
      flags: detectGaming(ctx),
      friction: frictionReports(ctx),
      strength: strengthTrend(ctx, addDaysStr(ws, 6) < ctx.today ? addDaysStr(ws, 6) : ctx.today),
    };
  }, [ctx, ws]);

  const { week, prev, narrative } = d;
  const plan = ctx.planByWeek.get(ws);
  const reviewed = !!(plan?.reviewedAt || plan?.reflectionWorked || plan?.reflectionDidnt || plan?.reflectionChange);
  const canPlan = ws >= addDaysStr(thisWeek, -7);
  const domains = Object.keys(week.domains) as Domain[];
  const sched = HABITS.filter((h) => (week.habits.get(h.id)?.expected ?? 0) > 0);
  const missed = sched.filter((h) => (week.habits.get(h.id)?.adherence ?? 1) < 0.7);
  const delta = prev?.overall != null && week.overall !== null ? week.overall - prev.overall : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <button onClick={() => setWs(addDaysStr(ws, -7))} className="h-9 w-9 flex items-center justify-center rounded-lg text-base-300 hover:bg-base-800" aria-label="Previous week">
          <ChevronLeft size={20} />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold text-base-100">
            {format(parseISO(ws), 'd MMM')} – {format(parseISO(addDaysStr(ws, 6)), 'd MMM')}
          </p>
          <p className="text-[11px] text-base-500">
            {ws === thisWeek ? 'This week (in progress)' : 'Completed week'} · {MODE_LABELS[plan?.mode ?? 'normal']}
            {reviewed && ' · reviewed ✓'}
          </p>
        </div>
        <button onClick={() => canNext && setWs(addDaysStr(ws, 7))} disabled={!canNext} className="h-9 w-9 flex items-center justify-center rounded-lg text-base-300 hover:bg-base-800 disabled:opacity-30" aria-label="Next week">
          <ChevronRight size={20} />
        </button>
      </div>

      {/* STEP 1 — the week at a glance */}
      <StepTitle n={1} title="Your week" />
      <Card className="p-4">
        <div className="flex items-center gap-4">
          <Ring value={week.overall === null ? null : week.overall / 100} size={84} stroke={8}>
            <div className="text-center">
              <p className="text-xl font-bold text-base-50 tabular-nums">{week.overall ?? '—'}</p>
              <p className="text-[10px] text-base-400">/100</p>
            </div>
          </Ring>
          <div className="min-w-0 text-xs">
            {delta !== null && (
              <p className={cn('font-semibold', delta >= 0 ? 'text-accent' : 'text-warn')}>
                {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} vs last week
              </p>
            )}
            <p className="text-base-300 mt-0.5">
              {week.loggedDays}/{week.elapsed} days logged · habits {pct(week.habitAdherence)}
            </p>
            <p className="text-base-400 mt-0.5">
              {week.metrics.trainingSessions} sessions · {(week.metrics.deepWorkMinutes / 60).toFixed(1)}h deep work · {week.metrics.avgSleep?.toFixed(1) ?? '—'}h sleep
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-2 text-xs">
          {d.win && (
            <p className="flex gap-2 text-base-200">
              <TrendingUp size={14} className="text-accent shrink-0 mt-0.5" aria-hidden />
              <span>
                <span className="font-semibold text-base-50">Went well: </span>
                {d.win}
              </span>
            </p>
          )}
          {d.bottleneck && (
            <p className="flex gap-2 text-base-200">
              <TrendingDown size={14} className="text-warn shrink-0 mt-0.5" aria-hidden />
              <span>
                <span className="font-semibold text-base-50">Held you back: </span>
                {d.bottleneck}
              </span>
            </p>
          )}
          <p className="flex gap-2 text-base-100 rounded-xl bg-accent-bg/40 border border-accent/30 p-2.5">
            <Lightbulb size={14} className="text-accent shrink-0 mt-0.5" aria-hidden />
            <span>
              <span className="font-semibold text-accent">Do next: </span>
              {d.rec}
            </span>
          </p>
        </div>
      </Card>

      {d.flags.length > 0 && (
        <Card className="p-4 border-warn/30">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-warn flex items-center gap-1.5 mb-2">
            <AlertTriangle size={12} /> System check
          </p>
          <FlagList ctx={ctx} flags={d.flags} />
        </Card>
      )}

      {/* STEPS 2–3 — reflect and plan (one save) */}
      {canPlan ? (
        <ReflectAndPlan key={ws} ctx={ctx} reviewed={ws} reviewedPlan={plan} rec={d.rec} done={reviewed} />
      ) : (
        <Card className="p-4">
          <p className="text-xs text-base-400">
            {reviewed
              ? `Reflection: ${[plan?.reflectionWorked, plan?.reflectionDidnt, plan?.reflectionChange].filter(Boolean).join(' · ') || '—'}`
              : 'This week was not reviewed. Only the last completed week can be planned from.'}
          </p>
        </Card>
      )}

      {/* DETAILS — folded away */}
      <SectionTitle>The details</SectionTitle>
      <Card className="p-4">
        <Collapsible title="Scores by area">
          <div className="flex flex-col gap-3.5">
            {domains.map((k) => {
              const s = week.domains[k];
              const dd = prev && prev.domains[k].score !== null && s.score !== null ? s.score - prev.domains[k].score! : null;
              return (
                <GoalBar
                  key={k}
                  label={`${DOMAIN_LABELS[k]}${dd !== null && dd !== 0 ? ` (${dd > 0 ? '+' : ''}${dd})` : ''}`}
                  value={s.score === null ? null : s.score / 100}
                  formula={s.formula}
                  detail={s.parts
                    .filter((p) => p.weight > 0)
                    .map((p) => `${p.label}: ${p.value === null ? 'no data' : pct(p.value)}`)
                    .join(' · ')}
                />
              );
            })}
          </div>
        </Collapsible>
      </Card>

      <Card className="p-4">
        <Collapsible title={`Habits (${missed.length ? `${missed.length} below 70%` : 'all on track'})`}>
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 gap-y-1.5 text-xs items-center">
            <span className="text-base-500">Habit</span>
            <span className="text-base-500 text-right">Done</span>
            <span className="text-base-500 text-right">Adherence</span>
            <span className="text-base-500 text-right">Ideal</span>
            {sched.map((h) => {
              const st = week.habits.get(h.id)!;
              return <HabitRow key={h.id} name={h.name} done={`${st.successes}/${Math.round(st.expected)}`} adh={pct(st.adherence)} ideal={pct(st.idealShare)} low={(st.adherence ?? 1) < 0.7} />;
            })}
          </div>
          <p className="text-[11px] text-base-500 mt-2">
            Strength: {d.strength.total ? `${d.strength.improved}/${d.strength.total} lifts holding or rising` : 'not enough data'} · Energy {week.metrics.avgEnergy?.toFixed(1) ?? '—'}/5 · Stress{' '}
            {week.metrics.avgStress?.toFixed(1) ?? '—'}/5
          </p>
        </Collapsible>
      </Card>

      <Card className="p-4">
        <Collapsible title="What changed and why">
          <div className="flex flex-col gap-2.5">
            {prev === null || week.overall === null || prev.overall === null ? (
              <p className="text-base-400 text-xs">Week-on-week comparison needs two weeks with 3+ logged days each.</p>
            ) : (
              <>
                <Line label="Improved" items={narrative.improved} empty="No area moved up by 5+ points." good />
                <Line label="Declined" items={narrative.declined} empty="No area dropped by 5+ points." />
                <Line label="Likely cause" items={narrative.causes} empty="No clear cause (sleep, stress, work hours and logging were steady)." />
              </>
            )}
            {d.patterns.length > 0 && <Line label="Patterns" items={d.patterns} empty="" />}
          </div>
        </Collapsible>
      </Card>

      <Card className="p-4">
        <Collapsible title="All insights">
          <div className="flex flex-col gap-3">
            {d.insights
              .filter((i) => !['recommendation', 'win', 'bottleneck'].includes(i.key))
              .map((i) => (
                <div key={i.key}>
                  <p className="text-xs font-semibold text-base-200">{i.title}</p>
                  <p className="text-xs text-base-400 leading-relaxed">{i.body}</p>
                </div>
              ))}
            <div className="border-t border-base-800 pt-2">
              <p className="text-xs font-semibold text-base-200 mb-1">Correlations (last 90 days)</p>
              {d.corr.map((c) => (
                <p key={c.key} className="text-xs text-base-400 leading-relaxed">
                  <span className="text-base-300">{c.question}</span> {c.text}
                </p>
              ))}
            </div>
          </div>
        </Collapsible>
      </Card>

      {d.friction.length > 0 && (
        <Card className="p-4">
          <Collapsible title={`Redesign a struggling habit (${d.friction.length})`}>
            <div className="flex flex-col gap-4">
              {d.friction.map((f) => (
                <div key={f.h.id}>
                  <p className="text-sm font-semibold text-base-50">
                    {f.h.name} · {pct(f.c30)} (30d) · <span className="text-warn">{f.verdict} problem</span>
                  </p>
                  <p className="text-xs text-base-300 mt-0.5 leading-relaxed">{f.diagnosis}</p>
                  <div className="mt-2 flex flex-col gap-1.5">
                    {f.prompts.map((p) => (
                      <div key={p.dimension} className="text-xs">
                        <span className="text-base-200 font-medium">{p.dimension}: </span>
                        <span className="text-base-400">{p.question}</span>
                        {p.hint && <span className="block text-accent/90 mt-0.5">→ {p.hint}</span>}
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-base-200 mt-2">
                    Smaller version: <span className="text-accent">{f.h.redesign.smaller}</span>
                  </p>
                </div>
              ))}
            </div>
          </Collapsible>
        </Card>
      )}

      <div className="flex gap-2">
        <a className="flex-1" href={`mailto:?subject=${encodeURIComponent(`Weekly review — w/c ${ws}`)}&body=${encodeURIComponent(d.summary)}`}>
          <Button size="sm" variant="secondary" className="w-full">
            <Mail size={14} /> Email me this summary
          </Button>
        </a>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <Button size="sm" variant="secondary" onClick={() => navigator.share({ title: 'Weekly review', text: d.summary }).catch(() => {})}>
            <Share2 size={14} /> Share
          </Button>
        )}
      </div>
    </div>
  );
}

function StepTitle({ n, title, done }: { n: number; title: string; done?: boolean }) {
  return (
    <div className="flex items-center gap-2 mt-1">
      <span className={cn('h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold', done ? 'bg-accent text-base-950' : 'bg-base-800 text-base-200')}>{done ? '✓' : n}</span>
      <p className="text-sm font-semibold text-base-50">{title}</p>
    </div>
  );
}

/** Steps 2 and 3 in one form, one save: reflect on the reviewed week, then set next week's mode and priority. */
function ReflectAndPlan({ ctx, reviewed, reviewedPlan, rec, done }: { ctx: LifeContext; reviewed: string; reviewedPlan: WeekPlan | undefined; rec: string; done: boolean }) {
  const toast = useToast();
  const next = addDaysStr(reviewed, 7);
  const existing = ctx.planByWeek.get(next);
  const prog = useMemo(() => recommendProgression(ctx), [ctx]);
  const [inputs, setInputs] = useState({
    expectedWorkHours: existing?.expectedWorkHours ?? null,
    expectedStress: existing?.expectedStress ?? null,
    socialCommitments: existing?.socialCommitments ?? null,
    financialPressure: existing?.financialPressure ?? null,
    importantEvents: existing?.importantEvents ?? '',
  });
  const suggestProg = prog.status !== 'hold' && prog.status !== 'insufficient' && prog.changes.length > 0;
  const [applyProg, setApplyProg] = useState(suggestProg);
  useEffect(() => setApplyProg(suggestProg), [suggestProg]);
  const phase = applyProg ? prog.nextPhase : ctx.profile.phase;
  const modeRec = useMemo(() => recommendMode(ctx, inputs, phase), [ctx, inputs, phase]);
  const [mode, setMode] = useState<Mode | null>(existing?.mode ?? null);
  const chosen = mode ?? modeRec.mode;
  const level: Level = applyProg ? prog.nextLevel : ctx.profile.level;
  const [focus, setFocus] = useState(existing?.focus ?? '');
  const [refl, setRefl] = useState({
    reflectionWorked: reviewedPlan?.reflectionWorked ?? '',
    reflectionDidnt: reviewedPlan?.reflectionDidnt ?? '',
    reflectionChange: reviewedPlan?.reflectionChange ?? '',
  });

  const extras = targetExtras(ctx, next);
  const curLevel = ctx.profile.level;
  const curMode = ctx.planByWeek.get(reviewed)?.mode ?? 'normal';
  const rows = HABITS.filter((h) => isUnlocked(h, level, ctx.profile, next) && !ctx.profile.pausedHabits.includes(h.id)).map((h) => {
    const t = targetFor(h, level, chosen);
    const before = isUnlocked(h, curLevel, ctx.profile, reviewed) ? targetFor(h, curLevel, curMode) : null;
    const change = !t ? 'paused' : !before ? 'new' : t.perWeek > before.perWeek || t.min > before.min ? 'up' : t.perWeek < before.perWeek || t.min < before.min ? 'down' : 'same';
    return { h, t, change };
  });

  async function save() {
    const now = Date.now();
    const base = (weekStart: string, p: WeekPlan | undefined): WeekPlan => ({
      id: weekStart,
      weekStart,
      mode: 'normal',
      expectedWorkHours: null,
      expectedStress: null,
      socialCommitments: null,
      financialPressure: null,
      importantEvents: '',
      focus: '',
      reflectionWorked: '',
      reflectionDidnt: '',
      reflectionChange: '',
      createdAt: now,
      ...p,
      updatedAt: now,
    });
    await db.weekPlans.put({ ...base(reviewed, reviewedPlan), ...refl, reviewedAt: now });
    await db.weekPlans.put({ ...base(next, existing), ...inputs, mode: chosen, focus: focus.trim() || rec });
    if (applyProg && (prog.nextLevel !== ctx.profile.level || prog.nextPhase !== ctx.profile.phase)) {
      const p = ctx.profile;
      const levelChanged = prog.nextLevel !== p.level;
      await db.lifeProfile.update('life', {
        level: prog.nextLevel,
        levelSince: levelChanged ? next : p.levelSince,
        levelHistory: levelChanged ? [...p.levelHistory.filter((h) => h.from < next), { level: prog.nextLevel, from: next }] : p.levelHistory,
        phase: prog.nextPhase,
        phaseSince: prog.nextPhase !== p.phase ? next : p.phaseSince,
      });
    }
    toast(done ? 'Review updated' : 'Review saved — next week is planned');
  }

  return (
    <>
      <StepTitle n={2} title="Reflect (optional, one line each)" done={done} />
      <Card className="p-4 flex flex-col gap-2.5">
        <Input value={refl.reflectionWorked} onChange={(e) => setRefl({ ...refl, reflectionWorked: e.target.value })} placeholder="What worked?" aria-label="What worked?" />
        <Input value={refl.reflectionDidnt} onChange={(e) => setRefl({ ...refl, reflectionDidnt: e.target.value })} placeholder="What didn't?" aria-label="What didn't?" />
        <Input value={refl.reflectionChange} onChange={(e) => setRefl({ ...refl, reflectionChange: e.target.value })} placeholder="What will I change?" aria-label="What will I change?" />
      </Card>

      <StepTitle n={3} title={`Plan next week · from ${format(parseISO(next), 'd MMM')}`} done={done && !!existing} />
      <Card className="p-4 flex flex-col gap-4">
        <div>
          <p className="text-xs font-medium text-base-400 mb-1.5">Mode</p>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Mode for next week">
            {(['minimum', 'normal', 'high'] as Mode[]).map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={chosen === m}
                onClick={() => setMode(m)}
                className={cn('h-11 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1', chosen === m ? 'bg-accent text-base-950 border-accent' : 'bg-base-850 text-base-300 border-base-700')}
              >
                {MODE_SHORT[m]}
                {modeRec.mode === m && <Star size={11} className={chosen === m ? 'fill-base-950' : 'fill-accent text-accent'} aria-label="recommended" />}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-base-400 mt-1.5">{MODE_HINT[chosen]}</p>
          <p className="text-[11px] text-base-500 mt-0.5">
            ★ Recommended: {MODE_SHORT[modeRec.mode]} — {modeRec.reasons[0]}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Work hours next week">
            <Input type="number" inputMode="numeric" value={inputs.expectedWorkHours ?? ''} onChange={(e) => setInputs({ ...inputs, expectedWorkHours: e.target.value === '' ? null : Number(e.target.value) })} />
          </Field>
          <Field label="Anything big coming up?">
            <Input value={inputs.importantEvents} onChange={(e) => setInputs({ ...inputs, importantEvents: e.target.value })} placeholder="Exam, travel…" />
          </Field>
        </div>
        <Field label="Expected stress">
          <Scale5 value={inputs.expectedStress} onChange={(v) => setInputs({ ...inputs, expectedStress: v })} low="Calm" high="Very high" />
        </Field>

        <Field label="Next week's ONE priority">
          <Textarea rows={2} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder={rec} />
        </Field>

        {suggestProg && (
          <div className="rounded-xl border border-info/40 bg-info/10 p-3">
            <p className="text-sm font-semibold text-base-50">{prog.headline}</p>
            <p className="text-xs text-base-400 mt-0.5">{prog.reasons[0]}</p>
            <label className="flex items-center gap-2 mt-2 text-sm text-base-100">
              <input type="checkbox" checked={applyProg} onChange={(e) => setApplyProg(e.target.checked)} className="accent-[#7ce281] h-4 w-4" />
              Apply from next week
            </label>
          </div>
        )}

        <Collapsible title={`Next week's targets · L${level} ${LEVELS[level - 1].name} · ${MODE_SHORT[chosen]}`}>
          <div className="flex flex-col divide-y divide-base-800">
            {rows.map(({ h, t, change }) => {
              const lbl = t ? formatTarget(h, t, extras) : null;
              return (
                <div key={h.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-base-100 font-medium">{h.name}</span>
                  <span className="text-right text-base-400">
                    {lbl ? `${lbl.min} · ${frequencyLabel(t!.perWeek)}` : 'Paused this week'}{' '}
                    {change !== 'same' && (
                      <Badge variant={change === 'up' || change === 'new' ? 'info' : 'neutral'} className="ml-1">
                        {change === 'up' ? '↑' : change === 'down' ? '↓' : change}
                      </Badge>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <Field label="Evenings committed (social)">
              <Input type="number" inputMode="numeric" value={inputs.socialCommitments ?? ''} onChange={(e) => setInputs({ ...inputs, socialCommitments: e.target.value === '' ? null : Number(e.target.value) })} />
            </Field>
            <Field label="Money pressure (1–5)">
              <Input type="number" inputMode="numeric" min={1} max={5} value={inputs.financialPressure ?? ''} onChange={(e) => setInputs({ ...inputs, financialPressure: e.target.value === '' ? null : Math.min(5, Math.max(1, Number(e.target.value))) })} />
            </Field>
          </div>
        </Collapsible>

        <Button onClick={save}>
          {done ? <CheckCircle2 size={16} /> : <Save size={16} />} {done ? 'Update review' : 'Save review & plan next week'}
        </Button>
      </Card>
    </>
  );
}

function HabitRow({ name, done, adh, ideal, low }: { name: string; done: string; adh: string; ideal: string; low: boolean }) {
  return (
    <>
      <span className="text-base-200 truncate">{name}</span>
      <span className="text-right tabular-nums text-base-300">{done}</span>
      <span className={cn('text-right tabular-nums font-semibold', low ? 'text-warn' : 'text-accent')}>{adh}</span>
      <span className="text-right tabular-nums text-base-400">{ideal}</span>
    </>
  );
}

function Line({ label, items, empty, good }: { label: string; items: string[]; empty: string; good?: boolean }) {
  return (
    <div>
      <p className="text-xs font-semibold text-base-300">{label}</p>
      {items.length ? (
        items.map((i) => (
          <p key={i} className={cn('text-xs', good ? 'text-accent' : 'text-base-100')}>
            • {i}
          </p>
        ))
      ) : (
        <p className="text-xs text-base-500">{empty}</p>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-base-400">{label}</label>
      {children}
    </div>
  );
}
