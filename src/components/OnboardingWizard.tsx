import React, { useState } from 'react';
import {
  X, ChevronRight, ChevronLeft, Check, Upload,
  User, Wrench, FileText, Camera, ShieldCheck
} from 'lucide-react';
import { ServiceCategory } from '../types';

/**
 * Wizard de cadastro de prestador em etapas:
 * dados pessoais → categoria → documentos → selfie → revisão ("em análise").
 * No protótipo os uploads registram apenas o nome do arquivo.
 */

interface OnboardingWizardProps {
  onClose: () => void;
}

const CATEGORIES: { id: ServiceCategory; label: string }[] = [
  { id: 'encanador', label: 'Encanamento' },
  { id: 'eletricista', label: 'Elétrica' },
  { id: 'pintor', label: 'Pintura' },
  { id: 'marceneiro', label: 'Marcenaria' },
  { id: 'servicos_gerais', label: 'Serviços Gerais' },
  { id: 'mudanca_frete', label: 'Mudança/Frete' },
  { id: 'pedreiro', label: 'Pedreiro' },
  { id: 'dedetizacao', label: 'Dedetização' },
];

const STEPS = ['Dados', 'Categoria', 'Documentos', 'Selfie', 'Revisão'];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ onClose }) => {
  const [step, setStep] = useState(0);
  const [submitted, setSubmitted] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [cpf, setCpf] = useState('');
  const [category, setCategory] = useState<ServiceCategory | null>(null);
  const [docFile, setDocFile] = useState('');
  const [proofFile, setProofFile] = useState('');
  const [selfieFile, setSelfieFile] = useState('');

  const canAdvance = () => {
    switch (step) {
      case 0: return name.trim().length >= 3 && phone.trim().length >= 8 && cpf.trim().length >= 11;
      case 1: return category !== null;
      case 2: return !!docFile && !!proofFile;
      case 3: return !!selfieFile;
      default: return true;
    }
  };

  const handleSubmit = () => {
    // Protótipo: guarda a intenção de cadastro localmente.
    // Em produção: POST /api/providers/onboarding + upload real para S3 + fila de análise.
    try {
      const pending = JSON.parse(localStorage.getItem('qf.pendingOnboardings') || '[]');
      pending.push({ name, phone, cpf: cpf.slice(0, 3) + '.***.***-**', category, submittedAt: new Date().toISOString() });
      localStorage.setItem('qf.pendingOnboardings', JSON.stringify(pending));
    } catch { /* segue */ }
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h3 className="font-black text-slate-950 text-sm">Cadastro de Parceiro</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <div className="bg-amber-100 text-amber-700 p-4 rounded-full">
              <ShieldCheck className="w-10 h-10" />
            </div>
            <div>
              <h4 className="font-bold text-slate-950">Cadastro em análise!</h4>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed max-w-xs">
                Recebemos seus dados, {name.split(' ')[0]}. Nossa equipe vai validar seus documentos
                e a verificação de antecedentes. Você será notificado quando seu perfil for aprovado
                para começar a receber chamados.
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-3 rounded-xl transition-all"
            >
              Entendi
            </button>
          </div>
        ) : (
          <>
            {/* Progress */}
            <div className="flex items-center gap-1">
              {STEPS.map((label, i) => (
                <React.Fragment key={label}>
                  <div className={`flex flex-col items-center gap-1 ${i <= step ? '' : 'opacity-40'}`}>
                    <div className={`w-6 h-6 rounded-full text-[10px] font-black flex items-center justify-center ${i < step ? 'bg-emerald-500 text-white' : i === step ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-500'}`}>
                      {i < step ? <Check className="w-3.5 h-3.5" /> : i + 1}
                    </div>
                    <span className="text-[8px] font-bold text-slate-500 uppercase">{label}</span>
                  </div>
                  {i < STEPS.length - 1 && <div className={`flex-1 h-0.5 mb-3.5 ${i < step ? 'bg-emerald-500' : 'bg-slate-200'}`} />}
                </React.Fragment>
              ))}
            </div>

            {/* Step 0: personal data */}
            {step === 0 && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <User className="w-4 h-4 text-orange-500" /> Seus dados
                </div>
                <input type="text" placeholder="Nome completo" value={name} onChange={e => setName(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-1 focus:ring-orange-500" />
                <input type="tel" placeholder="Telefone (WhatsApp)" value={phone} onChange={e => setPhone(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-1 focus:ring-orange-500" />
                <input type="text" placeholder="CPF (somente números)" value={cpf} onChange={e => setCpf(e.target.value.replace(/\D/g, '').slice(0, 11))}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-1 focus:ring-orange-500" />
              </div>
            )}

            {/* Step 1: category */}
            {step === 1 && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <Wrench className="w-4 h-4 text-orange-500" /> Sua especialidade principal
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map(cat => (
                    <button key={cat.id} onClick={() => setCategory(cat.id)}
                      className={`p-3 rounded-xl border text-xs font-semibold transition-all ${category === cat.id ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Step 2: documents */}
            {step === 2 && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <FileText className="w-4 h-4 text-orange-500" /> Documentos obrigatórios
                </div>
                <label className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all flex flex-col items-center gap-1.5 ${docFile ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="file" accept="image/*,.pdf" className="hidden"
                    onChange={e => setDocFile(e.target.files?.[0]?.name || '')} />
                  <Upload className={`w-5 h-5 ${docFile ? 'text-emerald-500' : 'text-slate-400'}`} />
                  <span className="text-[11px] text-slate-600 font-semibold">{docFile || 'RG ou CNH (frente e verso)'}</span>
                </label>
                <label className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all flex flex-col items-center gap-1.5 ${proofFile ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="file" accept="image/*,.pdf" className="hidden"
                    onChange={e => setProofFile(e.target.files?.[0]?.name || '')} />
                  <Upload className={`w-5 h-5 ${proofFile ? 'text-emerald-500' : 'text-slate-400'}`} />
                  <span className="text-[11px] text-slate-600 font-semibold">{proofFile || 'Comprovante de residência'}</span>
                </label>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Seus documentos passam por verificação de autenticidade e consulta de antecedentes antes da aprovação.
                </p>
              </div>
            )}

            {/* Step 3: selfie */}
            {step === 3 && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <Camera className="w-4 h-4 text-orange-500" /> Selfie de verificação
                </div>
                <label className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all flex flex-col items-center gap-2 ${selfieFile ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="file" accept="image/*" capture="user" className="hidden"
                    onChange={e => setSelfieFile(e.target.files?.[0]?.name || '')} />
                  <Camera className={`w-8 h-8 ${selfieFile ? 'text-emerald-500' : 'text-slate-400'}`} />
                  <span className="text-[11px] text-slate-600 font-semibold">{selfieFile || 'Tirar selfie segurando o documento'}</span>
                </label>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  A selfie é comparada com a foto do documento (biometria facial) para impedir cadastros falsos.
                </p>
              </div>
            )}

            {/* Step 4: review */}
            {step === 4 && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-700 mb-1">
                  <ShieldCheck className="w-4 h-4 text-orange-500" /> Confira seus dados
                </div>
                {[
                  ['Nome', name],
                  ['Telefone', phone],
                  ['CPF', cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.***.***-$4')],
                  ['Categoria', CATEGORIES.find(c => c.id === category)?.label || ''],
                  ['Documento', docFile],
                  ['Comprovante', proofFile],
                  ['Selfie', selfieFile],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                    <span className="text-slate-400">{k}</span>
                    <span className="font-semibold text-slate-800 text-right truncate max-w-[60%]">{v}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Navigation */}
            <div className="flex gap-2 mt-1">
              {step > 0 && (
                <button onClick={() => setStep(step - 1)}
                  className="flex-1 border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs py-3 rounded-xl transition-all flex items-center justify-center gap-1">
                  <ChevronLeft className="w-4 h-4" /> Voltar
                </button>
              )}
              {step < STEPS.length - 1 ? (
                <button onClick={() => canAdvance() && setStep(step + 1)} disabled={!canAdvance()}
                  className="flex-1 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-3 rounded-xl transition-all disabled:opacity-40 flex items-center justify-center gap-1">
                  Continuar <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button onClick={handleSubmit}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-3 rounded-xl transition-all flex items-center justify-center gap-1.5">
                  <Check className="w-4 h-4" /> Enviar para análise
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
