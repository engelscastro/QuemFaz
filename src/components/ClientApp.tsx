import React, { useState, useEffect } from 'react';
import { 
  Wrench, Zap, Paintbrush, Hammer, CheckSquare, 
  MapPin, Clock, Star, MessageSquare, CreditCard, 
  Send, AlertCircle, FileText, Check, ShieldAlert,
  Compass, History, DollarSign, Upload, ArrowRight,
  Truck, HardHat, Bug
} from 'lucide-react';
import { ServiceCategory, Provider, Job, Message } from '../types';
import { VectorMap } from './VectorMap';
import { MOCK_PROVIDERS, MOCK_COUPONS } from '../data';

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
  const [clientLoc, setClientLoc] = useState({ x: 50, y: 50 });
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState<number>(0);
  const [couponError, setCouponError] = useState('');
  const [couponApplied, setCouponApplied] = useState(false);

  // Gemini Estimate States
  const [estimating, setEstimating] = useState(false);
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

  // Status Auto Simulator - triggers fake progress steps for a complete, fluid interactive experience!
  useEffect(() => {
    if (!currentJob) return;

    if (currentJob.status === 'searching') {
      const timer = setTimeout(() => {
        // Find provider matching category
        const provider = MOCK_PROVIDERS.find(p => p.category === currentJob.category) || MOCK_PROVIDERS[0];
        
        const updatedJob: Job = {
          ...currentJob,
          status: 'accepted',
          providerId: provider.id,
          providerName: provider.name,
          logs: [...currentJob.logs, `Prestador ${provider.name} aceitou o chamado. A caminho...`],
          chatHistory: [
            {
              id: 'sys_start',
              sender: 'system',
              text: `Conexão estabelecida com ${provider.name}.`,
              timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
            },
            {
              id: 'init_p',
              sender: 'provider',
              text: `Olá! Sou o ${provider.name}. Já aceitei seu chamado e estou separando minhas ferramentas para ir até você.`,
              timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
            }
          ]
        };
        setCurrentJob(updatedJob);
      }, 4000); // 4 seconds searching radar screen

      return () => clearTimeout(timer);
    }

    if (currentJob.status === 'accepted') {
      const timer = setTimeout(() => {
        const updatedJob: Job = {
          ...currentJob,
          status: 'arrived',
          logs: [...currentJob.logs, `Prestador ${currentJob.providerName} chegou ao endereço.`]
        };
        // Add arrived message to chat
        updatedJob.chatHistory.push({
          id: 'arr_p',
          sender: 'provider',
          text: "Cheguei aqui na frente! Pode me receber?",
          timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        });
        setCurrentJob(updatedJob);
      }, 10000); // 10 seconds of vehicle tracking animation on the city map

      return () => clearTimeout(timer);
    }
  }, [currentJob?.status]);

  // Request estimate from backend Gemini
  const handleGetEstimate = async () => {
    if (!description.trim()) {
      alert("Por favor, descreva o problema primeiro.");
      return;
    }

    setEstimating(true);
    setEstimateData(null);

    try {
      const res = await fetch('/api/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, description })
      });
      const data = await res.json();
      setEstimateData(data);
    } catch (err) {
      console.error(err);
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

  // Apply Coupon Code
  const handleApplyCoupon = () => {
    const coupon = MOCK_COUPONS.find(c => c.code.toUpperCase() === couponCode.trim().toUpperCase());
    if (coupon) {
      setCouponDiscount(coupon.discount);
      setCouponApplied(true);
      setCouponError('');
    } else {
      setCouponError('Cupom inválido');
    }
  };

  // Submit/Request service now (like Calling Uber)
  const handleRequestService = () => {
    if (!description.trim()) {
      alert("Descreva o problema antes de solicitar.");
      return;
    }

    const price = estimateData 
      ? Math.round((estimateData.minPrice + estimateData.maxPrice) / 2) 
      : 150;

    const discountAmount = couponApplied 
      ? (MOCK_COUPONS.find(c => c.code.toUpperCase() === couponCode.trim().toUpperCase())?.type === 'percentage'
        ? Math.round(price * (couponDiscount / 100))
        : couponDiscount)
      : 0;

    const finalEstimate = Math.max(price - discountAmount, 50);

    const newJob: Job = {
      id: `job_${Date.now()}`,
      clientId: "c1",
      clientName: "João Silva",
      providerId: null,
      providerName: null,
      category: category,
      status: "searching",
      description: description,
      address: address,
      location: clientLoc,
      estimatedPrice: finalEstimate,
      finalPrice: null,
      paymentMethod: 'pix',
      paymentStatus: 'pending',
      createdAt: new Date().toISOString(),
      chatHistory: [],
      commissionPercent: 15,
      logs: [`Chamado de ${category} aberto pelo cliente João Silva às ${new Date().toLocaleTimeString()}`]
    };

    setCurrentJob(newJob);
    setActiveTab('active');
  };

  // Send message inside chat - uses Gemini model for provider response
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim() || !currentJob) return;

    const clientMsg: Message = {
      id: `msg_${Date.now()}`,
      sender: 'client',
      text: chatMessage,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    };

    const updatedJob = {
      ...currentJob,
      chatHistory: [...currentJob.chatHistory, clientMsg]
    };
    setCurrentJob(updatedJob);
    const messageToSend = chatMessage;
    setChatMessage('');
    setSendingChat(true);

    try {
      const res = await fetch('/api/chat-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: currentJob.category,
          jobDescription: currentJob.description,
          providerName: currentJob.providerName || "Profissional",
          chatHistory: updatedJob.chatHistory,
          newMessage: messageToSend
        })
      });
      const data = await res.json();
      
      const providerMsg: Message = {
        id: `msg_p_${Date.now()}`,
        sender: 'provider',
        text: data.response,
        timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      };

      setCurrentJob(prev => {
        if (!prev) return null;
        return {
          ...prev,
          chatHistory: [...prev.chatHistory, providerMsg]
        };
      });
    } catch (err) {
      console.error(err);
    } finally {
      setSendingChat(false);
    }
  };

  // Confirm simulated Payment
  const handleConfirmPayment = (method: 'pix' | 'card') => {
    if (!currentJob) return;

    const updatedJob: Job = {
      ...currentJob,
      paymentMethod: method,
      paymentStatus: 'paid',
      logs: [...currentJob.logs, `Pagamento de R$ ${currentJob.finalPrice || currentJob.estimatedPrice} realizado via ${method === 'pix' ? 'PIX' : 'Cartão'}.`]
    };
    setCurrentJob(updatedJob);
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Form Area */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col gap-5">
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
          </div>

          {/* Map & Estimate Details */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <VectorMap clientLoc={clientLoc} providerLoc={null} status="idle" onSelectLocation={(loc) => setClientLoc(loc)} />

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
                  className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-3.5 rounded-xl transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 mt-2"
                >
                  Confirmar e Chamar Agora (Estilo Uber)
                  <ArrowRight className="w-4 h-4 text-slate-950" />
                </button>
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Active Job States */}
          {!currentJob ? (
            <div className="lg:col-span-12 bg-white rounded-2xl border border-slate-200 p-8 text-center flex flex-col items-center justify-center gap-4">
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
              <div className="lg:col-span-7 flex flex-col gap-5">
                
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
                      onClick={() => setCurrentJob(null)}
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
                        <div className="relative">
                          <img 
                            src={MOCK_PROVIDERS.find(p => p.id === currentJob.providerId)?.avatar || "https://images.unsplash.com/photo-1540569014015-19a7be504e3a"} 
                            alt={currentJob.providerName || "Professional"} 
                            className="w-12 h-12 rounded-full object-cover border border-slate-100"
                          />
                          <span className="absolute bottom-0 right-0 bg-orange-500 h-3 w-3 rounded-full border-2 border-white"></span>
                        </div>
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
                        {String(currentJob.timerMinutes || 0).padStart(2, '0')}:{String(currentJob.timerSeconds || 0).padStart(2, '0')}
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
                      <div className="bg-orange-50 border border-orange-100 rounded-xl p-4 text-center text-orange-800 flex items-center justify-center gap-2 text-xs font-bold">
                        <Check className="w-5 h-5 text-orange-600" />
                        <span>PAGAMENTO PROCESSADO COM SUCESSO DENTRO DA PLATAFORMA!</span>
                      </div>
                    )}

                    {/* Dispute resolution link */}
                    <div className="border-t border-slate-100 pt-4 flex justify-between items-center text-xs">
                      <span className="text-slate-500">Problemas com o serviço?</span>
                      <button
                        onClick={() => {
                          const updated = {
                            ...currentJob,
                            status: 'disputed' as const,
                            disputeReason: "Cliente não concorda com a finalização",
                            logs: [...currentJob.logs, "Disputa aberta pelo cliente."]
                          };
                          setCurrentJob(updated);
                        }}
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
                      <p className="text-slate-600 italic">"Cliente relatou que o problema não foi 100% resolvido conforme o acordado originalmente."</p>
                    </div>

                    <div className="flex gap-3 justify-end mt-2">
                      <button
                        onClick={() => {
                          const updated = {
                            ...currentJob,
                            status: 'completed' as const,
                            logs: [...currentJob.logs, "Disputa cancelada pelo cliente."]
                          };
                          setCurrentJob(updated);
                        }}
                        className="bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold py-2 px-4 rounded-xl"
                      >
                        Retirar Reclamação
                      </button>
                    </div>
                  </div>
                )}

              </div>

              {/* Right Column: Dynamic Maps HUD and Live Internal Chat Panel */}
              <div className="lg:col-span-5 flex flex-col gap-5">
                
                {/* Map Panel showing routing or tracking */}
                {currentJob.status !== 'searching' && (
                  <VectorMap clientLoc={clientLoc} providerLoc={MOCK_PROVIDERS.find(p => p.id === currentJob.providerId)?.location || null} status={currentJob.status} />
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
                </div>
              ))
            )}
          </div>
        </div>
      )}

    </div>
  );
};
