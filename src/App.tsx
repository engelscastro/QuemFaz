import React, { useState, useEffect } from 'react';
import {
  User, ShieldCheck, Settings, Home, Wrench, Sparkles, AlertTriangle, Cpu, Smartphone, LogOut
} from 'lucide-react';
import { Role, Job, Coupon } from './types';
import { ClientApp } from './components/ClientApp';
import { ProviderApp } from './components/ProviderApp';
import { AdminPanel } from './components/AdminPanel';
import { AdminLogin } from './components/AdminLogin';
import { DeveloperHub } from './components/DeveloperHub';
import { INITIAL_JOBS, MOCK_COUPONS } from './data';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useInterval } from './hooks/useInterval';
import { api, mapServerJob, mapMessages, ApiError } from './api';

function PhoneFrame({ title, badge, children }: { title: string; badge: string; children: React.ReactNode }) {
  return (
    <div className="flex-1 w-full min-w-[300px] max-w-[420px] mx-auto bg-slate-950 rounded-[48px] p-3.5 shadow-2xl border-[6px] border-slate-800 flex flex-col relative overflow-hidden ring-1 ring-white/10">
      {/* Speaker and Camera - Dynamic Island */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 w-32 h-6 bg-slate-900 rounded-full z-50 flex items-center justify-between px-3">
        <div className="w-2 h-2 rounded-full bg-slate-950 border border-slate-800"></div>
        <div className="text-[8px] text-zinc-400 font-mono tracking-wider">5G • 100%</div>
        <div className="w-2 h-2 rounded-sm bg-orange-500 animate-pulse"></div>
      </div>

      {/* Screen container */}
      <div className="flex-1 bg-slate-50 rounded-[38px] overflow-hidden flex flex-col relative pt-8 border border-slate-950/20 shadow-inner h-[560px] sm:h-[680px]">
        {/* Top bar */}
        <div className="absolute top-0 inset-x-0 h-8 bg-white flex items-center justify-between px-6 text-[10px] text-slate-600 font-bold tracking-tight">
          <span>09:41</span>
          <span className="text-[9px] uppercase font-black tracking-wider bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
            {badge}
          </span>
        </div>

        {/* Screen content */}
        <div className="@container flex-1 overflow-y-auto overflow-x-hidden bg-slate-50 custom-phone-scroll flex flex-col">
          {children}
        </div>

        {/* Home Indicator */}
        <div className="h-4 bg-white flex items-center justify-center shrink-0">
          <div className="w-24 h-1 bg-slate-300 rounded-full"></div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [role, setRole] = useState<Role>('dual');
  // Estado persistido em localStorage: sobrevive a refresh e fechamento do app
  const [currentJob, setCurrentJob] = useLocalStorage<Job | null>('qf.currentJob', null);
  const [jobsHistory, setJobsHistory] = useLocalStorage<Job[]>('qf.jobsHistory', INITIAL_JOBS);
  const [providerStatus, setProviderStatus] = useLocalStorage<'online' | 'offline'>('qf.providerStatus', 'online');
  const [commissionPercent, setCommissionPercent] = useLocalStorage<number>('qf.commissionPercent', 15);
  const [coupons, setCoupons] = useLocalStorage<Coupon[]>('qf.coupons', MOCK_COUPONS);
  const [clientTab, setClientTab] = useState<'request' | 'active' | 'history'>('request');

  // -------- Portão de acesso ao Painel Admin --------
  // 'checking' evita um flash da tela de login antes de sabermos se já existe sessão válida
  // (o cookie httpOnly não é legível por JS, então a única forma de saber é perguntar ao servidor).
  const [adminAuth, setAdminAuth] = useState<'checking' | 'in' | 'out'>('checking');
  useEffect(() => {
    api.auth.me()
      .then((u) => setAdminAuth(u.role === 'admin' ? 'in' : 'out'))
      .catch(() => setAdminAuth('out'));
  }, []);
  const handleAdminLogout = async () => {
    try { await api.auth.logout(); } catch { /* cookie já pode ter expirado — segue o fluxo */ }
    setAdminAuth('out');
  };

  // -------- Sincronização central com o servidor (multiusuário) --------
  // Enquanto houver um chamado ativo sincronizado, este polling mantém
  // status, chat e posição do prestador atualizados em todos os dispositivos.
  const ACTIVE_STATUSES = ['searching', 'accepted', 'arrived', 'in_progress', 'completed', 'disputed'];
  const shouldSync = !!currentJob?.synced && ACTIVE_STATUSES.includes(currentJob.status);

  useInterval(async () => {
    if (!currentJob?.id) return;
    try {
      const [serverJob, serverMessages] = await Promise.all([
        api.getJob(currentJob.id),
        api.getMessages(currentJob.id),
      ]);

      // Chamado cancelado em outro dispositivo: limpa a visão local
      if (serverJob.status === 'cancelled') {
        setCurrentJob(null);
        return;
      }

      // Posição real do prestador (transmitida pelo dispositivo dele)
      let providerGeo: { lat: number; lng: number } | null = null;
      if (serverJob.providerId && ['accepted', 'arrived', 'in_progress'].includes(serverJob.status)) {
        try {
          providerGeo = (await api.getProvider(serverJob.providerId)).location;
        } catch { /* posição indisponível — segue sem */ }
      }

      setCurrentJob(prev => {
        if (!prev || prev.id !== serverJob.id) return prev;
        const merged = mapServerJob(serverJob, prev, mapMessages(serverMessages));
        merged.providerGeo = providerGeo ?? prev.providerGeo ?? null;
        return merged;
      });
    } catch (err) {
      // Servidor reiniciado (memória zerada): o chamado deixa de existir lá.
      // Mantém a visão local, mas para de sincronizar.
      if (err instanceof ApiError && err.status === 404) {
        setCurrentJob(prev => (prev ? { ...prev, synced: false } : prev));
      }
      // Erros de rede: silencioso — o polling tenta de novo no próximo ciclo
    }
  }, 2500, shouldSync);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900 selection:bg-slate-900 selection:text-white">
      
      {/* Premium Navigation Top Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200/80 backdrop-blur-md shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row justify-between items-center gap-4">
          
          {/* Brand Logo & Name */}
          <div className="flex items-center gap-2">
            <div className="bg-slate-950 text-white p-2 rounded-xl shadow-md">
              <Wrench className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="font-black text-slate-950 tracking-tight text-lg">QuemFaz</h1>
                <span className="bg-orange-100 text-orange-800 text-[9px] px-1.5 py-0.5 rounded-full font-bold flex items-center gap-0.5">
                  <Sparkles className="w-2.5 h-2.5 text-orange-600 animate-pulse" />
                  PROTÓTIPO IA
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-medium">Plataforma estilo Uber para serviços gerais</p>
            </div>
          </div>

          {/* Unified Synchronized Role Toggles */}
          <div className="flex flex-nowrap sm:flex-wrap w-full sm:w-auto overflow-x-auto bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-inner gap-1 [&>button]:whitespace-nowrap [&>button]:shrink-0">
            <button
              onClick={() => setRole('dual')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${role === 'dual' ? 'bg-orange-500 text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Simulador Duplo (Lado a Lado)
            </button>
            <button
              onClick={() => setRole('client')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${role === 'client' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
            >
              <User className="w-3.5 h-3.5" />
              App Cliente (Solo)
            </button>
            <button
              onClick={() => setRole('provider')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${role === 'provider' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              App Prestador (Solo)
            </button>
            <button
              onClick={() => setRole('admin')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${role === 'admin' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
            >
              <Settings className="w-3.5 h-3.5" />
              Painel Admin
            </button>
            <button
              onClick={() => setRole('devHub')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${role === 'devHub' ? 'bg-orange-950 text-orange-400 shadow-sm border border-orange-900' : 'text-slate-500 hover:text-slate-900'}`}
            >
              <Cpu className="w-3.5 h-3.5" />
              Dev Hub (Kafka & Android)
            </button>
          </div>

        </div>
      </header>

      {/* Synchronized Alert Center Banner - shows when something happens in background */}
      {currentJob && (
        <div className="bg-slate-900 border-b border-slate-800 text-white py-2 px-4 text-center text-xs flex items-center justify-center gap-2 flex-wrap">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {role === 'client' && currentJob.status === 'searching' && "Aguarde. Seu chamado está ativo e buscando profissionais no App Prestador..."}
            {role === 'client' && currentJob.status === 'accepted' && `Prestador ${currentJob.providerName} aceitou o serviço e está a caminho!`}
            {role === 'client' && currentJob.status === 'arrived' && "Profissional chegou no seu endereço!"}
            {role === 'client' && currentJob.status === 'in_progress' && "O serviço está sendo executado no momento."}
            {role === 'client' && currentJob.status === 'completed' && "Serviço finalizado! Realize o pagamento seguro."}
            
            {role === 'provider' && currentJob.status === 'searching' && "Novo Chamado Disponível! Verifique a aba para aceitar."}
            {role === 'provider' && currentJob.status === 'accepted' && "Você possui um serviço aceito. Vá até o local do cliente."}
            {role === 'provider' && currentJob.status === 'in_progress' && "Você está trabalhando no local. Siga até a conclusão."}
            
            {role === 'admin' && currentJob.status === 'disputed' && "Disputa ativa iniciada! Use o Árbitro de IA no painel para resolver."}
          </span>
          <button
            onClick={() => {
              if (currentJob.status === 'searching' || currentJob.status === 'accepted' || currentJob.status === 'arrived' || currentJob.status === 'in_progress' || currentJob.status === 'completed') {
                setRole('client');
                setClientTab('active');
              } else if (currentJob.status === 'disputed') {
                setRole('admin');
              }
            }}
            className="bg-slate-800 text-white font-bold text-[10px] px-2.5 py-1 rounded hover:bg-slate-700 transition-all ml-2 border border-slate-700"
          >
            Visualizar
          </button>
        </div>
      )}

      {/* Main Content Render Area */}
      <main className="@container flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {role === 'dual' && (
          <div className="flex flex-col xl:flex-row gap-8 justify-center items-stretch max-w-6xl mx-auto py-2">
            <PhoneFrame title="Aplicativo do Cliente" badge="App Cliente">
              <ClientApp 
                currentJob={currentJob} 
                setCurrentJob={setCurrentJob} 
                jobsHistory={jobsHistory} 
                setJobsHistory={setJobsHistory}
                activeTab={clientTab}
                setActiveTab={setClientTab}
              />
            </PhoneFrame>

            <PhoneFrame title="Aplicativo do Prestador" badge="App Prestador">
              <ProviderApp 
                currentJob={currentJob} 
                setCurrentJob={setCurrentJob} 
                jobsHistory={jobsHistory} 
                setJobsHistory={setJobsHistory}
                providerStatus={providerStatus}
                setProviderStatus={setProviderStatus}
                commissionPercent={commissionPercent}
              />
            </PhoneFrame>
          </div>
        )}

        {role === 'client' && (
          <ClientApp 
            currentJob={currentJob} 
            setCurrentJob={setCurrentJob} 
            jobsHistory={jobsHistory} 
            setJobsHistory={setJobsHistory}
            activeTab={clientTab}
            setActiveTab={setClientTab}
          />
        )}

        {role === 'provider' && (
          <ProviderApp 
            currentJob={currentJob} 
            setCurrentJob={setCurrentJob} 
            jobsHistory={jobsHistory} 
            setJobsHistory={setJobsHistory}
            providerStatus={providerStatus}
            setProviderStatus={setProviderStatus}
            commissionPercent={commissionPercent}
          />
        )}

        {role === 'admin' && adminAuth === 'checking' && (
          <div className="text-center text-slate-400 text-xs py-16">Verificando sessão...</div>
        )}

        {role === 'admin' && adminAuth === 'out' && (
          <AdminLogin onSuccess={() => setAdminAuth('in')} />
        )}

        {role === 'admin' && adminAuth === 'in' && (
          <>
            <div className="flex justify-end mb-3">
              <button
                onClick={handleAdminLogout}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-all"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair da conta admin
              </button>
            </div>
            <AdminPanel
              jobsHistory={jobsHistory}
              currentJob={currentJob}
              setCurrentJob={setCurrentJob}
              commissionPercent={commissionPercent}
              setCommissionPercent={setCommissionPercent}
              coupons={coupons}
              setCoupons={setCoupons}
            />
          </>
        )}

        {role === 'devHub' && (
          <DeveloperHub 
            currentJob={currentJob}
            jobsHistory={jobsHistory}
          />
        )}
      </main>

      {/* Standard simple credits footer */}
      <footer className="bg-white border-t border-slate-200/80 py-4 text-center text-slate-400 text-[10px]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-2">
          <span>© 2026 QuemFaz Inc. Todos os direitos reservados.</span>
          <span>Desenvolvido com IA em Cloud Run Sandbox</span>
        </div>
      </footer>

    </div>
  );
}
