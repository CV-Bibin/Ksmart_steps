import React, { useState } from 'react';
import { X, Shield, Mail, Lock, User, LogIn } from 'lucide-react';
import {
  isFirebaseConfigured,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
} from '../services/firebase';

interface AuthModalProps {
  onClose: () => void;
  onSuccessToast: (msg: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose, onSuccessToast }) => {
  const [mode, setMode] = useState<'LOGIN' | 'SIGNUP'>('LOGIN');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const configured = isFirebaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      if (mode === 'LOGIN') {
        await loginWithEmail(email, password);
        onSuccessToast('Signed in with Firebase Auth!');
      } else {
        await registerWithEmail(name, email, password);
        onSuccessToast('Account created & signed in!');
      }
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setErr('');
    setLoading(true);
    try {
      await loginWithGoogle();
      onSuccessToast('Signed in with Google!');
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Google Sign-In failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel border border-slate-700/80 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400 to-emerald-400 flex items-center justify-center text-slate-950 font-bold">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Licensee Cloud Account</h2>
              <p className="text-[11px] text-slate-400">Sync client projects & Ver 3.1 packs to Firebase</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {!configured && (
            <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-3 text-xs text-amber-200 leading-relaxed">
              <strong>Firebase keys not set yet:</strong> Paste your Firebase Web App keys in{' '}
              <span className="font-mono text-amber-300">.env</span> and enable Google / Email Auth in Firebase Console. Meanwhile, you can use all CAD features in Local Guest Mode!
            </div>
          )}

          {err && (
            <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-2.5 text-xs text-rose-200">
              {err}
            </div>
          )}

          <button
            onClick={handleGoogle}
            disabled={loading || !configured}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-xs flex items-center justify-center gap-2 transition disabled:opacity-40"
          >
            <LogIn className="w-4 h-4" />
            Continue with Google
          </button>

          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <div className="flex-1 h-px bg-slate-800" />
            <span>OR EMAIL</span>
            <div className="flex-1 h-px bg-slate-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'SIGNUP' && (
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Engineer / Architect Name"
                  className="w-full bg-slate-950/90 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            )}
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full bg-slate-950/90 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                className="w-full bg-slate-950/90 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !configured}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:opacity-95 text-slate-950 font-bold text-xs transition disabled:opacity-40"
            >
              {loading ? 'Please wait...' : mode === 'LOGIN' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              onClick={() => setMode((m) => (m === 'LOGIN' ? 'SIGNUP' : 'LOGIN'))}
              className="text-cyan-400 hover:text-cyan-300"
            >
              {mode === 'LOGIN' ? 'Need an account? Sign Up' : 'Already have an account? Sign In'}
            </button>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
              Continue as Guest
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
