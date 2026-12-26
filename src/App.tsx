import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Sparkles,
  Download,
  Cloud,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileCode2,
  Send,
  ScanText,
  ShieldCheck,
  Wrench,
  Radar,
  LogIn,
  LogOut,
  Building2,
  Home,
  ArrowRight,
  X,
  FileWarning,
  MapPin,
  ExternalLink,
  Layers,
  ClipboardList,
  BookOpenCheck,
  FolderLock,
  KeyRound,
} from 'lucide-react';
import {
  AiFixResponse,
  AuthUserProfile,
  ParsedDrawing,
  ProjectIntake,
  SampleSlotKey,
  StoredSampleBlueprint,
} from './types/ksmart';
import { OFFICIAL_38_PLANINFO_FIELDS } from './rules/planInfoSchema';
import { parseDxfFile } from './engines/dxfAnalyzer';
import { runFullKsmartAudit } from './engines/stepValidator';
import {
  applySafeDxfAutoFixes,
  generateAutoLispPatch,
  generateDemoDxf,
} from './engines/cadFixExporter';
import { analyzePlotCoordinates } from './services/locationChecker';
import { loadSampleVault } from './services/sampleVault';
import {
  GUEST_USER,
  logoutFirebase,
  saveProjectAudit,
  subscribeToAuth,
} from './services/firebase';
import {
  askKsmartCopilot,
  extractRevenueDocWithVision,
  generateStepAiFixGuide,
} from './services/groqAi';
import { CadCanvasViewer } from './components/CadCanvasViewer';
import { StepChecklistRail } from './components/StepChecklistRail';
import { SampleVaultModal } from './components/SampleVaultModal';
import { AuthModal } from './components/AuthModal';
import { ImportantFilesModal } from './components/ImportantFilesModal';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { HomePage } from './components/HomePage';
import { ManualGuideStudio } from './components/ManualGuideStudio';
import { AiFormattedResponse } from './components/AiFormattedResponse';
import { listAllImportantFiles } from './services/fileVault';
import { isGroqConfigured } from './services/groqAi';

const INITIAL_INTAKE: ProjectIntake = {
  projectName: 'New Kerala Permit Project',
  ownerName: '',
  district: 'Kollam',
  localBodyName: 'Kottarakkara',
  localBodyType: 'MUNICIPALITY',
  category: 'SFR',
  workBranch: 'PROPOSED',
  roofType: 'FLAT',
  storeys: 2,
  roadType: 'NOTIFIED_6M_PLUS',
  roadWidthM: 6.0,
  excavationMoreThan15m: false,
  effluentProducing: false,
  isSubdivisionMoreThan10Plots: false,
  isFullySprinklered: false,
  deedPlotAreaSqm: 223.0,
  surveyNo: '',
  village: '',
  desam: '',
  revenueWard: '',
  coordinatesInput: '',
  coordResult: null,
  hasOpenWell: false,
  hasOhel: false,
  hasSheetRoof: false,
  hasSolar: false,
  hasAccessoryBlock: false,
  gis: {
    crz: false,
    dataBank: false,
    railway30m: false,
    airportHeight: false,
    ksebHtLine: false,
    roadWidening: false,
  },
};

type AppMode = 'HOME' | 'MANUAL' | 'CHECKER';
type WizardStage = 'UPLOAD' | 'FIX_ERRORS' | 'RULES_PLANINFO' | 'EXPORT';

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [user, setUser] = useState<AuthUserProfile>(GUEST_USER);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSampleVault, setShowSampleVault] = useState(false);
  const [showImportantFiles, setShowImportantFiles] = useState(false);
  const [showApiSettings, setShowApiSettings] = useState(false);
  const [importantFileCount, setImportantFileCount] = useState(0);
  const [sampleVault, setSampleVault] = useState<Partial<Record<SampleSlotKey, StoredSampleBlueprint>>>({});
  const [uploadErrorModal, setUploadErrorModal] = useState<{ title: string; message: string; steps?: string[] } | null>(null);

  const [appMode, setAppMode] = useState<AppMode>('HOME');
  const [manualInitialTab, setManualInitialTab] = useState<'STEPS' | 'RULES_2019'>('STEPS');
  const [completedManualSteps, setCompletedManualSteps] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ksmart_manual_20steps_done') || '[]');
    } catch {
      return [];
    }
  });
  const [stage, setStage] = useState<WizardStage>('UPLOAD');
  const [intake, setIntake] = useState<ProjectIntake>(INITIAL_INTAKE);
  const [drawing, setDrawing] = useState<ParsedDrawing | null>(null);
  const [selectedStep, setSelectedStep] = useState<number>(1);
  const [waivers, setWaivers] = useState<Record<number, string>>({});
  const [highlightedHandles, setHighlightedHandles] = useState<string[]>([]);
  const [planInfoEdits, setPlanInfoEdits] = useState<Record<string, string>>({});
  const [stepRightMode, setStepRightMode] = useState<'STEP_GUIDE' | 'MISSING_REPORT'>('STEP_GUIDE');
  const [planInfoGroupFilter, setPlanInfoGroupFilter] = useState<string>('ALL');

  const [coordLoading, setCoordLoading] = useState(false);
  const [aiGuide, setAiGuide] = useState<AiFixResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotHistory, setCopilotHistory] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([]);
  const [ocrStatus, setOcrStatus] = useState('');
  const [toast, setToast] = useState('');
  const [licenseeSignedOff, setLicenseeSignedOff] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const toggleManualStep = (stepNum: number) => {
    setCompletedManualSteps((prev) => {
      const next = prev.includes(stepNum)
        ? prev.filter((n) => n !== stepNum)
        : [...prev, stepNum].sort((a, b) => a - b);
      localStorage.setItem('ksmart_manual_20steps_done', JSON.stringify(next));
      return next;
    });
  };

  const resetManualProgress = () => {
    setCompletedManualSteps([]);
    localStorage.removeItem('ksmart_manual_20steps_done');
    showToast('Reset 20-step drafting progress.');
  };

  useEffect(() => {
    const unsub = subscribeToAuth((u) => {
      setUser(u);
      loadSampleVault(u).then(setSampleVault);
      listAllImportantFiles(u).then((list) => setImportantFileCount(list.length));
    });
    return unsub;
  }, []);

  // Automatically pick matching official Sample Blueprint from Vault for live comparison!
  const activeSample = useMemo(() => {
    return intake.category === 'SFR'
      ? sampleVault.RESIDENTIAL_SFR || null
      : sampleVault.COMMERCIAL_GENERAL || sampleVault.OTHER_CUSTOM || null;
  }, [intake.category, sampleVault]);

  const report = useMemo(() => {
    if (!drawing) return null;
    return runFullKsmartAudit(drawing, intake, activeSample, waivers);
  }, [drawing, intake, activeSample, waivers]);

  const activeStepResult = useMemo(() => {
    if (!report) return null;
    return report.steps.find((s) => s.step.stepNumber === selectedStep) || report.steps[0];
  }, [report, selectedStep]);

  useEffect(() => {
    setAiGuide(null);
    if (activeStepResult) {
      const issueHandles = activeStepResult.issues.flatMap((i) => i.entityHandles);
      setHighlightedHandles(issueHandles.length > 0 ? issueHandles : activeStepResult.matchedEntityHandles);
    }
  }, [selectedStep, activeStepResult]);

  const handleCheckCoordinates = async () => {
    if (!intake.coordinatesInput.trim()) return;
    setCoordLoading(true);
    try {
      const res = await analyzePlotCoordinates(intake.coordinatesInput);
      setIntake((prev) => ({
        ...prev,
        district: res.district || prev.district,
        village: res.villageOrTown || prev.village,
        desam: res.villageOrTown || prev.desam,
        localBodyType: res.localBodyGuess,
        coordResult: res,
        gis: { ...prev.gis, crz: res.suggestedPlanInfo.CRZ === 'YES' },
      }));
      // Pre-fill coordinate-driven PLANINFO fields automatically!
      setPlanInfoEdits((p) => ({
        ...p,
        ...res.suggestedPlanInfo,
      }));
      showToast(`Checked coordinates (${res.district} • ${res.localBodyGuess}) and pre-filled PLANINFO zone fields!`);
    } catch (err: any) {
      showToast(err?.message || 'Could not check coordinates.');
    } finally {
      setCoordLoading(false);
    }
  };

  const processUploadedFile = (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.dwg')) {
      setUploadErrorModal({
        title: 'Save .DWG as AutoCAD 2018 .DXF First (5 Seconds)',
        message: 'Browsers and K-SMART both require ASCII .DXF format (not binary .DWG).',
        steps: [
          'Open the drawing in AutoCAD.',
          'Press Ctrl + Shift + S (Save As).',
          'Set Files of type -> AutoCAD 2018 DXF (*.dxf) -> Save.',
          'Drop that .dxf file here!',
        ],
      });
      return;
    }
    if (!lower.endsWith('.dxf')) {
      setUploadErrorModal({ title: 'Unsupported File', message: `Please upload a .DXF drawing file (received ${file.name}).` });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseDxfFile(file.name, String(reader.result || ''));
        setDrawing(parsed);
        setSelectedStep(1);
        setStepRightMode('MISSING_REPORT');
        setStage('FIX_ERRORS');
        showToast(`Audited "${file.name}" (${parsed.stats.totalEntities} entities)`);
      } catch (err: any) {
        setUploadErrorModal({
          title: 'DXF Read Error',
          message: err?.message || 'Could not parse DXF.',
          steps: ['In AutoCAD, run SAVEAS -> AutoCAD 2018 DXF (*.dxf) in ASCII format.'],
        });
      }
    };
    reader.readAsText(file);
  };

  const loadDemoPreset = (mode: 'SFR_ERRORS' | 'SFR_CLEAN' | 'GENERAL_COMMERCIAL') => {
    const text = generateDemoDxf(mode);
    const fname =
      mode === 'SFR_ERRORS'
        ? 'sample_sfr_with_errors.dxf'
        : mode === 'SFR_CLEAN'
        ? 'sample_sfr_clean_pass.dxf'
        : 'sample_commercial_general.dxf';
    setIntake((prev) => ({
      ...prev,
      category: mode === 'GENERAL_COMMERCIAL' ? 'GENERAL' : 'SFR',
      deedPlotAreaSqm: mode === 'GENERAL_COMMERCIAL' ? 528 : 224,
    }));
    setDrawing(parseDxfFile(fname, text));
    setSelectedStep(1);
    setStepRightMode('MISSING_REPORT');
    setStage('FIX_ERRORS');
    showToast(`Loaded ${fname}`);
  };

  const handleApplySafeAutoFixes = () => {
    if (!drawing) return;
    const mergedOverrides: Record<string, string> = {
      ...(intake.surveyNo ? { RS_NO: intake.surveyNo } : {}),
      ...(intake.revenueWard ? { REVENUE_WARD: intake.revenueWard } : {}),
      ...(intake.village ? { VILLAGE: intake.village } : {}),
      ...(intake.desam ? { DESAM: intake.desam } : {}),
      ...(intake.deedPlotAreaSqm ? { PLOT_AREA_M2: String(intake.deedPlotAreaSqm) } : {}),
      ACCESS_WIDTH_M: intake.roadWidthM.toFixed(2),
      DEPTH_CUTTING_MORE_THAN_1_5_M: intake.excavationMoreThan15m ? 'YES' : 'NO',
      'DEPTH_CUTTING_MORE_THAN_1.5_M': intake.excavationMoreThan15m ? 'YES' : 'NO',
      EFFLUENT_PRODUCING: intake.effluentProducing ? 'YES' : 'NO',
      ...planInfoEdits,
    };
    const { patchedDxf, actionsApplied } = applySafeDxfAutoFixes(drawing, mergedOverrides);
    setDrawing(
      parseDxfFile(
        drawing.fileName.startsWith('fixed_') ? drawing.fileName : `fixed_${drawing.fileName}`,
        patchedDxf
      )
    );
    showToast(actionsApplied.length > 0 ? `Auto-Fixed: ${actionsApplied.join(' • ')}` : 'All auto-fixes already applied!');
  };

  const handleAskStepAi = async () => {
    if (!activeStepResult) return;
    setAiLoading(true);
    try {
      setAiGuide(await generateStepAiFixGuide(activeStepResult, intake));
    } catch (err: any) {
      showToast(`AI Error: ${err.message}`);
    } finally {
      setAiLoading(false);
    }
  };

  const handleRevenueOcr = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setOcrStatus('Scanning receipt with Groq qwen/qwen3.8-27b...');
      try {
        const res = await extractRevenueDocWithVision(String(reader.result));
        setIntake((prev) => ({
          ...prev,
          ownerName: res.ownerName || prev.ownerName,
          surveyNo: res.surveyNo || prev.surveyNo,
          village: res.village || prev.village,
          desam: res.desam || prev.desam,
          revenueWard: res.revenueWard || prev.revenueWard,
          district: res.district || prev.district,
          deedPlotAreaSqm: res.computedAreaSqm ?? prev.deedPlotAreaSqm,
        }));
        setPlanInfoEdits((p) => ({
          ...p,
          ...(res.surveyNo ? { RS_NO: res.surveyNo } : {}),
          ...(res.revenueWard ? { REVENUE_WARD: res.revenueWard } : {}),
          ...(res.village ? { VILLAGE: res.village.toUpperCase() } : {}),
          ...(res.desam ? { DESAM: res.desam.toUpperCase() } : {}),
          ...(res.computedAreaSqm ? { PLOT_AREA_M2: String(res.computedAreaSqm) } : {}),
        }));
        setOcrStatus(`Extracted: ${res.rawAreaValue ?? '?'} ${res.rawAreaUnit} = ${res.computedAreaSqm ?? '?'} m²`);
      } catch (err: any) {
        setOcrStatus(`OCR Error: ${err.message}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSendCopilot = async () => {
    if (!copilotInput.trim()) return;
    const q = copilotInput.trim();
    setCopilotInput('');
    setCopilotHistory((h) => [...h, { role: 'user', text: q }]);
    try {
      const res = await askKsmartCopilot(q, report, intake);
      setCopilotHistory((h) => [...h, { role: 'ai', text: res.reply }]);
    } catch (err: any) {
      setCopilotHistory((h) => [...h, { role: 'ai', text: `Error: ${err.message}` }]);
    }
  };

  const planInfoLookup = useMemo(() => {
    const map: Record<string, { value: string; placeholder: boolean }> = {};
    for (const p of drawing?.planInfo || []) {
      map[p.key] = { value: p.value, placeholder: p.isUnresolvedPlaceholder };
    }
    return map;
  }, [drawing]);

  const stages: Array<{ id: WizardStage; num: string; label: string }> = [
    { id: 'UPLOAD', num: '1', label: 'Upload & Coordinates' },
    { id: 'FIX_ERRORS', num: '2', label: 'Issues & AutoCAD Steps' },
    { id: 'RULES_PLANINFO', num: '3', label: '38 PlanInfo & Rules' },
    { id: 'EXPORT', num: '4', label: 'Export for K-SMART' },
  ];

  const vaultCount = Object.keys(sampleVault).length;

  const sharedModals = (
    <>
      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} onSuccessToast={showToast} />}
      {showImportantFiles && (
        <ImportantFilesModal
          user={user}
          onClose={() => setShowImportantFiles(false)}
          onToast={showToast}
          onCountChange={setImportantFileCount}
        />
      )}
      {showApiSettings && (
        <ApiSettingsModal onClose={() => setShowApiSettings(false)} onToast={showToast} />
      )}
      {showSampleVault && (
        <SampleVaultModal
          user={user}
          vault={sampleVault}
          onVaultUpdated={setSampleVault}
          onClose={() => setShowSampleVault(false)}
          onToast={showToast}
        />
      )}
    </>
  );

  if (appMode === 'HOME') {
    return (
      <>
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-cyan-950/95 border border-cyan-500/40 text-cyan-200 text-xs px-4 py-2 rounded-full shadow-xl">
            {toast}
          </div>
        )}
        <HomePage
          user={user}
          importantFileCount={importantFileCount}
          sampleVaultCount={vaultCount}
          manualCompletedCount={completedManualSteps.length}
          onOpenManualStudio={(tab = 'STEPS') => {
            setManualInitialTab(tab);
            setAppMode('MANUAL');
          }}
          onOpenDxfChecker={() => setAppMode('CHECKER')}
          onOpenImportantFiles={() => setShowImportantFiles(true)}
          onOpenSampleVault={() => setShowSampleVault(true)}
          onOpenApiSettings={() => setShowApiSettings(true)}
          onOpenAuth={() => setShowAuthModal(true)}
          onLogout={() => logoutFirebase()}
        />
        {sharedModals}
      </>
    );
  }

  if (appMode === 'MANUAL') {
    return (
      <>
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-cyan-950/95 border border-cyan-500/40 text-cyan-200 text-xs px-4 py-2 rounded-full shadow-xl">
            {toast}
          </div>
        )}
        <ManualGuideStudio
          initialTab={manualInitialTab}
          intake={intake}
          activeSample={activeSample}
          completedSteps={completedManualSteps}
          onToggleStepComplete={toggleManualStep}
          onResetProgress={resetManualProgress}
          onGoHome={() => setAppMode('HOME')}
          onSwitchToChecker={() => setAppMode('CHECKER')}
          onToast={showToast}
        />
        {sharedModals}
      </>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#050811] text-slate-100 overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".dxf,.dwg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) processUploadedFile(f);
        }}
      />

      {/* TOP BAR */}
      <header className="h-14 shrink-0 border-b border-slate-800/90 glass-panel px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setAppMode('HOME')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-semibold transition"
            title="Back to Main Home Page"
          >
            <Home className="w-3.5 h-3.5 text-cyan-400" />
            <span>Home</span>
          </button>
          <button
            onClick={() => {
              setManualInitialTab('STEPS');
              setAppMode('MANUAL');
            }}
            className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-champagne/10 hover:bg-champagne/20 border border-champagne/30 text-champagne text-xs font-semibold transition"
            title="Switch to 20-Step Manual Guide & 2019 Rules"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>Manual Guide</span>
          </button>
        </div>

        <nav className="flex items-center gap-1 bg-slate-950/90 border border-slate-800 rounded-xl p-1">
          {stages.map((st, idx) => {
            const disabled = st.id !== 'UPLOAD' && !drawing;
            const active = stage === st.id;
            return (
              <React.Fragment key={st.id}>
                <button
                  disabled={disabled}
                  onClick={() => setStage(st.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition disabled:opacity-35 ${
                    active
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${active ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-slate-400'}`}>
                    {st.num}
                  </span>
                  <span className="hidden lg:inline">{st.label}</span>
                </button>
                {idx < stages.length - 1 && <ArrowRight className="w-3 h-3 text-slate-700" />}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowImportantFiles(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-emerald-300 text-xs font-semibold rounded-xl border border-emerald-500/35"
            title="Store PDFs, DWGs, Matrices, Tax Receipts & Undertakings"
          >
            <FolderLock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">My Files ({importantFileCount})</span>
          </button>

          <button
            onClick={() => setShowSampleVault(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-champagne text-xs font-semibold rounded-xl border border-champagne/35"
            title="Store Official Residential & Commercial Sample DXFs"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Samples ({vaultCount})</span>
          </button>

          <button
            onClick={() => setShowApiSettings(true)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl border ${
              isGroqConfigured()
                ? 'bg-violet-950/40 text-violet-300 border-violet-500/40'
                : 'bg-amber-950/40 text-amber-300 border-amber-500/40'
            }`}
            title="Configure & Test Groq API Key (Fixes 401)"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">API Key</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold rounded-xl"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload .DXF
          </button>

          {user.isGuest ? (
            <button
              onClick={() => setShowAuthModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs rounded-xl border border-slate-800"
            >
              <LogIn className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          ) : (
            <button
              onClick={() => logoutFirebase()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-950/50 text-emerald-300 text-xs rounded-xl border border-emerald-500/40"
            >
              <span className="max-w-[75px] truncate">{user.displayName}</span>
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      {toast && (
        <div className="bg-cyan-950/95 border-b border-cyan-500/40 text-cyan-200 text-xs px-4 py-2 text-center font-medium">
          {toast}
        </div>
      )}

      {/* =====================================================================
          STAGE 1: UPLOAD DXF + COORDINATE CHECKER + SAMPLE VAULT SETUP
      ===================================================================== */}
      {stage === 'UPLOAD' && (
        <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
          <div className="max-w-5xl w-full grid lg:grid-cols-2 gap-6">
            {/* LEFT: Drag & Drop DXF Upload */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) processUploadedFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="glass-panel border-2 border-dashed border-cyan-500/50 hover:border-cyan-400 rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition"
            >
              <div className="w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center mb-4">
                <Upload className="w-8 h-8 text-cyan-400" />
              </div>
              <h1 className="text-lg font-bold text-white">Drop Your AutoCAD .DXF Here</h1>
              <p className="text-xs text-slate-400 mt-2 max-w-sm leading-relaxed">
                Checks missing drawings, predicts exact K-SMART portal errors, compares against your stored official Sample Vault files, and gives AutoCAD fix steps for every single error.
              </p>
              <div className="mt-5 px-4 py-2 bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-bold text-xs rounded-xl">
                Choose .DXF File From PC
              </div>

              <div className="mt-6 pt-5 border-t border-slate-800 w-full space-y-2" onClick={(e) => e.stopPropagation()}>
                <div className="text-[11px] text-slate-400">Or test immediately with built-in sample files:</div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button onClick={() => loadDemoPreset('SFR_ERRORS')} className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-rose-300 text-[11px] rounded-lg">
                    Test House (Errors)
                  </button>
                  <button onClick={() => loadDemoPreset('SFR_CLEAN')} className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-300 text-[11px] rounded-lg">
                    Test Clean House
                  </button>
                  <button onClick={() => loadDemoPreset('GENERAL_COMMERCIAL')} className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-champagne text-[11px] rounded-lg">
                    Test Commercial
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT: COORDINATE CHECKER + PROJECT SETTINGS */}
            <div className="glass-panel border border-slate-800 rounded-2xl p-6 space-y-4">
              {/* COORDINATE PASTE CHECKER */}
              <div className="bg-cyan-950/25 border border-cyan-500/35 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-cyan-200 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-cyan-400" />
                    Paste Plot Coordinate / Google Maps Link
                  </div>
                  <span className="text-[10px] font-mono text-cyan-400">Auto-Checks Zones</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Checks District, Village, Area Type (Panchayat/Municipality/Corp), Coastline CRZ distance, Wayanad Landslide, &amp; Idukki DDMA zone — and pre-fills your 38 PLANINFO keys!
                </p>
                <div className="flex gap-2">
                  <input
                    value={intake.coordinatesInput}
                    onChange={(e) => setIntake((p) => ({ ...p, coordinatesInput: e.target.value }))}
                    placeholder="e.g. 9.0005, 76.7832 or Google Maps URL"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    onClick={handleCheckCoordinates}
                    disabled={coordLoading}
                    className="px-3.5 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs rounded-xl shrink-0 disabled:opacity-50"
                  >
                    {coordLoading ? 'Checking...' : 'Check Plot'}
                  </button>
                </div>

                {intake.coordResult && (
                  <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">
                        {intake.coordResult.district} • {intake.coordResult.villageOrTown}
                      </span>
                      <span className="font-mono text-emerald-400">{intake.coordResult.localBodyGuess}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
                      <div className="bg-slate-900 rounded p-1.5">
                        <span className="text-slate-400">CRZ:</span>{' '}
                        <strong className={intake.coordResult.suggestedPlanInfo.CRZ === 'YES' ? 'text-rose-400' : 'text-emerald-400'}>
                          {intake.coordResult.suggestedPlanInfo.CRZ}
                        </strong>
                      </div>
                      <div className="bg-slate-900 rounded p-1.5">
                        <span className="text-slate-400">Wayanad:</span>{' '}
                        <strong className="text-cyan-300">{intake.coordResult.suggestedPlanInfo.WAYANAD_LANDSLIDE_PRONE_ZONE}</strong>
                      </div>
                      <div className="bg-slate-900 rounded p-1.5">
                        <span className="text-slate-400">Idukki:</span>{' '}
                        <strong className="text-cyan-300">{intake.coordResult.suggestedPlanInfo.DDMA_IDUKKI_ZONE}</strong>
                      </div>
                    </div>
                    {intake.coordResult.warnings.map((w, i) => (
                      <div key={i} className="text-amber-300 text-[10px]">• {w}</div>
                    ))}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={`https://www.google.com/maps/@${intake.coordResult.lat},${intake.coordResult.lng},19z/data=!3m1!1e3`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-cyan-400 hover:underline"
                      >
                        Satellite View <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href="https://ksmart.lsgkerala.gov.in/ui/web-portal"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-emerald-400 hover:underline"
                      >
                        Verify on K-SMART K-Map <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href="http://keralaczma.gov.in/"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-amber-400 hover:underline"
                      >
                        Kerala CZMA <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* CATEGORY + BASIC SETTINGS */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setIntake((p) => ({ ...p, category: 'SFR' }))}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    intake.category === 'SFR' ? 'bg-cyan-500/15 border-cyan-400 text-white' : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <Home className="w-4 h-4 text-cyan-400 mb-0.5" />
                  <div className="text-xs font-bold">Residential (SFR)</div>
                  <div className="text-[10px] text-slate-400">20-Step Matrix</div>
                </button>
                <button
                  onClick={() => setIntake((p) => ({ ...p, category: 'GENERAL' }))}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    intake.category === 'GENERAL' ? 'bg-champagne/15 border-champagne text-white' : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <Building2 className="w-4 h-4 text-champagne mb-0.5" />
                  <div className="text-xs font-bold">Commercial / General</div>
                  <div className="text-[10px] text-slate-400">26-Step + Trees / DA / EV</div>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400 text-[11px]">Local Body</span>
                  <select
                    value={intake.localBodyType}
                    onChange={(e) => setIntake((p) => ({ ...p, localBodyType: e.target.value as any }))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-[11px]"
                  >
                    <option value="GRAMA_PANCHAYAT">Panchayat (KPBR)</option>
                    <option value="MUNICIPALITY">Municipality</option>
                    <option value="CORPORATION">Corporation</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 text-[11px]">Floors</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={intake.storeys}
                    onChange={(e) => setIntake((p) => ({ ...p, storeys: Number(e.target.value) || 1 }))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-[11px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 text-[11px]">Deed Area (m²)</span>
                  <input
                    type="number"
                    value={intake.deedPlotAreaSqm ?? ''}
                    onChange={(e) => setIntake((p) => ({ ...p, deedPlotAreaSqm: e.target.value ? Number(e.target.value) : null }))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-[11px]"
                  />
                </label>
              </div>

              {/* Tax Receipt Vision OCR */}
              <div className="bg-violet-950/25 border border-violet-500/30 rounded-xl p-3 flex items-center justify-between gap-3">
                <div className="text-[11px]">
                  <div className="font-semibold text-violet-200 flex items-center gap-1.5">
                    <ScanText className="w-3.5 h-3.5" />
                    Auto-Fill PLANINFO From Tax Receipt Photo
                  </div>
                  <div className="text-slate-400 text-[10px]">
                    {ocrStatus || 'Groq Vision reads Survey No, Village & converts cents/ares to m²'}
                  </div>
                </div>
                <label className="px-2.5 py-1.5 bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-semibold rounded-lg cursor-pointer shrink-0">
                  Scan Photo
                  <input type="file" accept="image/*" className="hidden" onChange={handleRevenueOcr} />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          STAGE 2: ISSUES REPORT + STEP-BY-STEP YOUTUBE AUTOCAD PLAYBOOK
      ===================================================================== */}
      {stage === 'FIX_ERRORS' && report && drawing && (
        <div className="flex-1 flex min-h-0">
          <aside className="w-72 shrink-0 h-full overflow-hidden">
            <StepChecklistRail
              category={intake.category}
              steps={report.steps}
              selectedStep={selectedStep}
              onSelectStep={(n) => {
                setSelectedStep(n);
                setStepRightMode('STEP_GUIDE');
              }}
            />
          </aside>

          <main className="flex-1 min-w-0 h-full flex flex-col">
            <div className="h-11 shrink-0 bg-[#090e1a] border-b border-slate-800 px-4 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <span className="font-mono font-bold text-cyan-300">{report.completionPct}% Passed</span>
                <span className="text-rose-400 font-mono">{report.blockerCount} Blockers</span>
                <span className="text-amber-400 font-mono">{report.warningCount} Warnings</span>
                {report.comparedSampleName && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-champagne/15 text-champagne border border-champagne/30">
                    vs {report.comparedSampleName}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleApplySafeAutoFixes}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-lg font-semibold"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Auto-Fix Safe Errors
                </button>
                <button
                  onClick={() => setStage('RULES_PLANINFO')}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg font-bold"
                >
                  Next: 38 PlanInfo <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <CadCanvasViewer
                drawing={drawing}
                highlightedHandles={highlightedHandles}
                onDropFile={processUploadedFile}
              />
            </div>
          </main>

          {/* Right Panel: Toggle between Full Missing/Error Report & Step-by-Step AutoCAD Guide */}
          <aside className="w-[420px] shrink-0 border-l border-slate-800 glass-panel flex flex-col h-full">
            <div className="grid grid-cols-2 border-b border-slate-800 text-xs font-semibold">
              <button
                onClick={() => setStepRightMode('MISSING_REPORT')}
                className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 ${
                  stepRightMode === 'MISSING_REPORT' ? 'border-rose-400 text-rose-300 bg-slate-800/40' : 'border-transparent text-slate-400'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                Missing &amp; K-SMART Errors
              </button>
              <button
                onClick={() => setStepRightMode('STEP_GUIDE')}
                className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 ${
                  stepRightMode === 'STEP_GUIDE' ? 'border-cyan-400 text-cyan-300 bg-slate-800/40' : 'border-transparent text-slate-400'
                }`}
              >
                <BookOpenCheck className="w-3.5 h-3.5" />
                Step {activeStepResult?.step.code} AutoCAD Guide
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {stepRightMode === 'MISSING_REPORT' && (
                <>
                  {/* 1. What Drawings Are Missing */}
                  <div className="space-y-2">
                    <div className="font-bold text-white text-xs uppercase tracking-wide">
                      1. Missing Drawings &amp; Sheets Check
                    </div>
                    {report.missingDrawings.map((md) => (
                      <div key={md.id} className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex items-start gap-2">
                        {md.status === 'PRESENT' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : md.status === 'PARTIAL' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100">{md.name}</div>
                          <div className="text-[11px] text-slate-400">{md.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 2. Predicted K-SMART Portal Errors */}
                  <div className="space-y-2">
                    <div className="font-bold text-rose-300 text-xs uppercase tracking-wide flex items-center gap-1.5">
                      <Radar className="w-4 h-4" />
                      2. Exact Errors K-SMART Will Show ({report.radarIssues.length})
                    </div>
                    {report.radarIssues.length === 0 ? (
                      <div className="bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-3 text-emerald-300">
                        Zero high-frequency K-SMART rejection traps detected!
                      </div>
                    ) : (
                      report.radarIssues.map((iss) => (
                        <div
                          key={iss.id}
                          onClick={() => {
                            setSelectedStep(iss.stepNumber);
                            setHighlightedHandles(iss.entityHandles);
                            setStepRightMode('STEP_GUIDE');
                          }}
                          className="bg-slate-950 border border-rose-500/30 hover:border-rose-400 rounded-xl p-3 cursor-pointer space-y-1"
                        >
                          <div className="font-mono text-[10px] text-amber-300 bg-amber-950/30 px-2 py-1 rounded">
                            K-SMART Error: “{iss.ksmartErrorText || iss.title}”
                          </div>
                          <div className="font-semibold text-white">Step {iss.stepNumber}: {iss.title}</div>
                          <div className="text-[11px] text-slate-400">{iss.detail}</div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* 3. Live Sample Vault Layer Comparison */}
                  {report.comparedSampleName && (
                    <div className="space-y-2">
                      <div className="font-bold text-champagne text-xs uppercase tracking-wide">
                        3. Diff vs Stored Sample ({report.comparedSampleName})
                      </div>
                      {report.sampleDiffs.length === 0 ? (
                        <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3 text-emerald-300">
                          All layers match your stored official sample!
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto">
                          {report.sampleDiffs.slice(0, 25).map((sd, idx) => (
                            <div key={idx} className="bg-slate-950 border border-slate-800 rounded-lg p-2 font-mono text-[10px]">
                              <span className="text-rose-400">{sd.problem}</span> — <span className="text-cyan-300">{sd.layerName}</span>
                              <div className="text-slate-400">Expected: {sd.expected} | Found: {sd.found}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {stepRightMode === 'STEP_GUIDE' && activeStepResult && (
                <div className="space-y-3.5">
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-cyan-400 font-bold">
                        STEP {activeStepResult.step.code} • Video {activeStepResult.step.videoTimestamp}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        activeStepResult.status === 'PASS' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                      }`}>
                        {activeStepResult.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white">{activeStepResult.step.title}</h3>
                    <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed">
                      {activeStepResult.step.whatToDo}
                    </p>
                  </div>

                  {/* Exact AutoCAD Step-by-Step Instructions from Video */}
                  <div className="bg-cyan-950/20 border border-cyan-500/30 rounded-xl p-3.5 space-y-2">
                    <div className="font-bold text-cyan-300 text-[11px] uppercase">
                      How to Do &amp; Fix This Step in AutoCAD
                    </div>
                    <ol className="list-decimal pl-4 space-y-1.5 text-[11px] text-slate-200 leading-relaxed">
                      {activeStepResult.step.autocadSteps.map((st, idx) => (
                        <li key={idx}>{st}</li>
                      ))}
                    </ol>
                  </div>

                  {/* Issues Found in User's File for This Step */}
                  <div className="space-y-2">
                    <div className="font-bold text-slate-300 text-[11px] uppercase">
                      Issues Found in Your Drawing ({activeStepResult.issues.length})
                    </div>
                    {activeStepResult.issues.length === 0 ? (
                      <div className="bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-3 text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{activeStepResult.waiverNote || 'Passed cleanly!'}</span>
                      </div>
                    ) : (
                      activeStepResult.issues.map((issue) => (
                        <div
                          key={issue.id}
                          onClick={() => setHighlightedHandles(issue.entityHandles)}
                          className="bg-slate-950 border border-slate-800 hover:border-rose-500/60 rounded-xl p-3 cursor-pointer space-y-1"
                        >
                          <div className="font-semibold text-white">{issue.title}</div>
                          {issue.ksmartErrorText && (
                            <div className="font-mono text-[10px] text-amber-300">
                              K-SMART Msg: “{issue.ksmartErrorText}”
                            </div>
                          )}
                          <p className="text-[11px] text-slate-400">{issue.detail}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={handleAskStepAi}
                      disabled={aiLoading}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-xl font-semibold disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {aiLoading ? 'Asking Qwen 3.8...' : 'AI Malayalam / EN Fix'}
                    </button>
                    <button
                      onClick={() => {
                        const r = window.prompt('Mark N/A reason:', 'Not applicable on this site');
                        if (r) setWaivers((w) => ({ ...w, [activeStepResult.step.stepNumber]: r }));
                      }}
                      className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl border border-slate-700"
                    >
                      Skip / N/A
                    </button>
                  </div>

                  {aiGuide && (
                    <AiFormattedResponse
                      modelUsed={aiGuide.modelUsed}
                      title={`Step ${activeStepResult.step.code} — AI Fix`}
                      text={[
                        '### Direct Answer',
                        aiGuide.summary,
                        '',
                        '### AutoCAD Steps',
                        ...aiGuide.autocadCommands.map((c, idx) => `${idx + 1}. ${c}`),
                        '',
                        '### Malayalam Note',
                        aiGuide.malayalamSummary,
                        '',
                        '### Watch Out',
                        `- ${aiGuide.manualWarning}`,
                      ].join('\n')}
                    />
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* =====================================================================
          STAGE 3: ALL 38 OFFICIAL VER 3.1 PLANINFO DETAILS + RULES + AI
      ===================================================================== */}
      {stage === 'RULES_PLANINFO' && report && drawing && (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-5">
            {/* LEFT 7 COLS: All 38 Official Ver 3.1 PLANINFO Keys with Explanations */}
            <div className="lg:col-span-7 glass-panel border border-slate-800 rounded-2xl p-5 flex flex-col max-h-[80vh]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-bold text-white">All 38 Official K-SMART Ver 3.1 PLANINFO Details to Fill</h2>
                  <p className="text-[11px] text-slate-400">
                    Red labels are locked K-SMART keys. Edit yellow values below (missing keys auto-inject into your DXF!).
                  </p>
                </div>
                <button
                  onClick={handleApplySafeAutoFixes}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl"
                >
                  Save All 38 Into .DXF
                </button>
              </div>

              <div className="flex flex-wrap gap-1 mb-3">
                {[
                  'ALL',
                  'Location & Revenue',
                  'Plot & Hazard Zones',
                  'Access & NOCs',
                  'Parking & Master Plan',
                  'Commercial & Alterations',
                  'Electrical & Utilities',
                ].map((grp) => (
                  <button
                    key={grp}
                    onClick={() => setPlanInfoGroupFilter(grp)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold ${
                      planInfoGroupFilter === grp
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : 'bg-slate-900 text-slate-400 border border-slate-800'
                    }`}
                  >
                    {grp}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {OFFICIAL_38_PLANINFO_FIELDS.filter(
                  (f) => planInfoGroupFilter === 'ALL' || f.group === planInfoGroupFilter
                ).map((field) => {
                  const found = planInfoLookup[field.key];
                  const val = planInfoEdits[field.key] ?? found?.value ?? field.sampleDefault;
                  const isMissing = !found;
                  const isPlaceholder = /^(SAMPLE|YES\/NO|XXXX|VERIFY_)/i.test(val);
                  return (
                    <div
                      key={field.key}
                      className={`bg-slate-950 border rounded-xl p-2.5 space-y-1 ${
                        isMissing || isPlaceholder ? 'border-amber-500/45' : 'border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-rose-400 font-semibold flex-1 truncate" title={field.key}>
                          {field.key}
                        </span>
                        {isMissing && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                            MISSING IN DXF
                          </span>
                        )}
                        <input
                          value={val}
                          onChange={(e) => setPlanInfoEdits((p) => ({ ...p, [field.key]: e.target.value }))}
                          className={`w-36 bg-slate-900 border rounded-lg px-2 py-1 font-mono text-[11px] ${
                            isPlaceholder ? 'border-amber-400 text-amber-300' : 'border-slate-700 text-yellow-300'
                          }`}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400">{field.whatToFill}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT 5 COLS: Rules Summary + AI Scrutiny Helper */}
            <div className="lg:col-span-5 space-y-5">
              <div className="glass-panel border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-cyan-400" />
                    KMBR / KPBR Calculated Summary
                  </h2>
                  <span className="text-[10px] font-mono text-emerald-300">
                    {report.metrics.selfCertEligible ? 'Self-Cert Eligible' : 'Standard Permit'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <MetricBox label="CAD Plot Area" val={report.metrics.plotAreaCadSqm ? `${report.metrics.plotAreaCadSqm.toFixed(1)} m²` : 'Missing'} sub={`Deed: ${report.metrics.plotAreaDeedSqm ?? '—'} m²`} />
                  <MetricBox label="Coverage %" val={report.metrics.coveragePct ? `${report.metrics.coveragePct.toFixed(1)}%` : '—'} sub={`Max: ${report.metrics.maxAllowedCoveragePct}%`} />
                  <MetricBox label="Net Built-Up" val={`${report.metrics.netBuiltUpAreaSqm.toFixed(1)} m²`} sub={`FSI: ${report.metrics.fsi?.toFixed(2) ?? '—'} / ${report.metrics.maxAllowedFsi}`} />
                  <MetricBox label="Building Height" val={report.metrics.buildingHeightM ? `${report.metrics.buildingHeightM.toFixed(2)} m` : 'Missing'} sub={`Occupancy: ${report.metrics.detectedOccupancyLabel}`} />
                </div>
              </div>

              <div className="glass-panel border border-slate-800 rounded-2xl p-5 flex flex-col h-[360px]">
                <h2 className="text-sm font-bold text-white flex items-center gap-1.5 mb-2">
                  <Sparkles className="w-4 h-4 text-violet-400" />
                  AI K-SMART Error Helper (Groq Qwen 3.8)
                </h2>
                <div className="flex-1 overflow-y-auto space-y-2 mb-3">
                  {copilotHistory.length === 0 && (
                    <div className="text-[11px] text-slate-500 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                      Paste any K-SMART rejection error or ask about any of the 38 PLANINFO fields in English or Malayalam.
                    </div>
                  )}
                  {copilotHistory.map((m, i) =>
                    m.role === 'user' ? (
                      <div key={i} className="p-2.5 rounded-xl text-xs bg-cyan-950/50 border border-cyan-500/30 ml-6 text-slate-100">
                        {m.text}
                      </div>
                    ) : (
                      <AiFormattedResponse key={i} text={m.text} title="K-SMART AI Answer" />
                    )
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={copilotInput}
                    onChange={(e) => setCopilotInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendCopilot()}
                    placeholder="Ask AI or paste K-SMART error..."
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button onClick={handleSendCopilot} className="px-3 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-xl">
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                onClick={() => setStage('EXPORT')}
                className="w-full py-2.5 bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2"
              >
                Proceed to Step 4: Export for K-SMART <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          STAGE 4: FINAL EXPORT
      ===================================================================== */}
      {stage === 'EXPORT' && report && drawing && (
        <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
          <div className="max-w-2xl w-full glass-panel border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">Export Final Files for K-SMART Portal</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {drawing.fileName} • {report.completionPct}% Passed ({report.blockerCount} blockers left)
                </p>
              </div>
              <button
                onClick={async () => {
                  const res = await saveProjectAudit(user, 'ksmart-proj', intake, report, drawing.rawDxfText, drawing.fileName);
                  showToast(`Saved (${res.storageMode})!`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-300 text-xs font-semibold rounded-xl"
              >
                <Cloud className="w-3.5 h-3.5" /> Save Audit
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                onClick={() =>
                  downloadTextFile(
                    `ksmart_fix_${intake.category.toLowerCase()}.lsp`,
                    generateAutoLispPatch(intake, report, activeSample)
                  )
                }
                className="p-4 rounded-xl bg-violet-950/30 hover:bg-violet-950/50 border border-violet-500/40 text-left"
              >
                <FileCode2 className="w-5 h-5 text-violet-400 mb-2" />
                <div className="text-xs font-bold text-white">1. Download AutoCAD .LSP Fix</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Uses your stored Sample Vault layers (or Ver 3.1 defaults). Run APPLOAD → KSMARTFIX inside AutoCAD.
                </div>
              </button>

              <button
                disabled={!licenseeSignedOff}
                onClick={() => {
                  const { patchedDxf } = applySafeDxfAutoFixes(drawing, planInfoEdits);
                  downloadTextFile(`ksmart_ready_${drawing.fileName}`, patchedDxf);
                }}
                className="p-4 rounded-xl bg-emerald-950/30 hover:bg-emerald-950/50 disabled:opacity-40 border border-emerald-500/40 text-left"
              >
                <Download className="w-5 h-5 text-emerald-400 mb-2" />
                <div className="text-xs font-bold text-white">2. Download Patched .DXF</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Includes all 38 Ver 3.1 PLANINFO keys, Meters units, and strictly 0° horizontal Section level LINEs.
                </div>
              </button>
            </div>

            <label className="flex items-start gap-2.5 bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={licenseeSignedOff}
                onChange={(e) => setLicenseeSignedOff(e.target.checked)}
                className="mt-0.5 rounded border-slate-600 bg-slate-800 text-cyan-500"
              />
              <span>
                <strong>Licensee Sign-Off:</strong> Verified setbacks, K-SMART Know-Your-Land GIS zones, and exact Possession Certificate &amp; Tax Receipt area match.
              </span>
            </label>
          </div>
        </div>
      )}

      {uploadErrorModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel border border-amber-500/40 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <FileWarning className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">{uploadErrorModal.title}</h3>
              </div>
              <button onClick={() => setUploadErrorModal(null)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-slate-300">{uploadErrorModal.message}</p>
            {uploadErrorModal.steps && (
              <ol className="list-decimal pl-5 space-y-1 text-xs text-cyan-200 bg-slate-950 rounded-xl p-3">
                {uploadErrorModal.steps.map((s, i) => <li key={i}>{s}</li>)}
              </ol>
            )}
            <div className="flex justify-end">
              <button
                onClick={() => {
                  setUploadErrorModal(null);
                  fileInputRef.current?.click();
                }}
                className="px-4 py-2 bg-cyan-500 text-slate-950 font-bold text-xs rounded-xl"
              >
                Choose .DXF File
              </button>
            </div>
          </div>
        </div>
      )}

      {sharedModals}
    </div>
  );
}

const MetricBox: React.FC<{ label: string; val: string; sub: string }> = ({ label, val, sub }) => (
  <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
    <div className="text-[10px] text-slate-400 uppercase">{label}</div>
    <div className="text-sm font-bold font-mono text-white mt-0.5">{val}</div>
    <div className="text-[10px] text-slate-500">{sub}</div>
  </div>
);
