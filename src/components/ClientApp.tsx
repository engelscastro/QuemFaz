import React, { useState, useEffect, useRef } from 'react';
import { 
  Wrench, Zap, Paintbrush, Hammer, CheckSquare, 
  MapPin, Clock, Star, MessageSquare, CreditCard, 
  Send, AlertCircle, FileText, Check, ShieldAlert,
  Compass, History, DollarSign, Upload, ArrowRight,
  Truck, HardHat, Bug
} from 'lucide-react';
import { ServiceCategory, Provider, Job, Message } from '../types';
import { RealMap } from './RealMap';
import { MOCK_PROVIDERS } from '../data';
import { useGeolocation } from '../hooks/useGeolocation';
import { openReceipt } from '../utils/receipt';
import { api, mapServerJob, ApiError, DEMO_CLIENT } from '../api';

interface ClientAppProps {
  currentJob: Job | null;
  setCurrentJob: React.Dispatch<React.SetStateAction<Job | null>>;
  jobsHistory: Job[];
  setJobsHistory: React.Dispatch<React.SetStateAction<Job[]>>;
  activeTab: 'request' | 'active' | 'history';
  setActiveTab: React.Dispatch<React.SetStateAction<'request' | 'active' | 'history'>>;
}

export const ClientApp: React.FC<ClientAppProps> = ({
  currentJob,
  setCurrentJob,
  jobsHistory,
  setJobsHistory,
  activeTab,
  setActiveTab
}) => {
  // Request Service State
  const [category, setCategory] = useState<ServiceCategory>('encanador');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('Rua Augusta, 1500 - Consolação, São Paulo - SP');
  // Local do serviço em coordenadas reais (padrão: centro de São Paulo)
  const [clientGeoPos, setClientGeoPos] = useState<{ lat: number; lng: number }>({ lat: -23.5505, lng: -46.6333 });

  // GPS real do dispositivo (posição única do cliente)
  const clientGeo = useGeolocation();

  // Agendamento: atendimento imediato ou marcado
  const [scheduleMode, setScheduleMode] = useState<'now' | 'scheduled'>('now');
  const [scheduledFor, setScheduledFor] = useState('');

  // Perfil público do prestador (modal)
  const [showProviderProfile, setShowProviderProfile] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState<number>(0);
  const [couponError, setCouponError] = useState('');
  const [couponApplied, setCouponApplied] = useState(false);

  // Gemini Estimate States
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState('');
  const [estimateData, setEstimateData] = useState<{
    minPrice: number;
    maxPrice: number;
    recommendedTasks: string[];
    analysis: string;
  } | null>(null);

  // File Upload State
  const [attachedFiles, setAttachedFiles] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);

  // Chat/Interaction States
  const [chatMessage, setChatMessage] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  // Rating States
  const [ratingVal, setRatingVal] = useState(5);
  const [reviewText, setReviewText] = useState('');

  // O ciclo de vida do chamado agora é 100% real: as transições acontecem
  // no servidor (aceite pelo prestador em outro dispositivo/painel) e chegam
  // aqui via sincronização central do App. Nenhuma simulação local.

  // Estado de criação do chamado + erros de API visíveis
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [couponType, setCouponType] = useState<'percentage' | 'fixed'>('percentage');

  // ---- Melhor rota do prestador até você (ruas reais, calculada no servidor via OSRM) ----
  const [routeGeometry, setRouteGeometry] = useState<{ lat: number; lng: number }[] | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: number; durationMin: number } | null>(null);
  const lastRouteFetchRef = useRef(0);
  useEffect(() => {
    const clientPos = currentJob?.geo || null;
    const providerPos = currentJob?.providerGeo || null;
    if (!clientPos || !providerPos) {
      setRouteGeometry(null);
      setRouteInfo(null);
      return;
    }
    const now = Date.now();
    if (now - lastRouteFetchRef.current < 15000) return;
    lastRouteFetchRef.current = now;
    api.getRoute(providerPos, clientPos)
      .then((r) => {
        setRouteGeometry(r.coordinates);
        setRouteInfo({ distanceKm: r.distanceKm, durationMin: r.durationMin });
      })
      .catch(() => { /* mantém a rota anterior (ou a linha reta de fallback do mapa) */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentJob?.geo?.lat, currentJob?.geo?.lng, currentJob?.providerGeo?.lat, currentJob?.providerGeo?.lng]);

  // GPS: quando o dispositivo entrega a posição, ela vira o local do serviço — e o campo de
  // endereço é preenchido automaticamente com o nome real da rua (geocodificação reversa),
  // para que o endereço exibido sempre corresponda à localização sincronizada do GPS.
  const [geocoding, setGeocoding] = useState(false);
  const [geocodeError, setGeocodeError] = useState('');
  useEffect(() => {
    if (!clientGeo.fix) return;
    const { lat, lng } = clientGeo.fix;
    setClientGeoPos({ lat, lng });
    setGeocodeError('');
    setGeocoding(true);
    api.reverseGeocode(lat, lng)
      .then((res) => setAddress(res.address))
      .catch(() => setGeocodeError('Não foi possível identificar o endereço automaticamente. Confira ou edite manualmente.'))
      .finally(() => setGeocoding(false));
  }, [clientGeo.fix]);

  // Relógio local para o cronômetro (derivado de startedAt do servidor)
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

  // Request estimate from backend Gemini
  const handleGetEstimate = async () => {
    if (!description.trim()) {
      alert("Por favor, descreva o problema primeiro.");
      return;
    }

    setEstimating(true);
    setEstimateData(null);
    setEstimateError('');

    try {
      const res = await fetch('/api/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, description })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || `Servidor respondeu com erro ${res.status}.`);
      }
      if (!data || typeof data.minPrice !== 'number' || typeof data.maxPrice !== 'number') {
        throw new Error('Resposta inesperada do servidor. Verifique se o backend está rodando (npm run dev).');
      }
      setEstimateData(data);
    } catch (err) {
      console.error(err);
      setEstimateError(
        err instanceof TypeError
          ? 'Não foi possível conectar ao servidor. Confira se você iniciou com "npm run dev" (e não apenas o Vite).'
          : (err as Error).message
      );
    } finally {
      setEstimating(false);
    }
  };

  // Drag and drop photo simulation
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setAttachedFiles([...attachedFiles, e.dataTransfer.files[0].name]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setAttachedFiles([...attachedFiles, e.target.files[0].name]);
    }
  };

  // Apply Coupon Code — validação real na API
  const handleApplyCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    try {
      const coupon = await api.validateCoupon(code);
      setCouponDiscount(coupon.discount);
      setCouponType(coupon.type);
      setCouponApplied(true);
      setCouponError('');
    } catch (err) {
      setCouponError(err instanceof ApiError && err.status === 404 ? 'Cupom inválido' : 'Erro ao validar cupom');
    }
  };

  // Submit/Request service — cria o chamado REAL no servidor.
  // O desconto do cupom é aplicado pelo servidor (fonte da verdade).
  const handleRequestService = async () => {
    if (!description.trim()) {
      alert("Descreva o problema antes de solicitar.");
      return;
    }
    if (scheduleMode === 'scheduled' && !scheduledFor) {
      alert("Escolha a data e hora do agendamento.");
      return;
    }

    const basePrice = estimateData
      ? Math.round((estimateData.minPrice + estimateData.maxPrice) / 2)
      : 150;

    setRequesting(true);
    setRequestError('');
    try {
      const res = await api.createJob({
        category,
        description: description.trim(),
        address: address.trim(),
        estimatedPrice: basePrice,
        location: clientGeoPos,
        couponCode: couponApplied ? couponCode.trim().toUpperCase() : undefined,
        scheduledFor: scheduleMode === 'scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
      });

      const job = mapServerJob(res.job);
      job.logs = [
        job.scheduledFor
          ? `Serviço de ${category} AGENDADO para ${new Date(job.scheduledFor).toLocaleString('pt-BR')}.`
          : `Chamado de ${category} aberto às ${new Date().toLocaleTimeString('pt-BR')}.`,
        res.candidates.length > 0
          ? `${res.candidates.length} profissional(is) disponível(is) na região foram notificados.`
          : 'Buscando profissionais disponíveis na região...'
      ];
      setCurrentJob(job);
      setActiveTab('active');
    } catch (err) {
      setRequestError(err instanceof ApiError ? err.message : 'Erro inesperado ao criar o chamado.');
    } finally {
      setRequesting(false);
    }
  };

  // Chat REAL: a mensagem vai para o servidor; a resposta do prestador
  // chega pela sincronização (ele responde do próprio dispositivo).
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatMessage.trim();
    if (!text || !currentJob) return;

    setChatMessage('');
    setSendingChat(true);

    // Atualização otimista: mostra a mensagem imediatamente
    const optimistic: Message = {
      id: `local_${Date.now()}`,
      sender: 'client',
      text,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    };
    setCurrentJob(prev => prev ? { ...prev, chatHistory: [...prev.chatHistory, optimistic] } : prev);

    try {
      await api.sendMessage(currentJob.id, { id: DEMO_CLIENT.id, role: 'client' }, text);
    } catch (err) {
      // Falhou: remove a otimista e devolve o texto para o campo
      setCurrentJob(prev => prev ? { ...prev, chatHistory: prev.chatHistory.filter(m => m.id !== optimistic.id) } : prev);
      setChatMessage(text);
      alert(err instanceof ApiError ? err.message : 'Falha ao enviar a mensagem.');
    } finally {
      setSendingChat(false);
    }
  };

  // Pagamento via API (transição completed -> paid no servidor)
  const handleConfirmPayment = async (method: 'pix' | 'card') => {
    if (!currentJob) return;
    try {
      const server = await api.transition(currentJob.id, 'pay', { id: DEMO_CLIENT.id, role: 'client' }, { paymentMethod: method });
      setCurrentJob(prev => {
        if (!prev) return prev;
        const merged = mapServerJob(server, prev);
        merged.logs = [...prev.logs, `Pagamento de R$ ${merged.finalPrice || merged.estimatedPrice} realizado via ${method === 'pix' ? 'PIX' : 'Cartão'}.`];
        return merged;
      });
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Falha ao processar o pagamento.');
    }
  };

  // Cancelamento (permitido enquanto busca ou logo após o aceite)
  const handleCancelJob = async () => {
    if (!currentJob) return;
    try {
      if (currentJob.synced) {
        await api.transition(currentJob.id, 'cancel', { id: DEMO_CLIENT.id, role: 'client' });
      }
      setCurrentJob(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setCurrentJob(null); // já não existe no servidor
      } else {
        alert(err instanceof ApiError ? err.message : 'Falha ao cancelar.');
      }
    }
  };

  // Abrir disputa via API
  const handleOpenDispute = async () => {
    if (!currentJob) return;
    const reason = "Cliente não concorda com a finalização do serviço.";
    try {
      const server = await api.transition(currentJob.id, 'dispute', { id: DEMO_CLIENT.id, role: 'client' }, { disputeReason: reason });
      setCurrentJob(prev => {
        if (!prev) return prev;
        const merged = mapServerJob(server, prev);
        merged.logs = [...prev.logs, 'Disputa aberta pelo cliente.'];
        return merged;
      });
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Falha ao abrir a disputa.');
    }
  };

  // Finish and rate the service
  const handleRateService = () => {
    if (!currentJob) return;

    const completedJob: Job = {
      ...currentJob,
      ratingFromClient: ratingVal,
      reviewFromClient: reviewText,
      finishedAt: new Date().toISOString(),
      logs: [...currentJob.logs, `Serviço avaliado com ${ratingVal} estrelas. Histórico finalizado.`]
    };

    setJobsHistory([completedJob, ...jobsHistory]);
    setCurrentJob(null);
    setDescription('');
    setEstimateData(null);
    setAttachedFiles([]);
    setCouponApplied(false);
    setCouponCode('');
    setActiveTab('history');
  };

  // Category visual helper
  const getCategoryIcon = (cat: ServiceCategory) => {
    switch (cat) {
      case 'encanador': return <Wrench className="w-5 h-5" />;
      case 'eletricista': return <Zap className="w-5 h-5" />;
      case 'pintor': return <Paintbrush className="w-5 h-5" />;
      case 'marceneiro': return <Hammer className="w-5 h-5" />;
      case 'servicos_gerais': return <CheckSquare className="w-5 h-5" />;
      case 'mudanca_frete': return <Truck className="w-5 h-5" />;
      case 'pedreiro': return <HardHat className="w-5 h-5" />;
      case 'dedetizacao': return <Bug className="w-5 h-5" />;
    }
  };

  const getCategoryLabel = (cat: ServiceCategory) => {
    switch (cat) {
      case 'encanador': return 'Encanamento';
      case 'eletricista': return 'Elétrica';
      case 'pintor': return 'Pintura';
      case 'marceneiro': return 'Marcenaria';
      case 'servicos_gerais': return 'Serviços Gerais';
      case 'mudanca_frete': return 'Mudança/Frete';
      case 'pedreiro': return 'Pedreiro';
      case 'dedetizacao': return 'Dedetização';
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Client Sub Tabs */}
      <div className="flex bg-slate-100 rounded-xl p-1 max-w-md border border-slate-200">
        <button
          onClick={() => setActiveTab('request')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${activeTab === 'request' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
        >
          <Compass className="w-4 h-4" />
          Solicitar Serviço
        </button>
        <button
          onClick={() => setActiveTab('active')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all relative flex items-center justify-center gap-2 ${activeTab === 'active' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
        >
          <Clock className="w-4 h-4" />
          Acompanhar
          {currentJob && (
            <span className="absolute -top-1 -right-1 bg-amber-500 text-white text-[9px] h-4 w-4 rounded-full flex items-center justify-center animate-pulse">
              1
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${activeTab === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
        >
          <History className="w-4 h-4" />
          Histórico
        </button>
      </div>

      {/* 1. TAB: SOLICITAR SERVIÇO */}
      {activeTab === 'request' && (
        <div className="grid grid-cols-1 @4xl:grid-cols-12 gap-6 items-start">
          
          {/* Form Area */}
          <div className="@4xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col gap-5">
            <div>
              <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
                <Compass className="w-5 h-5 text-orange-500" />
                O que você precisa hoje?
              </h2>
              <p className="text-xs text-slate-500 mt-1">Selecione uma categoria e descreva o seu problema para o orçamento via IA.</p>
            </div>

            {/* Category selection */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-2.5">CATEGORIA DO SERVIÇO</label>
              <div className="grid grid-cols-2 @md:grid-cols-4 gap-2.5">
                {(['encanador', 'eletricista', 'pintor', 'marceneiro', 'servicos_gerais', 'mudanca_frete', 'pedreiro', 'dedetizacao'] as ServiceCategory[]).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => { setCategory(cat); setEstimateData(null); }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${category === cat ? 'border-orange-500 bg-orange-50/50 text-orange-700 font-semibold' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}
                  >
                    {getCategoryIcon(cat)}
                    <span className="text-[10px] mt-1.5">{getCategoryLabel(cat)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Address */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                ENDEREÇO DE ATENDIMENTO
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-orange-500 outline-none"
              />

              {/* GPS real do dispositivo */}
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={clientGeo.getOnce}
                  disabled={!clientGeo.supported}
                  className="text-[10px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 disabled:opacity-50 transition-all"
                >
                  <MapPin className="w-3 h-3 text-orange-500" />
                  Usar minha localização (GPS)
                </button>
                {geocoding && (
                  <span className="text-[9px] font-mono bg-slate-100 text-slate-500 border border-slate-200 rounded px-2 py-1">
                    Identificando endereço...
                  </span>
                )}
                {!geocoding && clientGeo.fix && (
                  <span className="text-[9px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-100 rounded px-2 py-1">
                    {clientGeo.fix.lat.toFixed(5)}, {clientGeo.fix.lng.toFixed(5)} (±{clientGeo.fix.accuracy}m)
                  </span>
                )}
              </div>
              {clientGeo.error && (
                <span className="text-[10px] text-red-500">{clientGeo.error}</span>
              )}
              {geocodeError && (
                <span className="text-[10px] text-amber-600">{geocodeError}</span>
              )}
              {!clientGeo.supported && (
                <span className="text-[10px] text-slate-400">Geolocalização não suportada neste navegador.</span>
              )}
            </div>

            {/* Scheduling: now or later */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                QUANDO VOCÊ PRECISA?
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleMode('now')}
                  className={`flex-1 py-2.5 text-xs font-bold rounded-xl border transition-all ${scheduleMode === 'now' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}
                >
                  Agora (imediato)
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('scheduled')}
                  className={`flex-1 py-2.5 text-xs font-bold rounded-xl border transition-all ${scheduleMode === 'scheduled' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}
                >
                  Agendar data/hora
                </button>
              </div>
              {scheduleMode === 'scheduled' && (
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  min={new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16)}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-orange-500 outline-none"
                />
              )}
            </div>

            {/* Problem Description */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-slate-700">DESCREVA O PROBLEMA EM DETALHES</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Exemplo: Minha pia da cozinha está vazando muito água por baixo do sifão, molhando todo o armário. Preciso de reparo imediato."
                rows={4}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:ring-1 focus:ring-orange-500 outline-none resize-none"
              />
            </div>

            {/* Photo upload simulator */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1">Anexar Fotos do Local (Opcional)</label>
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-4 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${dragActive ? 'border-orange-500 bg-orange-50' : 'border-slate-200 hover:border-slate-300'}`}
                onClick={() => document.getElementById('file-upload-input')?.click()}
              >
                <input
                  id="file-upload-input"
                  type="file"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Upload className="w-5 h-5 text-slate-400" />
                <span className="text-[11px] text-slate-600">Arraste fotos ou clique para fazer upload</span>
                <span className="text-[9px] text-slate-400">Formatos suportados: PNG, JPG</span>
              </div>
              {attachedFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {attachedFiles.map((f, idx) => (
                    <span key={idx} className="bg-slate-100 border border-slate-200 rounded-lg px-2 py-0.5 text-[9px] text-slate-700 flex items-center gap-1">
                      <Check className="w-3 h-3 text-orange-500" />
                      {f}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* AI Estimate trigger */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleGetEstimate}
                disabled={estimating}
                className="flex-1 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {estimating ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-800 rounded-full animate-spin"></span>
                    Analisando com IA...
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4 text-orange-500" />
                    Calcular Orçamento Dinâmico (IA)
                  </>
                )}
              </button>
            </div>

            {estimateError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-3.5 py-2.5 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{estimateError}</span>
              </div>
            )}
          </div>

          {/* Map & Estimate Details */}
          <div className="@4xl:col-span-5 flex flex-col gap-6">
            <RealMap
              center={clientGeoPos}
              client={clientGeoPos}
              onSelect={(pos) => setClientGeoPos(pos)}
              hudLabel="LOCAL DO SERVIÇO"
            />

            {/* AI Budget Box */}
            {estimateData && (
              <div className="bg-orange-950 text-white rounded-2xl p-5 border border-orange-900 shadow-md flex flex-col gap-4 animate-fade-in">
                <div className="flex justify-between items-start border-b border-orange-800/60 pb-3">
                  <div>
                    <span className="text-[9px] font-bold text-orange-400 uppercase tracking-widest">Orçamento Estimado por IA</span>
                    <h3 className="text-2xl font-black mt-0.5">R$ {estimateData.minPrice} - R$ {estimateData.maxPrice}</h3>
                  </div>
                  <div className="bg-orange-800/80 p-2 rounded-lg text-orange-300 text-xs font-bold">
                    {getCategoryLabel(category)}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-bold text-orange-400">TAREFAS RECOMENDADAS:</span>
                  <div className="flex flex-col gap-1.5">
                    {estimateData.recommendedTasks.map((t, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-[11px] text-orange-100">
                        <Check className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                        <span>{t}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-orange-900/45 p-3 rounded-xl border border-orange-800/40 text-[11px] text-orange-200/90 leading-relaxed italic">
                  "{estimateData.analysis}"
                </div>

                {/* Coupon Code Selection */}
                <div className="flex gap-2 border-t border-orange-800/60 pt-3">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Código de cupom (Ex: QUEMFAZ20)"
                    disabled={couponApplied}
                    className="flex-1 bg-orange-900/50 border border-orange-800 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-orange-400 outline-none"
                  />
                  <button
                    onClick={handleApplyCoupon}
                    disabled={couponApplied}
                    className="bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-[11px] px-3.5 rounded-lg disabled:bg-orange-800 disabled:text-orange-500"
                  >
                    {couponApplied ? 'Aplicado!' : 'Aplicar'}
                  </button>
                </div>
                {couponError && <span className="text-[10px] text-red-300 mt-1">{couponError}</span>}

                {/* Confirm call button */}
                <button
                  onClick={handleRequestService}
                  disabled={requesting}
                  className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-3.5 rounded-xl transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 mt-2 disabled:opacity-60"
                >
                  {requesting ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-slate-700 border-t-slate-950 rounded-full animate-spin"></span>
                      Criando chamado...
                    </>
                  ) : (
                    <>
                      {scheduleMode === 'scheduled' ? 'Confirmar Agendamento' : 'Confirmar e Chamar Agora'}
                      <ArrowRight className="w-4 h-4 text-slate-950" />
                    </>
                  )}
                </button>
                {requestError && (
                  <div className="bg-red-500/20 border border-red-400/40 text-red-200 text-[11px] rounded-xl px-3 py-2 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{requestError}</span>
                  </div>
                )}
              </div>
            )}

            {!estimateData && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center text-slate-500 flex flex-col items-center justify-center gap-3">
                <FileText className="w-8 h-8 text-slate-300 animate-pulse" />
                <p className="text-xs font-medium">As estimativas do ServiCasa utilizam inteligência artificial para fornecer preços dinâmicos transparentes baseados no mercado.</p>
                <button
                  onClick={handleGetEstimate}
                  disabled={estimating}
                  className="mt-1 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs py-2 px-4 rounded-xl transition-all"
                >
                  Calcular Estimativa de Preço
                </button>
              </div>
            )}

          </div>

        </div>
      )}

      {/* 2. TAB: ACOMPANHAR SERVIÇO EM ANDAMENTO */}
      {activeTab === 'active' && (
        <div className="grid grid-cols-1 @4xl:grid-cols-12 gap-6 items-start">
          
          {/* Active Job States */}
          {!currentJob ? (
            <div className="@4xl:col-span-12 bg-white rounded-2xl border border-slate-200 p-8 text-center flex flex-col items-center justify-center gap-4">
              <Clock className="w-10 h-10 text-slate-300" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Nenhuma solicitação ativa</h3>
                <p className="text-xs text-slate-500 mt-1">Vá na aba "Solicitar Serviço" para começar a contratar um profissional hoje.</p>
              </div>
              <button
                onClick={() => setActiveTab('request')}
                className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 px-5 rounded-xl transition-all"
              >
                Solicitar Agora
              </button>
            </div>
          ) : (
            <>
              {/* Left Column: Tracking and Status Dashboard */}
              <div className="@4xl:col-span-7 flex flex-col gap-5">
                
                {/* Searching State */}
                {currentJob.status === 'searching' && (
                  <div className="bg-slate-950 text-white rounded-2xl p-8 border border-slate-800 shadow-xl flex flex-col items-center justify-center gap-6 text-center relative overflow-hidden">
                    {/* Radar Pulse Effect */}
                    <div className="relative w-24 h-24 flex items-center justify-center">
                      <div className="absolute inset-0 bg-amber-500/10 rounded-full animate-ping"></div>
                      <div className="absolute inset-2 bg-amber-500/20 rounded-full animate-ping duration-1000"></div>
                      <div className="bg-amber-500 text-slate-950 p-5 rounded-full z-10 shadow-lg border border-white">
                        {getCategoryIcon(currentJob.category)}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 z-10">
                      <span className="text-[10px] text-amber-400 font-bold uppercase tracking-widest animate-pulse">Solicitando Prestador</span>
                      <h3 className="text-xl font-bold">Procurando profissionais próximos...</h3>
                      <p className="text-xs text-zinc-400 max-w-sm mx-auto">Nossos parceiros verificados de {getCategoryLabel(currentJob.category)} na região de São Paulo estão analisando o seu chamado.</p>
                    </div>

                    <button
                      onClick={handleCancelJob}
                      className="text-xs text-red-400 hover:text-red-300 underline font-semibold mt-4 z-10"
                    >
                      Cancelar Solicitação
                    </button>
                  </div>
                )}

                {/* Accepted / Arrived Status Cards */}
                {(currentJob.status === 'accepted' || currentJob.status === 'arrived') && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setShowProviderProfile(true)}
                          className="relative focus:outline-none"
                          title="Ver perfil do profissional"
                        >
                          <img
                            src={MOCK_PROVIDERS.find(p => p.id === currentJob.providerId)?.avatar || "https://images.unsplash.com/photo-1540569014015-19a7be504e3a"}
                            alt={currentJob.providerName || "Professional"}
                            className="w-12 h-12 rounded-full object-cover border border-slate-100 hover:ring-2 hover:ring-orange-400 transition-all"
                          />
                          <span className="absolute bottom-0 right-0 bg-orange-500 h-3 w-3 rounded-full border-2 border-white"></span>
                        </button>
                        <div>
                          <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-bold uppercase tracking-wide">
                            {currentJob.status === 'accepted' ? 'A Caminho' : 'Chegou no Local'}
                          </span>
                          <h4 className="font-bold text-slate-950 mt-0.5">{currentJob.providerName}</h4>
                          <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                            <span>{MOCK_PROVIDERS.find(p => p.id === currentJob.providerId)?.rating} • {MOCK_PROVIDERS.find(p => p.id === currentJob.providerId)?.jobsCount} serviços realizados</span>
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[9px] text-slate-400 font-bold block uppercase">Preço Acordado</span>
                        <span className="text-lg font-black text-slate-950">R$ {currentJob.estimatedPrice}</span>
                      </div>
                    </div>

                    {currentJob.scheduledFor && (
                      <div className="flex items-center gap-2 bg-amber-50 border border-amber-100 rounded-xl p-3 text-xs text-amber-800 font-semibold">
                        <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Serviço agendado para {new Date(currentJob.scheduledFor).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs text-slate-600">
                      <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                      <div>
                        {currentJob.status === 'accepted' ? (
                          <span className="font-medium">Tempo estimado de chegada: <strong className="text-slate-900">4-8 min</strong></span>
                        ) : (
                          <span className="font-medium text-orange-600 font-bold">O profissional está te esperando na frente!</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs text-slate-600">
                      <ShieldAlert className="w-4 h-4 text-orange-500 shrink-0" />
                      <div>
                        <span className="font-medium text-slate-800">Identidade verificada via biometria e certidão negativa de antecedentes criminais ativa.</span>
                      </div>
                    </div>

                    {/* Panic button / safety features */}
                    <div className="flex justify-between items-center bg-red-50 rounded-xl p-3.5 border border-red-100 text-xs">
                      <div className="flex items-center gap-2 text-red-800">
                        <ShieldAlert className="w-4 h-4 text-red-600" />
                        <span className="font-bold">Central de Segurança Ativa</span>
                      </div>
                      <button
                        onClick={() => alert("ALERTA DISPARADO: A central de segurança ServiCasa foi informada e sua localização está sendo compartilhada com seus contatos de emergência cadastrados.")}
                        className="bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] px-3.5 py-1.5 rounded-lg tracking-wider"
                      >
                        BOTÃO DE PÂNICO
                      </button>
                    </div>
                  </div>
                )}

                {/* In Progress Status (Active Work Timer) */}
                {currentJob.status === 'in_progress' && (
                  <div className="bg-slate-950 text-white rounded-2xl p-6 border border-slate-800 shadow-lg flex flex-col gap-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="text-[10px] text-orange-400 font-bold uppercase tracking-widest">Executando Serviço</span>
                        <h3 className="text-xl font-bold mt-0.5">Serviço em Andamento</h3>
                      </div>
                      <div className="bg-orange-900/40 text-orange-400 px-3 py-1.5 rounded-lg border border-orange-800/60 font-mono text-sm font-bold flex items-center gap-2">
                        <span className="w-2 h-2 bg-orange-400 rounded-full animate-ping"></span>
                        <span>CRONÔMETRO ATIVO</span>
                      </div>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
                      <span className="text-[10px] text-zinc-400 font-bold uppercase block mb-1">Tempo Decorrido</span>
                      <span className="text-3xl font-black font-mono tracking-widest text-white">
                        {elapsed.mm}:{elapsed.ss}
                      </span>
                    </div>

                    <div className="text-xs text-zinc-400 leading-relaxed border-t border-slate-900 pt-3 flex flex-col gap-1">
                      <span>• Serviço: <strong>{getCategoryLabel(currentJob.category)}</strong></span>
                      <span>• Profissional: <strong>{currentJob.providerName}</strong></span>
                      <span>• Descrição: <em>"{currentJob.description}"</em></span>
                    </div>
                  </div>
                )}

                {/* Job Completed / Checkout Screen */}
                {currentJob.status === 'completed' && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col gap-5">
                    <div className="text-center flex flex-col items-center gap-2">
                      <div className="bg-orange-100 text-orange-700 p-3 rounded-full">
                        <Check className="w-8 h-8" />
                      </div>
                      <h3 className="text-lg font-bold text-slate-950 mt-2">Serviço Concluído!</h3>
                      <p className="text-xs text-slate-500">O profissional finalizou as tarefas. Por favor, realize o pagamento para liberar o recibo.</p>
                    </div>

                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 flex flex-col gap-2 text-xs">
                      <div className="flex justify-between border-b border-slate-200/50 pb-2">
                        <span className="text-slate-500">Valor Estimado do Serviço:</span>
                        <span className="font-semibold text-slate-800">R$ {currentJob.estimatedPrice}</span>
                      </div>
                      {currentJob.finalPrice && currentJob.finalPrice !== currentJob.estimatedPrice && (
                        <div className="flex justify-between border-b border-slate-200/50 pb-2">
                          <span className="text-slate-500">Ajuste de Orçamento (Materiais/Horas extras):</span>
                          <span className="font-semibold text-amber-600">R$ {currentJob.finalPrice - currentJob.estimatedPrice}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center text-sm font-bold pt-1">
                        <span className="text-slate-950">Total a Pagar:</span>
                        <span className="text-lg font-black text-orange-600">R$ {currentJob.finalPrice || currentJob.estimatedPrice}</span>
                      </div>
                    </div>

                    {currentJob.paymentStatus === 'pending' ? (
                      <div className="flex flex-col gap-4">
                        <span className="text-xs font-bold text-slate-700">ESCOLHA O MÉTODO DE PAGAMENTO SEGURO</span>
                        
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            onClick={() => handleConfirmPayment('pix')}
                            className="border border-slate-200 hover:border-orange-500 rounded-xl p-4 text-center transition-all flex flex-col items-center justify-center gap-2 group"
                          >
                            <span className="font-mono text-orange-600 font-bold tracking-widest text-xs group-hover:scale-105 transition-all">PIX</span>
                            <span className="text-[10px] text-slate-500">Instantâneo • Chave Copia e Cola</span>
                          </button>
                          <button
                            onClick={() => handleConfirmPayment('card')}
                            className="border border-slate-200 hover:border-orange-500 rounded-xl p-4 text-center transition-all flex flex-col items-center justify-center gap-2 group"
                          >
                            <CreditCard className="w-5 h-5 text-orange-600 group-hover:scale-105 transition-all" />
                            <span className="text-[10px] text-slate-500">Cartão de Crédito em até 3x</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2.5">
                        <div className="bg-orange-50 border border-orange-100 rounded-xl p-4 text-center text-orange-800 flex items-center justify-center gap-2 text-xs font-bold">
                          <Check className="w-5 h-5 text-orange-600" />
                          <span>PAGAMENTO PROCESSADO COM SUCESSO DENTRO DA PLATAFORMA!</span>
                        </div>
                        <button
                          onClick={() => openReceipt(currentJob)}
                          className="w-full border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold py-2.5 rounded-xl transition-all flex items-center justify-center gap-2"
                        >
                          <FileText className="w-4 h-4 text-orange-500" />
                          Baixar Recibo (PDF)
                        </button>
                      </div>
                    )}

                    {/* Dispute resolution link */}
                    <div className="border-t border-slate-100 pt-4 flex justify-between items-center text-xs">
                      <span className="text-slate-500">Problemas com o serviço?</span>
                      <button
                        onClick={handleOpenDispute}
                        className="text-red-500 hover:text-red-600 font-semibold underline"
                      >
                        Abrir Disputa / Contestação
                      </button>
                    </div>

                    {/* Enable rating once paid */}
                    {currentJob.paymentStatus === 'paid' && (
                      <div className="border-t border-slate-100 pt-5 flex flex-col gap-4 animate-fade-in">
                        <span className="text-xs font-bold text-slate-700">COMO FOI O ATENDIMENTO DE {currentJob.providerName}?</span>
                        
                        {/* Stars selectors */}
                        <div className="flex gap-1.5 justify-center">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              onClick={() => setRatingVal(star)}
                              className="focus:outline-none"
                            >
                              <Star className={`w-8 h-8 ${ratingVal >= star ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`} />
                            </button>
                          ))}
                        </div>

                        <textarea
                          placeholder="Deixe um comentário descrevendo sua satisfação com o serviço realizado."
                          value={reviewText}
                          onChange={(e) => setReviewText(e.target.value)}
                          rows={2}
                          className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:ring-1 focus:ring-orange-500 outline-none"
                        />

                        <button
                          onClick={handleRateService}
                          className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-3 rounded-xl transition-all"
                        >
                          Enviar Avaliação e Concluir
                        </button>
                      </div>
                    )}

                  </div>
                )}

                {/* Dispute / Mediation Panel */}
                {currentJob.status === 'disputed' && (
                  <div className="bg-red-50 border border-red-200 rounded-2xl p-6 shadow-sm flex flex-col gap-4">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-bold text-red-900">Disputa em Mediação Administrativa</h3>
                        <p className="text-xs text-red-700 mt-1">O departamento administrativo foi notificado. Nossa IA de arbitragem está avaliando o histórico das conversas para emitir uma decisão justa de reembolso em instantes.</p>
                      </div>
                    </div>

                    <div className="bg-white border border-red-100 rounded-xl p-4 flex flex-col gap-2 text-xs">
                      <span className="font-semibold text-slate-800">Motivo:</span>
                      <p className="text-slate-600 italic">"{currentJob.disputeReason || 'Cliente não concorda com a finalização do serviço.'}"</p>
                    </div>

                    <p className="text-[10px] text-red-600/80">
                      A mediação é conduzida pela equipe administrativa com apoio do árbitro de IA. Você será notificado da decisão.
                    </p>
                  </div>
                )}

              </div>

              {/* Right Column: Dynamic Maps HUD and Live Internal Chat Panel */}
              <div className="@4xl:col-span-5 flex flex-col gap-5">
                
                {/* Map Panel: posição real do serviço + GPS ao vivo do prestador */}
                {currentJob.status !== 'searching' && (
                  <RealMap
                    center={currentJob.geo || clientGeoPos}
                    client={currentJob.geo || clientGeoPos}
                    provider={currentJob.providerGeo || null}
                    hudLabel={currentJob.status === 'accepted' ? 'PRESTADOR A CAMINHO — GPS AO VIVO' : 'GPS AO VIVO'}
                    routeGeometry={routeGeometry}
                    routeInfo={routeInfo}
                  />
                )}

                {/* Internal Chat Panel client <-> provider */}
                {currentJob.status !== 'searching' && (
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col h-96">
                    {/* Chat Header */}
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-slate-600" />
                        <span className="text-xs font-bold text-slate-800">Chat com {currentJob.providerName}</span>
                      </div>
                      <span className="bg-orange-100 text-orange-800 text-[9px] px-2 py-0.5 rounded-full font-bold">CONEXÃO SEGURA</span>
                    </div>

                    {/* Messages list */}
                    <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                      {currentJob.chatHistory.map((msg) => (
                        <div 
                          key={msg.id} 
                          className={`flex flex-col max-w-[80%] ${msg.sender === 'client' ? 'self-end items-end' : (msg.sender === 'system' ? 'self-center items-center' : 'self-start items-start')}`}
                        >
                          {msg.sender === 'system' ? (
                            <span className="bg-slate-100 text-slate-500 text-[9px] px-2.5 py-1 rounded-md text-center">
                              {msg.text}
                            </span>
                          ) : (
                            <>
                              <div className={`p-2.5 rounded-2xl text-xs ${msg.sender === 'client' ? 'bg-slate-900 text-white rounded-tr-none' : 'bg-slate-100 text-slate-800 rounded-tl-none'}`}>
                                {msg.text}
                              </div>
                              <span className="text-[8px] text-slate-400 mt-0.5 px-1">{msg.timestamp}</span>
                            </>
                          )}
                        </div>
                      ))}
                      {sendingChat && (
                        <div className="self-start bg-slate-50 border border-slate-100 rounded-2xl p-2.5 flex items-center gap-2 text-slate-500 text-xs italic">
                          <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce"></span>
                          <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce delay-100"></span>
                          <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce delay-200"></span>
                        </div>
                      )}
                    </div>

                    {/* Form input */}
                    <form onSubmit={handleSendChatMessage} className="p-3 border-t border-slate-200 bg-slate-50 flex gap-2">
                      <input
                        type="text"
                        value={chatMessage}
                        onChange={(e) => setChatMessage(e.target.value)}
                        placeholder="Envie uma mensagem para o profissional..."
                        className="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:ring-1 focus:ring-orange-500 outline-none"
                      />
                      <button
                        type="submit"
                        className="bg-slate-900 hover:bg-slate-800 text-white p-2 rounded-xl transition-all"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )}

              </div>
            </>
          )}

        </div>
      )}

      {/* 3. TAB: HISTÓRICO DE SERVIÇOS */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
              <History className="w-5 h-5 text-slate-700" />
              Histórico de Serviços
            </h2>
            <p className="text-xs text-slate-500 mt-1">Consulte todos os seus serviços contratados, avaliações e relatórios financeiros de pagamentos.</p>
          </div>

          <div className="flex flex-col gap-4 mt-2">
            {jobsHistory.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">Nenhum serviço finalizado no histórico ainda.</p>
            ) : (
              jobsHistory.map((job) => (
                <div key={job.id} className="border border-slate-100 hover:border-slate-200 rounded-xl p-4 transition-all flex flex-col gap-3 bg-slate-50/50">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      <div className="bg-slate-900 text-white p-2 rounded-lg">
                        {getCategoryIcon(job.category)}
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">{getCategoryLabel(job.category)}</h4>
                        <span className="text-[10px] text-slate-400">{new Date(job.createdAt).toLocaleDateString('pt-BR')} • Cód: #{job.id.slice(-6)}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="bg-orange-100 text-orange-800 text-[9px] px-2 py-0.5 rounded font-bold uppercase block tracking-wider mb-1">PAGO VIA {job.paymentMethod.toUpperCase()}</span>
                      <span className="font-extrabold text-slate-900 text-sm">R$ {job.finalPrice || job.estimatedPrice}</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">"{job.description}"</p>

                  <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-500 border-t border-slate-200/50 pt-2">
                    <span>Profissional: <strong>{job.providerName}</strong></span>
                    <span className="flex items-center gap-1">
                      Avaliação: 
                      <span className="flex gap-0.5">
                        {Array.from({ length: job.ratingFromClient || 5 }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        ))}
                      </span>
                    </span>
                  </div>

                  {job.reviewFromClient && (
                    <div className="bg-white border border-slate-100 rounded-lg p-2 text-[11px] text-slate-500 italic">
                      "{job.reviewFromClient}"
                    </div>
                  )}

                  {job.paymentStatus === 'paid' && (
                    <button
                      onClick={() => openReceipt(job)}
                      className="self-start text-[10px] font-bold text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 transition-all"
                    >
                      <FileText className="w-3 h-3 text-orange-500" />
                      Recibo (PDF)
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Provider public profile modal */}
      {showProviderProfile && currentJob?.providerId && (() => {
        const prov = MOCK_PROVIDERS.find(p => p.id === currentJob.providerId);
        if (!prov) return null;
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowProviderProfile(false)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-4">
                <img src={prov.avatar} alt={prov.name} className="w-16 h-16 rounded-full object-cover border-2 border-orange-400" />
                <div>
                  <h3 className="font-black text-slate-950">{prov.name}</h3>
                  <span className="text-[11px] text-slate-500 capitalize">{prov.category}</span>
                  <div className="flex items-center gap-1 mt-0.5 text-xs">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <strong>{prov.rating}</strong>
                    <span className="text-slate-400">· {prov.jobsCount} serviços</span>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 text-[9px] font-bold">
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-full px-2.5 py-1 flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" /> IDENTIDADE VERIFICADA
                </span>
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-full px-2.5 py-1">
                  FICHA LIMPA
                </span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-xl p-3">
                {prov.bio}
              </p>

              {prov.portfolio.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1.5">Portfólio de trabalhos</span>
                  <div className="flex flex-col gap-1.5">
                    {prov.portfolio.map((item, i) => (
                      <div key={i} className="text-[11px] text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                        <Check className="w-3 h-3 text-orange-500 shrink-0" />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={() => setShowProviderProfile(false)}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 rounded-xl transition-all"
              >
                Fechar
              </button>
            </div>
          </div>
        );
      })()}

    </div>
  );
};
