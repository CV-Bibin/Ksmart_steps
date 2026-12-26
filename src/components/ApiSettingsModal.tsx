import React, { useState } from 'react';
import { X, KeyRound, CheckCircle2, XCircle, ExternalLink } from 'lucide-react';
import {
  getActiveGroqApiKey,
  setGroqApiKeyOverride,
  testGroqConnection,
} from '../services/groqAi';

interface ApiSettingsModalProps {
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({ onClose, onToast }) => {
  const [groqKey, setGroqKey] = useState(getActiveGroqApiKey());
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; status: number; message: string } | null>(null);

  const handleTestAndSave = async () => {
    setTesting(true);
    setResult(null);
    const res = await testGroqConnection(groqKey);
    setResult(res);
    setTesting(false);
    if (res.ok) {
      setGroqApiKeyOverride(groqKey);
      onToast('Groq API key verified (HTTP 200) and saved!');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel border border-slate-700/80 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-violet-400" />
            <div>
              <h2 className="text-sm font-bold text-white">Groq AI Key &amp; 401 Troubleshooter</h2>
              <p className="text-[11px] text-slate-400">Fix HTTP 401 errors instantly without restarting Vite</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1 text-slate-300">
            <div className="font-semibold text-amber-300">Why Groq returns 401 Unauthorized:</div>
            <ul className="list-disc pl-4 text-[11px] text-slate-400 space-y-0.5">
              <li>Key is missing, deleted/revoked, or still set to the sample placeholder in <span className="font-mono">.env</span>.</li>
              <li>You edited <span className="font-mono">.env</span> without restarting <span className="font-mono">npm run dev</span>.</li>
              <li>Extra spaces, quotes, or a missing <span className="font-mono">gsk_</span> prefix.</li>
            </ul>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-200">Groq API Key (starts with gsk_)</label>
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline"
              >
                Create Free Key <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <input
              type="password"
              value={groqKey}
              onChange={(e) => setGroqKey(e.target.value)}
              placeholder="gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 font-mono text-xs text-white focus:outline-none focus:border-violet-400"
            />
          </div>

          {result && (
            <div
              className={`rounded-xl p-3 border flex items-start gap-2 ${
                result.ok
                  ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
              }`}
            >
              {result.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              )}
              <span>{result.message}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              onClick={() => {
                setGroqKey('');
                setGroqApiKeyOverride('');
                setResult(null);
                onToast('Cleared saved Groq key override (reverted to .env).');
              }}
              className="text-slate-400 hover:text-slate-200 text-[11px]"
            >
              Reset to .env
            </button>
            <div className="flex gap-2">
              <button onClick={onClose} className="px-3 py-2 text-slate-300 hover:text-white">
                Close
              </button>
              <button
                onClick={handleTestAndSave}
                disabled={testing}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-xl disabled:opacity-50"
              >
                {testing ? 'Testing...' : 'Test & Save Key'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
