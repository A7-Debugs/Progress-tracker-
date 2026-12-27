# Life OS — Version 1.0

A habit, progression and financial-readiness system built into this app. Everything is stored locally in IndexedDB (export it from Settings → Backup). Nothing is estimated: if there isn't enough data, the app says **"Insufficient data"**.

**Where things live**

| Screen | Route | Purpose |
|---|---|---|
| Today | `/` | Dashboard: weekly score, rings, today's habits, the ONE priority, goal progress bars, GT3 RS readiness, trend, progression, streaks |
| Check-in | `/checkin` | The 60-second daily log |
| Food log | `/food` | Tap-to-add protein (and later calorie) logging |
| Review | `/review` | Weekly (Sunday) / Monthly / Quarterly reviews, insights, correlations, friction, next-week plan |
| Money | `/finance` | Monthly snapshots, FI progress, GT3 RS readiness |
| Trends | `/trends` | All graphs |
| Goal tree | `/goals` | Vision → 10y → 5y → 1y → 90d → month → week → daily habits |
| The system | `/system` | Habit specs, levels, modes, scoring rules, settings |
| Train | `/train` | The existing workout logger (completed sessions count toward "Train" automatically) |

Code: `src/lib/life/` (engine, habits, progression, insights, finance) and `src/routes/life/`.

---

## 1. The Minimum Viable Routine (Level 1)

| Habit | Minimum (counts as success) | Ideal | Frequency | Time | Difficulty | Impact | Trigger | Tracking |
|---|---|---|---|---|---|---|---|---|
| **Sleep 7h+** | 7h | 8h | Daily | none extra | 3/5 | 5/5 | Phone on charge outside the bedroom at a fixed time | Hours in the check-in |
| **Train** | 30 min | Full planned workout | 3x/week | 30–75 min | 2/5 | 5/5 | Bag packed the night before, fixed slot | Automatic from the Train tab, or minutes in the check-in |
| **Daylight walk** | 5 min outside | 15 min | Daily | 5–15 min | 1/5 | 4/5 | Before work if it's light, otherwise a lunchtime walk (any daylight before ~1pm) | One tap in the check-in |
| **Steps** | 6,000 | 10,000 | Daily | 20–60 min | 1/5 | 4/5 | 10-minute walk after lunch and dinner (the morning walk adds ~1,500) | Step count in the check-in |
| **Protein target** | 1.6 g/kg bodyweight | 2.0 g/kg | 5x/week | 5–10 min | 2/5 | 4/5 | Log it the moment you finish eating | Food log (tap to add); one-tap fallback in the check-in |
| **Deep work / study** | 25 min | 60 min | 5x/week | 25–60 min | 3/5 | 5/5 | Same slot daily, materials left open the night before | Focused minutes in the check-in |
| **Plan tomorrow** | Write tomorrow's top 3 | Top 3 + time-blocked calendar | 5x/week | 2–10 min | 1/5 | 4/5 | Straight after dinner / closing the laptop | One tap |
| **Weekly money check** | Check balances + last week's spending | …and update the snapshot | 1x/week | 5–15 min | 1/5 | 4/5 | Sunday review | Toggle, or ticks itself when a snapshot is saved |

Protein targets follow your latest weigh-in (1.8 / 2.0 g/kg, rounded to 5 g; ≈140 g at 78 kg). With no weigh-in, or with auto turned off in The System → Nutrition, the manual values (default 140 / 160 g) are used. The minimum is the real target: the food-log ring fills at the minimum, and the ideal is a stretch.

**Why these eight:** they cover every long-term goal with the least friction. Sleep multiplies everything else, and the morning light walk anchors it: daylight soon after waking sets the body clock for better sleep, energy and mood. Training and protein are the whole physique goal at this stage. Steps are cheap health. Deep work is the engine of earning power (ACCA, Excel, modelling, AI) and so of financial freedom. Planning takes two minutes and removes tomorrow's decisions. The money check makes finances something you look at every week. Relationships are **tracked** from day one (a toggle in the check-in, feeding the Relationships score) but only become a scheduled habit at Level 4.

Each habit links to a 90-day objective in the goal tree. The quarterly review flags any goal that no habit serves, and any habit that serves no goal.

---

## 2. Daily check-in

Sleep · Training (auto if logged in the app) · Steps · Deep work · Protein · Planned tomorrow · Connection / money-check toggles · Energy · Mood · Stress (1–5). Optional: work hours, bodyweight (saved to Bodyweight), commitments.

Everything else is calculated. Unlogged past days count as misses, because missed days are data, and the Consistency score shows the logging rate separately.

---

## 3. Scoring

**Habit adherence** = successful days ÷ scheduled days (frequency × days ÷ 7), capped at 100%. A 1x/week habit is "pending" until the week can no longer be failed.

**Area scores (0–100)**, each a weighted average of the parts that have data:

| Area | Formula |
|---|---|
| Health | 40% sleep adherence + 30% steps + 30% protein (+ 20% calories, + 10% vitamins once unlocked; re-weighted) |
| Fitness | 60% training adherence + 25% share of lifts at/above the previous 28-day best e1RM + 15% mobility (once unlocked) |
| Career | 60% deep-work day adherence + 40% planning |
| Learning | 70% deep-work minutes vs ideal volume + 30% reading (once unlocked) |
| Finance | 40% money-check adherence + 60% latest savings rate ÷ target |
| Personal dev | Planning 50 + reading 20 + journal 15 + shutdown 15 (unlocked habits only) |
| Relationships | Connection days ÷ 3 per week |
| Recovery | 40% avg sleep ÷ 7.5h + 20% (1 − sleep SD ÷ 1.5h) + 20% energy + 20% inverted stress + 15% morning light walk (re-weighted) |
| Consistency | 30% days logged + 70% mean habit adherence |

**Weekly score** = weighted average of the areas (Health 15, Fitness 15, the rest 10 each). Needs 3 logged days. The review explains what improved or declined (±5 points), what caused it (habit drops, sleep, stress, work hours, logging gaps) and which habit had the most impact.

**Goal progress bars**

| Bar | Calculation |
|---|---|
| Fitness / Career / Consistency | 30-day area score (needs 7 logged days) |
| Financial independence | (investments + pension + investment-property equity) ÷ (annual spending ÷ 4%) |
| GT3 RS readiness | See §7 |

**Streaks** are shown (current and longest, in days or weeks) but the headline metric is 7/30/90-day consistency.

---

## 4. Progression (progressive overload for life)

| Level | Name | Changes |
|---|---|---|
| 1 | Foundation | The 8 habits above |
| 2 | Consistency | Train 4x/week, 30-min study minimum, 7k steps, protein 6x, **+ Read** (2 pages), **+ Vitamins** (with breakfast, 6x/week) |
| 3 | Momentum | 45-min study minimum, 8k steps, **+ Mobility/prehab** (5 min, 3x) |
| 4 | Expansion | 60-min study minimum, **+ Meaningful connection** (3x), **+ Screen shutdown** |
| 5 | Peak | Train 5x, study 6x, protein daily, **+ Journal** |
| 6 | Elite Lifestyle | Nothing new added. Sustained standards; elite means durable |

**Level up** only when all of these are true, and only after you confirm it in the Sunday review:
- at least 3 full weeks at the current level
- mean adherence ≥ 85% over the last 3 weeks, with no week below 80%
- Recovery score ≥ 60 in every one of those weeks

**Deload → stabilise → rebuild** when adherence is below 60% two weeks running, below 45% in one week, or Recovery is below 45 two weeks running:
1. **Deload:** 1 week in Minimum Mode.
2. **Stabilise:** Normal Mode, same level, until 2 weeks at ≥ 75%.
3. **Rebuild:** level-up rules apply again.
If adherence is still below 50% during the deload week, drop one level. That means the system is too heavy for your life, not that you lack discipline.

A week only counts as evidence if 4 or more of its days were logged. Past weeks are always scored against the level that was active at the time (`levelHistory`).

## 5. Modes (set weekly in the Sunday review)

- **Minimum:** reduced frequencies and thresholds (e.g. train 2x at 20 min, study 3x at 15 min, 5k steps); habits unlocked after Level 1 pause. Recommended when you expect 55h+ of work, stress ≥ 4/5, or last week's sleep averaged under 6.5h, or when two softer signals appear (financial pressure, 4+ evenings committed, 50h+ work, a major event).
- **Normal:** your level's standard targets.
- **Optimal:** one extra scheduled day for training, study, protein, planning, reading and mobility. Recommended only after an 85%+ week with ≥ 7.3h sleep, energy ≥ 3.8, low stress and a light week ahead. Never recommended more than 2 weeks in a row.

---

## 6. Insights, correlations and anti-gaming

**Weekly insights:** Biggest win · Biggest bottleneck · Hidden problem (weekend leak, energy slide, borrowed sleep, logging gaps, late-week fade) · Highest-ROI habit (the gap in energy + mood between days you do it and days you don't, divided by minutes of effort; needs 4+ of each) · Friction point · Opportunity · **the ONE recommendation**. A due deload always takes priority.

**Correlations** (Pearson r over the last 90 days, minimum 14 paired days): sleep→energy, sleep→training, stress→adherence, planning the night before→deep work, training→mood, work hours→adherence. They are worded as "the data suggests a relationship", never as causation.

**Anti-gaming flags:**
- coasting on minimums despite high energy and low stress
- a score padded by easy habits while high-impact ones fall behind
- deep work rising while sleep or training falls
- diminishing returns above ~50 work hours a week
- too many active habits for your current adherence
- Optimal Mode becoming the default

**Friction reduction:** for any habit below 60% over 30 days, the app asks whether this is a discipline problem or a system design problem. It diagnoses the cause as *tracking* (misses are unlogged days), *system* (misses cluster on certain weekdays), *capacity* (misses fall on high-stress days) or *difficulty* (misses are spread evenly). It then walks through time, location, preparation, difficulty, environment, triggers, convenience and mental effort, and proposes a smaller version of the habit.

---

## 7. Financial freedom and GT3 RS readiness

Monthly snapshot: net income, spending, essential spending, housing cost, invested, cash, emergency fund, **ring-fenced GT3 RS fund**, investments, pension, home value, mortgage, investment-property equity, other debt. Balances carry forward from the previous month, so an update takes minutes.

**FI number** = annual spending (your setting, or the 3-month average × 12) ÷ 4%. **FI progress** = FI assets ÷ FI number.

The GT3 RS is treated as a symbol of financial independence, not a purchase target. The app separates two questions:
- **"I can afford it":** the ring-fenced car fund covers the price.
- **"I can comfortably afford it while still progressing":** all 10 conditions below are met.

| # | Condition | Requirement (defaults: price £230k, running £12k/yr, 5% depreciation, 5% real return) |
|---|---|---|
| 1 | Purchase affordability | Car fund ≥ price, without touching the emergency fund or investments |
| 2 | Emergency fund | ≥ 6 months of essential spending, left intact after the purchase |
| 3 | Stable income | 12 consecutive months of income ≥ 85% of your typical month |
| 4 | Investment contributions | Investing ≥ 15% of take-home pay (3-month average) |
| 5 | Debt position | Zero non-mortgage debt |
| 6 | Housing obligations | Rent or mortgage ≤ 30% of take-home pay |
| 7 | Insurance & running costs | Running costs + depreciation ≤ 10% of take-home pay |
| 8 | Opportunity cost | Buying delays FI by ≤ 12 months (simulated with and without the purchase) |
| 9 | Post-purchase net worth | Price ≤ 10% of net worth |
| 10 | Ability to keep investing | The monthly surplus after investing covers running costs, so contributions don't change |

**Readiness %** = weighted average of each condition's progress. Conditions 1, 7, 8 and 9 (the scale conditions) count double; the others count once. The verdict is "comfortable" only when all 10 are met. Price and assumptions are editable on the Money screen.

---

## 8. Nutrition: food log and calorie unlock

**Food log (`/food`, "Log food" on Today).** Log food as you eat instead of reconstructing the day at night.
- **My foods:** a starter list of 27 common UK foods with approximate protein and calories per serving. Edit them to match your brands, and save regular meals (e.g. "Overnight oats + whey") as one food.
- **Tap a food to add one serving.** Tapping again adds another; the ± buttons adjust in half servings.
- **Quick add:** type grams (and kcal) or use the portion guides: palm of meat/fish ≈ 30 g, fist of beans ≈ 10 g, glass of milk ≈ 8 g, handful of nuts ≈ 6 g.
- **Copy yesterday** fills a new day with yesterday's items in one tap.
- **The check-in fills itself in.** If a day has food entries, protein is graded from the total (≥ minimum = min, ≥ ideal = ideal). The manual missed / min / ideal choice only applies on days with no food logged, so days logged before this update keep their values.
- Each entry stores the values it was logged with, so editing a food never rewrites past days.

**Calorie awareness unlocks through consistency, not by level.**
- **Unlock rule:** 30-day protein adherence ≥ 85% at 4 weekly checkpoints in a row (today, −7, −14, −21 days). It can't be unlocked during a deload or a Minimum Mode week. You confirm the unlock yourself (Today card or The System → Nutrition).
- **Awareness phase (first 14 days):** logging calories is the habit and there's no target. Success = calories logged that day.
- **Target:** after 14 days, with 10+ days of calories and 4+ weigh-ins spanning 10+ days, maintenance is estimated as average intake − (weight change per day × 7,700 kcal/kg). You then choose:
  - **Cut:** maintenance − 400
  - **Maintain:** maintenance
  - **Lean bulk:** maintenance + 250
- **Grading:** within ±100 kcal of target = ideal; within ±250 = success (minimum); further away = miss. Scheduled 5x/week, never required in Minimum Mode.
- **Health score:** once unlocked, calories add a 20-weight part (the other parts are re-weighted).

**New flags**
- **Calorie totals are incomplete:** at least 20% of food entries in 3 weeks have no calories.
- **Calories and weight disagree:** you're on target but weight moves the wrong way for your goal. This usually means food isn't being logged, or maintenance has shifted; re-estimate in The System.

---

## 9. Training rules and data quality

**Progression rule for every lift** (shown as "Next:" in each workout and on the Train tab):
- Every working set at the top of the rep range last session → add the smallest increment (2.5 kg; 2 kg for dumbbells).
- No new estimated-1RM high for 3 sessions (counted from the last deload) → drop 10% (rounded down) and build back up.
- Otherwise keep the weight and add reps.

**Minimum Mode training** holds at 3 sessions a week. A 25-minute full-body session counts as the minimum.

**Sessions**
- **Left open:** sessions with no activity for 90 minutes are ended automatically at the last set + 5 minutes.
- **Finishing:** with nothing logged, the session is discarded. With 1 set in under 10 minutes, the app asks first.
- **Restarting:** starting the same workout within an hour of finishing it offers to continue the earlier session.
- **Clean-up** (Me → Data clean-up) lists, for you to approve:
  - sessions left running (trim to the last set)
  - near-empty sessions (delete)
  - one workout split into two sessions on the same day (merge)
  - likely duplicate exercises (merge, keeping either name, or dismiss)
  - logged history whose exercise was deleted (restore)
- **Automatic repairs** on start-up: exact duplicate rows in a workout template (double-tap saves) are removed, and exercises named "Boxing" become timed exercises under Cardio.

**Exercises**
- **Timed exercises** (boxing, conditioning) are logged as rounds × minutes.
- **Merge into…** on any exercise page moves all of its history and template slots to another exercise.
- **RPE** is asked once per exercise, on the last working set, and only where the template sets an RPE target.

**One record per measurement**
- Sleep, mood and energy are entered only in the check-in.
- Protein and calories are entered only in the food log.
- The Bodyweight log keeps weight, body fat and water, and shows the rest read-only.
- Check-ins pick up workout minutes from finished gym sessions, and protein from the food log.

**Food entries:** tap any entry to add missing calories, link it to a saved food, or save it as a new food.

**Estimated calorie burn:** a rolling 28-day figure, calculated as average logged intake − (weight trend × 7,700 kcal/kg ÷ days). The weight trend is a least-squares fit through your weigh-ins. Days logged at under half your typical intake are treated as partial and excluded. It's shown in the food log and in Trends whether or not calorie targets are unlocked, and three or more partial days in two weeks raises a flag.

**Weekly patterns**
- The weekly review lists week-on-week changes in stress, gym days, protein days, sleep, deep work, energy and your most-changed foods.
- **Email me this summary** opens your mail app with the summary filled in. The app has no server, so it can't send email itself.

**Goal pacing**
- Goals can carry a tracker: weekly reviews, weeks in a row at ≥ 85%, training sessions, deep-work hours, finance snapshots, months at the savings target, protein days, connection days or FI %. Each has a target and a deadline.
- The starter 90-day and 1-year goals come with trackers. Progress is shown as "x of y", on pace or behind, where pace is the target × time elapsed.

**Reminders**
- In-app daily check-in and Sunday review reminders, plus the existing workout reminder.
- **Add reminders to my phone's calendar** downloads repeating calendar alarms. These are the reliable option, because a web app can't wake itself when it's closed.

**Finance**
- **Property contributions** (overpayments, deposit saving, buy-to-let costs) count towards your investing rate.
- **Snapshot month:** the dialog states which month a snapshot covers. Early in a month (day 1–10), new snapshots default to the previous month.
- **Swing warnings:** values that change by more than 50% from the previous month are flagged, both in the dialog and in the list.
- **Emergency fund months** are shown automatically, using total spending if essential spending is blank.
- **FI prompt:** a card asks for your yearly spending in financial independence until it's set.

---

## 10. Changes from the November data review

- **Sick days:** an **I'm ill today** toggle in the check-in. Nothing is scheduled that day, so it can't count as a miss, break a daily streak or trigger a deload. Weeks with 3 or more sick days aren't used as progression evidence, and Today shows a Recovery day card.
- **Incomplete calorie logs:** if the implied burn comes out under 26 kcal/kg, the estimate is withheld. The food log, Trends and the flags explain roughly how many kcal a day are probably missing (26–33 kcal/kg minus the implied burn), and no calorie target can be set from it.
- **Protein gap helper:** when you're short of the target, the food log shows "Xg to go" with the best options from your own foods (familiar foods first), plus a swap idea for a low-protein, high-calorie item you logged that day.
- **Daylight walk** replaces the morning walk: any daylight before ~1pm counts (dark winter mornings), the minimum is 5 minutes and 15 minutes is ideal.
- **Finance**
  - **Spending includes contributions:** a tick box removes invested and property amounts from spending so they aren't counted twice. A warning appears when spending exceeds income only because of them.
  - **Student loan** has its own field. It's included in net worth (also shown excluding it), but it's not consumer debt for the GT3 RS debt check, and the post-purchase net worth check excludes it. Large "consumer debt" amounts prompt you to move them if they're a student loan.
- **Insights**
  - **Strongest pattern in your data:** each week, the strongest relationship (|r| ≥ 0.3) in plain English.
  - **A paused habit is helping you:** a flag when Plan tomorrow is paused but planning clearly precedes more deep work.
  - **Energy has been low for weeks:** a flag when 3-week energy averages 2.5 or less.
  - **1–5 scales** are now labelled: Drained / Low / Normal / Good / Excellent, so 3 means a normal day.
- **Quick review:** a 2-minute Sunday review. Add one optional line and accept the recommended mode and priority. Protective phase changes (deload, stabilise) apply automatically; level changes still need the full review.

## 11. Editable habits, recovery tools and earnings

### Editing habits (The System → Edit habits)
- **Statuses:**
  - **Active**: scored.
  - **Paused**: not scored for now, still listed.
  - **Track only**: still logged and shown, not scored.
  - **Removed**: hidden from the check-in.
- **Status history:** every change is dated from today, so earlier weeks keep the score they had. Restoring a habit keeps a record of its earlier off-periods.
- **Edit:** rename a habit, rewrite its trigger or "why", or fix its targets. Changing targets fixes them at every level. Use *Reset to original* to go back to the built-in version.
- **Add your own:** a tick, minutes or count habit, with minimum and ideal targets, days per week, an area and a linked goal. It's scored from the next Monday, so the current week isn't judged against it.
- **Habit cap:** 8 scored habits at Level 1, plus 1 per level. Past the cap you swap one out (pause it, make it track only, or remove it) before adding another. Too many habits lowers adherence on all of them.
- **November changes (one-off migration):**
  - **Steps are track only.** You average around 13k on work days. A flag appears if your 7-day average drops below 8,000.
  - **Plan tomorrow is removed,** because calendar planning is automated. After 14 days the app compares your daily deep work with the 28 days before. If it falls more than 20%, you'll see a suggestion to bring planning back.
  - **Supplements replace the Level 2 vitamins habit.** It's a daily Level 1 tick, with a minimum of 5 days a week. The default list is vitamin D3 10µg (NHS advice for October–March) and creatine 5g, and you can edit it.

### Huberman-based additions
- **Wake-time regularity:**
  - optional bed and wake times in the check-in
  - sleep hours auto-filled from them
  - a Recovery score part, worth 20% of the Recovery score: full marks for a wake-time SD of 15 minutes or less, falling to 0 at 90 minutes
  - a flag when the 14-day wake SD is over 60 minutes (UK Biobank 2023: sleep regularity predicts mortality beyond sleep duration)
- **Daylight walk timing:** tick "Before 10am". If you tick that the walk was later, the most it can score is the minimum. Morning light is what anchors the circadian clock.
- **Physiological sigh:** suggested when stress is 4 or 5 (Balban et al., 2023).
- **NSDR / Yoga Nidra:** suggested on low-energy (≤ 2) or sick days, on both the dashboard and the check-in.
- **Deferred to Level 2+:** caffeine timing (90–120 min after waking), fermented foods and Zone 2. Adding them now would break the habit cap.

### Earnings (Finance → Earnings)
- **Pay:**
  - gross £14.45/h, with a dated rate history
  - an optional 1.5× / 2× multiplier per day (overtime)
  - hours come from the existing work-hours field in the check-in
- **Take-home:**
  - estimated at 80% until you add a payslip
  - after that, the average net ÷ gross of your last 3 payslips
  - a month with a payslip uses the real net figure
- **Payday:** the last working day of the month minus 2 working days (bank holidays aren't included). Pay is for the same month by default; you can change this in Pay settings.
- **Recurring transfers:** £1,651 to the Cyprus property build on the 1st. It's taken off expected take-home, along with essential bills from your latest snapshot and spending so far. What's left becomes **safe to spend per day**. If the month is overspent, it says so plainly.
- **Spending without the tedium (cheapest first):**
  1. **Bank CSV import (Starling / Monzo).** Monthly totals are worked out on the phone. Transfers, pots, savings and anything matching a recurring transfer are left out.
  2. **"Spent this week"** when you tick the weekly money check.
  3. **"Spent today"**, an optional field in the check-in.
- **Snapshot autofill:** a new monthly snapshot fills these fields, and each one says where it came from:
  - net income, from the payslip or the hours estimate
  - property contribution, from recurring property transfers
  - spending, from the bank import or check-ins
- **Privacy:**
  - everything stays in the browser's IndexedDB on your phone
  - nothing is uploaded
  - bank CSVs are read on the device and only monthly totals are kept
  - payslip figures are typed in (PDFs are never read)
  - backups you export include these figures, so store them privately

## 12. Assets, unlocks and analytics

### Work hours
- Log the hours you are **paid** for. If you'd rather log clock-in to clock-out, set your unpaid break under Money → Pay settings. It's taken off any shift over 6 hours, the UK legal break threshold.

### Assets that grow every month
- Every recurring transfer adds to the balance you choose:
  - Cyprus build → property equity
  - ISA or stocks → investments
  - pension → pension
  - savings → cash
  - bills → nothing
- **Your assets now** (Money) shows the latest snapshot plus every transfer since, so balances rise on each transfer date.
- **Asset mix by month** charts the history.
- **New monthly snapshots** fill in:
  - balances carried forward plus that month's transfers
  - "invested" and "property contributions" for the month
- **Workplace pension** and other salary-sacrifice transfers: tick "taken from salary" so they aren't taken off take-home a second time.
- **Market growth isn't guessed.** Update balances from your apps in the monthly snapshot to capture gains and falls in value.

### Habit unlocks (gamified)
- **Unlock progress:** a progress bar to the next level, using the same 3-week adherence rule as level-ups.
- **Locked habits by level:**
  - Level-unlock habits switch on automatically.
  - **Optional** science-based habits become *available to add*, so you stay under the habit cap:

| Level | Optional habit | Evidence |
|---|---|---|
| 2 | Caffeine cut-off (none after 2pm) | Drake et al. 2013 |
| 2 | Mindful news (one check after deep work) | Holman et al. 2014 |
| 3 | Zone 2 cardio | WHO; Mandsager et al. 2018 |
| 3 | Fermented food | Wastyk et al. 2021 |
| 4 | Time in nature | White et al. 2019 |
| 5 | Deliberate cold | Søberg et al. 2021 |

- **Mastery badges** use 30-day consistency: Bronze 70%, Silver 80%, Gold 90%.

### Health analytics and Career & development (Me)
- **Health analytics:**
  - 30-day stats compared with the 30 days before
  - sleep hours, wake time and regularity
  - energy, mood and stress
  - training, steps, health-habit adherence and sick days
- **Career & development:**
  - deep work by week and by weekday
  - 90-day goal pace
  - paid hours and take-home by week
  - reading
- **"What your data says":** your own comparisons, for example "Energy after 7h+ sleep: 2.4 vs 2.1". Each needs 5+ days on both sides, and they're relationships, not proof of cause.

### Dashboard: what's working · what's not
- Habits are compared over the last 2 weeks against the 2 weeks before:
  - **working:** 85% or more, or improving fast
  - **not working:** under 60%, or slipping, shown with a smaller version to try
- **Your clearest data-backed levers:** "keep doing", or "lever not pulled" when the helpful behaviour happens on less than half of days.
- **Needs 7+ check-ins** in the last 2 weeks, so unlogged days don't read as 0%.

### Fixes
- System-check alerts now have a one-tap button. For example, "Turn Plan tomorrow back on" restores the habit, checking the habit cap first.
- The "paused habit is helping you" alert no longer shows for a habit you removed on purpose. A removed Plan tomorrow is only flagged if your deep work actually drops.

## 13. Body composition, pension, budget and a simpler review

### Nutrition & body composition (Me → Nutrition & Body Comp)
- **Body stats:** enter sex, age and height. Body fat % is optional; with it, the lean-mass formula is used.
- **Maintenance calories:**
  - **Resting burn:** Mifflin-St Jeor, or Katch-McArdle when body fat is known.
  - **Formula:** resting burn × 1.15, plus steps (0.0005 kcal × kg per step), plus training (net 4 METs × your sessions).
  - **Your own data:** once 4 weeks of food logs and weigh-ins exist, the burn they measure is blended in at 70%.
- **Phases and targets:**

| Phase | Calories | Protein | Weekly weight change |
|---|---|---|---|
| Cut | −20% (−300 to −750) | 2.0–2.4 g/kg | −0.4% to −1% |
| Recomp | −5% (0 to −250) | 2.0–2.4 g/kg | −0.25% to +0.1% |
| Clean bulk | +10% (+200 to +400) | 1.8–2.2 g/kg | +0.1% to +0.5% |
| Maintain | 0 | 1.8–2.0 g/kg | ±0.2% |

- **Fat and carbs:** fat is 25–28% of calories, and never below 0.6–0.7 g/kg. Carbs fill the rest.
- **Your own macros:** a toggle sets calories, protein and fat yourself; carbs are calculated from what's left.
- **Starting a phase:**
  - sets the protein habit's g/kg
  - sets the calorie target, if the calorie habit is unlocked
  - records the previous phase in your history
- **Progress:**
  - 7-day average weight against the target path
  - weekly rate as a % of bodyweight
  - calories and protein against target
  - training frequency and strength trend
- **Adjustments:** a suggested ±100–150 kcal change, offered only after 2 weeks. It isn't offered when you're simply eating off target, so the target never moves just because intake didn't hit it.

### Workplace pension
- **Your pension % comes off gross before take-home.** Set it, plus any employer %, in Pay settings.
- **Take-home estimate:** before you add a payslip, take-home is estimated from:
  - UK 2025/26 income tax (the pension reduces taxable pay)
  - NI
  - your student loan plan, if set
- **Pension pot:** your contribution plus your employer's is added to the pot on each payday.
- **Double-count warning:** if a recurring pension transfer would count the same money twice, Pay settings offers to remove it.

### Budget vs actual
- **Actual spending:** what you track in check-ins (daily "spent today" plus weekly totals), compared with the snapshot's **Spending budget**. If no budget is set, essential spending is used.
- **Pace:** budget to date, projected month-end (from tracked days only) and the variance.
- **Month plan:** take-home, minus recurring transfers, minus the higher of budget and actual.
  - Any **surplus moves into Cash** at month end.
  - A **shortfall comes out of Cash**.
- **Bank statements:** when a statement is imported for a month, you're asked whether to replace the tracked figure with the bank's actual spending.

### Weekly review
- **Three steps:**
  1. **Your week:** score, what went well, what held you back, what to do next.
  2. **Reflect:** three one-line answers, all optional.
  3. **Plan next week:** one mode picker, work hours, stress, the ONE priority and an optional level change, with **one Save**.
- **Folded away:** the separate Quick review is gone. The full analysis sits below in collapsible sections.
- **Renames:**
  - "High-Performance" mode is now **Optimal** everywhere.
  - Level 5 is now called **Peak**, so it isn't confused with the mode.

## 14. Roadmap, focus and money fixes (December 2026)

### Life roadmap → goal tree
- **The tree follows the 2026–2036 roadmap:**
  - **Destination (~2036)**
  - **Phase 5 · Freedom (2033 onwards)**
  - **Phases 3–4 · Foundation & Build (2027–2033)**
  - **Phase 2 · Exit (to September 2027)**
  - **Phase 1 · Launch (to March 2027)**
  - then month and week
- **Goals carry:**
  - a target date, with the time left shown
  - **checkpoints** you can tick (overdue ones are flagged)
  - an optional tracker
- **New trackers:**
  - **tally counters** (job applications, Dad's accounts hours)
  - the number of checkpoints done
- **Installed automatically** if the tree was still the untouched starter tree. Otherwise, use "Use my life roadmap" on the Goal tree page.

### Signal over noise
- **Top 3 (dashboard):** three priorities for today, or for tomorrow in the evening. Each is tagged with a roadmap area, in the roadmap's priority order:
  1. Health
  2. Job search
  3. ACCA
  4. Cyprus
  5. Dad's accounts
  6. Freelance
  7. Practice
  - Setting tomorrow's Top 3 counts as **Plan tomorrow** automatically.
- **Roadmap counters:** one-tap +/− for job applications (5 a week), Dad's accounts (4 h a week) and freelance (a 10 h/month cap).
- **Dashboard order:**
  1. Top 3
  2. today's habits
  3. what's working / not
  4. level-up
  5. counters
  6. Phase 1 goals
  - goal areas, score trend and streaks fold into "More"
  - the GT3 RS teaser is gone from the dashboard; its 10-condition card on Money is folded

### One level-up card
- **One card:** it replaces the progression card, the unlock progress bar and the "Reach Level 2" goal, which said the same thing in different ways.
- **It shows:**
  - the rule
  - the last 3 qualifying weeks, each with its habits % and recovery, and why it does or doesn't qualify
  - this week so far
  - the earliest Sunday review that could offer the level-up, and the % each remaining week needs

### Money
- **Paid in arrears:**
  - payslips are filed under the month you were paid
  - each payday's pay is the payslip, or an estimate from the hours it pays for
  - pension is added on that payday from that pay
  - before this fix, December's income was estimated from December's hours
- **Fixed bills (direct debits):**
  - come off take-home automatically
  - are left out of bank-import spending
  - shouldn't be typed into the daily tracker
- **Variable budget:** a monthly budget for what you control (food, fuel, shopping), kept with a history. The daily and weekly tracker measures against it.
- **Projection:** what's spent so far plus a median tracked day for each day left, so one big shop isn't multiplied across the month.
- **Month plan:**
  - take-home − transfers (Cyprus) − fixed bills = **net income after fixed costs**
  - net income − max(variable budget, actual) = surplus to Cash, or a shortfall from Cash
- **Assets:** show the next pension contribution (you + employer) and its date.

### Workouts
- **Keep your place:** logging a set no longer loses your scroll position. A scroll guard undoes jumps you didn't make, and the keyboard's Next moves to the next box.
- **Minimise:** "App" in the workout header leaves the session running. A **Resume** bar shows on every screen until you finish.
- **Clean-up:**
  - "left running" now means idle time recorded before the first set or after the last
  - trimming fixes both ends, so the item clears
  - a genuinely long session, like boxing rounds through an evening, is no longer flagged forever

## 15. Logs and auto-ending workouts (late December 2026)
- **Top 3 removed from the dashboard:** it didn't help in practice. The code is kept to revisit later. The week's focus line stays.
- **Spending & work log** (Me, or the links on the Money tab). Two tabs, month by month.
  - **Spending:** every entry by date, both day amounts and week totals. Tap one to edit or delete it, or add one for any date (a second amount on the same day adds to it). Shows tracked total against the variable budget, and the bank total if imported.
  - **Work hours:** every day worked, with hours, rate multiplier and gross. Tap to edit hours or the 1.5×/2× rate, or remove the hours, or add a day. Shows hours, gross and estimated take-home for the month.
- **Days without a check-in:** an entry for such a day is saved as *log-only*. Habit scoring ignores it (it's not a logged or missed day), but pay, budget and analytics include it. A later check-in for that date keeps the values.
- **Forgotten workouts end themselves:**
  - after 60 minutes with no set logged
  - or once a session has run 200+ minutes and been idle for 20
  - the end time is set to 5 minutes after the last set; an empty session is discarded
  - checked every minute while the app is open and when you return to it, with a notice saying which workout was ended
