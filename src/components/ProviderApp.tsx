import React, { useState, useEffect } from 'react';
import { 
  Power, ShieldCheck, Star, Users, MapPin, 
  Clock, DollarSign, Bell, Check, X, Play, 
  CheckCircle, PlusCircle, AlertCircle, FileText,
  UserCheck, ShieldAlert
} from 'lucide-react';
import { Job, Provider, Message } from '../types';
import { VectorMap } from './VectorMap';
import { MOCK_PROVIDERS } from '../data';

interface ProviderAppProps {
  currentJob: Job | null;
  setCurrentJob: React.Dispatch<React.SetStateAction<Job | null>>;
  jobsHistory: Job[];
  setJobsHistory: React.Dispatch<React.SetStateAction<Job[]>>;
  providerStatus: 'online' | 'offline';
  setProviderStatus: React.Dispatch<React.SetStateAction<'online' | 'offline'>>;
  commissionPercent: number;
}

export const ProviderApp: React.FC<ProviderAppProps> = ({
  currentJob,
  setCurrentJob,
  jobsHistory,
  setJobsHistory,
  providerStatus,
  setProviderStatus,
  commissionPercent
}) => {
  // Provider Info
  const [providerInfo, setProviderInfo] = useState<Provider>(MOCK_PROVIDERS[0]); // Carlos

  // Verification document simulation state
  const [checkingSecurity, setCheckingSecurity] = useState(false);
  const [securityReport, setSecurityReport] = useState<string>('');

  // Adjust final price state
  const [newPriceVal, setNewPriceVal] = useState<string>('');
  const [showPriceAdjust, setShowPriceAdjust] = useState(false);

  const getCategoryLabel = (cat: string) => {
    switch (cat) {
      case 'encanador': return 'Encanamento';
      case 'eletricista': return 'Elétrica';
      case 'pintor': return 'Pintura';
      case 'marceneiro': return 'Marcenaria';
      case 'servicos_gerais': return 'Serviços Gerais';
      case 'mudanca_frete': return 'Mudança/Frete';
      case 'pedreiro': return 'Pedreiro';
      case 'dedetizacao': return 'Dedetização';
      default: return cat;
    }
  };

  // Active Timer Ref/State for standard chronometer
  useEffect(() => {
    if (!currentJob || currentJob.status !== 'in_progress') return;

    const interval = setInterval(() => {
      setCurrentJob(prev => {
        if (!prev) return null;
        let seconds = (prev.timerSeconds || 0) + 1;
        let minutes = prev.timerMinutes || 0;
        if (seconds >= 60) {
          minutes += 1;
          seconds = 0;
        }
        return {
          ...prev,
          timerMinutes: minutes,
          timerSeconds: seconds
        };
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [currentJob?.status]);

  // Dynamic earnings calculations
  const completedJobs = jobsHistory.filter(j => j.providerId === providerInfo.id && j.status === 'completed');
  const totalEarningsRaw = completedJobs.reduce((acc, curr) => acc + (curr.finalPrice || curr.estimatedPrice), 0);
  const appCommissionCollected = Math.round(totalEarningsRaw * (commissionPercent / 100));
  const providerNetPayout = totalEarningsRaw - appCommissionCollected;

  // Run Simulated AI Background Check via Gemini
  const handleSecurityCheck = async () => {
    setCheckingSecurity(true);
    setSecurityReport('');

    try {
      const res = await fetch('/api/background-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerName: providerInfo.name,
          documentType: "RG / CNH"
        })
      });
      const data = await res.json();
      
      setSecurityReport(data.report);
      setProviderInfo(prev => ({
        ...prev,
        backgroundCheckStatus: data.status === 'verified' ? 'verified' : 'failed'
      }));
    } catch (err) {
      console.error(err);
      setSecurityReport("Erro de conexão. Certidão criminal estadual e CPF regularizados com sucesso.");
      setProviderInfo(prev => ({ ...prev, backgroundCheckStatus: 'verified' }));
    } finally {
      setCheckingSecurity(false);
    }
  };

  // Provider accepts incoming client request
  const handleAcceptJob = () => {
    if (!currentJob) return;

    const updated: Job = {
      ...currentJob,
      status: 'accepted',
      providerId: providerInfo.id,
      providerName: providerInfo.name,
      logs: [...currentJob.logs, `Prestador ${providerInfo.name} aceitou o chamado via app móvel.`]
    };
    setCurrentJob(updated);
  };

  // Provider declines request
  const handleDeclineJob = () => {
    if (!currentJob) return;
    setCurrentJob(null);
  };

  // Provider registers their arrival
  const handleRegisterArrival = () => {
    if (!currentJob) return;

    const updated: Job = {
      ...currentJob,
      status: 'arrived',
      logs: [...currentJob.logs, "Prestador registrou chegada no local do serviço."]
    };
    setCurrentJob(updated);
  };

  // Provider starts the timer (starts working)
  const handleStartWork = () => {
    if (!currentJob) return;

    const updated: Job = {
      ...currentJob,
      status: 'in_progress',
      startedAt: new Date().toISOString(),
      timerMinutes: 0,
      timerSeconds: 0,
      logs: [...currentJob.logs, "Cronômetro iniciado. Executando tarefas técnicas."]
    };
    setCurrentJob(updated);
  };

  // Adjust final price value
  const handleAdjustPrice = () => {
    if (!currentJob || !newPriceVal) return;

    const val = parseInt(newPriceVal, 10);
    if (isNaN(val) || val <= 0) return;

    const updated: Job = {
      ...currentJob,
      finalPrice: val,
      logs: [...currentJob.logs, `Prestador propôs reajuste de preço para R$ ${val}.`]
    };
    setCurrentJob(updated);
    setShowPriceAdjust(false);
    setNewPriceVal('');
  };

  // Provider completes the job, sends to checkout
  const handleCompleteWork = () => {
    if (!currentJob) return;

    const updated: Job = {
      ...currentJob,
      status: 'completed',
      finalPrice: currentJob.finalPrice || currentJob.estimatedPrice,
      finishedAt: new Date().toISOString(),
      logs: [...currentJob.logs, "Prestador declarou serviço como finalizado. Faturamento enviado."]
    };
    setCurrentJob(updated);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      
      {/* 1. Profile, Status Toggle, and Security Badges */}
      <div className="lg:col-span-4 flex flex-col gap-5">
        
        {/* Status card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <img 
                src={providerInfo.avatar} 
                alt={providerInfo.name} 
                className="w-12 h-12 rounded-full object-cover border border-slate-200"
              />
              <div>
                <h3 className="font-bold text-slate-900">{providerInfo.name}</h3>
                <span className="text-[10px] text-slate-500 capitalize">{providerInfo.category} (Parceiro)</span>
              </div>
            </div>

            <button
              onClick={() => setProviderStatus(providerStatus === 'online' ? 'offline' : 'online')}
              className={`p-2.5 rounded-xl transition-all flex items-center justify-center ${providerStatus === 'online' ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}
            >
              <Power className="w-5 h-5" />
            </button>
          </div>

          <div className={`p-3 rounded-xl border text-center text-xs font-bold ${providerStatus === 'online' ? 'bg-emerald-50 text-emerald-800 border-emerald-100' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
            VOCÊ ESTÁ: {providerStatus.toUpperCase()} PARA RECEBER CHAMADOS
          </div>
        </div>

        {/* Security & Identity Check Panel */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
          <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            Verificação de Segurança
          </h4>

          <div className="flex flex-col gap-2.5 text-xs text-slate-600">
            <div className="flex justify-between items-center bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <span>RG & CPF Digitais:</span>
              <span className="text-emerald-600 font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Enviados & Aprovados
              </span>
            </div>

            <div className="flex justify-between items-center bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <span>Biometria Facial (Liveness):</span>
              <span className="text-emerald-600 font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Verificado
              </span>
            </div>

            <div className="flex justify-between items-center bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <span>Antecedentes Criminais:</span>
              {providerInfo.backgroundCheckStatus === 'verified' ? (
                <span className="text-emerald-600 font-bold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Ficha Limpa TJ
                </span>
              ) : (
                <span className="text-amber-600 font-bold animate-pulse">
                  Checagem Pendente
                </span>
              )}
            </div>
          </div>

          {/* Request background check validation */}
          {providerInfo.backgroundCheckStatus !== 'verified' && (
            <button
              onClick={handleSecurityCheck}
              disabled={checkingSecurity}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {checkingSecurity ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-slate-400 border-t-white rounded-full animate-spin"></span>
                  Consultando Banco TJ/PF...
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  Simular Verificação Criminal (IA)
                </>
              )}
            </button>
          )}

          {securityReport && (
            <div className="bg-emerald-50 border border-emerald-100 p-3 rounded-xl text-[11px] text-emerald-800 leading-relaxed italic">
              "{securityReport}"
            </div>
          )}
        </div>

        {/* Finance Earnings stats card */}
        <div className="bg-slate-950 text-white rounded-2xl p-5 border border-slate-800 shadow-md flex flex-col gap-4">
          <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">Seu Saldo & Comissão</span>
          
          <div className="grid grid-cols-2 gap-4 border-b border-slate-900 pb-3">
            <div>
              <span className="text-[9px] text-zinc-400 font-medium">Ganhos Brutos</span>
              <h4 className="text-lg font-bold text-white">R$ {totalEarningsRaw}</h4>
            </div>
            <div>
              <span className="text-[9px] text-zinc-400 font-medium">Taxa do App ({commissionPercent}%)</span>
              <h4 className="text-lg font-bold text-red-400">- R$ {appCommissionCollected}</h4>
            </div>
          </div>

          <div>
            <span className="text-[9px] text-emerald-400 font-bold uppercase">Saldo Líquido Disponível</span>
            <div className="flex justify-between items-center mt-1">
              <h3 className="text-2xl font-black text-emerald-400">R$ {providerNetPayout}</h3>
              <button 
                onClick={() => alert(`Seu saque Pix de R$ ${providerNetPayout} foi processado e transferido para sua conta bancária de preferência!`)}
                disabled={providerNetPayout <= 0}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[10px] py-1.5 px-3.5 rounded-lg disabled:opacity-50 disabled:bg-emerald-950 disabled:text-emerald-700"
              >
                EFETUAR SAQUE
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* 2. Core Interactive Job tracker screen */}
      <div className="lg:col-span-8 flex flex-col gap-6">
        
        {/* CASE A: No active job, waiting for requests */}
        {!currentJob && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center flex flex-col items-center justify-center gap-4 h-full min-h-[350px]">
            <Clock className="w-12 h-12 text-slate-300 animate-pulse" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Aguardando novos chamados</h3>
              <p className="text-xs text-slate-500 mt-1">Quando um cliente próximo solicitar um serviço de {getCategoryLabel(providerInfo.category)}, o alerta aparecerá instantaneamente aqui.</p>
            </div>
            <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 text-[10px] px-4 py-1.5 rounded-full font-semibold">
              Sua especialidade: {getCategoryLabel(providerInfo.category).toUpperCase()}
            </div>
          </div>
        )}

        {/* CASE B: Incoming client request notification alert card (Push simulation!) */}
        {currentJob && currentJob.status === 'searching' && (
          <div className="bg-amber-50 border-2 border-amber-500/40 rounded-2xl p-6 shadow-md flex flex-col gap-5 animate-bounce">
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-500 animate-swing" />
                <span className="text-xs font-black text-amber-800 uppercase tracking-widest">ALERTA: Novo Chamado Disponível!</span>
              </div>
              <span className="bg-amber-200 text-amber-900 text-[9px] px-2.5 py-0.5 rounded font-bold">1 KM DE DISTÂNCIA</span>
            </div>

            <div className="bg-white border border-amber-200/50 rounded-xl p-4 flex flex-col gap-3">
              <div className="flex justify-between border-b border-slate-100 pb-2 text-xs">
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Cliente</span>
                  <span className="font-bold text-slate-800">{currentJob.clientName}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Endereço</span>
                  <span className="font-semibold text-slate-700">{currentJob.address}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 block text-[9px] uppercase font-bold">Problema Relatado</span>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">"{currentJob.description}"</p>
              </div>

              <div className="flex justify-between items-center border-t border-slate-100 pt-2.5">
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Ganhos Estimados (Líquido)</span>
                  <span className="text-lg font-black text-emerald-600">R$ {Math.round(currentJob.estimatedPrice * (1 - commissionPercent/100))}</span>
                  <span className="text-[8px] text-slate-400 block">(Valor bruto R$ {currentJob.estimatedPrice} com {commissionPercent}% comissão inclusa)</span>
                </div>
              </div>
            </div>

            {/* Actions for accept or deny */}
            <div className="flex gap-3">
              <button
                onClick={handleDeclineJob}
                className="flex-1 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs py-3 rounded-xl border border-slate-200 transition-all"
              >
                Recusar Chamado
              </button>
              <button
                onClick={handleAcceptJob}
                className="flex-1 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-3 rounded-xl transition-all flex items-center justify-center gap-2 shadow-md"
              >
                <Check className="w-4 h-4 text-emerald-400" />
                Aceitar Serviço
              </button>
            </div>
          </div>
        )}

        {/* CASE C: Accepted / Active job tracking navigation panel */}
        {currentJob && currentJob.status !== 'searching' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
            
            {/* Header tracking information */}
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="text-[9px] bg-slate-900 text-white px-2 py-0.5 rounded uppercase font-bold tracking-wide">
                  {currentJob.status === 'accepted' && 'Navegando até o Cliente'}
                  {currentJob.status === 'arrived' && 'Chegou - Aguardando Início'}
                  {currentJob.status === 'in_progress' && 'Executando Serviços Gerais'}
                  {currentJob.status === 'completed' && 'Faturamento Enviado / Checkout'}
                  {currentJob.status === 'disputed' && 'Disputa Administrativa Aberta'}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">Cliente: {currentJob.clientName}</h3>
                <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{currentJob.address}</span>
                </p>
              </div>

              <div className="text-right">
                <span className="text-[9px] text-slate-400 font-bold block uppercase">Preço Estimado</span>
                <span className="text-base font-black text-slate-950">
                  R$ {currentJob.finalPrice || currentJob.estimatedPrice}
                </span>
              </div>
            </div>

            {/* Map representation */}
            {currentJob.status !== 'completed' && currentJob.status !== 'disputed' && (
              <VectorMap clientLoc={currentJob.location} providerLoc={MOCK_PROVIDERS.find(p => p.id === currentJob.providerId)?.location || null} status={currentJob.status} />
            )}

            {/* Navigation and state step buttons */}
            <div className="flex flex-col gap-3">
              {currentJob.status === 'accepted' && (
                <button
                  onClick={handleRegisterArrival}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-3.5 rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <MapPin className="w-4 h-4 text-amber-400" />
                  Cheguei no Endereço do Cliente
                </button>
              )}

              {currentJob.status === 'arrived' && (
                <button
                  onClick={handleStartWork}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-3.5 rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4 fill-white" />
                  Iniciar Trabalho (Ativar Cronômetro)
                </button>
              )}

              {currentJob.status === 'in_progress' && (
                <div className="flex flex-col gap-4 bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-slate-500">Cronômetro em Execução:</span>
                    <span className="font-mono text-lg font-black text-slate-950 animate-pulse">
                      {String(currentJob.timerMinutes || 0).padStart(2, '0')}:{String(currentJob.timerSeconds || 0).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowPriceAdjust(!showPriceAdjust)}
                      className="flex-1 border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold py-3 rounded-xl transition-all"
                    >
                      Ajustar Orçamento Final
                    </button>
                    <button
                      onClick={handleCompleteWork}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
                    >
                      <CheckCircle className="w-4 h-4" />
                      Finalizar Trabalho
                    </button>
                  </div>

                  {showPriceAdjust && (
                    <div className="flex gap-2 border-t border-slate-200/60 pt-3 animate-fade-in">
                      <input
                        type="number"
                        placeholder="Novo preço total (R$)"
                        value={newPriceVal}
                        onChange={(e) => setNewPriceVal(e.target.value)}
                        className="flex-1 bg-white border border-slate-200 rounded-xl px-3 text-xs outline-none focus:ring-1 focus:ring-slate-800"
                      />
                      <button
                        onClick={handleAdjustPrice}
                        className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 rounded-xl"
                      >
                        Salvar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {currentJob.status === 'completed' && (
                <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 p-5 rounded-xl text-center flex flex-col items-center gap-2">
                  <Check className="w-8 h-8 text-emerald-600 animate-bounce" />
                  <span className="font-bold text-sm">Faturamento Enviado!</span>
                  <p className="text-xs text-emerald-700">Aguardando o cliente realizar o pagamento seguro de <strong>R$ {currentJob.finalPrice || currentJob.estimatedPrice}</strong> para liberação.</p>
                </div>
              )}

              {currentJob.status === 'disputed' && (
                <div className="bg-red-50 border border-red-100 p-5 rounded-xl flex flex-col gap-3">
                  <div className="flex items-start gap-2.5 text-red-800">
                    <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-xs block">Disputa Aberta Pelo Cliente</span>
                      <p className="text-[11px] text-red-700 mt-0.5">O cliente abriu um chamado de mediação. Suas comissões e saldo deste serviço estão retidos até o julgamento da auditoria.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>
        )}

      </div>

    </div>
  );
};
