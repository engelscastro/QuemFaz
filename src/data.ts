import { Provider, Coupon, Job } from "./types";

export const MOCK_PROVIDERS: Provider[] = [
  {
    id: "p1",
    name: "Carlos Silva",
    avatar: "https://images.unsplash.com/photo-1540569014015-19a7be504e3a?auto=format&fit=crop&q=80&w=200",
    category: "encanador",
    rating: 4.9,
    jobsCount: 142,
    status: "online",
    location: { x: 35, y: 45 },
    documentsVerified: true,
    backgroundCheckStatus: "verified",
    bio: "Encanador certificado com mais de 10 anos de experiência em vazamentos, desentupimentos, reformas hidráulicas e instalação de metais sanitários.",
    portfolio: ["Instalação Tubulação Cobre", "Conserto de Caixa Acoplada", "Desentupimento de Ralo Central"]
  },
  {
    id: "p2",
    name: "Ana Oliveira",
    avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=200",
    category: "eletricista",
    rating: 4.8,
    jobsCount: 98,
    status: "online",
    location: { x: 65, y: 30 },
    documentsVerified: true,
    backgroundCheckStatus: "verified",
    bio: "Eletricista residencial e industrial credenciada. Especialista em curto-circuito, instalação de lustres, tomadas novas, quadros de disjuntores e sensores de presença.",
    portfolio: ["Instalação Quadro Disjuntores", "Projeto Iluminação de LED", "Reparo Curto-circuito Interno"]
  },
  {
    id: "p3",
    name: "Marcos Souza",
    avatar: "https://images.unsplash.com/photo-1566492031773-4f4e44671857?auto=format&fit=crop&q=80&w=200",
    category: "pintor",
    rating: 4.7,
    jobsCount: 115,
    status: "online",
    location: { x: 42, y: 72 },
    documentsVerified: true,
    backgroundCheckStatus: "verified",
    bio: "Pintura residencial fina, comercial, texturas, aplicação de massa corrida, pintura de portas, portões e impermeabilização de paredes.",
    portfolio: ["Pintura Acetinada Premium", "Aplicação de Textura Rústica", "Pintura em Altura Externo"]
  },
  {
    id: "p4",
    name: "Juliana Santos",
    avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=200",
    category: "marceneiro",
    rating: 4.95,
    jobsCount: 76,
    status: "online",
    location: { x: 55, y: 55 },
    documentsVerified: true,
    backgroundCheckStatus: "verified",
    bio: "Marceneira focada em montagem de móveis sob medida, ajustes de portas, reparos de gavetas, troca de dobradiças e restauração de peças de madeira.",
    portfolio: ["Armário de Banheiro Planejado", "Restauração de Mesa de Jantar", "Troca de Corrediças de Gaveta"]
  },
  {
    id: "p5",
    name: "Ricardo Mendes",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200",
    category: "servicos_gerais",
    rating: 4.6,
    jobsCount: 210,
    status: "online",
    location: { x: 28, y: 62 },
    documentsVerified: true,
    backgroundCheckStatus: "verified",
    bio: "Faz-tudo com alta destreza para instalação de suportes de TV, cortinas, prateleiras, troca de resistência de chuveiros e montagem de móveis comuns.",
    portfolio: ["Fixação de Painel de TV 75\"", "Instalação de Varão de Cortina", "Substituição Chuveiro Elétrico"]
  },
  {
    id: "p6",
    name: "Thiago Santos",
    avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=200",
    category: "mudanca_frete",
    rating: 4.85,
    jobsCount: 64,
    status: "online",
    location: { x: 45, y: 35 },
    documentsVerified: true,
    backgroundCheckStatus: "verified",
    bio: "Especialista em mudanças residenciais, carretos, fretes e pequenos transportes. Possuo utilitário próprio fechado e ofereço serviço completo com ajudantes.",
    portfolio: ["Mudança Residencial Completa", "Transporte de Sofá Retrátil", "Carreto Interestadual"]
  },
  {
    id: "p7",
    name: "José Ferreira (Seu Jorge)",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200",
    category: "pedreiro",
    rating: 4.75,
    jobsCount: 180,
    status: "online",
    location: { x: 70, y: 60 },
    documentsVerified: true,
    backgroundCheckStatus: "verified",
    bio: "Pedreiro profissional com 20 anos de experiência em reformas gerais, alvenaria, colocação de pisos/revestimentos, reboco e pequenos reparos estruturais.",
    portfolio: ["Revestimento de Cozinha Metrô", "Reboco e Acabamento de Parede", "Construção de Muro de Divisa"]
  },
  {
    id: "p8",
    name: "Maurício Neves",
    avatar: "https://images.unsplash.com/photo-1620122303020-43ec4b6cf7f8?auto=format&fit=crop&q=80&w=200",
    category: "dedetizacao",
    rating: 4.9,
    jobsCount: 52,
    status: "online",
    location: { x: 30, y: 25 },
    documentsVerified: true,
    backgroundCheckStatus: "verified",
    bio: "Técnico de controle de pragas credenciado. Combate a insetos (baratas, formigas, escorpiões, cupins) com produtos de alta segurança para animais domésticos.",
    portfolio: ["Dedetização Residencial Integrada", "Desratização de Áreas Externas", "Tratamento de Cupim em Portas"]
  }
];

export const MOCK_COUPONS: Coupon[] = [
  { code: "BENVINDO10", discount: 10, type: "fixed" },
  { code: "SERVICASA20", discount: 20, type: "percentage" },
  { code: "MAIOLIMPO", discount: 15, type: "percentage" }
];

export const INITIAL_JOBS: Job[] = [
  {
    id: "job_hist_1",
    clientId: "c1",
    clientName: "João Silva",
    providerId: "p1",
    providerName: "Carlos Silva",
    category: "encanador",
    status: "completed",
    description: "Vazamento forte na pia da cozinha, vazando água sempre que liga a torneira.",
    address: "Rua das Flores, 123 - Centro",
    location: { x: 35, y: 45 },
    estimatedPrice: 150,
    finalPrice: 160,
    paymentMethod: "pix",
    paymentStatus: "paid",
    createdAt: "2026-06-25T14:30:00Z",
    startedAt: "2026-06-25T15:00:00Z",
    finishedAt: "2026-06-25T15:45:00Z",
    ratingFromClient: 5,
    reviewFromClient: "Excelente trabalho! Carlos resolveu o vazamento muito rápido e deixou tudo limpo.",
    ratingFromProvider: 5,
    chatHistory: [
      { id: "m1", sender: "client", text: "Olá Carlos, está chegando?", timestamp: "14:35" },
      { id: "m2", sender: "provider", text: "Olá! Sim, chego em 5 minutos. Já estou com as ferramentas prontas.", timestamp: "14:36" }
    ],
    commissionPercent: 15,
    logs: ["Serviço solicitado às 14:30", "Aceito por Carlos Silva às 14:31", "Prestador chegou ao local às 14:48", "Serviço iniciado às 15:00", "Serviço concluído às 15:45", "Pagamento de R$ 160 processado via PIX"]
  },
  {
    id: "job_hist_2",
    clientId: "c1",
    clientName: "João Silva",
    providerId: "p2",
    providerName: "Ana Oliveira",
    category: "eletricista",
    status: "completed",
    description: "Troca do chuveiro elétrico antigo que queimou a resistência por um chuveiro novo já comprado.",
    address: "Av. Paulista, 1000 - Bela Vista",
    location: { x: 65, y: 30 },
    estimatedPrice: 120,
    finalPrice: 120,
    paymentMethod: "card",
    paymentStatus: "paid",
    createdAt: "2026-06-18T10:00:00Z",
    startedAt: "2026-06-18T10:30:00Z",
    finishedAt: "2026-06-18T11:00:00Z",
    ratingFromClient: 4,
    reviewFromClient: "Ana foi pontual e instalou o chuveiro rapidamente. Recomendo.",
    ratingFromProvider: 5,
    chatHistory: [],
    commissionPercent: 15,
    logs: ["Serviço solicitado às 10:00", "Aceito por Ana Oliveira às 10:05", "Prestador chegou ao local às 10:20", "Serviço iniciado às 10:30", "Serviço concluído às 11:00", "Pagamento de R$ 120 processado via Cartão de Crédito"]
  }
];
