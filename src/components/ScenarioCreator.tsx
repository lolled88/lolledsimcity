'use client';

// ---------------------------------------------------------------------------
// Scenario Creator (WP-10, cap. 33): creazione di uno scenario a script.
// Cinque schede: Overview (nome, testo, scadenza, premio, medaglia,
// presentatore, testo dei risultati e goal classico), Script Editor (i tre
// script Add Goals, Add Ranks e Main con comandi descritti, rimozione e
// modello dei comandi), Manager (goal, news ticker, variabili, rank, dialog
// text e presentatori), Library (scenari pronti e scenari salvati dalla
// città) e Share code (import/export M3K1-S2-…). Lo scenario si prova con
// "Save to library" e "Start scenario"; City rivalida tutto e tiene lo stato
// dello script nel salvataggio della città.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { City } from '@/game/city';
import {
  DAYS_PER_MONTH, SCENARIOS, cleanScenarioDef, type ScenarioDef, type ScenarioGoal, type ScenarioMedal,
} from '@/game/scenarios';
import {
  SCRIPT_LIMITS, SCRIPT_NAME_LABEL, SCRIPT_NAMES, SCRIPT_PRIORITIES, SCRIPT_TEMPLATES,
  appendOp, cloneScript, describeScript, emptyScript, removeOpAt, scriptDialogs, scriptGoals, scriptRanks,
  scriptTickers, scriptVariables, validateScenarioScript,
  type ScenarioScript, type ScriptName, type ScriptPriority,
} from '@/game/scenarioScript';
import { decodeShare, encodeScenarioShare } from '@/game/share';

export interface ScenarioCreatorProps {
  city: City;
  onNotice: (msg: string) => void;
  /** avvia lo scenario appena creato (il genitore chiude la finestra e segna la città da salvare) */
  onStarted: (def: ScenarioDef) => void;
  onShare: (code: string, what: string) => void;
  /** notifica al genitore che la libreria della città è cambiata (salvataggio o rimozione) */
  onChange: () => void;
}

type Tab = 'overview' | 'script' | 'managers' | 'library' | 'code';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'script', label: 'Script Editor' },
  { id: 'managers', label: 'Managers' },
  { id: 'library', label: 'Library' },
  { id: 'code', label: 'Share code' },
];

const GOALS: { id: ScenarioGoal; label: string }[] = [
  { id: 'population', label: 'Population' },
  { id: 'jobs', label: 'Jobs' },
  { id: 'approval', label: 'Approval' },
  { id: 'funds', label: 'Funds (§)' },
  { id: 'clean', label: 'Clean and green (approval, pollution ≤ 30%)' },
  { id: 'landvalue', label: 'Land value' },
  { id: 'education', label: 'Education' },
  { id: 'health', label: 'Life expectancy' },
  { id: 'aura', label: 'Neighborhood aura' },
];

const PRIORITY_LABEL: Record<ScriptPriority, string> = {
  critical: 'Critical (emergency, orange-red)',
  notable: 'Notable (status, yellow)',
  trivial: 'Trivial (info, orange)',
};

const INPUT = 'w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500';
const LABEL = 'mb-0.5 block text-[10px] font-semibold text-[#3a4a78]';
const BUTTON = 'rounded border border-[#7f95d4] bg-white/70 px-2 py-1 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white';
const GOLD = 'rounded border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] px-2.5 py-1 text-[10px] font-bold text-[#3a2808] transition hover:from-[#ffec9e]';

/** Id di libreria unico per un nuovo scenario (cs_nome, ricavato dal nome). */
function libraryIdFor(city: City, name: string, current: string | null): string {
  if (current) return current;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 18) || 'scenario';
  const base = `cs_${slug}`;
  let id = base;
  let n = 2;
  while (city.scenarioLibrary.some((d) => d.id === id)) {
    id = `${base.slice(0, 21)}_${n}`;
    n++;
  }
  return id.slice(0, 24);
}

export default function ScenarioCreator({ city, onNotice, onStarted, onShare, onChange }: ScenarioCreatorProps) {
  const [tab, setTab] = useState<Tab>('overview');
  // campi dello scenario
  const [name, setName] = useState('My Scripted Scenario');
  const [brief, setBrief] = useState('');
  const [goal, setGoal] = useState<ScenarioGoal>('population');
  const [target, setTarget] = useState(4000);
  const [months, setMonths] = useState(48);
  const [reward, setReward] = useState(5000);
  const [medal, setMedal] = useState<ScenarioMedal>('bronze');
  const [presenter, setPresenter] = useState('Advisor');
  const [resultsText, setResultsText] = useState('');
  // script: i tre elenchi di comandi
  const [script, setScript] = useState<ScenarioScript>(() => emptyScript());
  const [scriptName, setScriptName] = useState<ScriptName>('main');
  const [templateId, setTemplateId] = useState(SCRIPT_TEMPLATES[0]?.id ?? 'set');
  // libreria e codice di condivisione
  const [libId, setLibId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  // campi rapidi dei manager
  const [goalText, setGoalText] = useState('Reach the target');
  const [goalTarget, setGoalTarget] = useState(50);
  const [tickerText, setTickerText] = useState('News from the scenario');
  const [tickerPriority, setTickerPriority] = useState<ScriptPriority>('notable');
  const [tickerMax, setTickerMax] = useState(1);
  const [varName, setVarName] = useState('score');
  const [varValue, setVarValue] = useState(0);
  const [rankName, setRankName] = useState('City Planner');
  const [rankText, setRankText] = useState('Reached the goal');
  const [dialogText, setDialogText] = useState('Welcome, mayor.');
  const [dialogPresenter, setDialogPresenter] = useState('Advisor');

  // valori derivati dallo script (manager, editor e validazione)
  const validation = validateScenarioScript(script);
  const rows = describeScript(script, scriptName);
  const goals = scriptGoals(script);
  const tickers = scriptTickers(script);
  const vars = scriptVariables(script);
  const ranks = scriptRanks(script);
  const dialogs = scriptDialogs(script);
  const hasOps = script.addGoals.length + script.addRanks.length + script.main.length > 0;
  const scriptFull = script[scriptName].length >= SCRIPT_LIMITS.ops;
  const presenters = [...new Set([presenter, ...dialogs.map((d) => d.presenter)].map((p) => p.trim()).filter(Boolean))];
  const templateGroups = [...new Set(SCRIPT_TEMPLATES.map((t) => t.group))];
  const selectedTemplate = SCRIPT_TEMPLATES.find((t) => t.id === templateId) ?? SCRIPT_TEMPLATES[0];
  const activeScript = city.scenarioInfo();

  const buildDef = (id: string): ScenarioDef => ({
    id,
    name: name.trim(),
    brief: brief.trim() || `Reach ${Math.max(1, Math.round(target)).toLocaleString('en-US')} before the deadline.`,
    goal,
    target: Math.max(1, Math.round(target)),
    months: Math.max(1, Math.min(240, Math.round(months))),
    reward: Math.max(0, Math.min(100000, Math.round(reward))),
    medal,
    ...(presenter.trim() ? { presenter: presenter.trim().slice(0, 30) } : {}),
    ...(resultsText.trim() ? { resultsText: resultsText.trim().slice(0,160) } : {}),
    ...(hasOps ? { script: cloneScript(script) } : {}),
  });

  const loadDef = (def: ScenarioDef, libraryEntry: string | null) => {
    setName(def.name);
    setBrief(def.brief);
    setGoal(def.goal);
    setTarget(def.target);
    setMonths(def.months);
    setReward(def.reward);
    setMedal(def.medal);
    setPresenter(def.presenter ?? 'Advisor');
    setResultsText(def.resultsText ?? '');
    setScript(def.script ? cloneScript(def.script) : emptyScript());
    setLibId(libraryEntry);
    setTab('overview');
  };

  const addTemplate = () => {
    if (!selectedTemplate) return;
    if (scriptFull) {
      onNotice(`${SCRIPT_NAME_LABEL[scriptName]} is full (${SCRIPT_LIMITS.ops} commands): remove one first.`);
      return;
    }
    const op = selectedTemplate.make ? selectedTemplate.make() : selectedTemplate.op;
    if (!op) return;
    setScript(appendOp(script, scriptName, op));
  };

  const appendOpKeepTitle = (target: ScriptName, title: string, next: ScenarioScript) => {
    if (script[target].length >= SCRIPT_LIMITS.ops) {
      onNotice(`${SCRIPT_NAME_LABEL[target]} is full (${SCRIPT_LIMITS.ops} commands): remove one first.`);
      return;
    }
    setScript(next);
    onNotice(`${title} added to ${SCRIPT_NAME_LABEL[target]}.`);
  };

  const importCode = () => {
    const item = decodeShare(code);
    if (!item || item.kind !== 'scenario') {
      onNotice('Invalid scenario code.');
      return;
    }
    const d = item.data;
    const v = d.script !== undefined ? validateScenarioScript(d.script) : null;
    setName(typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 40) : 'Shared Scenario');
    setBrief(typeof d.brief === 'string' ? d.brief.slice(0, 160) : '');
    setGoal(GOALS.some((g) => g.id === d.goal) ? (d.goal as ScenarioGoal) : 'population');
    setTarget(Number.isFinite(d.target) && (d.target as number) > 0 ? Math.round(d.target as number) : 1000);
    setMonths(Number.isFinite(d.months) ? Math.max(1, Math.min(240, Math.round(d.months as number))) : 48);
    setReward(Number.isFinite(d.reward) ? Math.max(0, Math.min(100000, Math.round(d.reward as number))) : 5000);
    setMedal(d.medal === 'gold' || d.medal === 'silver' ? d.medal : 'bronze');
    setPresenter(typeof d.presenter === 'string' && d.presenter.trim() ? d.presenter.trim().slice(0, 30) : 'Advisor');
    setResultsText(typeof d.resultsText === 'string' ? d.resultsText.slice(0, 160) : '');
    setScript(v ? v.script : emptyScript());
    setLibId(null);
    setCode('');
    setTab('script');
    onNotice(v && !v.ok ? 'Scenario imported: the script has errors to fix.' : 'Scenario imported: check it and press Start scenario.');
  };

  const saveLibrary = () => {
    const id = libraryIdFor(city, name, libId);
    const res = city.saveScenarioToLibrary(buildDef(id));
    if (!res.ok) {
      onNotice(res.message ?? 'Could not save the scenario.');
      return;
    }
    setLibId(res.id ?? id);
    onChange();
    onNotice(`Scenario saved to the city library: ${name.trim() || 'Scenario'}.`);
  };

  const startScenario = () => {
    if (!validation.ok) {
      setTab('script');
      onNotice('The script has errors: fix them before starting the scenario.');
      return;
    }
    const def = buildDef(libId ?? 'custom');
    if (!city.startCustomScenario(def)) {
      setTab('overview');
      onNotice('Check the scenario values: name, target, months and reward must be valid.');
      return;
    }
    onChange();
    onNotice(`Scenario started: ${city.scenario?.custom?.name ?? def.name}.`);
    const started = city.scenario?.custom;
    if (started) onStarted(started);
  };

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex flex-wrap gap-1 border-b border-[#9fb0e0] pb-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={`rounded border px-2 py-1 text-[10px] font-semibold transition ${tab === t.id ? 'border-[#2b5f8f] bg-[#2b5f8f] text-white' : 'border-[#9fb0e0] bg-white/60 text-[#1b2852] hover:bg-white'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="mt-2 space-y-2">
          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Scenario</div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[11px]">
              <label className="col-span-2 block">
                <span className={LABEL}>Name (2-40 characters)</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={INPUT} />
              </label>
              <label className="col-span-2 block">
                <span className={LABEL}>Brief (shown in the scenario panel)</span>
                <input value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={160} placeholder="Reach the goal before the deadline." className={INPUT} />
              </label>
              <label className="block">
                <span className={LABEL}>Deadline (months, {DAYS_PER_MONTH} days each)</span>
                <input type="number" min={1} max={240} value={months} onChange={(e) => setMonths(Number(e.target.value))} className={INPUT} />
              </label>
              <label className="block">
                <span className={LABEL}>Reward (§)</span>
                <input type="number" min={0} max={100000} value={reward} onChange={(e) => setReward(Number(e.target.value))} className={INPUT} />
              </label>
              <label className="block">
                <span className={LABEL}>Medal</span>
                <select value={medal} onChange={(e) => setMedal(e.target.value as ScenarioMedal)} className={INPUT}>
                  <option value="bronze">Bronze</option>
                  <option value="silver">Silver</option>
                  <option value="gold">Gold</option>
                </select>
              </label>
              <label className="block">
                <span className={LABEL}>Presenter (advisor window)</span>
                <input value={presenter} onChange={(e) => setPresenter(e.target.value)} maxLength={30} className={INPUT} />
              </label>
              <label className="col-span-2 block">
                <span className={LABEL}>Results text (shown when the scenario ends)</span>
                <input value={resultsText} onChange={(e) => setResultsText(e.target.value)} maxLength={160} placeholder="The city reached the goal." className={INPUT} />
              </label>
            </div>
          </div>
          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Classic goal (used when the script is empty)</div>
            <p className="mt-0.5 text-[10px] leading-snug text-[#4a5a84]">
              A scenario with commands in Add Goals, Add Ranks or Main runs the script and ignores this goal;
              with an empty script it is a simple goal and target scenario.
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[11px]">
              <label className="col-span-2 block">
                <span className={LABEL}>Goal</span>
                <select value={goal} onChange={(e) => setGoal(e.target.value as ScenarioGoal)} className={INPUT}>
                  {GOALS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                </select>
              </label>
              <label className="block">
                <span className={LABEL}>Target</span>
                <input type="number" min={1} value={target} onChange={(e) => setTarget(Number(e.target.value))} className={INPUT} />
              </label>
              <div className="flex items-end">
                <span className={`w-full rounded px-2 py-1 text-[10px] font-semibold ${hasOps ? 'bg-[#2b5f8f]/15 text-[#1b2852]' : 'bg-amber-100 text-[#6a4a10]'}`}>
                  {hasOps
                    ? `Script mode: ${scriptGoals(script).length} goal(s), ${script.main.length} daily command(s)`
                    : 'Simple mode: no script commands yet'}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button onClick={saveLibrary} className={BUTTON}>💾 Save to city library</button>
            <button onClick={startScenario} className={GOLD}>▶ Start scenario</button>
            {libId && <span className="text-[10px] text-[#4a5a84]">Library id: {libId}</span>}
            {activeScript && (
              <span className="text-[10px] text-[#4a5a84]">
                Active scenario: {activeScript.def.name} ({activeScript.def.script ? 'script' : 'simple goal'})
              </span>
            )}
          </div>
        </div>
      )}

      {tab === 'script' && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {SCRIPT_NAMES.map((n) => (
              <button
                key={n}
                onClick={() => setScriptName(n)}
                className={`rounded border px-2 py-1 text-[10px] font-semibold transition ${scriptName === n ? 'border-[#2b5f8f] bg-[#2b5f8f] text-white' : 'border-[#9fb0e0] bg-white/60 text-[#1b2852] hover:bg-white'}`}
              >
                {SCRIPT_NAME_LABEL[n]} ({script[n].length})
              </button>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-[#4a5a84]">
            Add Goals and Add Ranks run once when the scenario starts; Main runs every simulated day.
            Pick a command, choose the script and press Add: each command runs with the example values shown in its description.
          </p>
          <div className="flex flex-wrap items-end gap-1.5">
            <label className="min-w-0 flex-1">
              <span className={LABEL}>Command</span>
              <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={INPUT}>
                {templateGroups.map((g) => (
                  <optgroup key={g} label={g}>
                    {SCRIPT_TEMPLATES.filter((t) => t.group === g).map((t) => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <button onClick={addTemplate} disabled={scriptFull} className={`${GOLD} disabled:opacity-50`}>＋ Add command</button>
          </div>
          {selectedTemplate?.op && (
            <div className="rounded border border-[#c8d6f0] bg-white/60 px-2 py-1 text-[10px] text-[#4a5a84]">
              Example: {describeScript({ addGoals: [], addRanks: [], main: [selectedTemplate.op] }, 'main')[0]?.text ?? ''}
            </div>
          )}
          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">
              <span>{SCRIPT_NAME_LABEL[scriptName]}</span>
              <span>{script[scriptName].length} / {SCRIPT_LIMITS.ops}</span>
            </div>
            {rows.length === 0 ? (
              <div className="rounded border border-dashed border-[#9fb0e0] px-2 py-2 text-center text-[10px] text-[#4a5a84]">
                No commands yet: add one from the list above.
              </div>
            ) : (
              <div className="space-y-0.5">
                {rows.map((r) => (
                  <div
                    key={r.path}
                    className="flex items-center gap-1.5 rounded bg-white/70 px-1.5 py-1 text-[11px] text-[#17244c]"
                    style={{ marginLeft: r.depth * 14 }}
                  >
                    <span className={`min-w-0 flex-1 break-words ${r.text === 'else' ? 'font-bold text-[#6a4a10]' : ''}`}>{r.text}</span>
                    {r.text !== 'else' && (
                      <button
                        onClick={() => setScript(removeOpAt(script, r.path))}
                        aria-label={`Remove command ${r.text}`}
                        title="Remove command"
                        className="shrink-0 rounded border border-[#c07a7a] bg-[#ffe2e2] px-1.5 text-[10px] font-bold text-[#6a1e1e] transition hover:bg-[#ffd0d0]"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className={`rounded border px-2 py-1.5 text-[10px] ${validation.ok ? 'border-emerald-400 bg-emerald-50 text-emerald-800' : 'border-rose-400 bg-rose-50 text-rose-800'}`}>
            {validation.ok ? (
              <span>✓ Script is valid: {script.addGoals.length + script.addRanks.length + script.main.length} command(s) in {hasOps ? 'script' : 'simple'} mode.</span>
            ) : (
              <div>
                <div className="font-bold">Script errors ({validation.errors.length})</div>
                <ul className="mt-0.5 list-disc pl-4">
                  {validation.errors.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'managers' && (
        <div className="mt-2 space-y-2">
          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Goals ({goals.length} / {SCRIPT_LIMITS.goals})</div>
            <p className="mt-0.5 text-[10px] leading-snug text-[#4a5a84]">
              Goals are added by Add Goal commands in Add Goals (or in Main): each one is a line in the scenario checklist.
            </p>
            <div className="mt-1.5 max-h-24 space-y-1 overflow-y-auto">
              {goals.length === 0 && <div className="text-[10px] text-[#4a5a84]">No goals yet.</div>}
              {goals.map((g, i) => (
                <div key={`${g.id}:${i}`} className="rounded bg-white/70 px-2 py-1 text-[10px] text-[#17244c]">
                  <span className="font-bold">{g.id}</span> · {g.text} · target {typeof g.target === 'number' ? g.target.toLocaleString('en-US') : `$${g.target.v}`}
                </div>
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-3 items-end gap-1.5 text-[11px]">
              <label className="col-span-2 block">
                <span className={LABEL}>Goal text</span>
                <input value={goalText} onChange={(e) => setGoalText(e.target.value)} maxLength={80} className={INPUT} />
              </label>
              <label className="block">
                <span className={LABEL}>Target</span>
                <input type="number" value={goalTarget} onChange={(e) => setGoalTarget(Number(e.target.value))} className={INPUT} />
              </label>
            </div>
            <button
              onClick={() => {
                if (goals.length >= SCRIPT_LIMITS.goals) { onNotice(`At most ${SCRIPT_LIMITS.goals} goals per scenario.`); return; }
                const taken = new Set(goals.map((g) => g.id));
                let id = 'goal';
                let n = 2;
                while (taken.has(id)) { id = `goal${n}`; n++; }
                appendOpKeepTitle('addGoals', `Goal "${goalText.trim() || id}"`, appendOp(script, 'addGoals', {
                  op: 'goalAdd', id, text: goalText.trim() || 'Reach the goal', target: Math.round(goalTarget),
                }));
              }}
              className={`${BUTTON} mt-1.5`}
            >
              ＋ Add goal (Add Goals)
            </button>
          </div>

          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">News Tickers ({tickers.length} / {SCRIPT_LIMITS.tickers})</div>
            <div className="mt-1.5 max-h-24 space-y-1 overflow-y-auto">
              {tickers.length === 0 && <div className="text-[10px] text-[#4a5a84]">No news tickers yet.</div>}
              {tickers.map((t, i) => (
                <div key={`${t.text}:${i}`} className="rounded bg-white/70 px-2 py-1 text-[10px] text-[#17244c]">
                  <span className="font-bold uppercase">{t.priority}</span> · {t.text} (max {t.max})
                </div>
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[11px]">
              <label className="col-span-3 block">
                <span className={LABEL}>Ticker text</span>
                <input value={tickerText} onChange={(e) => setTickerText(e.target.value)} maxLength={120} className={INPUT} />
              </label>
              <label className="col-span-2 block">
                <span className={LABEL}>Priority</span>
                <select value={tickerPriority} onChange={(e) => setTickerPriority(e.target.value as ScriptPriority)} className={INPUT}>
                  {SCRIPT_PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
                </select>
              </label>
              <label className="block">
                <span className={LABEL}>Max repeats</span>
                <input type="number" min={1} max={99} value={tickerMax} onChange={(e) => setTickerMax(Number(e.target.value))} className={INPUT} />
              </label>
            </div>
            <button
              onClick={() => {
                if (tickers.length >= SCRIPT_LIMITS.tickers) { onNotice(`At most ${SCRIPT_LIMITS.tickers} news tickers per scenario.`); return; }
                appendOpKeepTitle('main', 'News ticker', appendOp(script, 'main', {
                  op: 'ticker', text: tickerText.trim() || 'News from the scenario', priority: tickerPriority,
                  max: Math.max(1, Math.min(99, Math.round(tickerMax))),
                }));
              }}
              className={`${BUTTON} mt-1.5`}
            >
              ＋ Add ticker (Main)
            </button>
          </div>

          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Variables ({vars.length} / {SCRIPT_LIMITS.vars})</div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {vars.length === 0 && <div className="text-[10px] text-[#4a5a84]">No variables yet: they are created by Set, Add, Get and the other commands.</div>}
              {vars.map((v) => (
                <span key={v} className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] text-[#17244c]">${v}</span>
              ))}
            </div>
            <div className="mt-1.5 flex items-end gap-1.5 text-[11px]">
              <label className="min-w-0 flex-1">
                <span className={LABEL}>Variable name</span>
                <input value={varName} onChange={(e) => setVarName(e.target.value)} maxLength={16} className={INPUT} />
              </label>
              <label className="w-24">
                <span className={LABEL}>Value</span>
                <input type="number" value={varValue} onChange={(e) => setVarValue(Number(e.target.value))} className={INPUT} />
              </label>
              <button
                onClick={() => {
                  const v = varName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
                  if (!/^[a-z][a-zA-Z0-9_]{0,15}$/.test(v)) {
                    onNotice('Variable names start with a lowercase letter and use letters, digits and _ (max 16).');
                    return;
                  }
                  appendOpKeepTitle('main', `Set $${v}`, appendOp(script, 'main', { op: 'set', v, value: Math.round(varValue) }));
                }}
                className={BUTTON}
              >
                ＋ Set variable
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Ranks ({ranks.length} / {SCRIPT_LIMITS.ranks})</div>
            <div className="mt-1.5 max-h-24 space-y-1 overflow-y-auto">
              {ranks.length === 0 && <div className="text-[10px] text-[#4a5a84]">No ranks yet: Add Rank commands go in Add Ranks.</div>}
              {ranks.map((k, i) => (
                <div key={`${k.name}:${i}`} className="rounded bg-white/70 px-2 py-1 text-[10px] text-[#17244c]">
                  <span className="font-bold">{k.name}</span> · {k.text}
                </div>
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[11px]">
              <label className="block">
                <span className={LABEL}>Rank name</span>
                <input value={rankName} onChange={(e) => setRankName(e.target.value)} maxLength={30} className={INPUT} />
              </label>
              <label className="block">
                <span className={LABEL}>Rank text</span>
                <input value={rankText} onChange={(e) => setRankText(e.target.value)} maxLength={120} className={INPUT} />
              </label>
            </div>
            <button
              onClick={() => {
                if (ranks.length >= SCRIPT_LIMITS.ranks) { onNotice(`At most ${SCRIPT_LIMITS.ranks} ranks per scenario.`); return; }
                appendOpKeepTitle('addRanks', `Rank "${rankName.trim() || 'Rank'}"`, appendOp(script, 'addRanks', {
                  op: 'rankAdd', name: rankName.trim() || 'Rank', text: rankText.trim(),
                }));
              }}
              className={`${BUTTON} mt-1.5`}
            >
              ＋ Add rank (Add Ranks)
            </button>
          </div>

          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Dialog Text ({dialogs.length}) and Presenters</div>
            <div className="mt-1.5 max-h-24 space-y-1 overflow-y-auto">
              {dialogs.length === 0 && <div className="text-[10px] text-[#4a5a84]">No dialog texts yet: Make Dialog Text commands go in Main.</div>}
              {dialogs.map((d, i) => (
                <div key={`${d.text}:${i}`} className="rounded bg-white/70 px-2 py-1 text-[10px] text-[#17244c]">
                  <span className="font-bold">{d.presenter}</span>: {d.text}
                </div>
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[11px]">
              <label className="col-span-2 block">
                <span className={LABEL}>Dialog text</span>
                <input value={dialogText} onChange={(e) => setDialogText(e.target.value)} maxLength={240} className={INPUT} />
              </label>
              <label className="block">
                <span className={LABEL}>Presenter</span>
                <input value={dialogPresenter} onChange={(e) => setDialogPresenter(e.target.value)} maxLength={30} className={INPUT} />
              </label>
            </div>
            <button
              onClick={() => {
                appendOpKeepTitle('main', 'Dialog text', appendOp(script, 'main', {
                  op: 'dialog', text: dialogText.trim() || 'Hello.', presenter: dialogPresenter.trim() || undefined,
                }));
              }}
              className={`${BUTTON} mt-1.5`}
            >
              ＋ Add dialog text (Main)
            </button>
            <div className="mt-2 text-[10px] text-[#4a5a84]">
              Presenters in this scenario: {presenters.length ? presenters.join(', ') : 'none yet'}.
              {" "}The advisor window shows the presenter written in the command, or the scenario presenter in Overview.
            </div>
          </div>
        </div>
      )}

      {tab === 'library' && (
        <div className="mt-2 space-y-2">
          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Built-in scenarios</div>
            <p className="mt-0.5 text-[10px] leading-snug text-[#4a5a84]">
              Load one into the editor to see its script, change the values or save it into the city library.
            </p>
            <div className="mt-1.5 max-h-44 space-y-1 overflow-y-auto">
              {SCENARIOS.map((def) => (
                <div key={def.id} className="flex items-center justify-between gap-2 rounded bg-white/70 px-2 py-1">
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-bold text-[#17244c]">
                      {def.name} {def.script ? <span className="ml-1 rounded bg-[#2b5f8f] px-1 text-[9px] font-bold uppercase text-white">Script</span> : null}
                    </div>
                    <div className="truncate text-[10px] text-[#4a5a84]">{def.brief}</div>
                  </div>
                  <button onClick={() => loadDef(def, null)} className={`${BUTTON} shrink-0`}>Load</button>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Your scenarios ({city.scenarioLibrary.length} / 8)</div>
            <p className="mt-0.5 text-[10px] leading-snug text-[#4a5a84]">
              Scenarios saved in this city: they stay in the city save file and can be started, shared or removed at any time.
            </p>
            <div className="mt-1.5 space-y-1">
              {city.scenarioLibrary.length === 0 && (
                <div className="rounded border border-dashed border-[#9fb0e0] px-2 py-2 text-center text-[10px] text-[#4a5a84]">
                  No saved scenarios yet: build one and press Save to city library.
                </div>
              )}
              {city.scenarioLibrary.map((def) => (
                <div key={def.id} className="flex items-center justify-between gap-2 rounded bg-white/70 px-2 py-1">
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-bold text-[#17244c]">
                      {def.name} {def.script ? <span className="ml-1 rounded bg-[#2b5f8f] px-1 text-[9px] font-bold uppercase text-white">Script</span> : null}
                    </div>
                    <div className="truncate text-[10px] text-[#4a5a84]">
                      {def.months} months · reward § {def.reward.toLocaleString('en-US')} · {def.id}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button onClick={() => loadDef(def, def.id)} className={BUTTON}>Load</button>
                    <button
                      onClick={() => {
                        if (!city.removeScenarioFromLibrary(def.id)) return;
                        if (libId === def.id) setLibId(null);
                        onChange();
                        onNotice(`Removed from the city library: ${def.name}.`);
                      }}
                      className="rounded border border-[#c07a7a] bg-[#ffe2e2] px-2 py-1 text-[10px] font-semibold text-[#6a1e1e] transition hover:bg-[#ffd0d0]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'code' && (
        <div className="mt-2 space-y-2">
          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <div className="text-xs font-bold text-[#142040]">Share code (M3K1-S2-…)</div>
            <p className="mt-0.5 text-[10px] leading-snug text-[#4a5a84]">
              Copy the code of the scenario in the editor and send it to other mayors: scripted scenarios use M3K1-S2-…,
              simple ones M3K1-S-…. Paste a code below to load it into the editor.
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => {
                  if (!validation.ok) {
                    setTab('script');
                    onNotice('The script has errors: fix them before copying the code.');
                    return;
                  }
                  const clean = cleanScenarioDef(buildDef(libId ?? 'custom'));
                  if (!clean.ok || !clean.def) { onNotice(clean.message ?? 'Check the scenario values before copying the code.'); return; }
                  onShare(encodeScenarioShare(clean.def), 'Scenario');
                }}
                className={GOLD}
              >
                🔗 Copy scenario code
              </button>
              <span className="text-[10px] text-[#4a5a84]">
                {hasOps ? 'Scripted scenario: the code starts with M3K1-S2-.' : 'Simple scenario: the code starts with M3K1-S-.'}
              </span>
            </div>
          </div>
          <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
            <label className="block">
              <span className={LABEL}>Paste a scenario code</span>
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                rows={3}
                placeholder="M3K1-S2-… or M3K1-S-…"
                className={`${INPUT} font-mono text-[10px]`}
              />
            </label>
            <button onClick={importCode} className={`${GOLD} mt-1.5`}>Import code</button>
          </div>
        </div>
      )}
    </div>
  );
}
