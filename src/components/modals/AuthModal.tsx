import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  CloudUpload,
  LogIn,
  LogOut,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { syncAllLocalStationsNow } from '../../hooks/useCloudSync';
import { auth, googleProvider, isFirebaseConfigured } from '../../lib/firebase';
import { useAuthStore } from '../../store/useAuthStore';
import { useStationStore } from '../../store/useStationStore';
import { Modal } from '../common/Modal';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha inválidos.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já possui uma conta cadastrada.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Formato de e-mail inválido.';
    case 'auth/popup-closed-by-user':
      return 'Login com Google cancelado.';
    case 'auth/unauthorized-domain':
      return 'Domínio não autorizado no Firebase Console (Authentication > Settings > Authorized domains).';
    case 'auth/operation-not-allowed':
      return 'Provedor de login ainda não habilitado no Firebase Console (Authentication > Sign-in method).';
    default:
      return err instanceof Error ? err.message : 'Erro ao autenticar.';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const user = useAuthStore((s) => s.user);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const lastSyncedAt = useAuthStore((s) => s.lastSyncedAt);
  const syncError = useAuthStore((s) => s.syncError);
  const cloudStationIds = useAuthStore((s) => s.cloudStationIds);

  const localCount = useStationStore((s) => s.libraryMeta.length);
  const addToast = useStationStore((s) => s.addToast);

  const handleGoogleSignIn = async () => {
    if (!auth || !googleProvider) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      addToast('success', 'Conectado com sucesso ao Cloud Firestore.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !email.trim() || !password) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      }
      addToast('success', 'Conectado com sucesso ao Cloud Firestore.');
      setPassword('');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    await signOut(auth);
    addToast('info', 'Desconectado da nuvem. Os dados continuam salvos localmente.');
  };

  const handleUploadAll = async () => {
    setBusy(true);
    await syncAllLocalStationsNow();
    setBusy(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-md"
      title={user ? 'Sincronização Cloud Firestore' : 'Conectar ao Cloud Firestore'}
      subtitle={
        user
          ? 'Seus postos são sincronizados automaticamente em equipe'
          : 'Entre para enviar seus postos locais e compartilhar com a equipe'
      }
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
          <Cloud className="h-4 w-4" />
        </div>
      }
    >
      <div className="space-y-4 overflow-y-auto p-5">
        {!isFirebaseConfigured ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300">
            Variáveis <code>VITE_FIREBASE_*</code> não configuradas no arquivo{' '}
            <code>.env</code>.
          </div>
        ) : user ? (
          <>
            {/* Signed-in account card */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {user.displayName || user.email || 'Técnico conectado'}
                </div>
                {user.email && user.displayName ? (
                  <div className="truncate text-xs text-slate-500">
                    {user.email}
                  </div>
                ) : null}
              </div>

              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  syncStatus === 'synced'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : syncStatus === 'syncing'
                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                      : syncStatus === 'offline'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                }`}
              >
                {syncStatus === 'synced' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : syncStatus === 'syncing' ? (
                  <RefreshCw className="h-3 w-3 animate-spin" />
                ) : (
                  <CloudOff className="h-3 w-3" />
                )}
                <span>
                  {syncStatus === 'synced'
                    ? 'Sincronizado'
                    : syncStatus === 'syncing'
                      ? 'Sincronizando...'
                      : syncStatus === 'offline'
                        ? 'Offline (cache)'
                        : 'Erro'}
                </span>
              </span>
            </div>

            {syncError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {syncError}
              </div>
            ) : null}

            {/* Stats */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="text-[11px] font-medium text-slate-500">
                  Postos neste dispositivo
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                  {localCount}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="text-[11px] font-medium text-slate-500">
                  Postos no Firestore
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-blue-600 dark:text-blue-400">
                  {cloudStationIds.length}
                </div>
              </div>
            </div>

            {lastSyncedAt ? (
              <p className="text-center text-[11px] text-slate-400">
                Última sincronização:{' '}
                {new Date(lastSyncedAt).toLocaleString('pt-BR')}
              </p>
            ) : null}

            {/* Push all local stations */}
            <button
              type="button"
              disabled={busy}
              onClick={handleUploadAll}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
            >
              <CloudUpload className="h-4 w-4" />
              <span>
                {busy
                  ? 'Enviando para o Firestore...'
                  : 'Enviar todos os postos locais para o Firestore'}
              </span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sair da conta</span>
            </button>
          </>
        ) : (
          <>
            {errorMsg ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {errorMsg}
              </div>
            ) : null}

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-xs transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            >
              <LogIn className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Entrar com Google</span>
            </button>

            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>ou com e-mail e senha</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  E-mail
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tecnico@empresa.com"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Senha
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                {mode === 'login' ? (
                  <LogIn className="h-3.5 w-3.5" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                <span>
                  {busy
                    ? 'Aguarde...'
                    : mode === 'login'
                      ? 'Entrar'
                      : 'Criar conta'}
                </span>
              </button>
            </form>

            <div className="text-center text-xs text-slate-500">
              {mode === 'login' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                  }}
                  className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Não tem conta? Criar conta com e-mail
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Já tenho conta — voltar para login
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
