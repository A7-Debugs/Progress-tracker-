import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { CheckCircle2, ChevronRight, Info, TriangleAlert } from 'lucide-react';
import { db } from '@/lib/db';
import { TopBar } from '@/components/layout/TopBar';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import { useToast } from '@/components/ui/Toaster';
import { Collapsible, SectionTitle, Stat, TrendLines } from '@/components/life/Visuals';
import { COLORS, SERIES } from '@/components/life/colors';
import { useLife } from '@/lib/life/useLife';
import { bodyweightOn } from '@/lib/life/nutrition';
import { PHASE_LABEL, PHASE_RULES, ageOn, avgWeightOn, maintenanceFor, phaseProgress, suggestPhase, targetsFor, type Macros, type Maintenance } from '@/lib/life/bodycomp';
import type { BodyPhase, BodyStats, CalorieGoal, LifeProfile, NutritionPhase } from '@/lib/life/types';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const PHASES: BodyPhase[] = ['cut', 'recomp', 'bulk', 'maintain'];
const GOAL_OF: Record<BodyPhase, CalorieGoal> = { cut: 'cut', recomp: 'maintain', bulk: 'bulk', maintain: 'maintain' };

/** Everything that follows from the phase: protein g/kg for the protein habit, and the calorie target if calories are unlocked. */
function phasePatch(p: LifeProfile, np: NutritionPhase, macros: Macros, m: Maintenance, today: string): Partial<LifeProfile> {
  const rule = PHASE_RULES[np.phase];
  const patch: Partial<LifeProfile> = {
    nutritionPhase: np,
    proteinAuto: true,
    proteinPerKg: np.custom ? { min: Math.round((np.custom.protein / m.weight) * 10) / 10, ideal: rule.protein.ideal } : rule.protein,
  };
  if (p.calorie?.unlockedAt) patch.calorie = { ...p.calorie, goal: GOAL_OF[np.phase], maintenance: m.kcal, target: macros.kcal, targetSetAt: p.calorie.target === macros.kcal ? p.calorie.targetSetAt : today };
  return patch;
}

export default function Nutrition() {
  const ctx = useLife();
  const toast = useToast();
  const navigate = useNavigate();
  const [preview, setPreview] = useState<BodyPhase | null>(null);

  const d = useMemo(() => {
    if (!ctx) return null;
    const body = ctx.profile.body;
    const np = ctx.profile.nutritionPhase;
    const m = body ? maintenanceFor(ctx, body, ctx.today) : null;
    const shown = preview ?? np?.phase ?? null;
    const macros = m && shown ? targetsFor(shown, m, shown === np?.phase ? np : null) : null;
    const prog = m && np && macros && !preview ? phaseProgress(ctx, np, macros, ctx.today) : null;
    return { body, np, m, shown, macros, prog, weight: bodyweightOn(ctx.bodyweight, ctx.today), suggestion: suggestPhase(body, bodyweightOn(ctx.bodyweight, ctx.today)) };
  }, [ctx, preview]);

  if (!ctx || !d) return null;
  const { profile, today } = ctx;

  async function startPhase(phase: BodyPhase) {
    if (!d!.m) return;
    const old = profile.nutritionPhase;
    const startAvg = avgWeightOn(ctx!.bodyweight, today) ?? d!.weight;
    const np: NutritionPhase = { phase, from: today, startWeight: startAvg, kcalAdjust: 0, custom: null };
    const macros = targetsFor(phase, d!.m, np);
    const history = old && old.from < today ? [...(profile.phaseHistory ?? []), { phase: old.phase, from: old.from, to: today, startWeight: old.startWeight, endWeight: startAvg }] : (profile.phaseHistory ?? []);
    await db.lifeProfile.update('life', { ...phasePatch(profile, np, macros, d!.m, today), phaseHistory: history });
    setPreview(null);
    toast(`${PHASE_LABEL[phase]} started — ${macros.kcal} kcal · ${macros.protein} g protein`);
  }

  async function updatePhase(patch: Partial<NutritionPhase>) {
    if (!d!.m || !profile.nutritionPhase) return;
    const np = { ...profile.nutritionPhase, ...patch };
    await db.lifeProfile.update('life', phasePatch(profile, np, targetsFor(np.phase, d!.m, np), d!.m, today));
  }

  return (
    <div className="animate-fade-in">
      <TopBar title="Nutrition & body comp" back />
      <div className="px-4 pt-3 pb-24 flex flex-col gap-3">
        <BodyStatsCard body={d.body} weight={d.weight} today={today} />

        {d.body && !d.weight && (
          <Card className="p-4 border-warn/40">
            <p className="text-sm text-base-100">Log a bodyweight first — every target is worked out per kg.</p>
            <Button size="sm" className="mt-2" onClick={() => navigate('/bodyweight')}>
              Log bodyweight
            </Button>
          </Card>
        )}

        {d.m && (
          <>
            <SectionTitle>Phase</SectionTitle>
            <Card className="p-4 flex flex-col gap-3">
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Nutrition phase">
                {PHASES.map((p) => (
                  <button
                    key={p}
                    role="radio"
                    aria-checked={d.shown === p}
                    onClick={() => setPreview(p === d.np?.phase ? null : p)}
                    className={`h-11 rounded-xl text-xs font-semibold border ${d.shown === p ? 'bg-accent text-base-950 border-accent' : 'bg-base-850 text-base-300 border-base-700'}`}
                  >
                    {PHASE_LABEL[p]}
                  </button>
                ))}
              </div>
              {d.shown ? (
                <>
                  <p className="text-xs text-base-200">{PHASE_RULES[d.shown].summary}</p>
                  <p className="text-[11px] text-base-400">Best for: {PHASE_RULES[d.shown].bestFor}</p>
                  <p className="text-[11px] text-base-500">{PHASE_RULES[d.shown].evidence}</p>
                </>
              ) : (
                <p className="text-xs text-base-400">Pick a phase to see your targets.</p>
              )}
              {d.suggestion && !d.np && <p className="text-xs text-info">Suggested start: {PHASE_LABEL[d.suggestion.phase]} — {d.suggestion.why}</p>}
              {preview && (
                <div className="flex gap-2">
                  <Button className="flex-1" onClick={() => startPhase(preview)}>
                    Start {PHASE_LABEL[preview].toLowerCase()} today
                  </Button>
                  <Button variant="ghost" onClick={() => setPreview(null)}>
                    Cancel
                  </Button>
                </div>
              )}
              {d.np && !preview && (
                <p className="text-[11px] text-base-500">
                  {PHASE_LABEL[d.np.phase]} since {format(parseISO(d.np.from), 'd MMM')} · day {d.prog?.days ?? 1}. Tap another phase to preview it.
                </p>
              )}
            </Card>

            {d.macros && d.shown && <MacroCard m={d.m} macros={d.macros} phase={d.shown} np={d.shown === d.np?.phase ? d.np : null} onUpdate={updatePhase} previewing={!!preview} calorieUnlocked={!!profile.calorie?.unlockedAt} />}

            {d.prog && d.np && d.macros && (
              <>
                <SectionTitle>Phase progress</SectionTitle>
                <div className="grid grid-cols-3 gap-2">
                  <Stat label="Weight (7d avg)" value={d.prog.currentAvg === null ? '—' : `${d.prog.currentAvg}kg`} sub={d.prog.change === null ? 'no trend yet' : `${d.prog.change > 0 ? '+' : ''}${d.prog.change} kg since start`} />
                  <Stat label="Rate / week" value={d.prog.ratePct === null ? '—' : `${d.prog.ratePct > 0 ? '+' : ''}${d.prog.ratePct}%`} sub={`aim ${PHASE_RULES[d.np.phase].rate.aim > 0 ? '+' : ''}${PHASE_RULES[d.np.phase].rate.aim}%`} />
                  <Stat label="Training" value={`${d.prog.sessionsPerWeek}/wk`} sub={d.prog.strength.total ? `${d.prog.strength.improved}/${d.prog.strength.total} lifts up` : 'sessions'} />
                </div>

                <Card className="p-4 flex flex-col gap-2.5">
                  <p className="text-sm font-semibold text-base-50">Insights</p>
                  {d.prog.insights.map((i) => (
                    <p key={i.text} className="flex gap-2 text-xs text-base-200">
                      {i.tone === 'good' ? (
                        <CheckCircle2 size={14} className="text-accent shrink-0 mt-0.5" aria-label="on track" />
                      ) : i.tone === 'warn' ? (
                        <TriangleAlert size={14} className="text-warn shrink-0 mt-0.5" aria-label="needs attention" />
                      ) : (
                        <Info size={14} className="text-base-400 shrink-0 mt-0.5" aria-label="note" />
                      )}
                      <span>{i.text}</span>
                    </p>
                  ))}
                  {d.prog.suggestKcal !== 0 && d.prog.suggestWhy && !d.np.custom && (
                    <div className="rounded-xl border border-info/40 bg-info/10 p-3">
                      <p className="text-xs text-base-100">{d.prog.suggestWhy}</p>
                      <Button size="sm" className="mt-2" onClick={() => updatePhase({ kcalAdjust: (d.np!.kcalAdjust ?? 0) + d.prog!.suggestKcal })}>
                        Apply: {d.macros.kcal + d.prog.suggestKcal} kcal
                      </Button>
                    </div>
                  )}
                </Card>

                <ChartCard title="Bodyweight vs plan" sub="7-day average (last 6 weeks) and the target path from your phase start">
                  <TrendLines
                    data={d.prog.series}
                    lines={[
                      { key: 'avg', color: SERIES[0], name: '7-day average' },
                      { key: 'path', color: SERIES[1], name: 'Target path', dashed: true },
                    ]}
                    unit="kg"
                  />
                </ChartCard>
                <ChartCard title="Calories" sub={`Logged intake per day · line = ${d.macros.kcal} kcal target`}>
                  <BarsWithTarget data={d.prog.series} bar="kcal" target="target" unit=" kcal" color={SERIES[2]} />
                </ChartCard>
                <ChartCard title="Protein" sub={`Grams per day · line = ${d.macros.protein} g target`}>
                  <BarsWithTarget data={d.prog.series} bar="protein" target="proteinTarget" unit=" g" color={COLORS.accent} />
                </ChartCard>
              </>
            )}

            {(profile.phaseHistory?.length ?? 0) > 0 && (
              <Card className="p-4">
                <Collapsible title={`Past phases (${profile.phaseHistory!.length})`}>
                  <div className="flex flex-col gap-1.5">
                    {[...profile.phaseHistory!].reverse().map((h) => (
                      <div key={h.from} className="flex justify-between text-xs">
                        <span className="text-base-200">
                          {PHASE_LABEL[h.phase]} · {format(parseISO(h.from), 'd MMM yy')} → {format(parseISO(h.to), 'd MMM yy')}
                        </span>
                        <span className="text-base-400 tabular-nums">
                          {h.startWeight && h.endWeight ? `${h.startWeight} → ${h.endWeight} kg (${h.endWeight - h.startWeight > 0 ? '+' : ''}${(h.endWeight - h.startWeight).toFixed(1)})` : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </Collapsible>
              </Card>
            )}
          </>
        )}

        <Card className="p-4 cursor-pointer active:bg-base-850 flex items-center justify-between" onClick={() => navigate('/food')}>
          <span className="text-sm text-base-100">Open the food log</span>
          <ChevronRight size={16} className="text-base-500" />
        </Card>
      </div>
    </div>
  );
}

function MacroCard({
  m,
  macros,
  phase,
  np,
  onUpdate,
  previewing,
  calorieUnlocked,
}: {
  m: Maintenance;
  macros: Macros;
  phase: BodyPhase;
  np: NutritionPhase | null;
  onUpdate: (p: Partial<NutritionPhase>) => void;
  previewing: boolean;
  calorieUnlocked: boolean;
}) {
  const [f, setF] = useState({ kcal: String(macros.kcal), protein: String(macros.protein), fat: String(macros.fat) });
  const custom = !!np?.custom;
  const pctOf = (g: number, k: number) => Math.round(((g * k) / Math.max(1, macros.kcal)) * 100);
  return (
    <Card className="p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-base-50">
          {previewing ? 'Targets if you start this phase' : `Daily targets · ${PHASE_LABEL[phase]}`}
        </p>
        {macros.custom && <span className="text-[11px] text-info">your macros</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Calories" value={macros.kcal.toLocaleString()} sub={`${macros.delta > 0 ? '+' : ''}${macros.delta} vs maint.`} />
        <Stat label="Protein" value={`${macros.protein}g`} sub={`${pctOf(macros.protein, 4)}% · ${(macros.protein / m.weight).toFixed(1)}g/kg`} />
        <Stat label="Fat" value={`${macros.fat}g`} sub={`${pctOf(macros.fat, 9)}%`} />
        <Stat label="Carbs" value={`${macros.carbs}g`} sub={`${pctOf(macros.carbs, 4)}%`} />
      </div>
      <p className="text-[11px] text-base-400">
        Protein stretch: {macros.proteinIdeal} g. {calorieUnlocked ? 'The calorie habit uses this target.' : 'Calories are a guide for now — the calorie habit unlocks once protein is consistent.'} The protein habit uses the protein target.
      </p>

      <Collapsible title="How this was worked out">
        <div className="flex flex-col gap-1 text-xs text-base-300">
          <p>
            Resting burn (BMR): {m.bmr} kcal — {m.bmrMethod}.
          </p>
          <p>
            + daily life & digestion: {Math.round(m.bmr * 0.15)} kcal · + steps ({m.activity.steps === null ? 'no steps logged, assuming 5,000' : `${m.activity.steps.toLocaleString()}/day`}): {m.stepsKcal} kcal · + training ({m.activity.sessionsPerWeek}×
            {m.activity.minutesPerSession} min/week): {m.trainingKcal} kcal/day
          </p>
          <p>= formula maintenance {m.formula} kcal.</p>
          <p>
            {m.measured !== null
              ? `Your food log and weight trend measure ${m.measured} kcal — blended 70/30 with the formula: ${m.kcal} kcal.`
              : 'Once you have 4 weeks of food logs and weigh-ins, your measured burn is blended in (70%) — usually the most accurate number.'}
          </p>
          <p>
            Phase: {macros.delta > 0 ? '+' : ''}
            {macros.delta} kcal{np?.kcalAdjust ? ` (incl. ${np.kcalAdjust > 0 ? '+' : ''}${np.kcalAdjust} adjustment)` : ''}. Fat ≥ {PHASE_RULES[phase].fatMinPerKg} g/kg for hormones; carbs fill the rest to fuel training.
          </p>
        </div>
      </Collapsible>

      {np && !previewing && (
        <div className="border-t border-base-800 pt-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-base-100">Set my own macros</span>
            <Switch checked={custom} onCheckedChange={(v) => onUpdate({ custom: v ? { kcal: macros.kcal, protein: macros.protein, fat: macros.fat } : null })} />
          </div>
          {custom ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {(['kcal', 'protein', 'fat'] as const).map((k) => (
                  <div key={k} className="flex flex-col gap-1">
                    <label className="text-[11px] text-base-400">{k === 'kcal' ? 'Calories' : k === 'protein' ? 'Protein (g)' : 'Fat (g)'}</label>
                    <Input type="number" inputMode="numeric" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
                  </div>
                ))}
              </div>
              <Button size="sm" variant="secondary" onClick={() => onUpdate({ custom: { kcal: Number(f.kcal) || macros.kcal, protein: Number(f.protein) || macros.protein, fat: Number(f.fat) || macros.fat } })}>
                Save my macros (carbs = the rest)
              </Button>
            </>
          ) : (
            np.kcalAdjust !== 0 && (
              <button className="text-xs text-base-500 underline self-start" onClick={() => onUpdate({ kcalAdjust: 0 })}>
                Reset the {np.kcalAdjust > 0 ? '+' : ''}
                {np.kcalAdjust} kcal adjustment
              </button>
            )
          )}
        </div>
      )}
    </Card>
  );
}

function BodyStatsCard({ body, weight, today }: { body: BodyStats | undefined; weight: number | null; today: string }) {
  const [edit, setEdit] = useState(!body);
  const [f, setF] = useState({ sex: body?.sex ?? 'male', age: body ? String(ageOn(body, today)) : '', height: body ? String(body.heightCm) : '', bf: body?.bodyFatPct == null ? '' : String(body.bodyFatPct) });
  const ok = Number(f.age) >= 14 && Number(f.age) <= 90 && Number(f.height) >= 120 && Number(f.height) <= 230;
  async function save() {
    await db.lifeProfile.update('life', {
      body: { sex: f.sex as BodyStats['sex'], birthYear: Number(today.slice(0, 4)) - Number(f.age), heightCm: Number(f.height), bodyFatPct: f.bf.trim() === '' ? null : Number(f.bf) },
    });
    setEdit(false);
  }
  if (!edit && body)
    return (
      <Card className="p-4 flex items-center justify-between">
        <p className="text-xs text-base-300">
          {body.sex === 'male' ? 'Male' : 'Female'} · {ageOn(body, today)} y · {body.heightCm} cm · {weight ? `${weight} kg` : 'no weigh-in'}
          {body.bodyFatPct != null && ` · ${body.bodyFatPct}% body fat`}
        </p>
        <button className="text-xs text-accent" onClick={() => setEdit(true)}>
          Edit
        </button>
      </Card>
    );
  return (
    <Card className="p-4 flex flex-col gap-3">
      <p className="text-sm font-semibold text-base-50">Your body stats</p>
      <p className="text-[11px] text-base-500">Used for your resting burn. Weight comes from your latest weigh-in; steps and training from your check-ins.</p>
      <div className="grid grid-cols-2 gap-2">
        {(['male', 'female'] as const).map((s) => (
          <button key={s} onClick={() => setF({ ...f, sex: s })} className={`h-10 rounded-xl text-xs font-semibold border ${f.sex === s ? 'bg-accent text-base-950 border-accent' : 'bg-base-850 text-base-300 border-base-700'}`}>
            {s === 'male' ? 'Male' : 'Female'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col gap-1">
          <label className="text-[11px] text-base-400">Age</label>
          <Input type="number" inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[11px] text-base-400">Height (cm)</label>
          <Input type="number" inputMode="numeric" value={f.height} onChange={(e) => setF({ ...f, height: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[11px] text-base-400">Body fat % (opt.)</label>
          <Input type="number" inputMode="decimal" value={f.bf} onChange={(e) => setF({ ...f, bf: e.target.value })} />
        </div>
      </div>
      <Button disabled={!ok} onClick={save}>
        Save
      </Button>
    </Card>
  );
}

function ChartCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <p className="text-sm font-semibold text-base-50">{title}</p>
      <p className="text-[11px] text-base-500 mb-2">{sub}</p>
      {children}
    </Card>
  );
}

function BarsWithTarget({ data, bar, target, unit, color }: { data: Record<string, unknown>[]; bar: string; target: string; unit: string; color: string }) {
  if (!data.some((x) => x[bar] != null)) return <p className="text-sm text-base-500 text-center py-10">Log food to see this.</p>;
  return (
    <ResponsiveContainer width="100%" height={160}>
      <ComposedChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1c1d23" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: '#6b6d7a', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#24252c' }} minTickGap={16} />
        <YAxis tick={{ fill: '#6b6d7a', fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
        <Tooltip
          contentStyle={{ background: '#17181d', border: '1px solid #24252c', borderRadius: 12, fontSize: 12, color: '#e1e2e6' }}
          labelStyle={{ color: '#93949f' }}
          cursor={{ fill: 'rgba(255,255,255,0.03)' }}
          formatter={(v, name) => [`${v}${unit}`, name]}
        />
        <Bar dataKey={bar} name="Logged" fill={color} radius={[4, 4, 0, 0]} maxBarSize={14} />
        <Line dataKey={target} name="Target" stroke={COLORS.warn} strokeDasharray="4 4" strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
