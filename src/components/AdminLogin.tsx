import React, { useState } from 'react';
import { Lock, ShieldCheck, LogIn, AlertTriangle } from 'lucide-react';
import { api, ApiError } from '../api';

/**
 * Portão de acesso ao Painel Admin.
 * Sem sessão válida (JWT em cookie httpOnly), a tela de admin nunca é exibida —
 * e o backend recusa qualquer ação administrativa mesmo que este portão seja contornado.
 */
export function AdminLogin({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await api.auth.login(email, password);
      if (user.role !== 'admin') {
        setError('Esta conta não tem acesso ao painel administrativo.');
        await api.auth.logout();
        return;
      }
      onSuccess();
    } catch (err) {
      // Mensagem sempre genérica — não revela se o e-mail existe ou se foi a senha.
      setError(err instanceof ApiError ? err.message : 'Não foi possível entrar. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto mt-12 bg-white border border-slate-200 rounded-2xl shadow-lg p-6">
      <div className="flex items-center gap-2 mb-1">
        <div className="bg-slate-950 text-white p-2 rounded-xl">
          <ShieldCheck className="w-5 h-5 text-orange-400" />
        </div>
        <h2 className="font-black text-slate-950 text-lg">Acesso Administrativo</h2>
      </div>
      <p className="text-xs text-slate-500 mb-5">Área restrita. Faça login com uma conta de administrador.</p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="text-xs font-semibold text-slate-700">
          E-mail
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Senha
          <div className="mt-1 flex items-center border border-slate-300 rounded-lg px-3 focus-within:ring-2 focus-within:ring-slate-900">
            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-2 py-2 text-sm focus:outline-none"
            />
          </div>
        </label>

        {error && (
          <div className="flex items-start gap-1.5 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-1 flex items-center justify-center gap-1.5 bg-slate-950 text-white font-bold text-sm py-2.5 rounded-lg hover:bg-slate-800 transition-all disabled:opacity-60"
        >
          <LogIn className="w-4 h-4" />
          {loading ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
