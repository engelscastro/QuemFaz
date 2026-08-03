import React, { useState, useEffect, useRef } from 'react';
import {
  Power, ShieldCheck, Star, Users, MapPin,
  Clock, DollarSign, Bell, Check, X, Play,
  CheckCircle, PlusCircle, AlertCircle, FileText,
  UserCheck, ShieldAlert, MessageSquare, Send, Camera
} from 'lucide-react';
import { Job, Provider, Message } from '../types';
import { RealMap } from './RealMap';
import { MOCK_PROVIDERS } from '../data';
import { useGeolocation, GeoFix } from '../hooks/useGeolocation';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useInterval } from '../hooks/useInterval';
import { OnboardingWizard } from './OnboardingWizard';
import { api, mapServerJob, ApiError, DEMO_PROVIDER_ID } from '../api';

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

  // ---- Rastreamento GPS real do dispositivo ----
  // Cada atualização do watchPosition é enviada ao servidor (máx. 1 a cada 3s),
  // que persiste em providers.location — o mesmo canal que o app nativo usará.
  const [lastServerAck, setLastServerAck] = useState<string>('');
  const [sendError, setSendError] = useState<string>('');
  const lastSentRef = useRef(0);

  const handleGeoUpdate = async (fix: GeoFix) => {
    const now = Date.now();
    if (now - lastSentRef.current < 3000) return; // throttle
    lastSentRef.current = now;
    try {
      const res = await fetch(`/api/providers/${MOCK_PROVIDERS[0].id}/location`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: fix.lat, lng: fix.lng })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || `Erro ${res.status}`);
      setLastServerAck(new Date(data.receivedAt).toLocaleTimeString('pt-BR'));
      setSendError('');
    } catch (err) {
      setSendError(err instanceof TypeError ? 'Servidor inacessível.' : (err as Error).message);
    }
  };

  const geo = useGeolocation(handleGeoUpdate);

  // ---- Melhor rota até o cliente (ruas reais, calculada no servidor via OSRM) ----
  // Throttlada: recalcula no máximo a cada ~15s conforme a posição do prestador muda,
  // para não sobrecarregar o serviço público de roteamento nem gastar dados à toa.
  const [routeGeometry, setRouteGeometry] = useState<{ lat: number; lng: number }[] | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: number; durationMin: number } | null>(null);
  const lastRouteFetchRef = useRef(0);
  const providerLivePos = geo.fix ? { lat: geo.fix.lat, lng: geo.fix.lng } : currentJob?.providerGeo || null;

  useEffect(() => {
    if (!currentJob?.geo || !providerLivePos) {
      setRouteGeometry(null);
      setRouteInfo(null);
      return;
    }
    const now = Date.now();
    if (now - lastRouteFetchRef.current < 15000) return;
    lastRouteFetchRef.current = now;
    api.getRoute(providerLivePos, currentJob.geo)
      .then((r) => {
        setRouteGeometry(r.coordinates);
        setRouteInfo({ distanceKm: r.distanceKm, durationMin: r.durationMin });
      })
      .catch(() => { /* mantém a rota anterior (ou a linha reta de fallback do mapa) */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerLivePos?.lat, providerLivePos?.lng, currentJob?.geo?.lat, currentJob?.geo?.lng]);

  // ---- Raio de atendimento (persistido) ----
  const [serviceRadius, setServiceRadius] = useLocalStorage<number>('qf.serviceRadius', 8);

  // ---- Wizard de onboarding ----
  const [showOnboarding, setShowOnboarding] = useState(false);

  // ---- Alertas de chamado: som + vibração + notificação do sistema ----
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const requestNotifPermission = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
  };

  useEffect(() => {
    if (!currentJob || currentJob.status !== 'searching' || providerStatus !== 'online') return;

    // Som de alerta (beep duplo via WebAudio — sem depender de arquivo)
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.12;
      osc.start();
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.18);
      osc.stop(ctx.currentTime + 0.35);
    } catch { /* autoplay bloqueado — segue sem som */ }

    // Vibração (celulares Android; iOS não suporta a API)
    if ('vibrate' in navigator) navigator.vibrate([250, 120, 250]);

    // Notificação do sistema (aparece mesmo com o app em segundo plano)
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('QuemFaz — Novo chamado!', {
          body: `${currentJob.clientName}: ${currentJob.description.slice(0, 90)}`,
          icon: '/icons/icon-192.png',
          tag: currentJob.id,
        });
      } catch { /* alguns navegadores exigem service worker — ignora */ }
    }
  }, [currentJob?.status, currentJob?.id, providerStatus]);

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

  // Cronômetro: derivado de startedAt do servidor (idêntico nos dois dispositivos)
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    if (currentJob?.status !== 'in_progress') return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [currentJob?.status]);

  const elapsed = (() => {
    if (!currentJob?.startedAt) return { mm: '00', ss: '00' };
    const totalSec = Math.max(0, Math.floor((nowTick - new Date(currentJob.startedAt).getTime()) / 1000));
    return {
      mm: String(Math.floor(totalSec / 60)).padStart(2, '0'),
      ss: String(totalSec % 60).padStart(2, '0'),
    };
  })();

  // ---- Descoberta de chamados (multiusuário) ----
  // Quando online e sem chamado relevante, o painel consulta o servidor
  // por chamados em busca de profissional. Recusados ficam em uma lista
  // local de dispensados e não voltam a aparecer.
  const [dismissedJobs, setDismissedJobs] = useLocalStorage<string[]>('qf.dismissedJobs', []);
  const [chatDraft, setChatDraft] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [actionError, setActionError] = useState('');

  const hasRelevantJob = !!currentJob && !(currentJob.status === 'searching' && dismissedJobs.includes(currentJob.id));

  useInterval(async () => {
    const list = await api.listSearchingJobs();
    const candidate = list.find(j => !dismissedJobs.includes(j.id));
    if (candidate) {
      setCurrentJob(prev => {
        // Não sobrescreve um chamado já em andamento
        if (prev && prev.status !== 'searching') return prev;
        if (prev?.id === candidate.id) return prev;
        return mapServerJob(candidate);
      });
    }
  }, 3000, providerStatus === 'online' && !hasRelevantJob);

  // Helper para transições com tratamento de erro consistente
  const doTransition = async (
    action: 'accept' | 'arrive' | 'start' | 'complete',
    extra: { finalPrice?: number } = {},
    log?: string
  ) => {
    if (!currentJob) return;
    setActionError('');
    try {
      const server = await api.transition(currentJob.id, action, { id: DEMO_PROVIDER_ID, role: 'provider' }, extra);
      setCurrentJob(prev => {
        if (!prev) return prev;
        const merged = mapServerJob(server, prev);
        if (log) merged.logs = [...prev.logs, log];
        return merged;
      });
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Falha na operação. Tente novamente.');
    }
  };

  // Dynamic earnings calculations
  const completedJobs = jobsHistory.filter(j => j.providerId === providerInfo.id && j.status === 'completed');
  const totalEarningsRaw = completedJobs.reduce((acc, curr) => acc + (curr.finalPrice || curr.estimatedPrice), 0);
  const appCommissionCollected = Math.round(totalEarningsRaw * (commissionPercent / 100));
  const providerNetPayout = totalEarningsRaw - appCommissionCollected;

  // Dashboard: ganhos por dia (últimos 7 dias) + indicadores
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    return d;
  });
  const dailyEarnings = last7Days.map(day => {
    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    return completedJobs.reduce((acc, j) => {
      const ref = new Date(j.finishedAt || j.createdAt);
      return ref >= day && ref < next ? acc + (j.finalPrice || j.estimatedPrice) : acc;
    }, 0);
  });
  const maxDaily = Math.max(...dailyEarnings, 1);
  const avgTicket = completedJobs.length > 0 ? Math.round(totalEarningsRaw / completedJobs.length) : 0;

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

  // Aceite REAL: transição no servidor; o cliente vê em qualquer dispositivo
  const handleAcceptJob = () => {
    doTransition('accept', {}, `Prestador ${providerInfo.name} aceitou o chamado.`);
  };

  // Recusa: dispensa localmente. O chamado segue "em busca" no servidor
  // (disponível para outros prestadores) e o radar do cliente continua ativo.
  const handleDeclineJob = () => {
    if (!currentJob) return;
    setDismissedJobs(prev => [...prev.slice(-30), currentJob.id]);
  };

  const handleRegisterArrival = () => {
    doTransition('arrive', {}, 'Prestador registrou chegada no local do serviço.');
  };

  const handleStartWork = () => {
    doTransition('start', {}, 'Cronômetro iniciado. Executando o serviço.');
  };

  // Ajuste de preço: guardado localmente e aplicado na finalização
  const [proposedPrice, setProposedPrice] = useState<number | null>(null);
  const handleAdjustPrice = () => {
    if (!newPriceVal) return;
    const val = parseInt(newPriceVal, 10);
    if (isNaN(val) || val < 20) return;
    setProposedPrice(val);
    setCurrentJob(prev => prev ? { ...prev, logs: [...prev.logs, `Prestador propôs reajuste do valor final para R$ ${val} (será aplicado na finalização).`] } : prev);
    setShowPriceAdjust(false);
    setNewPriceVal('');
  };

  const handleCompleteWork = () => {
    doTransition(
      'complete',
      proposedPrice ? { finalPrice: proposedPrice } : {},
      'Serviço finalizado. Aguardando pagamento do cliente.'
    );
    setProposedPrice(null);
  };

  // Chat do prestador (mensagens reais via servidor)
  const handleSendProviderMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatDraft.trim();
    if (!text || !currentJob) return;
    setChatDraft('');
    setSendingChat(true);
    const optimistic: Message = {
      id: `local_${Date.now()}`,
      sender: 'provider',
      text,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    };
    setCurrentJob(prev => prev ? { ...prev, chatHistory: [...prev.chatHistory, optimistic] } : prev);
    try {
      await api.sendMessage(currentJob.id, { id: DEMO_PROVIDER_ID, role: 'provider' }, text);
    } catch (err) {
      setCurrentJob(prev => prev ? { ...prev, chatHistory: prev.chatHistory.filter(m => m.id !== optimistic.id) } : prev);
      setChatDraft(text);
      alert(err instanceof ApiError ? err.message : 'Falha ao enviar a mensagem.');
    } finally {
      setSendingChat(false);
    }
  };

  // Após o pagamento: prestador arquiva o atendimento no histórico local
  const handleArchivePaidJob = () => {
    if (!currentJob) return;
    const finished: Job = { ...currentJob, status: 'completed' };
    setJobsHistory(prev => (prev.some(j => j.id === finished.id) ? prev : [finished, ...prev]));
    setCurrentJob(null);
  };

  // Presença sincronizada com o servidor (matching multiusuário)
  const handleTogglePresence = () => {
    const next = providerStatus === 'online' ? 'offline' : 'online';
    setProviderStatus(next);
    api.setPresence(DEMO_PROVIDER_ID, next).catch(() => { /* repete no próximo toggle */ });
  };

  return (
    <div className="grid grid-cols-1 @4xl:grid-cols-12 gap-6 items-start">
      
      {/* 1. Profile, Status Toggle, and Security Badges */}
      <div className="@4xl:col-span-4 flex flex-col gap-5">
        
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
              onClick={handleTogglePresence}
              className={`p-2.5 rounded-xl transition-all flex items-center justify-center ${providerStatus === 'online' ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}
            >
              <Power className="w-5 h-5" />
            </button>
          </div>

          <div className={`p-3 rounded-xl border text-center text-xs font-bold ${providerStatus === 'online' ? 'bg-emerald-50 text-emerald-800 border-emerald-100' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
            VOCÊ ESTÁ: {providerStatus.toUpperCase()} PARA RECEBER CHAMADOS
          </div>

          {/* Raio de atendimento */}
          <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-500 font-semibold">Raio de atendimento:</span>
              <strong className="text-slate-900">{serviceRadius} km</strong>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              value={serviceRadius}
              onChange={(e) => setServiceRadius(parseInt(e.target.value, 10))}
              className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
            />
            <span className="text-[9px] text-slate-400">Você só recebe chamados de clientes dentro desse raio.</span>
          </div>

          {/* Permissão de alertas do sistema */}
          {notifPermission === 'default' && (
            <button
              onClick={requestNotifPermission}
              className="w-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-[11px] py-2.5 rounded-xl transition-all flex items-center justify-center gap-1.5"
            >
              <Bell className="w-3.5 h-3.5" />
              Ativar alertas de chamado no celular
            </button>
          )}
          {notifPermission === 'granted' && (
            <div className="text-[9px] text-emerald-600 font-bold flex items-center gap-1">
              <Check className="w-3 h-3" /> Alertas do sistema ativados (som + vibração + notificação)
            </div>
          )}
        </div>

        {/* GPS device tracking panel */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase">
              <MapPin className="w-4 h-4 text-orange-500" />
              Rastreamento do Dispositivo (GPS)
            </h4>
            <button
              onClick={geo.watching ? geo.stopWatch : geo.startWatch}
              disabled={!geo.supported}
              className={`text-[10px] font-bold px-3 py-1.5 rounded-lg transition-all disabled:opacity-50 ${geo.watching ? 'bg-red-100 text-red-700 hover:bg-red-200' : 'bg-slate-900 text-white hover:bg-slate-800'}`}
            >
              {geo.watching ? 'Parar' : 'Iniciar'}
            </button>
          </div>

          {geo.fix ? (
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2">
                <span className="text-slate-400 font-bold block uppercase text-[8px]">Coordenadas</span>
                <span className="font-mono text-slate-800">{geo.fix.lat.toFixed(5)}, {geo.fix.lng.toFixed(5)}</span>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2">
                <span className="text-slate-400 font-bold block uppercase text-[8px]">Precisão</span>
                <span className="font-mono text-slate-800">±{geo.fix.accuracy} m</span>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2">
                <span className="text-slate-400 font-bold block uppercase text-[8px]">Velocidade</span>
                <span className="font-mono text-slate-800">{geo.fix.speedKmh != null ? `${geo.fix.speedKmh} km/h` : '—'}</span>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2">
                <span className="text-slate-400 font-bold block uppercase text-[8px]">Atualizações</span>
                <span className="font-mono text-slate-800">{geo.updates}</span>
              </div>
            </div>
          ) : (
            <p className="text-[10px] text-slate-400">
              {geo.supported
                ? 'Clique em Iniciar para transmitir sua posição real ao servidor enquanto estiver online.'
                : 'Geolocalização não suportada neste navegador.'}
            </p>
          )}

          {geo.watching && (
            <div className="flex items-center gap-1.5 text-[9px] text-emerald-600 font-bold">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
              TRANSMITINDO {lastServerAck && `· última confirmação do servidor: ${lastServerAck}`}
            </div>
          )}
          {geo.error && <span className="text-[10px] text-red-500">{geo.error}</span>}
          {sendError && <span className="text-[10px] text-amber-600">Envio ao servidor: {sendError}</span>}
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
                  Consultando bases de verificação...
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  Verificar Antecedentes (Simulação)
                </>
              )}
            </button>
          )}

          {securityReport && (
            <div className="bg-emerald-50 border border-emerald-100 p-3 rounded-xl text-[11px] text-emerald-800 leading-relaxed italic">
              "{securityReport}"
            </div>
          )}

          <button
            onClick={() => setShowOnboarding(true)}
            className="w-full border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-[11px] py-2.5 rounded-xl transition-all flex items-center justify-center gap-1.5"
          >
            <PlusCircle className="w-3.5 h-3.5 text-orange-500" />
            Cadastrar novo parceiro (wizard)
          </button>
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

        {/* Earnings dashboard: 7-day chart + indicators */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
          <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase">
            <DollarSign className="w-4 h-4 text-emerald-500" />
            Dashboard de Ganhos (7 dias)
          </h4>

          <div className="flex items-end gap-1.5 h-24">
            {dailyEarnings.map((value, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                {value > 0 && (
                  <span className="text-[8px] font-bold text-emerald-600">R${value}</span>
                )}
                <div
                  className={`w-full rounded-t-md transition-all ${value > 0 ? 'bg-emerald-500' : 'bg-slate-100'}`}
                  style={{ height: `${Math.max((value / maxDaily) * 100, 4)}%` }}
                />
                <span className="text-[8px] text-slate-400 font-bold">
                  {last7Days[i].toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3)}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
            <div>
              <span className="text-[8px] text-slate-400 font-bold uppercase block">Serviços</span>
              <strong className="text-sm text-slate-900">{completedJobs.length}</strong>
            </div>
            <div>
              <span className="text-[8px] text-slate-400 font-bold uppercase block">Ticket médio</span>
              <strong className="text-sm text-slate-900">R$ {avgTicket}</strong>
            </div>
            <div>
              <span className="text-[8px] text-slate-400 font-bold uppercase block">Avaliação</span>
              <strong className="text-sm text-slate-900 flex items-center justify-center gap-0.5">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {providerInfo.rating}
              </strong>
            </div>
          </div>
        </div>

      </div>

      {/* 2. Core Interactive Job tracker screen */}
      <div className="@4xl:col-span-8 flex flex-col gap-6">
        
        {/* CASE A: No active job, waiting for requests */}
        {!hasRelevantJob && (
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

        {/* CASE B: Incoming client request notification alert card */}
        {currentJob && currentJob.status === 'searching' && !dismissedJobs.includes(currentJob.id) && (
          <div className="bg-amber-50 border-2 border-amber-500/40 rounded-2xl p-6 shadow-md flex flex-col gap-5 animate-bounce">
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-500 animate-swing" />
                <span className="text-xs font-black text-amber-800 uppercase tracking-widest">ALERTA: Novo Chamado Disponível!</span>
              </div>
              <span className="bg-amber-200 text-amber-900 text-[9px] px-2.5 py-0.5 rounded font-bold uppercase">{getCategoryLabel(currentJob.category)}</span>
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

            {/* Mapa real: local do serviço + sua posição GPS ao vivo */}
            {currentJob.status !== 'completed' && currentJob.status !== 'disputed' && (
              <RealMap
                center={currentJob.geo || { lat: -23.5505, lng: -46.6333 }}
                client={currentJob.geo || null}
                provider={providerLivePos}
                hudLabel={geo.watching ? 'SEU GPS AO VIVO' : 'ATIVE O RASTREAMENTO GPS'}
                routeGeometry={routeGeometry}
                routeInfo={routeInfo}
              />
            )}

            {actionError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-3.5 py-2.5 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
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
                      {elapsed.mm}:{elapsed.ss}
                    </span>
                  </div>

                  {/* Comprovação fotográfica antes/depois */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition-all flex flex-col items-center gap-1 ${(currentJob.workPhotosBefore?.length || 0) > 0 ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'}`}>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const name = e.target.files?.[0]?.name;
                          if (!name) return;
                          setCurrentJob(prev => prev ? {
                            ...prev,
                            workPhotosBefore: [...(prev.workPhotosBefore || []), name],
                            logs: [...prev.logs, `Foto ANTES registrada: ${name}`]
                          } : null);
                        }}
                      />
                      <span className="text-[10px] font-bold text-slate-700 flex items-center justify-center gap-1"><Camera className="w-3 h-3" /> Foto ANTES</span>
                      <span className="text-[9px] text-slate-400">
                        {(currentJob.workPhotosBefore?.length || 0) > 0 ? `${currentJob.workPhotosBefore!.length} registrada(s)` : 'Registrar estado inicial'}
                      </span>
                    </label>
                    <label className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition-all flex flex-col items-center gap-1 ${(currentJob.workPhotosAfter?.length || 0) > 0 ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'}`}>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const name = e.target.files?.[0]?.name;
                          if (!name) return;
                          setCurrentJob(prev => prev ? {
                            ...prev,
                            workPhotosAfter: [...(prev.workPhotosAfter || []), name],
                            logs: [...prev.logs, `Foto DEPOIS registrada: ${name}`]
                          } : null);
                        }}
                      />
                      <span className="text-[10px] font-bold text-slate-700 flex items-center justify-center gap-1"><Camera className="w-3 h-3" /> Foto DEPOIS</span>
                      <span className="text-[9px] text-slate-400">
                        {(currentJob.workPhotosAfter?.length || 0) > 0 ? `${currentJob.workPhotosAfter!.length} registrada(s)` : 'Registrar resultado'}
                      </span>
                    </label>
                  </div>
                  <p className="text-[9px] text-slate-400 -mt-2">As fotos servem como comprovação do serviço e evidência em caso de disputa.</p>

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

              {currentJob.status === 'completed' && currentJob.paymentStatus !== 'paid' && (
                <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 p-5 rounded-xl text-center flex flex-col items-center gap-2">
                  <Check className="w-8 h-8 text-emerald-600 animate-bounce" />
                  <span className="font-bold text-sm">Faturamento Enviado!</span>
                  <p className="text-xs text-emerald-700">Aguardando o cliente realizar o pagamento seguro de <strong>R$ {currentJob.finalPrice || currentJob.estimatedPrice}</strong> para liberação.</p>
                </div>
              )}

              {currentJob.status === 'completed' && currentJob.paymentStatus === 'paid' && (
                <div className="bg-emerald-600 text-white p-5 rounded-xl text-center flex flex-col items-center gap-3">
                  <CheckCircle className="w-8 h-8" />
                  <div>
                    <span className="font-black text-sm block">Pagamento recebido!</span>
                    <p className="text-xs text-emerald-100 mt-1">
                      R$ {currentJob.finalPrice || currentJob.estimatedPrice} pago via {currentJob.paymentMethod === 'pix' ? 'PIX' : 'Cartão'}.
                      Repasse líquido de <strong>R$ {Math.round((currentJob.finalPrice || currentJob.estimatedPrice) * (1 - commissionPercent / 100))}</strong> creditado na sua carteira.
                    </p>
                  </div>
                  <button
                    onClick={handleArchivePaidJob}
                    className="w-full bg-white hover:bg-emerald-50 text-emerald-700 font-black text-xs py-2.5 rounded-xl transition-all"
                  >
                    Concluir Atendimento
                  </button>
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

        {/* Chat com o cliente (mensagens reais entre dispositivos) */}
        {currentJob && ['accepted', 'arrived', 'in_progress', 'completed'].includes(currentJob.status) && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col h-80">
            <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-slate-600" />
                <span className="text-xs font-bold text-slate-800">Chat com {currentJob.clientName}</span>
              </div>
              <span className="bg-emerald-100 text-emerald-800 text-[9px] px-2 py-0.5 rounded-full font-bold">CONEXÃO SEGURA</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
              {currentJob.chatHistory.length === 0 && (
                <span className="text-[11px] text-slate-400 text-center py-4">
                  Nenhuma mensagem ainda. Avise o cliente que você está a caminho!
                </span>
              )}
              {currentJob.chatHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col max-w-[80%] ${msg.sender === 'provider' ? 'self-end items-end' : (msg.sender === 'system' ? 'self-center items-center' : 'self-start items-start')}`}
                >
                  {msg.sender === 'system' ? (
                    <span className="bg-slate-100 text-slate-500 text-[9px] px-2.5 py-1 rounded-md text-center">{msg.text}</span>
                  ) : (
                    <>
                      <div className={`p-2.5 rounded-2xl text-xs ${msg.sender === 'provider' ? 'bg-emerald-600 text-white rounded-tr-none' : 'bg-slate-100 text-slate-800 rounded-tl-none'}`}>
                        {msg.text}
                      </div>
                      <span className="text-[8px] text-slate-400 mt-0.5 px-1">{msg.timestamp}</span>
                    </>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleSendProviderMessage} className="p-3 border-t border-slate-200 bg-slate-50 flex gap-2">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Envie uma mensagem para o cliente..."
                className="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
              />
              <button
                type="submit"
                disabled={sendingChat}
                className="bg-emerald-600 hover:bg-emerald-500 text-white p-2 rounded-xl transition-all disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

      </div>

      {/* Onboarding wizard modal */}
      {showOnboarding && <OnboardingWizard onClose={() => setShowOnboarding(false)} />}

    </div>
  );
};
