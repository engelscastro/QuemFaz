import { Job } from '../types';

const CATEGORY_LABELS: Record<string, string> = {
  encanador: 'Encanamento', eletricista: 'Elétrica', pintor: 'Pintura',
  marceneiro: 'Marcenaria', servicos_gerais: 'Serviços Gerais',
  mudanca_frete: 'Mudança/Frete', pedreiro: 'Pedreiro', dedetizacao: 'Dedetização',
};

/**
 * Abre o recibo do serviço em uma janela pronta para imprimir.
 * No celular/desktop, a opção "Salvar como PDF" do diálogo de impressão gera o arquivo.
 */
export function openReceipt(job: Job) {
  const total = job.finalPrice ?? job.estimatedPrice;
  const date = job.finishedAt ? new Date(job.finishedAt) : new Date(job.createdAt);
  const method = job.paymentMethod === 'pix' ? 'PIX' : job.paymentMethod === 'card' ? 'Cartão de Crédito' : 'Dinheiro';

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Recibo QuemFaz — ${job.id.slice(-6)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; padding: 40px; max-width: 640px; margin: 0 auto; }
  .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #f97316; padding-bottom: 16px; }
  .brand { font-size: 26px; font-weight: 900; }
  .brand span { color: #ef4444; }
  .tag { font-size: 11px; color: #64748b; margin-top: 2px; }
  .badge { background: #0f172a; color: #fff; font-size: 11px; font-weight: 700; padding: 6px 14px; border-radius: 999px; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #64748b; margin: 28px 0 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  td { padding: 8px 4px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  td:first-child { color: #64748b; width: 40%; }
  .total { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #fff; padding: 16px 20px; border-radius: 12px; margin-top: 24px; }
  .total strong { font-size: 22px; }
  .foot { margin-top: 32px; font-size: 11px; color: #94a3b8; text-align: center; line-height: 1.6; }
  @media print { body { padding: 20px; } }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">Quem<span>Faz</span></div>
      <div class="tag">Se você não sabe fazer, chame quem faz.</div>
    </div>
    <div class="badge">RECIBO DE SERVIÇO</div>
  </div>

  <h2>Dados do serviço</h2>
  <table>
    <tr><td>Código do chamado</td><td>#${job.id.slice(-8).toUpperCase()}</td></tr>
    <tr><td>Categoria</td><td>${CATEGORY_LABELS[job.category] || job.category}</td></tr>
    <tr><td>Descrição</td><td>${job.description.replace(/</g, '&lt;')}</td></tr>
    <tr><td>Endereço</td><td>${job.address.replace(/</g, '&lt;')}</td></tr>
    <tr><td>Profissional</td><td>${job.providerName || '—'}</td></tr>
    <tr><td>Cliente</td><td>${job.clientName}</td></tr>
    <tr><td>Data</td><td>${date.toLocaleDateString('pt-BR')} às ${date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</td></tr>
    <tr><td>Forma de pagamento</td><td>${method}</td></tr>
  </table>

  <div class="total">
    <span>VALOR TOTAL PAGO</span>
    <strong>R$ ${total.toFixed(2).replace('.', ',')}</strong>
  </div>

  <div class="foot">
    Documento gerado pela plataforma QuemFaz · Este recibo comprova a prestação do serviço descrito acima.<br>
    Pagamento processado com segurança dentro da plataforma.
  </div>

  <script>window.onload = () => setTimeout(() => window.print(), 300);</script>
</body>
</html>`;

  const win = window.open('', '_blank');
  if (!win) {
    alert('Habilite pop-ups para gerar o recibo.');
    return;
  }
  win.document.write(html);
  win.document.close();
}
