import React, { useState, useEffect } from 'react';
import { 
  Users, DollarSign, Settings, Percent, ShieldAlert,
  BarChart3, Plus, Check, X, AlertTriangle, FileText,
  Activity, ArrowRight, Sparkles, Scale
} from 'lucide-react';
import { Job, Provider, Coupon, SystemStats } from '../types';
import { MOCK_PROVIDERS, MOCK_COUPONS } from '../data';
import { api, mapServerJob, ApiError } from '../api';

interface AdminPanelProps {
  jobsHistory: Job[];
  currentJob: Job | null;
  setCurrentJob: React.Dispatch<React.SetStateAction<Job | null>>;
  commissionPercent: number;
  setCommissionPercent: (val: number) => void;
  coupons: Coupon[];
  setCoupons: React.Dispatch<React.SetStateAction<Coupon[]>>;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  jobsHistory,
  currentJob,
  setCurrentJob,
  commissionPercent,
  setCommissionPercent,
  coupons,
  setCoupons
}) => {
  // Provider approval management
  const [providers, setProviders] = useState<Provider[]>(MOCK_PROVIDERS);

  // Cupons: sincroniza com o servidor ao abrir o painel
  useEffect(() => {
    api.listCoupons()
      .then(list => setCoupons(list.map(c => ({ code: c.code, discount: c.discount, type: c.type }))))
      .catch(() => { /* servidor indisponível — mantém a lista local */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  
  // Coupon forms
  const [newCode, setNewCode] = useState('');
  const [newDiscount, setNewDiscount] = useState('');
  const [newType, setNewType] = useState<'percentage' | 'fixed'>('percentage');

  // AI Arbitration States
  const [solvingDispute, setSolvingDispute] = useState(false);
  const [arbitrationResult, setArbitrationResult] = useState<{
    suggestedAction: string;
    justification: string;
    refundPercent: number;
    payoutPercent: number;
  } | null>(null);

  // Financial stats calculations
  const allCompletedJobs = jobsHistory.filter(j => j.status === 'completed');
  const platformRevenue = allCompletedJobs.reduce((acc, curr) => {
    const raw = curr.finalPrice || curr.estimatedPrice;
    return acc + Math.round(raw * (curr.commissionPercent / 100));
  }, 0);
  
  const totalVolume = allCompletedJobs.reduce((acc, curr) => acc + (curr.finalPrice || curr.estimatedPrice), 0);
  const activeMatchesCount = currentJob ? 1 : 0;
  const disputesCount = (currentJob && currentJob.status === 'disputed') ? 1 : 0;

  // Approve credentials for a provider
  const handleToggleApproveDocs = (pid: string) => {
    setProviders(prev => prev.map(p => {
      if (p.id === pid) {
        return { ...p, documentsVerified: !p.documentsVerified };
      }
      return p;
    }));
  };

  // Add a new discount coupon (persistido no servidor)
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newDiscount) return;

    const discountVal = parseInt(newDiscount, 10);
    if (isNaN(discountVal) || discountVal <= 0) return;

    const newCoupon: Coupon = {
      code: newCode.trim().toUpperCase(),
      discount: discountVal,
      type: newType
    };

    try {
      await api.createCoupon(newCoupon);
      setCoupons(prev => [...prev.filter(c => c.code !== newCoupon.code), newCoupon]);
      setNewCode('');
      setNewDiscount('');
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Falha ao cadastrar o cupom.');
    }
  };

  // Delete a coupon (persistido no servidor)
  const handleDeleteCoupon = async (code: string) => {
    try {
      await api.deleteCoupon(code);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) {
        alert(err instanceof ApiError ? err.message : 'Falha ao remover o cupom.');
        return;
      }
    }
    setCoupons(prev => prev.filter(c => c.code !== code));
  };

  // Dispute resolution AI execution call
  const handleRunAIArbitration = async () => {
    if (!currentJob) return;

    setSolvingDispute(true);
    setArbitrationResult(null);

    try {
      const res = await fetch('/api/dispute-resolution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobDescription: currentJob.description,
          chatHistory: currentJob.chatHistory,
          disputeReason: currentJob.disputeReason,
          clientClaim: "O encanador finalizou o serviço rápido, mas o vazamento de água ainda continua um pouco quando uso a água quente. Quero reembolso parcial.",
          providerClaim: "Consertei o vazamento do sifão principal como acordado. O vazamento da água quente é em outra fiação interna de cano de cobre na parede que exige quebra-quebra extra de pedreiro."
        })
      });
      const data = await res.json();
      setArbitrationResult(data);
    } catch (err) {
      console.error(err);
      setArbitrationResult({
        suggestedAction: "refund_split",
        justification: "Divisão salutar recomendada por ausência de laudo técnico completo: reembolso de 50% ao cliente e liberação de 50% dos fundos restantes ao prestador.",
        refundPercent: 50,
        payoutPercent: 50
      });
    } finally {
      setSolvingDispute(false);
    }
  };

  // Export CSV do histórico de serviços
  const handleExportCsv = () => {
    const header = ['id', 'categoria', 'status', 'cliente', 'prestador', 'valor_estimado', 'valor_final', 'comissao_pct', 'pagamento', 'criado_em', 'finalizado_em', 'avaliacao'];
    const escape = (v: unknown) => {
      const s = String(v ?? '');
      return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = jobsHistory.map(j => [
      j.id, j.category, j.status, j.clientName, j.providerName || '',
      j.estimatedPrice, j.finalPrice ?? '', j.commissionPercent, j.paymentMethod,
      j.createdAt, j.finishedAt || '', j.ratingFromClient ?? ''
    ].map(escape).join(';'));
    const csv = '﻿' + [header.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quemfaz_relatorio_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Feed de atividade: eventos derivados dos logs de todos os chamados
  const activityFeed = [
    ...(currentJob ? currentJob.logs.map((text, i) => ({
      key: `cur_${i}`, text, jobId: currentJob.id, when: currentJob.createdAt, live: true
    })) : []),
    ...jobsHistory.flatMap(job => job.logs.map((text, i) => ({
      key: `${job.id}_${i}`, text, jobId: job.id, when: job.createdAt, live: false
    })))
  ].slice(0, 40);

  // Aplica a decisão da arbitragem: transição REAL 'resolve' no servidor
  // (a IA apenas sugeriu; quem decide e executa é o operador humano).
  const handleApplyArbitration = async () => {
    if (!currentJob || !arbitrationResult) return;

    const price = currentJob.finalPrice || currentJob.estimatedPrice;
    const finalRefund = Math.round(price * (arbitrationResult.refundPercent / 100));
    const finalPayout = price - finalRefund;

    const localLogs = [
      ...currentJob.logs,
      `Disputa resolvida administrativamente. Reembolso de R$ ${finalRefund} ao cliente e repasse de R$ ${finalPayout} ao prestador.`,
      `Justificativa: "${arbitrationResult.justification}"`
    ];

    try {
      if (currentJob.synced) {
        const server = await api.transition(
          currentJob.id, 'resolve',
          { id: 'admin1', role: 'admin' },
          { refundPercent: arbitrationResult.refundPercent }
        );
        const merged = mapServerJob(server, currentJob);
        merged.finalPrice = finalPayout;
        merged.logs = localLogs;
        setCurrentJob(merged);
      } else {
        // Chamado local (pré-migração): aplica só localmente
        setCurrentJob({
          ...currentJob,
          status: 'completed',
          finalPrice: finalPayout,
          paymentStatus: 'refunded',
          disputeResolved: true,
          logs: localLogs,
        });
      }
      setArbitrationResult(null);
      alert(`Decisão aplicada! Cliente reembolsado em R$ ${finalRefund}; prestador recebeu R$ ${finalPayout}.`);
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Falha ao aplicar a decisão no servidor.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      
      {/* 1. Header Admin Stats Widgets */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Faturamento do App (Taxas)</span>
            <h3 className="text-xl font-black text-slate-900 mt-1">R$ {platformRevenue}</h3>
          </div>
          <div className="bg-emerald-100 text-emerald-800 p-2.5 rounded-xl">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Volume Transacionado</span>
            <h3 className="text-xl font-black text-slate-900 mt-1">R$ {totalVolume}</h3>
          </div>
          <div className="bg-blue-100 text-blue-800 p-2.5 rounded-xl">
            <BarChart3 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Corridas Ativas</span>
            <h3 className="text-xl font-black text-slate-900 mt-1">{activeMatchesCount}</h3>
          </div>
          <div className="bg-amber-100 text-amber-800 p-2.5 rounded-xl">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Contestações / Disputas</span>
            <h3 className="text-xl font-black text-red-600 mt-1">{disputesCount}</h3>
          </div>
          <div className="bg-red-100 text-red-800 p-2.5 rounded-xl">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>

      </div>

      {/* 2. Body panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Users approval and dispute logs */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          
          {/* Dispute Arbitrator using Gemini AI */}
          {currentJob && currentJob.status === 'disputed' && (
            <div className="bg-slate-950 text-white rounded-2xl p-6 border border-slate-800 shadow-lg flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Scale className="w-5 h-5 text-red-400" />
                  <h3 className="text-sm font-bold">Resolução de Disputa via Arbitragem IA</h3>
                </div>
                <span className="bg-red-900/40 text-red-400 text-[10px] px-2.5 py-0.5 rounded border border-red-800">MEDIAÇÃO DE CONFLITO</span>
              </div>

              {/* Claims details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800/50 flex flex-col gap-1.5">
                  <span className="text-emerald-400 font-bold">REIVINDICAÇÃO DO CLIENTE</span>
                  <p className="text-zinc-300">"O prestador finalizou o serviço correndo. O vazamento de água na torneira de água quente continua ocorrendo, molhando meu piso. Exijo reembolso do valor."</p>
                </div>
                <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800/50 flex flex-col gap-1.5">
                  <span className="text-amber-400 font-bold">DEFESA DO PRESTADOR</span>
                  <p className="text-zinc-300">"Reparei com sucesso o sifão e vedação principal que causavam o alagamento. O vazamento na tubulação quente de cobre exige quebra de azulejo na parede, fora do escopo original."</p>
                </div>
              </div>

              {/* Chat log preview */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] text-zinc-400 font-bold uppercase block mb-1.5">Histórico da Negociação (Chat)</span>
                <div className="flex flex-col gap-1.5 max-h-32 overflow-y-auto pr-1">
                  {currentJob.chatHistory.map((m, idx) => (
                    <div key={idx} className="text-[10.5px]">
                      <strong className={m.sender === 'client' ? 'text-emerald-400' : 'text-amber-400'}>
                        {m.sender === 'client' ? 'Cliente' : 'Prestador'}:
                      </strong>{' '}
                      <span className="text-zinc-300">"{m.text}"</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Run button */}
              <button
                onClick={handleRunAIArbitration}
                disabled={solvingDispute}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs py-3 rounded-xl transition-all flex items-center justify-center gap-2"
              >
                {solvingDispute ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-slate-950 border-t-white rounded-full animate-spin"></span>
                    Analisando Conversas e Cláusulas com IA...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-slate-950" />
                    Iniciar Arbitragem de Conflito com Gemini AI
                  </>
                )}
              </button>

              {/* Arbitration results from Gemini */}
              {arbitrationResult && (
                <div className="bg-emerald-950/60 border border-emerald-800 rounded-xl p-4 flex flex-col gap-3.5 animate-fade-in">
                  <div>
                    <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider block">PROPOSTA DE ACORDO ADMINISTRATIVO</span>
                    <h4 className="text-sm font-bold text-white mt-1 capitalize">Recomendação: {arbitrationResult.suggestedAction.replace('_', ' ')}</h4>
                  </div>

                  <p className="text-xs text-emerald-100/90 leading-relaxed italic border-l-2 border-emerald-500 pl-3">
                    "{arbitrationResult.justification}"
                  </p>

                  <div className="grid grid-cols-2 gap-3 text-center text-xs">
                    <div className="bg-emerald-900/40 p-2 rounded-lg border border-emerald-800/40">
                      <span className="text-emerald-300 block text-[10px] uppercase font-bold">Reembolso Cliente</span>
                      <strong className="text-lg text-white font-extrabold">{arbitrationResult.refundPercent}%</strong>
                    </div>
                    <div className="bg-emerald-900/40 p-2 rounded-lg border border-emerald-800/40">
                      <span className="text-emerald-300 block text-[10px] uppercase font-bold">Repasse Prestador</span>
                      <strong className="text-lg text-white font-extrabold">{arbitrationResult.payoutPercent}%</strong>
                    </div>
                  </div>

                  <button
                    onClick={handleApplyArbitration}
                    className="w-full bg-white hover:bg-slate-100 text-slate-950 font-extrabold text-xs py-2.5 rounded-lg transition-all"
                  >
                    Aprovar e Executar Devolução Financeira
                  </button>
                </div>
              )}

            </div>
          )}

          {/* Activity feed */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-slate-600" />
                Feed de Atividade da Plataforma
              </h3>
              <button
                onClick={handleExportCsv}
                className="text-[10px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5 transition-all"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-600" />
                Exportar CSV
              </button>
            </div>

            <div className="flex flex-col gap-0 max-h-56 overflow-y-auto">
              {activityFeed.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">Nenhuma atividade registrada ainda.</p>
              ) : (
                activityFeed.map((ev) => (
                  <div key={ev.key} className="flex items-start gap-2.5 py-2 border-b border-slate-50 last:border-0">
                    <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${ev.live ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-700 leading-snug">{ev.text}</p>
                      <span className="text-[9px] text-slate-400 font-mono">#{ev.jobId.slice(-6)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Providers Document Approval */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                <Users className="w-4.5 h-4.5 text-slate-600" />
                Aprovação de Prestadores (Documentos)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Valide as credenciais, fotos faciais e certidões criminais enviadas pelos profissionais parceiros.</p>
            </div>

            <div className="flex flex-col gap-3 mt-2">
              {providers.map((p) => (
                <div key={p.id} className="border border-slate-100 rounded-xl p-3 flex items-center justify-between text-xs bg-slate-50/40">
                  <div className="flex items-center gap-3">
                    <img src={p.avatar} alt={p.name} className="w-10 h-10 rounded-full object-cover" />
                    <div>
                      <h4 className="font-bold text-slate-950">{p.name}</h4>
                      <span className="text-[10px] text-slate-400 capitalize">{p.category} • {p.jobsCount} corridas</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${p.backgroundCheckStatus === 'verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {p.backgroundCheckStatus === 'verified' ? 'Ficha Limpa' : 'Pendente'}
                    </span>
                    
                    <button
                      onClick={() => handleToggleApproveDocs(p.id)}
                      className={`font-semibold py-1.5 px-3 rounded-lg text-[11px] transition-all ${p.documentsVerified ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' : 'bg-slate-200 text-slate-800 hover:bg-slate-300'}`}
                    >
                      {p.documentsVerified ? 'Aprovado' : 'Aprovar RG/CPF'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Right Column: Platform Commission Settings and Coupon Management */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          
          {/* Settings platform commissions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase">
              <Settings className="w-4 h-4 text-slate-500" />
              Taxas & Comissões
            </h4>

            <div className="flex flex-col gap-3">
              <div className="flex justify-between items-center text-xs text-slate-600">
                <span>Comissão da Plataforma:</span>
                <strong className="text-slate-900 text-sm">{commissionPercent}%</strong>
              </div>

              <input
                type="range"
                min="5"
                max="30"
                value={commissionPercent}
                onChange={(e) => setCommissionPercent(parseInt(e.target.value, 10))}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
              />

              <p className="text-[10px] text-slate-400 leading-relaxed">A taxa cobrada por transação é deduzida automaticamente do saldo de todos os prestadores ao finalizar as tarefas domésticas.</p>
            </div>
          </div>

          {/* Coupon Management System */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase">
              <Plus className="w-4 h-4 text-slate-500" />
              Campanhas de Desconto (Cupons)
            </h4>

            {/* Create coupon form */}
            <form onSubmit={handleCreateCoupon} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="CÓDIGO"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 uppercase text-slate-800"
                />
                <input
                  type="number"
                  placeholder="DESCONTO"
                  value={newDiscount}
                  onChange={(e) => setNewDiscount(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800"
                />
              </div>

              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="coupon-type"
                    checked={newType === 'percentage'}
                    onChange={() => setNewType('percentage')}
                    className="accent-slate-900"
                  />
                  <span>Porcentagem (%)</span>
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="coupon-type"
                    checked={newType === 'fixed'}
                    onChange={() => setNewType('fixed')}
                    className="accent-slate-900"
                  />
                  <span>Fixo (R$)</span>
                </label>
              </div>

              <button
                type="submit"
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2 rounded-lg transition-all"
              >
                Cadastrar Cupom Ativo
              </button>
            </form>

            {/* Coupons list */}
            <div className="flex flex-col gap-2 border-t border-slate-100 pt-3">
              <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">CUPONS ATIVOS</span>
              <div className="flex flex-col gap-2 max-h-40 overflow-y-auto">
                {coupons.map((c) => (
                  <div key={c.code} className="border border-slate-100 rounded-lg p-2 flex justify-between items-center bg-slate-50 text-xs">
                    <div>
                      <strong className="text-slate-800 font-mono">{c.code}</strong>
                      <span className="text-[10px] text-slate-400 block">
                        Desconto: {c.discount}{c.type === 'percentage' ? '%' : ' R$'}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteCoupon(c.code)}
                      className="text-red-500 hover:text-red-700 font-bold px-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

          </div>

        </div>

      </div>

    </div>
  );
};
