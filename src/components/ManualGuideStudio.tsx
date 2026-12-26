import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Copy,
  Check,
  PlayCircle,
  AlertTriangle,
  Scale,
  BookOpen,
  FileCode2,
  Sparkles,
  UploadCloud,
  RotateCcw,
  ShieldCheck,
  TreePine,
  Droplets,
  Ruler,
  MapPin,
  Waves,
  Train,
  Zap,
  XCircle,
  Info,
} from 'lucide-react';
import {
  MANUAL_20_VIDEO_STEPS,
  ManualVideoStep,
  getYoutubeStepUrl,
} from '../rules/manual20StepsVideo';
import {
  BUILDING_RULES_2019_REFERENCE,
  MAJOR_KERALA_DISTANCE_TABLE,
  BuildingRulesInput,
  OhelVoltageClass,
  calculateBuildingRules2019,
} from '../rules/buildingRules2019';
import { askKsmartCopilot } from '../services/groqAi';
import { ProjectIntake, StoredSampleBlueprint } from '../types/ksmart';
import { generateAutoLispPatch } from '../engines/cadFixExporter';
import { AiFormattedResponse } from './AiFormattedResponse';

interface ManualGuideStudioProps {
  initialTab: 'STEPS' | 'RULES_2019';
  intake: ProjectIntake;
  activeSample: StoredSampleBlueprint | null;
  completedSteps: number[];
  onToggleStepComplete: (stepNum: number) => void;
  onResetProgress: () => void;
  onGoHome: () => void;
  onSwitchToChecker: () => void;
  onToast: (msg: string) => void;
}

const DEFAULT_RULE_INPUT: BuildingRulesInput = {
  codebook: 'KMBR_2019',
  occupancy: 'A1_RESIDENTIAL',
  plotAreaValue: 5.5,
  plotAreaUnit: 'CENT',
  proposedCoveredSqm: 110,
  proposedTotalBuiltUpSqm: 195,
  deductibleVerandahBalconySqm: 18,
  fullDeductionPorchEtcSqm: 16,
  storeys: 2,
  buildingHeightM: 6.8,
  roadClass: 'UNNOTIFIED_LT_6M',
  roadWidthM: 3.6,
  excavationMoreThan15m: false,
  ownerHasNoOtherLand: false,
  location: {
    nearSeaOrBackwater: false,
    seaDistanceM: 350,
    nearForestOrWildlife: false,
    nearRailwayTrack: false,
    railwayDistanceM: 45,
    inPaddyWetlandDataBank: false,
    inWayanadOrIdukkiHazard: false,
    ohelVoltage: 'NONE',
    hasExistingWellNearby: true,
    wellToSepticDistanceM: 8.0,
    septicToBoundaryDistanceM: 1.5,
  },
};

const ACI_SWATCH: Record<number, string> = {
  1: '#f43f5e',
  2: '#facc15',
  3: '#34d399',
  4: '#22d3ee',
  5: '#60a5fa',
  6: '#e879f9',
  7: '#e2e8f0',
  8: '#94a3b8',
  25: '#fb923c',
  30: '#f59e0b',
};

const PHASE_META: Record<
  ManualVideoStep['phase'],
  { label: string; color: string; pill: string }
> = {
  SETUP_SHEETS: {
    label: 'Phase 1 • Setup & Sheets',
    color: 'text-cyan-300',
    pill: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  SITE_PLAN: {
    label: 'Phase 2 • Site Plan',
    color: 'text-emerald-300',
    pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  FLOOR_PLANS: {
    label: 'Phase 3 • Floor Plans',
    color: 'text-champagne',
    pill: 'bg-champagne/15 text-champagne border-champagne/30',
  },
  SECTION_UPLOAD: {
    label: 'Phase 4 • Section & Upload',
    color: 'text-violet-300',
    pill: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  },
};

export const ManualGuideStudio: React.FC<ManualGuideStudioProps> = ({
  initialTab,
  intake,
  activeSample,
  completedSteps,
  onToggleStepComplete,
  onResetProgress,
  onGoHome,
  onSwitchToChecker,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'STEPS' | 'RULES_2019'>(initialTab);
  const [phaseFilter, setPhaseFilter] = useState<'ALL' | ManualVideoStep['phase']>('ALL');
  const [selectedStepNum, setSelectedStepNum] = useState<number>(1);
  const [checkedSubItems, setCheckedSubItems] = useState<Record<string, boolean>>({});
  const [copiedCmd, setCopiedCmd] = useState<string>('');
  const [aiHelp, setAiHelp] = useState<{ text: string; model?: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const [ruleInput, setRuleInput] = useState<BuildingRulesInput>(DEFAULT_RULE_INPUT);
  const ruleCalc = useMemo(() => calculateBuildingRules2019(ruleInput), [ruleInput]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setAiHelp(null);
  }, [selectedStepNum]);

  const filteredSteps = MANUAL_20_VIDEO_STEPS.filter(
    (s) => phaseFilter === 'ALL' || s.phase === phaseFilter
  );

  const currentStep =
    MANUAL_20_VIDEO_STEPS.find((s) => s.stepNumber === selectedStepNum) ||
    MANUAL_20_VIDEO_STEPS[0];

  const completedSet = new Set(completedSteps);
  const progressPct = Math.round((completedSteps.length / MANUAL_20_VIDEO_STEPS.length) * 100);

  const copyCommand = (cmd: string) => {
    navigator.clipboard?.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(''), 1500);
  };

  const handleDownloadStarterLsp = () => {
    const content = generateAutoLispPatch(intake, {} as any, activeSample);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ksmart_manual_starter.lsp';
    a.click();
    URL.revokeObjectURL(url);
    onToast('Downloaded ksmart_manual_starter.lsp — Run APPLOAD -> KSMARTFIX in AutoCAD!');
  };

  const handleAskAiForStep = async () => {
    setAiLoading(true);
    try {
      const q = `I am doing Step ${currentStep.code} (${currentStep.title}) manually in AutoCAD for a Kerala K-SMART permit drawing. Give me the exact commands and the #1 mistake to avoid.`;
      const res = await askKsmartCopilot(q, null, intake);
      setAiHelp({ text: res.reply, model: res.modelUsed });
    } catch (err: any) {
      onToast(`AI Error: ${err?.message || 'Check API Key'}`);
    } finally {
      setAiLoading(false);
    }
  };

  const updateLoc = <K extends keyof BuildingRulesInput['location']>(
    key: K,
    val: BuildingRulesInput['location'][K]
  ) => {
    setRuleInput((p) => ({ ...p, location: { ...p.location, [key]: val } }));
  };

  return (
    <div className="h-screen flex flex-col bg-[#050811] text-slate-100 overflow-hidden">
      {/* TOP BAR */}
      <header className="h-14 shrink-0 border-b border-slate-800/90 glass-panel px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-semibold transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-cyan-400" />
            Home
          </button>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              Manual AutoCAD Builder &amp; KMBR/KPBR 2019 Rules
            </div>
            <div className="text-[10px] text-slate-400">
              20-Step Zero-Doubt AutoCAD Playbook + Complete Kerala Building Rules
            </div>
          </div>
        </div>

        <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
          <button
            onClick={() => setActiveTab('STEPS')}
            className={`px-3.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition ${
              activeTab === 'STEPS'
                ? 'bg-champagne/20 text-champagne border border-champagne/40'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            20-Step AutoCAD Guide ({completedSteps.length}/20)
          </button>
          <button
            onClick={() => setActiveTab('RULES_2019')}
            className={`px-3.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition ${
              activeTab === 'RULES_2019'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            KMBR / KPBR 2019 Rules
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleDownloadStarterLsp}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 text-xs font-semibold rounded-xl border border-violet-500/35"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Starter .LSP</span>
          </button>
          <button
            onClick={onSwitchToChecker}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 text-xs font-bold rounded-xl"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Test .DXF</span>
          </button>
        </div>
      </header>

      {/* =====================================================================
          TAB A: BEAUTIFUL 20-STEP MANUAL AUTOCAD PLAYBOOK
      ===================================================================== */}
      {activeTab === 'STEPS' && (
        <div className="flex-1 flex min-h-0">
          {/* REDESIGNED MODERN DRAFTING PROGRESS SIDEBAR */}
          <aside className="w-[330px] shrink-0 border-r border-slate-800/90 glass-panel flex flex-col h-full">
            <div className="p-4 border-b border-slate-800 space-y-3 bg-gradient-to-b from-slate-900/80 to-transparent">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Drafting Progress
                  </div>
                  <div className="text-lg font-display font-extrabold text-white mt-0.5">
                    {completedSteps.length}{' '}
                    <span className="text-xs font-normal text-slate-400">/ 20 steps completed</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-champagne/20 to-emerald-500/15 border border-champagne/40 flex items-center justify-center font-mono text-xs font-bold text-champagne">
                    {progressPct}%
                  </div>
                  {completedSteps.length > 0 && (
                    <button
                      onClick={onResetProgress}
                      title="Reset Progress"
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/50 text-slate-400 hover:text-rose-400 border border-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="w-full h-2 bg-slate-950 border border-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-champagne transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="grid grid-cols-5 gap-1">
                {([
                  ['ALL', 'All'],
                  ['SETUP_SHEETS', 'Setup'],
                  ['SITE_PLAN', 'Site'],
                  ['FLOOR_PLANS', 'Floors'],
                  ['SECTION_UPLOAD', 'End'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setPhaseFilter(key)}
                    className={`py-1 rounded-lg text-[10px] font-semibold transition text-center ${
                      phaseFilter === key
                        ? 'bg-champagne/20 text-champagne border border-champagne/45'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clean Stepper Cards with Timeline Rail */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {filteredSteps.map((st, idx) => {
                const done = completedSet.has(st.stepNumber);
                const selected = st.stepNumber === selectedStepNum;
                const prevPhase = idx > 0 ? filteredSteps[idx - 1].phase : null;
                const showPhaseDivider = phaseFilter === 'ALL' && st.phase !== prevPhase;

                return (
                  <React.Fragment key={st.stepNumber}>
                    {showPhaseDivider && (
                      <div
                        className={`px-2 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider ${PHASE_META[st.phase].color}`}
                      >
                        {PHASE_META[st.phase].label}
                      </div>
                    )}
                    <div
                      onClick={() => setSelectedStepNum(st.stepNumber)}
                      className={`group rounded-2xl p-2.5 flex items-start gap-2.5 cursor-pointer border transition ${
                        selected
                          ? 'bg-gradient-to-r from-champagne/15 via-slate-900 to-slate-900 border-champagne/50 shadow-md'
                          : done
                          ? 'bg-emerald-950/15 border-emerald-500/20 hover:border-emerald-500/40'
                          : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700'
                      }`}
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleStepComplete(st.stepNumber);
                        }}
                        className="mt-0.5 shrink-0"
                        title={done ? 'Mark Incomplete' : 'Mark Done'}
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : selected ? (
                          <span className="w-4 h-4 rounded-full bg-champagne text-slate-950 font-mono text-[9px] font-extrabold flex items-center justify-center">
                            {st.code}
                          </span>
                        ) : (
                          <Circle className="w-4 h-4 text-slate-600 group-hover:text-champagne" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                          <span className={selected ? 'text-champagne font-bold' : 'text-slate-500'}>
                            STEP {st.code}
                          </span>
                          <span className="text-slate-500">{st.videoTimeLabel.split('–')[0]}</span>
                        </div>
                        <div
                          className={`text-xs font-medium mt-0.5 leading-snug ${
                            done
                              ? 'text-slate-400 line-through'
                              : selected
                              ? 'text-white font-semibold'
                              : 'text-slate-200'
                          }`}
                        >
                          {st.title}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </aside>

          {/* MAIN WORKSPACE: CRYSTAL-CLEAR CLICK-BY-CLICK AUTOCAD WALKTHROUGH */}
          <main className="flex-1 overflow-y-auto p-6 md:p-8 hero-mesh">
            <div className="max-w-4xl mx-auto space-y-5">
              {/* Step Header Card */}
              <div className="glass-panel border border-slate-800 rounded-3xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border ${PHASE_META[currentStep.phase].pill}`}>
                      STEP {currentStep.code} • {PHASE_META[currentStep.phase].label.split('• ')[1]}
                    </span>
                    <a
                      href={getYoutubeStepUrl(currentStep.youtubeSeconds)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      Watch Video ({currentStep.videoTimeLabel})
                    </a>
                  </div>

                  <button
                    onClick={() => onToggleStepComplete(currentStep.stepNumber)}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold transition ${
                      completedSet.has(currentStep.stepNumber)
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {completedSet.has(currentStep.stepNumber) ? 'Completed' : 'Mark Step Done'}
                  </button>
                </div>

                <div>
                  <h2 className="font-display text-xl md:text-2xl font-bold text-white">
                    {currentStep.title}
                  </h2>
                  <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{currentStep.summary}</p>
                </div>

                {/* Before You Start Box */}
                <div className="bg-cyan-950/25 border border-cyan-500/30 rounded-2xl px-4 py-3 text-xs text-cyan-100 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-cyan-300">Before you start: </span>
                    {currentStep.beforeYouStart}
                  </div>
                </div>

                {/* Target Layers & ACI Chips */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Target K-SMART Layers &amp; AutoCAD Entity Type
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {currentStep.layerHints.map((ly) => (
                      <div
                        key={ly.name}
                        className="inline-flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: ACI_SWATCH[ly.aci] || '#cbd5e1' }}
                        />
                        <span className="font-mono text-cyan-300 font-semibold">{ly.name}</span>
                        <span className="text-slate-600">|</span>
                        <span className="text-slate-300 text-[11px]">{ly.entity}</span>
                        <span className="font-mono text-[10px] text-slate-500">ACI {ly.aci}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* ZERO-DOUBT CLICK-BY-CLICK AUTOCAD WALKTHROUGH */}
              <div className="glass-panel border border-slate-800 rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Exact AutoCAD Click-by-Click Walkthrough (Zero Doubt)
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {currentStep.autocadWalkthrough.length} action(s)
                  </span>
                </div>

                <div className="space-y-3">
                  {currentStep.autocadWalkthrough.map((w, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl bg-slate-950/90 border border-slate-800 hover:border-cyan-500/35 p-4 transition space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-sm text-white">{w.actionTitle}</span>
                        </div>
                        <button
                          onClick={() => copyCommand(w.cmd)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 font-mono text-[11px] text-cyan-300 shrink-0"
                          title="Copy AutoCAD command"
                        >
                          <span>{w.cmd}</span>
                          {copiedCmd === w.cmd ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                      </div>

                      <p className="text-xs text-slate-200 leading-relaxed pl-8">{w.exactSteps}</p>

                      <div className="ml-8 bg-emerald-950/25 border border-emerald-500/25 rounded-xl px-3 py-1.5 text-[11px] text-emerald-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>
                          <strong>Verify:</strong> {w.verifyCheck}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sub-Checklist + Traps + Formatted AI Coach */}
              <div className="grid md:grid-cols-2 gap-5">
                <div className="glass-panel border border-slate-800 rounded-3xl p-5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Done Checklist for Step {currentStep.code}
                  </div>
                  <div className="space-y-2">
                    {currentStep.checklistItems.map((item, idx) => {
                      const k = `${currentStep.stepNumber}-${idx}`;
                      const checked = Boolean(checkedSubItems[k]);
                      return (
                        <label
                          key={k}
                          className="flex items-start gap-2.5 bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 text-xs cursor-pointer hover:border-slate-700"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCheckedSubItems((prev) => ({ ...prev, [k]: e.target.checked }))
                            }
                            className="mt-0.5 rounded border-slate-600 bg-slate-800 text-emerald-500"
                          />
                          <span className={checked ? 'text-slate-500 line-through' : 'text-slate-200'}>
                            {item}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="glass-panel border border-rose-500/30 rounded-3xl p-5 space-y-3 bg-rose-950/15">
                  <div className="text-xs font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    Avoid These K-SMART Mistakes
                  </div>
                  <ul className="space-y-2 text-xs text-rose-100/90 leading-relaxed">
                    {currentStep.criticalTraps.map((t, idx) => (
                      <li
                        key={idx}
                        className="bg-slate-950/75 border border-rose-500/20 rounded-xl p-3"
                      >
                        {t}
                      </li>
                    ))}
                  </ul>

                  <button
                    onClick={handleAskAiForStep}
                    disabled={aiLoading}
                    className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiLoading ? 'Asking Groq Qwen 3.8...' : 'Ask AI for Precision Malayalam / EN Guide'}
                  </button>
                </div>
              </div>

              {aiHelp && (
                <AiFormattedResponse
                  text={aiHelp.text}
                  modelUsed={aiHelp.model}
                  title={`Step ${currentStep.code} — AI AutoCAD Coach`}
                />
              )}

              {/* Bottom Navigation */}
              <div className="flex items-center justify-between pt-2">
                <button
                  disabled={selectedStepNum <= 1}
                  onClick={() => setSelectedStepNum((n) => Math.max(1, n - 1))}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold disabled:opacity-35"
                >
                  ← Previous Step
                </button>
                {selectedStepNum < 20 ? (
                  <button
                    onClick={() => {
                      if (!completedSet.has(selectedStepNum)) onToggleStepComplete(selectedStepNum);
                      setSelectedStepNum((n) => Math.min(20, n + 1));
                    }}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-champagne to-amber-400 text-slate-950 text-xs font-bold"
                  >
                    Mark Step {currentStep.code} Done &amp; Next →
                  </button>
                ) : (
                  <button
                    onClick={onSwitchToChecker}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 text-xs font-bold"
                  >
                    All 20 Done! Upload .DXF to Verify →
                  </button>
                )}
              </div>
            </div>
          </main>
        </div>
      )}

      {/* =====================================================================
          TAB B: UPGRADED KMBR / KPBR 2019 RULES CALCULATOR + SITE CONDITIONS
      ===================================================================== */}
      {activeTab === 'RULES_2019' && (
        <div className="flex-1 overflow-y-auto p-6 md:p-8 hero-mesh">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="grid lg:grid-cols-12 gap-6">
              {/* LEFT 5 COLS: Inputs + Plot Location & Sanitation Conditions */}
              <div className="lg:col-span-5 space-y-5">
                {/* Basic Plot & Building Dimensions */}
                <div className="glass-panel border border-slate-800 rounded-3xl p-6 space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                      <Ruler className="w-5 h-5 text-emerald-400" />
                      KMBR / KPBR 2019 Rule Calculator
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Includes 2019 base rules + Oct 2025 &amp; Aug 2026 Kerala amendments.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1 col-span-2">
                      <span className="text-slate-400">Rulebook (Local Body)</span>
                      <select
                        value={ruleInput.codebook}
                        onChange={(e) => setRuleInput((p) => ({ ...p, codebook: e.target.value as any }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="KMBR_2019">KMBR 2019 (Municipality / Corporation)</option>
                        <option value="KPBR_2019_CAT1">KPBR 2019 — Category I Grama Panchayat</option>
                        <option value="KPBR_2019_CAT2">KPBR 2019 — Category II Grama Panchayat</option>
                      </select>
                    </label>

                    <label className="space-y-1 col-span-2">
                      <span className="text-slate-400">Occupancy Group</span>
                      <select
                        value={ruleInput.occupancy}
                        onChange={(e) => setRuleInput((p) => ({ ...p, occupancy: e.target.value as any }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="A1_RESIDENTIAL">Group A1 — Single Family Residential</option>
                        <option value="A2_APARTMENT">Group A2 — Lodging / Apartment</option>
                        <option value="F_COMMERCIAL">Group F — Commercial / Mercantile</option>
                      </select>
                    </label>

                    {/* FIXED PLOT AREA WITH CLEAR INLINE UNIT SELECTOR + LIVE CONVERSION STRIP */}
                    <div className="col-span-2 space-y-1.5">
                      <span className="text-slate-300 font-semibold">Plot Area &amp; Unit</span>
                      <div className="flex rounded-xl overflow-hidden border border-slate-700 bg-slate-950 focus-within:border-cyan-400">
                        <input
                          type="number"
                          step="0.01"
                          value={ruleInput.plotAreaValue}
                          onChange={(e) =>
                            setRuleInput((p) => ({ ...p, plotAreaValue: Number(e.target.value) || 0 }))
                          }
                          className="flex-1 bg-transparent px-3 py-2 text-sm font-mono font-bold text-white focus:outline-none"
                        />
                        <select
                          value={ruleInput.plotAreaUnit}
                          onChange={(e) => setRuleInput((p) => ({ ...p, plotAreaUnit: e.target.value as any }))}
                          className="bg-slate-900 border-l border-slate-700 px-3 py-2 text-xs font-semibold text-cyan-300 focus:outline-none"
                        >
                          <option value="CENT">Cents</option>
                          <option value="SQM">Sq. Meters (m²)</option>
                          <option value="ARE">Ares</option>
                        </select>
                      </div>
                      <div className="flex flex-wrap gap-2 text-[10px] font-mono bg-slate-950/90 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-300">
                        <span className="text-cyan-300 font-bold">{ruleCalc.plotAreaSqm} m²</span>
                        <span className="text-slate-600">•</span>
                        <span>{ruleCalc.plotAreaCents} Cents</span>
                        <span className="text-slate-600">•</span>
                        <span>{ruleCalc.plotAreaAres} Ares</span>
                      </div>
                    </div>

                    <label className="space-y-1">
                      <span className="text-slate-400">Covered Area (m²)</span>
                      <input
                        type="number"
                        value={ruleInput.proposedCoveredSqm}
                        onChange={(e) => setRuleInput((p) => ({ ...p, proposedCoveredSqm: Number(e.target.value) || 0 }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400">Gross Built-Up (m²)</span>
                      <input
                        type="number"
                        value={ruleInput.proposedTotalBuiltUpSqm}
                        onChange={(e) => setRuleInput((p) => ({ ...p, proposedTotalBuiltUpSqm: Number(e.target.value) || 0 }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400">50% Deduct (Sit-out/Balc m²)</span>
                      <input
                        type="number"
                        value={ruleInput.deductibleVerandahBalconySqm}
                        onChange={(e) => setRuleInput((p) => ({ ...p, deductibleVerandahBalconySqm: Number(e.target.value) || 0 }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400">100% Deduct (Porch etc. m²)</span>
                      <input
                        type="number"
                        value={ruleInput.fullDeductionPorchEtcSqm}
                        onChange={(e) => setRuleInput((p) => ({ ...p, fullDeductionPorchEtcSqm: Number(e.target.value) || 0 }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400">Building Height (m)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={ruleInput.buildingHeightM}
                        onChange={(e) => setRuleInput((p) => ({ ...p, buildingHeightM: Number(e.target.value) || 0 }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400">Storeys (excl. bsmt)</span>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={ruleInput.storeys}
                        onChange={(e) => setRuleInput((p) => ({ ...p, storeys: Number(e.target.value) || 1 }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </label>

                    <label className="space-y-1 col-span-2">
                      <span className="text-slate-400">Abutting Road Type (Rule 23 Table 3)</span>
                      <select
                        value={ruleInput.roadClass}
                        onChange={(e) => setRuleInput((p) => ({ ...p, roadClass: e.target.value as any }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="NH_SH_DISTRICT_NOTIFIED">NH / SH / District / Notified Road (3.0 m front)</option>
                        <option value="UNNOTIFIED_GE_6M">Unnotified Road ≥ 6.0 m wide (3.0 m front)</option>
                        <option value="UNNOTIFIED_LT_6M">Unnotified Road &lt; 6.0 m wide (2.0 m front)</option>
                        <option value="CUL_DE_SAC_OR_LANE">Cul-de-sac / Private Lane</option>
                        <option value="SHORT_LANE">Short Pedestrian Lane (1.5 m front)</option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* NEW: PLOT LOCATION, SEA / FOREST / WELL-TO-SEPTIC / OHEL CONDITIONS */}
                <div className="glass-panel border border-cyan-500/30 rounded-3xl p-6 space-y-4 text-xs">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-cyan-400" />
                      Plot Location, Environmental &amp; Sanitation Check
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Toggle site conditions (Sea/CRZ, Forest, Railway, Well-to-Septic, Electric Line) to catch statutory NOCs &amp; mandatory distances.
                    </p>
                  </div>

                  {/* Sanitation Distances */}
                  <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                    <label className="flex items-center gap-2 font-semibold text-cyan-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ruleInput.location.hasExistingWellNearby}
                        onChange={(e) => updateLoc('hasExistingWellNearby', e.target.checked)}
                      />
                      <span>Existing Open Well on Plot or Neighbouring Plot</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {ruleInput.location.hasExistingWellNearby && (
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-400">Well ↔ Septic/Soak Pit (m)</span>
                          <input
                            type="number"
                            step="0.1"
                            value={ruleInput.location.wellToSepticDistanceM}
                            onChange={(e) =>
                              updateLoc('wellToSepticDistanceM', Number(e.target.value) || 0)
                            }
                            className={`w-full bg-slate-900 border rounded-lg px-2.5 py-1.5 font-mono ${
                              ruleInput.location.wellToSepticDistanceM < 7.5
                                ? 'border-rose-500 text-rose-300'
                                : 'border-emerald-500/50 text-emerald-300'
                            }`}
                          />
                        </label>
                      )}
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400">Septic ↔ Plot Boundary (m)</span>
                        <input
                          type="number"
                          step="0.1"
                          value={ruleInput.location.septicToBoundaryDistanceM}
                          onChange={(e) =>
                            updateLoc('septicToBoundaryDistanceM', Number(e.target.value) || 0)
                          }
                          className={`w-full bg-slate-900 border rounded-lg px-2.5 py-1.5 font-mono ${
                            ruleInput.location.septicToBoundaryDistanceM < 1.2
                              ? 'border-rose-500 text-rose-300'
                              : 'border-emerald-500/50 text-emerald-300'
                          }`}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Sea / Forest / Railway / Data Bank / Hazard Toggles */}
                  <div className="space-y-2">
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 space-y-2">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="flex items-center gap-2 text-slate-200">
                          <Waves className="w-3.5 h-3.5 text-cyan-400" />
                          Near Sea Coast / Tidal Backwater (CRZ)
                        </span>
                        <input
                          type="checkbox"
                          checked={ruleInput.location.nearSeaOrBackwater}
                          onChange={(e) => updateLoc('nearSeaOrBackwater', e.target.checked)}
                        />
                      </label>
                      {ruleInput.location.nearSeaOrBackwater && (
                        <div className="flex items-center gap-2 pl-5">
                          <span className="text-[11px] text-slate-400">Distance from HTL (m):</span>
                          <input
                            type="number"
                            value={ruleInput.location.seaDistanceM}
                            onChange={(e) => updateLoc('seaDistanceM', Number(e.target.value) || 0)}
                            className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 font-mono text-white"
                          />
                        </div>
                      )}
                    </div>

                    <label className="flex items-center justify-between bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 cursor-pointer">
                      <span className="flex items-center gap-2 text-slate-200">
                        <TreePine className="w-3.5 h-3.5 text-emerald-400" />
                        Near Reserved Forest / Wildlife ESZ
                      </span>
                      <input
                        type="checkbox"
                        checked={ruleInput.location.nearForestOrWildlife}
                        onChange={(e) => updateLoc('nearForestOrWildlife', e.target.checked)}
                      />
                    </label>

                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 space-y-2">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="flex items-center gap-2 text-slate-200">
                          <Train className="w-3.5 h-3.5 text-amber-400" />
                          Near Railway Track (30 m NOC zone)
                        </span>
                        <input
                          type="checkbox"
                          checked={ruleInput.location.nearRailwayTrack}
                          onChange={(e) => updateLoc('nearRailwayTrack', e.target.checked)}
                        />
                      </label>
                      {ruleInput.location.nearRailwayTrack && (
                        <div className="flex items-center gap-2 pl-5">
                          <span className="text-[11px] text-slate-400">Distance to Track (m):</span>
                          <input
                            type="number"
                            value={ruleInput.location.railwayDistanceM}
                            onChange={(e) => updateLoc('railwayDistanceM', Number(e.target.value) || 0)}
                            className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 font-mono text-white"
                          />
                        </div>
                      )}
                    </div>

                    <label className="flex items-center justify-between bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 cursor-pointer">
                      <span className="text-slate-200">Paddy / Wetland (Nilam / Data Bank)</span>
                      <input
                        type="checkbox"
                        checked={ruleInput.location.inPaddyWetlandDataBank}
                        onChange={(e) => updateLoc('inPaddyWetlandDataBank', e.target.checked)}
                      />
                    </label>

                    <label className="flex items-center justify-between bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 cursor-pointer">
                      <span className="text-slate-200">Wayanad Landslide / Idukki DDMA Zone</span>
                      <input
                        type="checkbox"
                        checked={ruleInput.location.inWayanadOrIdukkiHazard}
                        onChange={(e) => updateLoc('inWayanadOrIdukkiHazard', e.target.checked)}
                      />
                    </label>

                    <label className="flex items-center justify-between bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 cursor-pointer">
                      <span className="text-slate-200">Earth Cutting / Excavation &gt; 1.5 m</span>
                      <input
                        type="checkbox"
                        checked={ruleInput.excavationMoreThan15m}
                        onChange={(e) => setRuleInput((p) => ({ ...p, excavationMoreThan15m: e.target.checked }))}
                      />
                    </label>

                    <label className="space-y-1 block pt-1">
                      <span className="text-slate-400 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        Overhead Electric Line (OHEL) Passing Nearby
                      </span>
                      <select
                        value={ruleInput.location.ohelVoltage}
                        onChange={(e) => updateLoc('ohelVoltage', e.target.value as OhelVoltageClass)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="NONE">No Overhead Line Near Building</option>
                        <option value="LT_MV_650V">LT / Medium Voltage (up to 650 V)</option>
                        <option value="HV_11_TO_33KV">High Voltage (11 kV – 33 kV)</option>
                        <option value="EHV_ABOVE_33KV">Extra High Voltage (&gt; 33 kV / 66–110 kV)</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>

              {/* RIGHT 7 COLS: Compliance Dashboard + Location Alerts + Major Distance Table */}
              <div className="lg:col-span-7 space-y-5">
                {/* Permit Route Banner */}
                <div
                  className={`rounded-3xl p-5 border ${
                    ruleCalc.selfCertEligible
                      ? 'bg-emerald-950/30 border-emerald-500/40'
                      : 'bg-amber-950/25 border-amber-500/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display font-bold text-sm text-white flex items-center gap-2">
                      <ShieldCheck
                        className={`w-5 h-5 ${
                          ruleCalc.selfCertEligible ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      />
                      Permit Route:{' '}
                      {ruleCalc.selfCertEligible
                        ? 'LOW-RISK SELF-CERTIFICATION ELIGIBLE (Rule 19A)'
                        : 'STANDARD PERMIT SCRUTINY / NOC REQUIRED'}
                    </div>
                    {ruleCalc.isSmallPlot && (
                      <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                        SMALL PLOT ≤ 125 m²
                      </span>
                    )}
                  </div>
                  {ruleCalc.selfCertNotes.length > 0 && (
                    <ul className="list-disc pl-5 mt-2 space-y-0.5 text-xs text-amber-200/90">
                      {ruleCalc.selfCertNotes.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Location & Sanitation Alerts */}
                {ruleCalc.locationAlerts.length > 0 && (
                  <div className="glass-panel border border-slate-800 rounded-3xl p-5 space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      Site Location, Environmental &amp; Well/Septic Clearance Results
                    </div>
                    {ruleCalc.locationAlerts.map((al) => (
                      <div
                        key={al.id}
                        className={`rounded-2xl p-3.5 border text-xs flex items-start gap-2.5 ${
                          al.severity === 'BLOCKER'
                            ? 'bg-rose-950/30 border-rose-500/40'
                            : al.severity === 'WARNING'
                            ? 'bg-amber-950/25 border-amber-500/35'
                            : 'bg-emerald-950/25 border-emerald-500/35'
                        }`}
                      >
                        {al.severity === 'BLOCKER' ? (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        ) : al.severity === 'WARNING' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5">
                          <div className="font-bold text-white flex flex-wrap items-center gap-2">
                            <span>{al.title}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950/80 text-slate-300">
                              {al.ruleRef}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-relaxed">{al.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Mandatory Setbacks */}
                <div className="glass-panel border border-slate-800 rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      Mandatory Setbacks (Rule 26 Table 4 + Road Margin)
                    </div>
                    {ruleCalc.heightIncrementM > 0 && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                        +{ruleCalc.heightIncrementM} m height increment (&gt;10 m)
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                    <SetbackBox label="Front Yard" main={`${ruleCalc.setbacks.frontAvgM} m avg`} sub={`min ${ruleCalc.setbacks.frontMinM} m`} />
                    <SetbackBox label="Rear Yard" main={`${ruleCalc.setbacks.rearAvgM} m avg`} sub={`min ${ruleCalc.setbacks.rearMinM} m`} />
                    <SetbackBox label="Side Yard 1" main={`${ruleCalc.setbacks.side1MinM} m`} sub="min clear" />
                    <SetbackBox label="Side Yard 2" main={`${ruleCalc.setbacks.side2MinM} m`} sub="min clear" />
                  </div>
                  <div className="text-[11px] text-slate-300 bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                    {ruleCalc.setbacks.blankWallNote}
                  </div>
                </div>

                {/* Coverage, FSI, RWH & Trees */}
                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="glass-panel border border-slate-800 rounded-2xl p-4 space-y-1">
                    <div className="text-slate-400 text-[10px] uppercase">Coverage % Check</div>
                    <div className={`text-xl font-bold font-mono ${ruleCalc.coveragePass ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {ruleCalc.actualCoveragePct}%{' '}
                      <span className="text-xs font-normal text-slate-400">/ max {ruleCalc.maxCoveragePct}%</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Max allowed footprint: <strong className="text-white">{ruleCalc.maxAllowedCoveredSqm} m²</strong>
                    </div>
                  </div>

                  <div className="glass-panel border border-slate-800 rounded-2xl p-4 space-y-1">
                    <div className="text-slate-400 text-[10px] uppercase">
                      FSI (Net Floor Area {ruleCalc.netFloorAreaSqm} m²)
                    </div>
                    <div
                      className={`text-xl font-bold font-mono ${
                        ruleCalc.fsiStatus === 'WITHIN_FREE_FSI'
                          ? 'text-emerald-400'
                          : ruleCalc.fsiStatus === 'NEEDS_ADDITIONAL_FSI_FEE'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {ruleCalc.actualFsi}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        / free {ruleCalc.baseFsiMax} (max {ruleCalc.additionalFeeFsiMax})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {ruleCalc.fsiStatus === 'WITHIN_FREE_FSI'
                        ? 'Within free base FSI limit.'
                        : ruleCalc.fsiStatus === 'NEEDS_ADDITIONAL_FSI_FEE'
                        ? 'Permitted with Additional FSI fee.'
                        : 'Exceeds maximum permissible FSI!'}
                    </div>
                  </div>

                  <div className="glass-panel border border-slate-800 rounded-2xl p-4 flex items-start gap-3">
                    <Droplets className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-white">RWH &amp; Open Space Permeability</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Storage: <strong className="text-cyan-300">{ruleCalc.rwhRequiredLiters} L</strong> (Covered × 25 L). Permeable area ≥ <strong className="text-white">{ruleCalc.openSpacePermeableMinSqm} m²</strong> (50%).
                      </div>
                    </div>
                  </div>

                  <div className="glass-panel border border-slate-800 rounded-2xl p-4 flex items-start gap-3">
                    <TreePine className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-white">Urban Forestry (Rule 76(3))</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {ruleCalc.urbanForestryTreesRequired === 0
                          ? 'Exempt for Single Family Residential (A1).'
                          : `Mandatory: ${ruleCalc.urbanForestryTreesRequired} tree box(es) (≥ 1.0 m × 1.5 m) on TREES layer.`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* CLEAN ONE-GLANCE STATUTORY DISTANCE TABLE */}
                <div className="glass-panel border border-slate-800 rounded-3xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-champagne">
                      Essential Statutory Clearances (Well, Septic, OHEL, Railway, CRZ, Forest)
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">KMBR / KPBR 2019–2026</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-950/90 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2.5 px-4">Clearance / Condition</th>
                          <th className="py-2.5 px-3">Minimum Distance</th>
                          <th className="py-2.5 px-3">Rule / Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {MAJOR_KERALA_DISTANCE_TABLE.map((row) => (
                          <tr key={row.item} className="hover:bg-slate-900/50">
                            <td className="py-2 px-4 text-slate-200 font-medium">{row.item}</td>
                            <td className="py-2 px-3 font-mono text-cyan-300 font-semibold whitespace-nowrap">
                              {row.minValue}
                            </td>
                            <td className="py-2 px-3 text-[11px] text-slate-400">{row.rule}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            {/* MAJOR ROOM / STAIR / DEDUCTION / HEIGHT REFERENCE CARDS */}
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-white">
                Major KMBR / KPBR 2019 (+ 2025/2026) Drafting Rules — Simple Reference
              </h3>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {BUILDING_RULES_2019_REFERENCE.map((card) => (
                  <div
                    key={card.title}
                    className="glass-panel border border-slate-800 rounded-2xl p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-white">{card.title}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 shrink-0">
                        {card.badge}
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-[11px] text-slate-300 leading-relaxed list-disc pl-4">
                      {card.items.map((it, i) => (
                        <li key={i}>{it}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const SetbackBox: React.FC<{ label: string; main: string; sub: string }> = ({ label, main, sub }) => (
  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3">
    <div className="text-[10px] text-slate-400 uppercase">{label}</div>
    <div className="text-base font-bold text-white mt-0.5">{main}</div>
    <div className="text-[10px] text-cyan-400">{sub}</div>
  </div>
);
