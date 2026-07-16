import React, { useState, useEffect } from 'react';
import { 
  Cpu, FileCode, Network, Play, Terminal, 
  Layers, Check, Copy, AlertCircle, Smartphone,
  Clock, Share2, HelpCircle, ArrowRight, Star
} from 'lucide-react';
import { Job } from '../types';

interface DeveloperHubProps {
  currentJob: Job | null;
  jobsHistory: Job[];
}

interface KafkaMessage {
  id: string;
  topic: string;
  partition: number;
  offset: number;
  key: string;
  payload: string;
  timestamp: string;
}

export const DeveloperHub: React.FC<DeveloperHubProps> = ({ currentJob, jobsHistory }) => {
  const [activeSubTab, setActiveSubTab] = useState<'kafka' | 'android' | 'architecture'>('kafka');
  const [kafkaLogs, setKafkaLogs] = useState<KafkaMessage[]>([]);
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Keep track of offsets per topic
  const [offsets, setOffsets] = useState<Record<string, number>>({
    'servicasa.solicitacoes': 104,
    'servicasa.rastreamento': 402,
    'servicasa.pagamentos': 88,
    'servicasa.seguranca': 51
  });

  // Automatically generate simulated Kafka events whenever jobs change or state updates
  useEffect(() => {
    const newMessages: KafkaMessage[] = [];
    const timeString = new Date().toLocaleTimeString('pt-BR');

    if (currentJob) {
      if (currentJob.status === 'searching') {
        newMessages.push({
          id: `kf_${Date.now()}_1`,
          topic: 'servicasa.solicitacoes',
          partition: 0,
          offset: offsets['servicasa.solicitacoes'] + 1,
          key: currentJob.id,
          payload: JSON.stringify({
            eventId: `evt_${Date.now()}`,
            eventType: 'SOLICITACAO_CRIADA',
            clientId: currentJob.clientId,
            clientName: currentJob.clientName,
            category: currentJob.category,
            address: currentJob.address,
            location: currentJob.location,
            estimatedPrice: currentJob.estimatedPrice
          }, null, 2),
          timestamp: timeString
        });
      } else if (currentJob.status === 'accepted') {
        newMessages.push({
          id: `kf_${Date.now()}_2`,
          topic: 'servicasa.solicitacoes',
          partition: 1,
          offset: offsets['servicasa.solicitacoes'] + 2,
          key: currentJob.id,
          payload: JSON.stringify({
            eventId: `evt_${Date.now()}`,
            eventType: 'SOLICITACAO_ACEITA',
            jobId: currentJob.id,
            providerId: currentJob.providerId,
            providerName: currentJob.providerName,
            estimatedArrivalMinutes: 6
          }, null, 2),
          timestamp: timeString
        });
        
        // Add location stream message on tracking
        newMessages.push({
          id: `kf_${Date.now()}_3`,
          topic: 'servicasa.rastreamento',
          partition: 0,
          offset: offsets['servicasa.rastreamento'] + 1,
          key: currentJob.providerId || 'p1',
          payload: JSON.stringify({
            eventId: `evt_${Date.now()}_loc`,
            eventType: 'LOCALIZACAO_ATUALIZADA',
            providerId: currentJob.providerId,
            latitude: -23.55052 + (Math.random() - 0.5) * 0.01,
            longitude: -46.633308 + (Math.random() - 0.5) * 0.01,
            speedKmh: 42,
            bearing: 120.4
          }, null, 2),
          timestamp: timeString
        });
      } else if (currentJob.status === 'in_progress') {
        newMessages.push({
          id: `kf_${Date.now()}_4`,
          topic: 'servicasa.solicitacoes',
          partition: 1,
          offset: offsets['servicasa.solicitacoes'] + 3,
          key: currentJob.id,
          payload: JSON.stringify({
            eventId: `evt_${Date.now()}`,
            eventType: 'SERVICO_INICIADO',
            jobId: currentJob.id,
            startedAt: currentJob.startedAt
          }, null, 2),
          timestamp: timeString
        });
      } else if (currentJob.status === 'completed') {
        newMessages.push({
          id: `kf_${Date.now()}_5`,
          topic: 'servicasa.pagamentos',
          partition: 0,
          offset: offsets['servicasa.pagamentos'] + 1,
          key: currentJob.id,
          payload: JSON.stringify({
            eventId: `evt_${Date.now()}_pay`,
            eventType: 'PAGAMENTO_PROCESSADO',
            jobId: currentJob.id,
            clientId: currentJob.clientId,
            amount: currentJob.finalPrice || currentJob.estimatedPrice,
            method: currentJob.paymentMethod,
            status: currentJob.paymentStatus
          }, null, 2),
          timestamp: timeString
        });
      } else if (currentJob.status === 'disputed') {
        newMessages.push({
          id: `kf_${Date.now()}_6`,
          topic: 'servicasa.seguranca',
          partition: 0,
          offset: offsets['servicasa.seguranca'] + 1,
          key: currentJob.id,
          payload: JSON.stringify({
            eventId: `evt_${Date.now()}_disp`,
            eventType: 'DISPUTA_ABERTA',
            jobId: currentJob.id,
            reason: currentJob.disputeReason,
            timestamp: new Date().toISOString()
          }, null, 2),
          timestamp: timeString
        });
      }
    }

    if (newMessages.length > 0) {
      setKafkaLogs(prev => {
        // Prevent exact duplicates in quick succession
        const ids = new Set(prev.map(m => m.topic + m.key + JSON.parse(m.payload).eventType));
        const filteredNew = newMessages.filter(m => !ids.has(m.topic + m.key + JSON.parse(m.payload).eventType));
        return [...filteredNew, ...prev].slice(0, 50);
      });

      setOffsets(prev => {
        const next = { ...prev };
        newMessages.forEach(m => {
          next[m.topic] = Math.max(next[m.topic] || 0, m.offset);
        });
        return next;
      });
    }
  }, [currentJob?.status]);

  const triggerMockKafkaMessage = (topic: string, type: string) => {
    const timeString = new Date().toLocaleTimeString('pt-BR');
    const mockId = `mock_kf_${Date.now()}`;
    const nextOffset = (offsets[topic] || 0) + 1;

    let payloadObj = {};
    if (topic === 'servicasa.seguranca') {
      payloadObj = {
        eventId: `evt_${Date.now()}`,
        eventType: type,
        providerId: "p_test_1",
        providerName: "Antônio Ferreira",
        status: "APPROVED_BY_ADMIN",
        biometricFaceMatchScore: 0.98,
        policeRecordsCleared: true
      };
    } else if (topic === 'servicasa.rastreamento') {
      payloadObj = {
        eventId: `evt_${Date.now()}`,
        eventType: type,
        providerId: "p1",
        latitude: -23.5489,
        longitude: -46.6388,
        batteryPercent: 94
      };
    } else {
      payloadObj = {
        eventId: `evt_${Date.now()}`,
        eventType: type,
        timestamp: new Date().toISOString()
      };
    }

    const newMsg: KafkaMessage = {
      id: mockId,
      topic,
      partition: 0,
      offset: nextOffset,
      key: "p_test_1",
      payload: JSON.stringify(payloadObj, null, 2),
      timestamp: timeString
    };

    setKafkaLogs(prev => [newMsg, ...prev]);
    setOffsets(prev => ({ ...prev, [topic]: nextOffset }));
  };

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const codeSnippets = {
    locationService: `package com.quemfaz.app.services

import android.app.Service
import android.content.Intent
import android.os.IBinder
import android.os.Looper
import com.google.android.gms.location.*
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject

/**
 * Android SDK Service for background GPS tracking streamed to Kafka
 */
class ProviderTrackingService : Service() {

    private lateinit var fusedLocationClient: FusedLocationProviderClient
    private lateinit var locationCallback: LocationCallback
    private var webSocket: WebSocket? = null

    override fun onCreate() {
        super.onCreate()
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this)
        initWebSocket()
        startLocationUpdates()
    }

    private fun initWebSocket() {
        val client = OkHttpClient()
        val request = Request.Builder()
            .url("ws://api.quemfaz.com.br/ws/tracking")
            .build()
        
        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: okhttp3.Response) {
                // Connection opened with gateway microservice
            }
        })
    }

    private fun startLocationUpdates() {
        val locationRequest = LocationRequest.Builder(
            Priority.PRIORITY_HIGH_ACCURACY, 5000 // 5 seconds interval
        ).build()

        locationCallback = object : LocationCallback() {
            override fun onLocationResult(locationResult: LocationResult) {
                for (location in locationResult.locations) {
                    val payload = JSONObject().apply {
                        put("providerId", "p1")
                        put("latitude", location.latitude)
                        put("longitude", location.longitude)
                        put("speed", location.speed)
                        put("bearing", location.bearing)
                        put("timestamp", System.currentTimeMillis())
                    }
                    // Streams raw location to WebSocket Gateway which forwards directly to Kafka topic
                    webSocket?.send(payload.toString())
                }
            }
        }

        try {
            fusedLocationClient.requestLocationUpdates(
                locationRequest, locationCallback, Looper.getMainLooper()
            )
        } catch (unlikely: SecurityException) {
            // Handle missing android.permission.ACCESS_FINE_LOCATION
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null
}`,
    kafkaProducer: `const { Kafka } = require('kafkajs');

const kafka = new Kafka({
  clientId: 'quemfaz-api-gateway',
  brokers: ['kafka-broker-1.prod.gcp:9092']
});

const producer = kafka.producer();

const sendTrackingEvent = async (providerId, location) => {
  await producer.connect();
  await producer.send({
    topic: 'servicasa.rastreamento',
    messages: [
      {
        key: providerId,
        value: JSON.stringify({
          eventType: 'LOCALIZACAO_ATUALIZADA',
          providerId,
          latitude: location.latitude,
          longitude: location.longitude,
          timestamp: new Date().toISOString()
        })
      }
    ]
  });
};

module.exports = { sendTrackingEvent };`
  };

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      
      {/* Sub tabs header */}
      <div className="flex bg-slate-100 rounded-xl p-1 max-w-lg border border-slate-200">
        <button
          onClick={() => setActiveSubTab('kafka')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${activeSubTab === 'kafka' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
        >
          <Cpu className="w-4 h-4 text-emerald-500" />
          Eventos Kafka (Mensageria)
        </button>
        <button
          onClick={() => setActiveSubTab('android')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${activeSubTab === 'android' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
        >
          <Smartphone className="w-4 h-4 text-blue-500" />
          Código Android SDK (Kotlin)
        </button>
        <button
          onClick={() => setActiveSubTab('architecture')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${activeSubTab === 'architecture' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
        >
          <Network className="w-4 h-4 text-purple-500" />
          Arquitetura Geral
        </button>
      </div>

      {/* TAB 1: KAFKA EVENTS */}
      {activeSubTab === 'kafka' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Controls Panel */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Terminal className="w-4.5 h-4.5 text-slate-600" />
                Simulador do Barramento Kafka
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Veja eventos assíncronos sendo publicados em tópicos do cluster conforme contratações ocorrem em tempo real.</p>
            </div>

            {/* Manual Triggers */}
            <div className="flex flex-col gap-2.5">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Disparar Eventos de Teste</span>
              
              <button
                onClick={() => triggerMockKafkaMessage('servicasa.seguranca', 'REVISAO_CRIMINAL_APROVADA')}
                className="w-full text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl p-3 text-xs flex justify-between items-center transition-all group"
              >
                <div>
                  <strong className="text-slate-800 font-bold block">servicasa.seguranca</strong>
                  <span className="text-[10px] text-slate-500">REVISAO_CRIMINAL_APROVADA</span>
                </div>
                <Play className="w-4 h-4 text-emerald-500 group-hover:scale-110 transition-all" />
              </button>

              <button
                onClick={() => triggerMockKafkaMessage('servicasa.rastreamento', 'LOCALIZACAO_ATUALIZADA')}
                className="w-full text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl p-3 text-xs flex justify-between items-center transition-all group"
              >
                <div>
                  <strong className="text-slate-800 font-bold block">servicasa.rastreamento</strong>
                  <span className="text-[10px] text-slate-500">GPS_TRACKING_MOCK</span>
                </div>
                <Play className="w-4 h-4 text-emerald-500 group-hover:scale-110 transition-all" />
              </button>
            </div>

            {/* Filter buttons */}
            <div className="flex flex-col gap-2">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Filtrar por Tópico</span>
              <div className="flex flex-wrap gap-1.5">
                {['all', 'servicasa.solicitacoes', 'servicasa.rastreamento', 'servicasa.pagamentos', 'servicasa.seguranca'].map((t) => (
                  <button
                    key={t}
                    onClick={() => setSelectedTopicFilter(t)}
                    className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border transition-all ${selectedTopicFilter === t ? 'bg-slate-900 border-slate-900 text-white' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`}
                  >
                    {t === 'all' ? 'Ver Todos' : t.replace('servicasa.', '')}
                  </button>
                ))}
              </div>
            </div>

            {/* Technical explanations */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-[11px] text-slate-500 leading-relaxed">
              <span className="font-bold text-slate-700 block mb-1">Como funciona a integração com Kafka?</span>
              Cada ação tomada nos apps móveis publica mensagens JSON de forma assíncrona. Microserviços de localização, pagamento e segurança consomem estes eventos para atualizar bancos de dados distribuídos.
            </div>
          </div>

          {/* Event Stream list */}
          <div className="lg:col-span-8 bg-slate-950 text-slate-200 rounded-2xl border border-slate-800 p-5 shadow-xl h-[550px] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3 mb-3 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 bg-orange-500 rounded-full animate-ping"></span>
                <span className="text-xs font-bold text-white font-mono">KAFKA CONSUMER STREAM (LIVE)</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-400">GCP Cluster Prod v3.2</span>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-3">
              {kafkaLogs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center gap-3 text-center text-zinc-500 my-auto">
                  <Terminal className="w-10 h-10 animate-pulse text-zinc-700" />
                  <div>
                    <span className="text-xs font-bold font-mono text-zinc-400 block">Nenhum evento registrado no barramento</span>
                    <p className="text-[11px] max-w-xs mt-1 leading-relaxed">Chame um profissional no App do Cliente ou simule as etapas de chegada para ver as mensagens trafegando em tempo real.</p>
                  </div>
                </div>
              ) : (
                kafkaLogs
                  .filter(m => selectedTopicFilter === 'all' || m.topic === selectedTopicFilter)
                  .map((m) => (
                    <div key={m.id} className="bg-slate-900 border border-slate-800/80 rounded-xl p-3.5 font-mono text-[10.5px] flex flex-col gap-2">
                      <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-800 pb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="bg-orange-950 text-orange-400 border border-orange-900 px-2 py-0.5 rounded text-[9px] font-bold">
                            {m.topic}
                          </span>
                          <span className="text-zinc-500">Partition:{m.partition}</span>
                          <span className="text-zinc-500">Offset:{m.offset}</span>
                        </div>
                        <span className="text-zinc-400">{m.timestamp}</span>
                      </div>
                      
                      <div className="flex justify-between text-zinc-400">
                        <span>Message Key: <strong className="text-white">"{m.key}"</strong></span>
                      </div>

                      <pre className="bg-slate-950/80 p-2.5 rounded border border-slate-800 text-orange-300 overflow-x-auto text-[10px]">
                        {m.payload}
                      </pre>
                    </div>
                  ))
              )}
            </div>
          </div>

        </div>
      )}

      {/* TAB 2: ANDROID SDK KOTLIN CODE */}
      {activeSubTab === 'android' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Kotlin Code Area */}
          <div className="lg:col-span-12 flex flex-col gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-950 mb-1">Implementação Nativa Android SDK</h3>
              <p className="text-xs text-slate-500">Abaixo, veja o código Kotlin de produção projetado para os aplicativos Android do Cliente e do Prestador, integrando serviços de geolocalização por GPS e mensageria.</p>
            </div>

            {/* Snippet 1 */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-lg flex flex-col">
              <div className="bg-slate-900 px-4 py-3 border-b border-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-blue-400" />
                  <span className="font-mono text-xs text-white">ProviderTrackingService.kt (Android SDK)</span>
                </div>
                <button
                  onClick={() => handleCopyCode('loc', codeSnippets.locationService)}
                  className="text-zinc-400 hover:text-white text-xs flex items-center gap-1"
                >
                  {copiedCode === 'loc' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-orange-400" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Código</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 overflow-x-auto font-mono text-[11px] text-zinc-300 leading-relaxed max-h-96">
                <code>{codeSnippets.locationService}</code>
              </pre>
            </div>

            {/* Snippet 2 */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-lg flex flex-col">
              <div className="bg-slate-900 px-4 py-3 border-b border-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-orange-400" />
                  <span className="font-mono text-xs text-white">KafkaProducerGateway.js (Backend Microservice)</span>
                </div>
                <button
                  onClick={() => handleCopyCode('producer', codeSnippets.kafkaProducer)}
                  className="text-zinc-400 hover:text-white text-xs flex items-center gap-1"
                >
                  {copiedCode === 'producer' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-orange-400" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Código</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 overflow-x-auto font-mono text-[11px] text-zinc-300 leading-relaxed">
                <code>{codeSnippets.kafkaProducer}</code>
              </pre>
            </div>
          </div>

        </div>
      )}

      {/* TAB 3: GENERAL MICROSERVICES ARCHITECTURE */}
      {activeSubTab === 'architecture' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col gap-6">
          <div>
            <h3 className="text-base font-bold text-slate-950">Arquitetura de Microserviços Reativa</h3>
            <p className="text-xs text-slate-500 mt-1">Este fluxo de diagramas de infraestrutura demonstra a interação assíncrona orientada a eventos usando Apache Kafka no QuemFaz.</p>
          </div>

          {/* Interactive Steps Visualizer */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-stretch mt-2">
            
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex flex-col gap-2">
              <span className="bg-blue-100 text-blue-800 font-bold text-[10px] px-2 py-0.5 rounded-full w-max">1. SOLICITAÇÃO</span>
              <h4 className="font-bold text-slate-900 text-xs">Android App (Cliente)</h4>
              <p className="text-[11px] text-slate-500 leading-relaxed">O usuário seleciona o encanador e envia fotos. O app consome a API do gateway para publicar a solicitação no tópico.</p>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex flex-col gap-2">
              <span className="bg-orange-100 text-orange-800 font-bold text-[10px] px-2 py-0.5 rounded-full w-max">2. MENSAGERIA</span>
              <h4 className="font-bold text-slate-900 text-xs">Kafka Event Broker</h4>
              <p className="text-[11px] text-slate-500 leading-relaxed">Centraliza tópicos de geolocalização e transações. Garante alta vazão para rastreamento instantâneo sem sobrecarga do BD.</p>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex flex-col gap-2">
              <span className="bg-purple-100 text-purple-800 font-bold text-[10px] px-2 py-0.5 rounded-full w-max">3. PROCESSAMENTO</span>
              <h4 className="font-bold text-slate-900 text-xs">Microserviço Matching</h4>
              <p className="text-[11px] text-slate-500 leading-relaxed">Um consumer escuta o tópico de pedidos e usa geolocalização espacial para localizar e notificar profissionais online.</p>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex flex-col gap-2">
              <span className="bg-amber-100 text-amber-800 font-bold text-[10px] px-2 py-0.5 rounded-full w-max">4. ATENDIMENTO</span>
              <h4 className="font-bold text-slate-900 text-xs">Android App (Prestador)</h4>
              <p className="text-[11px] text-slate-500 leading-relaxed">Aceita a notificação, e o Android SDK inicia o GPS Tracking em background para fornecer a rota fluida no mapa.</p>
            </div>

          </div>

          <div className="bg-slate-950 text-white p-5 rounded-2xl border border-slate-800">
            <h4 className="text-xs font-bold text-orange-400 uppercase tracking-wider mb-2">Vantagens Tecnológicas do Design Reativo</h4>
            <ul className="text-xs text-zinc-300 flex flex-col gap-1.5 list-disc pl-4">
              <li><strong>Desacoplamento de Sistemas:</strong> O app de pagamentos não quebra caso o serviço de chat do profissional sofra instabilidades.</li>
              <li><strong>Rastreamento em Tempo Real Eficiente:</strong> A geolocalização transmitida pelo celular via Android SDK é indexada no Kafka, otimizando o tráfego de rede.</li>
              <li><strong>Garantia de Entrega:</strong> Mensagens de transação financeira e segurança criminal permanecem persistentes na partição de forma ordenada para auditoria em disputas.</li>
            </ul>
          </div>
        </div>
      )}

    </div>
  );
};
