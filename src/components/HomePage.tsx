import React from 'react';
import {
  Compass,
  UploadCloud,
  ArrowRight,
  CheckCircle2,
  BookOpen,
  Scale,
  Sparkles,
  FolderLock,
  Layers,
  KeyRound,
  LogIn,
  LogOut,
  FileCode2,
  ShieldCheck,
  Radar,
  MapPin,
} from 'lucide-react';
import { AuthUserProfile } from '../types/ksmart';
import { isGroqConfigured } from '../services/groqAi';
import { isFirebaseConfigured } from '../services/firebase';

interface HomePageProps {
  user: AuthUserProfile;
  importantFileCount: number;
  sampleVaultCount: number;
  manualCompletedCount: number;
  onOpenManualStudio: (initialTab?: 'STEPS' | 'RULES_2019') => void;
  onOpenDxfChecker: () => void;
  onOpenImportantFiles: () => void;
  onOpenSampleVault: () => void;
  onOpenApiSettings: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  user,
  importantFileCount,
  sampleVaultCount,
  manualCompletedCount,
  onOpenManualStudio,
  onOpenDxfChecker,
  onOpenImportantFiles,
  onOpenSampleVault,
  onOpenApiSettings,
  onOpenAuth,
  onLogout,
}) => {
  return (
    <div className="min-h-screen hero-mesh flex flex-col text-slate-100">
      {/* SLEEK GLASS HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-800/70 bg-[#050811]/75 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-400 via-emerald-400 to-champagne flex items-center justify-center font-display font-extrabold text-slate-950 text-sm shadow-lg shadow-cyan-500/20">
              KS
            </div>
            <div>
              <div className="font-display font-bold text-base tracking-tight text-white flex items-center gap-2">
                K-SMART e-DCR Studio
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-champagne/15 text-champagne border border-champagne/30">
                  Ver 3.1 • 2026
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Kerala Building Permit CAD Workbench &amp; KMBR/KPBR 2019–2026 Compliance
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenImportantFiles}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-emerald-300 text-xs font-semibold transition"
            >
              <FolderLock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">My Files ({importantFileCount})</span>
            </button>

            <button
              onClick={onOpenSampleVault}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-champagne text-xs font-semibold transition"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sample Vault ({sampleVaultCount})</span>
            </button>

            <button
              onClick={onOpenApiSettings}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                isGroqConfigured()
                  ? 'bg-violet-950/50 border-violet-500/40 text-violet-300 hover:bg-violet-900/50'
                  : 'bg-amber-950/40 border-amber-500/40 text-amber-300 hover:bg-amber-900/40'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {isGroqConfigured() ? 'Groq Ready' : 'API Key'}
              </span>
            </button>

            {user.isGuest ? (
              <button
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-slate-700 text-slate-200 text-xs font-semibold transition"
              >
                <LogIn className="w-3.5 h-3.5 text-cyan-400" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs font-semibold"
              >
                <span className="max-w-[90px] truncate">{user.displayName}</span>
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* HERO + TWO PRIMARY WORKFLOW CARDS */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-5 py-10 md:py-14 flex flex-col justify-center">
        {/* Hero Copy */}
        <div className="text-center max-w-3xl mx-auto mb-10 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            Choose your permit drafting workflow
          </div>
          <h1 className="font-display text-3xl md:text-5xl font-extrabold tracking-tight text-white leading-[1.12]">
            Prepare Zero-Error{' '}
            <span className="bg-gradient-to-r from-cyan-400 via-emerald-400 to-champagne bg-clip-text text-transparent">
              K-SMART Permit Plans
            </span>
          </h1>
          <p className="text-sm md:text-base text-slate-400 leading-relaxed">
            Draft from scratch in AutoCAD using our interactive 20-step Malayalam tutorial guide &amp; KMBR/KPBR 2019 rule checker — or upload an existing <span className="font-mono text-cyan-300">.DXF</span> to catch scrutiny rejection traps automatically.
          </p>
        </div>

        {/* TWO MAIN SIGNATURE CARDS */}
        <div className="grid lg:grid-cols-2 gap-6 max-w-6xl mx-auto w-full">
          {/* OPTION 1: MANUAL STEP-BY-STEP + 2019 BUILDING RULES */}
          <div className="card-hover-glow relative rounded-3xl p-[1px] bg-gradient-to-b from-champagne/40 via-slate-700/40 to-slate-800/40 shadow-2xl shadow-black/40">
            <div className="h-full rounded-3xl bg-[#090f1d]/95 backdrop-blur-xl p-7 md:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-champagne/25 to-amber-500/10 border border-champagne/40 flex items-center justify-center">
                    <Compass className="w-6 h-6 text-champagne" />
                  </div>
                  <span className="text-[11px] font-mono px-3 py-1 rounded-full bg-champagne/10 text-champagne border border-champagne/30">
                    OPTION 01 • MANUAL BUILDER
                  </span>
                </div>

                <div>
                  <h2 className="font-display text-xl md:text-2xl font-bold text-white">
                    K-SMART Manual Step-by-Step Guide &amp; 2019 Building Rules
                  </h2>
                  <p className="text-xs md:text-sm text-slate-400 mt-2 leading-relaxed">
                    Follow all <strong className="text-slate-200">20 exact AutoCAD steps</strong> from the official Malayalam K-SMART tutorial side-by-side while drafting, plus verify <strong className="text-champagne">KMBR / KPBR 2019 (+ 2025/2026)</strong> setbacks, coverage, FSI, room sizes &amp; stairs.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                  <FeaturePill icon={<BookOpen className="w-3.5 h-3.5 text-champagne" />} text="20 AutoCAD Steps + Exact Commands" />
                  <FeaturePill icon={<Scale className="w-3.5 h-3.5 text-emerald-400" />} text="KMBR / KPBR 2019 Rule Calculator" />
                  <FeaturePill icon={<CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />} text={`Live Progress (${manualCompletedCount}/20 done)`} />
                  <FeaturePill icon={<FileCode2 className="w-3.5 h-3.5 text-violet-400" />} text="Video Timestamps + .LSP Setup" />
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  onClick={() => onOpenManualStudio('STEPS')}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-champagne to-amber-400 hover:opacity-95 text-slate-950 font-bold text-xs md:text-sm transition shadow-lg shadow-amber-500/15"
                >
                  Start 20-Step AutoCAD Guide
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onOpenManualStudio('RULES_2019')}
                  className="px-4 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-champagne font-semibold text-xs transition"
                >
                  2019 Rules Check
                </button>
              </div>
            </div>
          </div>

          {/* OPTION 2: UPLOAD & AUDIT EXISTING DRAWING (FULL v3.1 APP) */}
          <div className="card-hover-glow relative rounded-3xl p-[1px] bg-gradient-to-b from-cyan-400/50 via-emerald-500/35 to-slate-800/40 shadow-2xl shadow-cyan-950/30">
            <div className="h-full rounded-3xl bg-[#090f1d]/95 backdrop-blur-xl p-7 md:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/25 to-emerald-500/15 border border-cyan-400/40 flex items-center justify-center">
                    <UploadCloud className="w-6 h-6 text-cyan-400" />
                  </div>
                  <span className="text-[11px] font-mono px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                    OPTION 02 • AUTOMATED CHECKER
                  </span>
                </div>

                <div>
                  <h2 className="font-display text-xl md:text-2xl font-bold text-white">
                    Upload &amp; Check Existing Drawing (.DXF Pre-Scrutiny App)
                  </h2>
                  <p className="text-xs md:text-sm text-slate-400 mt-2 leading-relaxed">
                    Drop your existing AutoCAD <span className="font-mono text-cyan-300">.DXF</span> to automatically audit every layer, highlight broken vertices on the 2D CAD canvas, check plot coordinates, edit all <strong className="text-slate-200">38 Ver 3.1 PLANINFO keys</strong> &amp; export fixed files.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                  <FeaturePill icon={<Radar className="w-3.5 h-3.5 text-rose-400" />} text="Common K-SMART Error Radar" />
                  <FeaturePill icon={<MapPin className="w-3.5 h-3.5 text-cyan-400" />} text="Coordinate CRZ / Zone Checker" />
                  <FeaturePill icon={<ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />} text="38 Ver 3.1 PLANINFO Auto-Patch" />
                  <FeaturePill icon={<Sparkles className="w-3.5 h-3.5 text-violet-400" />} text="Groq Qwen 3.8 AI + Sample Diff" />
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={onOpenDxfChecker}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:opacity-95 text-slate-950 font-bold text-xs md:text-sm transition shadow-lg shadow-cyan-500/20"
                >
                  Open Existing Drawing Upload &amp; Checker
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM STATUS & VAULT QUICK STRIP */}
        <div className="max-w-6xl mx-auto w-full mt-8 grid sm:grid-cols-3 gap-3 text-xs">
          <button
            onClick={onOpenImportantFiles}
            className="glass-panel border border-slate-800/90 hover:border-emerald-500/40 rounded-2xl p-4 text-left flex items-center justify-between transition"
          >
            <div>
              <div className="font-semibold text-white flex items-center gap-1.5">
                <FolderLock className="w-4 h-4 text-emerald-400" />
                Important Files Vault
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {importantFileCount} file(s) stored (PDF, DWG, Tax, Matrix)
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500" />
          </button>

          <button
            onClick={onOpenSampleVault}
            className="glass-panel border border-slate-800/90 hover:border-champagne/40 rounded-2xl p-4 text-left flex items-center justify-between transition"
          >
            <div>
              <div className="font-semibold text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-champagne" />
                Official Sample DXF Vault
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {sampleVaultCount} / 3 sample blueprints locked
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500" />
          </button>

          <button
            onClick={onOpenApiSettings}
            className="glass-panel border border-slate-800/90 hover:border-violet-500/40 rounded-2xl p-4 text-left flex items-center justify-between transition"
          >
            <div>
              <div className="font-semibold text-white flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-violet-400" />
                Cloud &amp; AI Status
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Firebase: {isFirebaseConfigured() ? 'Connected' : 'Local'} • Groq: {isGroqConfigured() ? 'Ready' : 'Click to Set'}
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500" />
          </button>
        </div>
      </main>
    </div>
  );
};

const FeaturePill: React.FC<{ icon: React.ReactNode; text: string }> = ({ icon, text }) => (
  <div className="flex items-center gap-2 bg-slate-950/75 border border-slate-800/90 rounded-xl px-3 py-2 text-slate-200">
    {icon}
    <span className="truncate">{text}</span>
  </div>
);
