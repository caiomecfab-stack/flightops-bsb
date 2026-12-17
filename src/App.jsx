import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3, Database, PlusCircle, UserCheck, Plane, Printer, Users, ChevronLeft,
  Menu, LogOut, Filter, PieChart, Pencil, Trash2, CalendarDays, Zap,
  ShieldCheck, KeyRound, UserPlus, RotateCcw, FileText, AlertTriangle, Eye, EyeOff, Clock, ChevronDown,
  Package, ArrowDownToLine, ArrowUpFromLine, Link2, X, LineChart, Copy, Download, TrendingUp, Maximize2
} from 'lucide-react';
import { supabase, supabaseConfigurado } from './supabase.js';

/* Nome exibido no app e crédito de criação (altere aqui se quiser) */
const NOME_APP = 'PCAN-BR';
/* Aeroporto de origem que já vem preenchido na rota ao adicionar um voo novo */
const ORIGEM_PADRAO = 'SBBR';
const CRIADOR = 'CAIO';

/* ================================================================
   ESTILOS REUTILIZÁVEIS
   ================================================================ */
const C = {
  painel: 'rounded-2xl border border-slate-600 bg-[#29303a]/90',
  caixa: 'rounded-xl border border-slate-600 bg-[#1e242c]',
  input:
    'w-full rounded-xl border border-slate-600 bg-[#1e242c] px-3 py-3 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-sky-500 [color-scheme:dark]',
  label: 'block mb-1.5 text-[11px] uppercase tracking-wide text-slate-400',
  botao:
    'rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-slate-100 text-xs font-bold uppercase tracking-wide px-4 py-3 transition',
  botaoSec:
    'rounded-xl border border-slate-500 px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-300 hover:bg-slate-700 transition',
  titulo: 'flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-sky-400'
};

const TEMAS = {
  sky: { texto: 'text-sky-400', barra: 'from-sky-300 to-sky-600' },
  emerald: { texto: 'text-emerald-400', barra: 'from-emerald-300 to-emerald-600' },
  cyan: { texto: 'text-cyan-400', barra: 'from-cyan-300 to-cyan-600' },
  indigo: { texto: 'text-indigo-400', barra: 'from-indigo-300 to-indigo-600' },
  amber: { texto: 'text-amber-400', barra: 'from-amber-300 to-amber-600' },
  rose: { texto: 'text-rose-400', barra: 'from-amber-300 to-rose-500' }
};

/* ================================================================
   FUNÇÕES AUXILIARES
   ================================================================ */
const lerLocal = (k, padrao) => {
  try {
    const s = localStorage.getItem(k);
    return s ? JSON.parse(s) : padrao;
  } catch {
    return padrao;
  }
};
const gravarLocal = (k, v) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* ignora */
  }
};

const p2 = (n) => String(n).padStart(2, '0');
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const fmtData = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const fmtTs = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} às ${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
const DIAS = ['DOMINGO', 'SEGUNDA-FEIRA', 'TERÇA-FEIRA', 'QUARTA-FEIRA', 'QUINTA-FEIRA', 'SEXTA-FEIRA', 'SÁBADO'];
const diaSemana = (iso) => (iso ? DIAS[new Date(iso + 'T12:00:00').getDay()] : '');

// Aceita 1330, 13:30, 930...
const normHora = (v) => {
  const d = String(v || '').replace(/\D/g, '');
  if (!d) return '';
  const p = d.padStart(4, '0').slice(-4);
  return `${p2(Math.min(Number(p.slice(0, 2)), 23))}:${p2(Math.min(Number(p.slice(2)), 59))}`;
};
const minutos = (h) => {
  if (!/^\d{2}:\d{2}$/.test(h || '')) return null;
  const [a, b] = h.split(':').map(Number);
  return a * 60 + b;
};
const intervalo = (ini, fim) => {
  const a = minutos(ini);
  const b = minutos(fim);
  if (a === null || b === null) return null;
  let d = b - a;
  if (d < 0) d += 1440; // passou da meia-noite
  return d;
};

/* ---------------------------------------------------------------
   ÍNDICE DE EFETIVIDADE
   = (tempo entre CHAMADA e DECOLAGEM prevista)
     ÷ (tempo entre CHAMADA e HORA REAL de atendimento) × 100
   Para trocar a fórmula, altere somente esta função.
   --------------------------------------------------------------- */
const calcEfetividade = (chamada, decolagem, real) => {
  const previsto = intervalo(chamada, decolagem);
  const executado = intervalo(chamada, real);
  if (previsto === null || executado === null || executado === 0) return null;
  return Math.round((previsto / executado) * 1000) / 10;
};
const fmtEf = (ef) => (ef === null || ef === undefined ? 'N/A' : `${String(ef).replace('.', ',')}%`);

const hashSenha = async (nome, senha) => {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${nome.trim().toUpperCase()}:${senha}`)
  );
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

/* ---------------------------------------------------------------
   CRUZAMENTO DE LISTAS (ignora patentes)
   --------------------------------------------------------------- */
const PATENTES = new Set([
  'SD', 'CB', '3S', '2S', '1S', 'SO', 'SGT', 'ST', 'ASP', 'AP', '2T', '1T', 'TEN', 'CAP', 'MAJ',
  'TC', 'CEL', 'BRIG', 'MBRIG', 'TBRIG', 'MAREC', 'GEN', 'CMG', 'CF', 'CC', 'CT', 'MN', 'SUB',
  'S1', 'S2', 'S3', '1SGT', '2SGT', '3SGT', '1TEN', '2TEN', 'DR', 'DRA', 'SR', 'SRA'
]);
const limparNome = (linha) => {
  const t = linha
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^\s*\d+\s*[.)\-–:]\s+/, '')
    .replace(/[.,;()\-–]/g, ' ');
  const partes = t.split(/\s+/).filter(Boolean);
  while (partes.length > 1 && PATENTES.has(partes[0])) partes.shift();
  return partes.join(' ');
};
const cruzar = (txtPrevisto, txtReal) => {
  const lista = (t) => [...new Set((t || '').split('\n').map(limparNome).filter(Boolean))];
  const prev = lista(txtPrevisto);
  const real = lista(txtReal);
  const sr = new Set(real);
  const sp = new Set(prev);
  const embarcados = prev.filter((n) => sr.has(n)).length;
  return {
    total_previsto: prev.length,
    embarcados,
    faltas: prev.length - embarcados,
    extras: real.filter((n) => !sp.has(n)).length
  };
};

/* ---------------------------------------------------------------
   FILTROS (valem para voos e para desembarques)
   --------------------------------------------------------------- */
const FILTRO_VAZIO = { aeronaves: [], inicial: '', final: '', data: '', mes: '', locais: [], pendencia: '' };
const codigosRota = (rota) => (rota || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);

const filtrarVoos = (lista, f) =>
  lista.filter((v) => {
    if (f.aeronaves.length && !f.aeronaves.includes(v.aeronave)) return false;
    if (f.inicial && v.data_voo < f.inicial) return false;
    if (f.final && v.data_voo > f.final) return false;
    if (f.data && v.data_voo !== f.data) return false;
    if (f.mes && !v.data_voo.startsWith(f.mes)) return false;
    if (f.locais.length && !codigosRota(v.rota).some((c) => f.locais.includes(c))) return false;
    if (f.pendencia) {
      const tem = pendenciasSalvo(v).length > 0;
      if (f.pendencia === 'com' && !tem) return false;
      if (f.pendencia === 'sem' && tem) return false;
    }
    return true;
  });

const somar = (lista, campo) => lista.reduce((s, v) => s + (Number(v[campo]) || 0), 0);

// Os filtros ficam guardados fora das telas, para não se perderem ao trocar de aba
// (por exemplo: filtrar voos com pendência, editar um voo, salvar e voltar ao painel).
const FILTROS_SALVOS = {};
const PAINEL_PREF = { todosMeses: false };

// Os filtros só passam a valer quando o botão "Gerar filtros" é clicado.
// "Desfazer filtro" volta ao filtro aplicado anteriormente; "Remover filtros" limpa tudo.
function useFiltro(chave) {
  const salvo = chave ? FILTROS_SALVOS[chave] : null;
  const [rascunho, setRascunho] = useState(salvo ? salvo.rascunho : FILTRO_VAZIO);
  const [aplicado, setAplicado] = useState(salvo ? salvo.aplicado : FILTRO_VAZIO);
  const [pilha, setPilha] = useState(salvo ? salvo.pilha : []);
  useEffect(() => {
    if (chave) FILTROS_SALVOS[chave] = { rascunho, aplicado, pilha };
  }, [chave, rascunho, aplicado, pilha]);
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pendente = !igual(rascunho, aplicado);
  const ativo = !igual(aplicado, FILTRO_VAZIO);
  const guardar = (f) => setPilha((p) => [...p.slice(-19), f]);

  const gerar = () => {
    if (!igual(rascunho, aplicado)) guardar(aplicado);
    setAplicado(rascunho);
  };
  const limpar = () => {
    if (!igual(aplicado, FILTRO_VAZIO)) guardar(aplicado);
    setRascunho(FILTRO_VAZIO);
    setAplicado(FILTRO_VAZIO);
  };
  const remover = (chave) => {
    const vazioChave = Array.isArray(FILTRO_VAZIO[chave]) ? [] : '';
    if (!igual(aplicado[chave], vazioChave)) guardar(aplicado);
    setAplicado((a) => ({ ...a, [chave]: vazioChave }));
    setRascunho((r) => ({ ...r, [chave]: vazioChave }));
  };
  const aplicarCampo = (chave, valor) => {
    if (!igual(aplicado[chave], valor)) guardar(aplicado);
    setAplicado((a) => ({ ...a, [chave]: valor }));
    setRascunho((r) => ({ ...r, [chave]: valor }));
  };
  const desfazer = () => {
    if (!pilha.length) return;
    const anterior = pilha[pilha.length - 1];
    setPilha((p) => p.slice(0, -1));
    setAplicado(anterior);
    setRascunho(anterior);
  };
  return { rascunho, setRascunho, aplicado, gerar, limpar, remover, aplicarCampo, desfazer, podeDesfazer: pilha.length > 0, pendente, ativo };
}

/* ---------------------------------------------------------------
   ROTA, PENDÊNCIAS E HISTÓRICO DE ALTERAÇÕES
   --------------------------------------------------------------- */
// Coloca o traço automaticamente depois de cada código de 4 letras (ex.: SBBR-SBGL)
const formatarRota = (raw, anterior = '') => {
  const texto = String(raw || '');
  const limpo = texto.toUpperCase().replace(/[^A-Z0-9]/g, '');
  let saida = (limpo.match(/.{1,4}/g) || []).join('-');
  if (limpo.length > 0 && limpo.length % 4 === 0 && texto.length === String(anterior).length + 1) saida += '-';
  return saida;
};
const fecharRota = (v) => String(v || '').replace(/-+$/, '');
// Destinos = todos os códigos da rota, exceto o primeiro (origem)
const destinosDaRota = (rota) => [...new Set(codigosRota(rota).slice(1))];
const vazio = (x) => x === '' || x === null || x === undefined;
const contarNomes = (t) => new Set(String(t || '').split('\n').map(limparNome).filter(Boolean)).size;

// Lista de pendências de um voo (alerta ao salvar e alerta piscando na tira do Painel de Voos).
// Usa a quantidade de nomes: nomes_previsto (relação principal) e nomes_real (efetivamente embarcados).
const pendenciasVoo = (d) => {
  const p = [];
  const faltaHora = [];
  if (!d.hora_chamada) faltaHora.push('chamada');
  if (!d.hora_decolagem) faltaHora.push('decolagem');
  if (!d.hora_real) faltaHora.push('hora real');
  if (faltaHora.length) p.push(`Horários não preenchidos: ${faltaHora.join(', ')}`);
  if (!String(d.rota || '').trim()) p.push('Rota não informada');
  else if (destinosDaRota(d.rota).length === 0) p.push(`Rota incompleta: só tem a origem (${codigosRota(d.rota)[0]}), falta o destino`);
  if (vazio(d.pax) || Number(d.pax) === 0) p.push('Total de PAX não informado');
  if (vazio(d.peso_pax)) p.push('Peso de PAX não informado');
  if (vazio(d.peso_bagagem)) p.push('Peso de bagagem não informado');
  if (vazio(d.qtd_bagagens)) p.push('Quantidade de bagagens não informada');
  const nPrev = Number(d.nomes_previsto) || 0;
  const nReal = Number(d.nomes_real) || 0;
  const paxTotal = Number(d.pax) || 0;
  if (nPrev === 0) p.push('Faltam nomes na relação principal');
  if (nReal === 0) p.push('Faltam nomes em efetivamente embarcados');
  if (nReal > 0 && paxTotal > 0 && nReal !== paxTotal) p.push(`PAX total (${paxTotal}) diferente dos embarcados na lista (${nReal})`);
  const dest = destinosDaRota(d.rota);
  if (dest.length > 1) {
    const mapa = d.pax_destinos || {};
    const soma = dest.reduce((s, c) => s + (Number(mapa[c]) || 0), 0);
    if (soma !== paxTotal) p.push(`PAX por destino (${soma}) diferente do PAX total (${paxTotal})`);
  }
  return p;
};
// Voo já salvo: as quantidades de nomes vêm dos totais guardados
const pendenciasSalvo = (v) =>
  pendenciasVoo({ ...v, nomes_previsto: v.total_previsto, nomes_real: (Number(v.embarcados) || 0) + (Number(v.extras) || 0) });
const classificarPend = (pend) => ({
  divergente: pend.some((t) => t.includes('diferente')),
  falta: pend.some((t) => !t.includes('diferente'))
});
const fmtMin = (m) => (m === null || m === undefined ? '—' : `${Math.floor(m / 60)}h${p2(m % 60)}`);

const ROTULOS_CAMPOS = {
  aeronave: 'Aeronave', matricula: 'Matrícula', rota: 'Rota', data_voo: 'Data',
  hora_chamada: 'Chamada', hora_decolagem: 'Decolagem', hora_real: 'Hora real',
  pax: 'PAX', peso_pax: 'Peso PAX', peso_bagagem: 'Peso bagagem', total_peso: 'Peso total',
  qtd_bagagens: 'Qtd bagagens', total_previsto: 'Total previsto', embarcados: 'Embarcados',
  faltas: 'Faltas', extras: 'Extras', desembarcados: 'Desembarcados', excluido: 'Na lixeira',
  lista_prevista: 'Relação principal', lista_real: 'Efetivamente embarcados', pax_destinos: 'PAX por destino',
  tipo: 'Tipo', manifesto: 'Manifesto', manual: 'Manifesto manual', terminal: 'Terminal', voo_id: 'Voo vinculado',
  volumes: 'Volumes', qtd_itens: 'Itens', qtd_volumes: 'Qtd volumes', peso_total: 'Peso total', cubagem_total: 'Cubagem total'
};
const IGNORAR_CAMPOS = new Set(['id', 'criado_em', 'ultima_alt_por', 'ultima_alt_em', 'excluido_em', 'excluido_por']);
const fmtValor = (campo, v) => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'SIM' : 'NÃO';
  if (campo === 'pax_destinos') {
    const e = Object.entries(v);
    return e.length ? e.map(([k, x]) => `${k}: ${x}`).join(', ') : '—';
  }
  if (campo === 'data_voo') return fmtData(String(v));
  return String(v);
};
// Compara o registo antes e depois e devolve só o que mudou
const diferencas = (antes, depois) => {
  if (!antes || !depois) return [];
  return Object.keys(depois)
    .filter((k) => !IGNORAR_CAMPOS.has(k) && JSON.stringify(antes[k]) !== JSON.stringify(depois[k]))
    .map((k) =>
      k === 'lista_prevista' || k === 'lista_real' || k === 'volumes'
        ? { campo: ROTULOS_CAMPOS[k], texto: k === 'volumes' ? 'volumes atualizados' : 'texto atualizado' }
        : { campo: ROTULOS_CAMPOS[k] || k, de: fmtValor(k, antes[k]), para: fmtValor(k, depois[k]) }
    );
};
const resumoVoo = (v) => `${v.aeronave} · ${fmtData(v.data_voo)}${v.matricula ? ` · ${v.matricula}` : ''}`;
const resumoDesemb = (d) => `${d.aeronave} · ${fmtData(d.data_voo)} · ${d.desembarcados} desemb.`;
const resumoCarga = (c) => `${c.tipo === 'expedido' ? 'Expedido' : 'Recebido'} · ${c.aeronave} · ${fmtData(c.data_voo)} · ${c.manual ? 'MANUAL' : c.manifesto || 'S/ Nº'}`;
const ROTULO_TABELA = { voos: 'voo', desembarques: 'desembarque', aeronaves: 'aeronave', usuarios: 'utilizador', cargas: 'carga', estatistica_mensal: 'prestação de contas' };
const ROTULO_PERFIL = { admin: 'Admin', operador: 'Operador', carga: 'Carga', gerente_carga: 'Gerente Carga' };
const COR_ACAO = {
  incluiu: 'border-emerald-700 text-emerald-400',
  alterou: 'border-sky-700 text-sky-300',
  excluiu: 'border-rose-700 text-rose-400',
  restaurou: 'border-amber-700 text-amber-400'
};

/* ================================================================
   FUNDO ANIMADO COM AERONAVES DA FAB
   Desenhos estilizados em SVG. Para usar fotos reais, coloque os
   arquivos na pasta public/avioes do projeto e preencha o campo
   "foto" de cada aeronave, por exemplo: foto: '/avioes/kc390.png'
   ================================================================ */
const FUNDO = '#1e242c';
const traco = { stroke: FUNDO, strokeWidth: 1.6, strokeLinejoin: 'round' };

const AVIOES = [
  {
    id: 'kc390',
    nome: 'KC-390 Millennium',
    foto: '',
    desenho: (
      <g {...traco}>
        <path d="M84 26 L134 26 L110 3 L97 3 Z" />
        <path d="M8 34 L28 25 L168 23 Q198 25 214 37 Q198 47 168 47 L30 47 Z" />
        <path d="M12 34 L6 6 L26 6 L42 25 Z" />
        <rect x="0" y="5" width="36" height="4" rx="1.5" />
        <ellipse cx="110" cy="31" rx="14" ry="5.5" />
      </g>
    )
  },
  {
    id: 'kc30',
    nome: 'KC-30',
    foto: '',
    desenho: (
      <g {...traco}>
        <path d="M88 42 L142 42 L114 64 L100 64 Z" />
        <path d="M4 36 L24 28 L178 26 Q208 28 218 38 Q204 47 178 47 L24 47 Z" />
        <path d="M10 36 L4 4 L28 4 L46 28 Z" />
        <path d="M20 41 L58 41 L34 53 L10 53 Z" />
        <ellipse cx="118" cy="54" rx="15" ry="6" />
        <rect x="0" y="45" width="26" height="3" />
      </g>
    )
  },
  {
    id: 'c98',
    nome: 'C-98',
    foto: '',
    desenho: (
      <g {...traco}>
        <path d="M78 25 L150 25 L140 10 L88 10 Z" />
        <path d="M40 36 Q40 26 56 25 L150 25 Q172 26 182 36 Q170 45 150 45 L56 45 Q40 44 40 36 Z" />
        <path d="M44 34 L38 12 L56 12 L66 26 Z" />
        <path d="M104 25 L128 45" stroke="currentColor" strokeWidth="2" />
        <ellipse cx="187" cy="37" rx="2.5" ry="14" />
        <circle cx="150" cy="53" r="4" />
        <circle cx="70" cy="50" r="3.5" />
      </g>
    )
  },
  {
    id: 'c99',
    nome: 'C-99',
    foto: '',
    desenho: (
      <g {...traco}>
        <path d="M92 40 L140 40 L112 56 L100 56 Z" />
        <path d="M20 34 L36 28 L170 26 Q204 28 214 36 Q204 44 170 44 L40 44 Z" />
        <path d="M24 34 L18 8 L38 8 L50 28 Z" />
        <rect x="8" y="7" width="40" height="4" rx="1.5" />
        <ellipse cx="52" cy="34" rx="16" ry="5" />
      </g>
    )
  },
  {
    id: 'c105',
    nome: 'C-105 Amazonas',
    foto: '',
    desenho: (
      <g {...traco}>
        <path d="M82 25 L146 25 L128 6 L98 6 Z" />
        <path d="M10 33 L28 25 L160 24 Q184 26 194 36 Q182 46 160 46 L30 46 Z" />
        <path d="M12 33 L8 8 L28 8 L40 25 Z" />
        <rect x="2" y="7" width="38" height="4" rx="1.5" />
        <ellipse cx="116" cy="32" rx="16" ry="6" />
        <ellipse cx="134" cy="32" rx="2.5" ry="15" />
      </g>
    )
  },
  {
    id: 'c97',
    nome: 'C-97 Brasília',
    foto: '',
    desenho: (
      <g {...traco}>
        <path d="M84 40 L136 40 L112 54 L96 54 Z" />
        <path d="M14 34 L30 29 L164 28 Q196 30 206 36 Q196 42 164 42 L32 42 Z" />
        <path d="M16 34 L10 8 L30 8 L42 29 Z" />
        <rect x="4" y="7" width="38" height="4" rx="1.5" />
        <ellipse cx="112" cy="48" rx="15" ry="5" />
        <ellipse cx="130" cy="48" rx="2.5" ry="13" />
      </g>
    )
  }
];

function FundoAeronaves() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % AVIOES.length), 22000);
    return () => clearInterval(t);
  }, []);
  const a = AVIOES[i];
  const altura = [12, 62, 28, 72, 20, 48][i % 6];

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#1e242c]" aria-hidden="true">
      <style>{`
        @keyframes fundo-cruzar {
          from { transform: translateX(-520px); }
          to { transform: translateX(calc(100vw + 520px)); }
        }
        input:not([type="password"]):not([type="date"]):not([type="month"]):not([type="number"]):not(.sem-caixa),
        textarea { text-transform: uppercase; }
        .fundo-aviao { left: 0; animation: fundo-cruzar 22s linear forwards; }
        @keyframes alerta-piscar {
          0%, 100% { opacity: 1; box-shadow: 0 0 12px rgba(245, 158, 11, 0.75); }
          50% { opacity: 0.3; box-shadow: none; }
        }
        .alerta-piscar { animation: alerta-piscar 1.1s ease-in-out infinite; }
        @keyframes mapa-fluxo { to { stroke-dashoffset: -20; } }
        .mapa-linha { stroke-dasharray: 5 5; animation: mapa-fluxo 1.6s linear infinite; }
        *::-webkit-scrollbar { width: 8px; height: 8px; background: transparent; }
        *::-webkit-scrollbar-track { background: transparent; }
        *::-webkit-scrollbar-thumb {
          background: rgba(107, 114, 128, 0.40);
          border-radius: 999px;
          border: 2px solid transparent;
          background-clip: padding-box;
        }
        *::-webkit-scrollbar-thumb:hover { background: rgba(107, 114, 128, 0.65); background-clip: padding-box; }
        *::-webkit-scrollbar-button,
        *::-webkit-scrollbar-button:single-button,
        *::-webkit-scrollbar-button:vertical:decrement,
        *::-webkit-scrollbar-button:vertical:increment,
        *::-webkit-scrollbar-button:horizontal:decrement,
        *::-webkit-scrollbar-button:horizontal:increment { display: none; width: 0; height: 0; background: transparent; }
        *::-webkit-scrollbar-corner { background: transparent; }
        @supports not selector(::-webkit-scrollbar) {
          * { scrollbar-width: thin; scrollbar-color: rgba(107, 114, 128, 0.5) transparent; }
        }
        @media (prefers-reduced-motion: reduce) {
          .fundo-aviao { animation: none; left: 35%; }
          .alerta-piscar, .mapa-linha { animation: none; }
        }
      `}</style>
      <div key={a.id} className="fundo-aviao absolute" style={{ top: `${altura}%` }}>
        <div className="flex items-center">
          <div className="h-[2px] w-40 bg-gradient-to-r from-transparent to-sky-400/25" />
          <div className="w-[300px] text-sky-300">
            {a.foto ? (
              <img src={a.foto} alt={a.nome} className="w-full opacity-25" />
            ) : (
              <svg viewBox="0 0 220 70" className="w-full opacity-[0.16]" fill="currentColor">
                {a.desenho}
              </svg>
            )}
            <div className="mt-1 text-center font-mono text-[10px] uppercase tracking-widest text-sky-300/40">{a.nome}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   COMPONENTES PEQUENOS
   ================================================================ */
function Campo({ rotulo, children, className = '' }) {
  return (
    <div className={className}>
      <label className={C.label}>{rotulo}</label>
      {children}
    </div>
  );
}

// Lista com caixas de seleção: "TODAS" (sem filtro) ou escolher apenas algumas
function MultiSelecao({ rotulo, opcoes, valor, onChange, todasRotulo = 'TODAS' }) {
  const [aberto, setAberto] = useState(false);
  const todas = valor.length === 0;
  const resumo = todas ? `${todasRotulo} (${opcoes.length})` : valor.length === 1 ? valor[0] : `${valor.length} SELECIONADAS`;
  const alternar = (o) => onChange(valor.includes(o) ? valor.filter((x) => x !== o) : [...valor, o]);
  const linha = 'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-xs uppercase hover:bg-slate-700';
  return (
    <Campo rotulo={rotulo} className="relative">
      <button type="button" onClick={() => setAberto((a) => !a)} className={`${C.input} flex items-center justify-between gap-2 text-left`}>
        <span className="truncate">{resumo}</span>
        <ChevronDown size={14} className="shrink-0 text-slate-400" />
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setAberto(false)} />
          <div className="absolute left-0 right-0 z-40 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-500 bg-[#252b34] p-2 shadow-xl">
            <label className={`${linha} font-bold text-sky-300`}>
              <input type="checkbox" checked={todas} onChange={() => onChange([])} /> {todasRotulo}
            </label>
            <div className="my-1 border-t border-slate-600" />
            {opcoes.length === 0 && <p className="px-2 py-2 text-[11px] text-slate-500">Nenhuma opção disponível.</p>}
            {opcoes.map((o) => (
              <label key={o} className={`${linha} text-slate-200`}>
                <input type="checkbox" checked={valor.includes(o)} onChange={() => alternar(o)} /> {o}
              </label>
            ))}
            <div className="mt-1 border-t border-slate-600 pt-2 text-right">
              <button type="button" onClick={() => setAberto(false)} className="rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-bold uppercase text-slate-100 hover:bg-sky-500">
                Ok
              </button>
            </div>
          </div>
        </>
      )}
    </Campo>
  );
}

function CamposFiltro({ f, setF, aeronaves, comMes = true, comPendencia = false, rotulos = {} }) {
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <MultiSelecao
        rotulo="Aeronave FAB"
        opcoes={aeronaves.map((a) => a.modelo)}
        valor={f.aeronaves}
        onChange={(v) => setF({ ...f, aeronaves: v })}
        todasRotulo="TODAS AS AERONAVES"
      />
      <Campo rotulo={rotulos.inicial || 'Data inicial'}>
        <input type="date" className={C.input} value={f.inicial} onChange={set('inicial')} />
      </Campo>
      <Campo rotulo={rotulos.final || 'Data final'}>
        <input type="date" className={C.input} value={f.final} onChange={set('final')} />
      </Campo>
      <Campo rotulo={rotulos.data || 'Data específica'}>
        <input type="date" className={C.input} value={f.data} onChange={set('data')} />
      </Campo>
      {comMes && (
        <Campo rotulo="Mês / Ano">
          <input type="month" className={C.input} value={f.mes} onChange={set('mes')} />
        </Campo>
      )}
      {comPendencia && (
        <Campo rotulo="Pendências">
          <select className={C.input} value={f.pendencia || ''} onChange={set('pendencia')}>
            <option value="">TODOS OS VOOS</option>
            <option value="com">SOMENTE COM PENDÊNCIA</option>
            <option value="sem">SOMENTE SEM PENDÊNCIA</option>
          </select>
        </Campo>
      )}
    </>
  );
}

function BotoesFiltro({ filtro }) {
  const a = filtro.aplicado;
  const chips = [];
  if (a.aeronaves.length) chips.push(['aeronaves', `Aeronaves: ${a.aeronaves.join(', ')}`]);
  if (a.inicial) chips.push(['inicial', `De ${fmtData(a.inicial)}`]);
  if (a.final) chips.push(['final', `Até ${fmtData(a.final)}`]);
  if (a.data) chips.push(['data', `Data ${fmtData(a.data)}`]);
  if (a.mes) chips.push(['mes', `Mês ${a.mes.split('-').reverse().join('/')}`]);
  if (a.locais.length) chips.push(['locais', `Locais: ${a.locais.join(', ')}`]);
  if (a.pendencia) chips.push(['pendencia', a.pendencia === 'com' ? 'Somente com pendência' : 'Somente sem pendência']);
  return (
    <div className="space-y-3 border-t border-slate-600 pt-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={filtro.gerar} className={`${C.botao} flex items-center gap-2`}>
          <Filter size={14} /> Gerar filtros
        </button>
        <button
          type="button"
          onClick={filtro.desfazer}
          disabled={!filtro.podeDesfazer}
          className={`${C.botaoSec} flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-40`}
          title="Volta ao filtro aplicado anteriormente"
        >
          <RotateCcw size={14} /> Desfazer filtro
        </button>
        <button
          type="button"
          onClick={filtro.limpar}
          disabled={!filtro.ativo && !filtro.pendente}
          className={`${C.botaoSec} flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <Trash2 size={14} /> Remover filtros
        </button>
        {filtro.pendente && (
          <span className="text-[11px] font-bold uppercase text-amber-400">
            Alterações ainda não aplicadas — clique em Gerar filtros
          </span>
        )}
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase text-slate-400">Filtros ativos:</span>
          {chips.map(([chave, texto]) => (
            <span key={chave} className="flex items-center gap-2 rounded-full border border-sky-800 bg-sky-950/50 py-1 pl-3 pr-1.5 text-[11px] uppercase text-sky-200">
              {texto}
              <button
                type="button"
                onClick={() => filtro.remover(chave)}
                className="rounded-full bg-sky-900/70 px-1.5 text-xs font-bold leading-5 text-sky-100 hover:bg-rose-700"
                title="Remover este filtro"
                aria-label="Remover este filtro"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const PALETA = ['#4a7ba7', '#4f8a6b', '#b08a4e', '#7b8794', '#9a4f58', '#3e8a94', '#5d6bb0', '#8a9a4b'];

// Gráfico principal: rosca. Gráfico secundário: barras.
function CartaoMetrica({ titulo, total, unidade, tema, dados, destaque, onSelecionar }) {
  const [hover, setHover] = useState('');
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPronto(true), 50);
    return () => clearTimeout(t);
  }, []);

  const max = Math.max(...dados.map((d) => d.valor), 1);
  const soma = dados.reduce((s, d) => s + d.valor, 0);
  const pct = (v) => (soma ? ((v / soma) * 100).toFixed(1).replace('.', ',') : '0,0');
  const foco = hover || destaque || '';
  const itemFoco = dados.find((d) => d.nome === foco);
  const apagado = (d) => foco && d.nome !== foco;
  const cor = (i) => PALETA[i % PALETA.length];
  const sufixo = unidade ? ` ${unidade}` : '';

  const eventos = (d) => ({
    onMouseEnter: () => setHover(d.nome),
    onMouseLeave: () => setHover(''),
    onClick: () => onSelecionar && onSelecionar(d.nome)
  });

  const R = 42;
  const CIRC = 2 * Math.PI * R;
  let acumulado = 0;
  const fatias = dados.map((d, i) => {
    const len = soma ? (d.valor / soma) * CIRC : 0;
    const fatia = { d, i, len, off: acumulado };
    acumulado += len;
    return fatia;
  });

  return (
    <div className={`${C.painel} p-5`}>
      <div className="flex items-center justify-between border-b border-slate-600 pb-3">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-300">{titulo}</span>
        <span className={`font-mono text-xl font-extrabold ${tema.texto}`}>
          {total}
          {unidade && <small className="ml-1 text-base">{unidade}</small>}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-sky-500/80">
        <PieChart size={11} /> Principal · rosca
      </div>
      <div className={`${C.caixa} mt-1.5 flex min-h-[10.5rem] items-center justify-center gap-5 px-4 py-3`}>
        {soma === 0 ? (
          <span className="text-[11px] uppercase text-slate-600">Sem dados</span>
        ) : (
          <>
            <div className="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                <circle cx="60" cy="60" r={R} fill="none" stroke="#3a424e" strokeWidth="16" />
                {fatias.map(({ d, i, len, off }) => (
                  <circle
                    key={d.nome}
                    cx="60"
                    cy="60"
                    r={R}
                    fill="none"
                    stroke={cor(i)}
                    strokeWidth={d.nome === foco ? 20 : 16}
                    strokeDasharray={`${pronto ? len : 0} ${CIRC}`}
                    strokeDashoffset={-off}
                    className="cursor-pointer transition-all duration-700"
                    style={{ opacity: apagado(d) ? 0.3 : 1 }}
                    {...eventos(d)}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-base font-extrabold text-slate-100">{itemFoco ? itemFoco.valor : total}</span>
                <span className="text-[9px] uppercase text-slate-500">{itemFoco ? `${pct(itemFoco.valor)}%` : 'total'}</span>
              </div>
            </div>
            <div className="flex max-h-36 min-w-0 flex-col gap-1 overflow-y-auto">
              {fatias.map(({ d, i }) => (
                <button
                  key={d.nome}
                  type="button"
                  {...eventos(d)}
                  className={`flex items-center gap-2 text-left text-[10px] uppercase transition-opacity ${apagado(d) ? 'opacity-30' : 'opacity-100'}`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: cor(i) }} />
                  <span className="truncate text-slate-300">{d.nome}</span>
                  <span className="font-mono text-slate-500">{pct(d.valor)}%</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
        <BarChart3 size={11} /> Secundário · barras
      </div>
      <div className={`${C.caixa} mt-1.5 flex h-28 items-end justify-center gap-3 overflow-x-auto px-3 pt-2`}>
        {dados.length === 0 ? (
          <span className="self-center text-[11px] uppercase text-slate-600">Sem dados</span>
        ) : (
          dados.map((d, i) => (
            <button
              key={d.nome}
              type="button"
              {...eventos(d)}
              className={`flex h-full min-w-[44px] flex-col items-center justify-end pb-1 transition-opacity duration-200 ${apagado(d) ? 'opacity-30' : 'opacity-100'}`}
            >
              <span className="font-mono text-[10px] font-bold text-slate-200">{d.valor}</span>
              <div
                className={`w-9 rounded-t-md transition-all duration-700 ease-out hover:brightness-125 ${d.nome === destaque ? 'ring-2 ring-white' : ''}`}
                style={{ height: pronto ? `${Math.max(Math.round((d.valor / max) * 52), 4)}px` : '0px', background: cor(i) }}
              />
              <span className="max-w-[52px] truncate pt-1 text-[9px] uppercase text-slate-500">{d.rotulo}</span>
            </button>
          ))
        )}
      </div>

      <div className="mt-3 flex min-h-[20px] items-center justify-between gap-2 text-[11px] uppercase">
        {itemFoco ? (
          <>
            <span className="truncate font-bold text-slate-100">{itemFoco.nome}</span>
            <span className={`shrink-0 font-mono font-bold ${tema.texto}`}>
              {itemFoco.valor}
              {sufixo} · {pct(itemFoco.valor)}%
            </span>
          </>
        ) : (
          <span className="text-slate-600">Passe o mouse ou toque para ver detalhes · clique para destacar</span>
        )}
      </div>
    </div>
  );
}

function Caixa({ rotulo, valor, destaque }) {
  return (
    <div className={`${C.caixa} px-2 py-2.5 text-center`}>
      <div className="text-[11px] uppercase text-slate-400">{rotulo}</div>
      <div className={`font-mono text-sm font-bold ${destaque ? 'text-sky-400' : 'text-slate-100'}`}>{valor}</div>
    </div>
  );
}

function Celula({ rotulo, valor, sub, destaque }) {
  return (
    <div className="min-w-[64px]">
      <div className="text-[10px] uppercase tracking-wide text-slate-400">{rotulo}</div>
      <div className={`font-mono text-sm font-bold ${destaque ? 'text-sky-400' : 'text-slate-100'}`}>{valor}</div>
      {sub && <div className="text-[10px] uppercase text-slate-500">{sub}</div>}
    </div>
  );
}

function Mini({ rotulo, valor, cor = 'text-slate-100' }) {
  return (
    <div className="rounded-lg border border-slate-600 bg-[#1e242c] px-1 py-1.5">
      <div className={`font-mono text-sm font-bold ${cor}`}>{valor}</div>
      <div className="text-[9px] uppercase text-slate-500">{rotulo}</div>
    </div>
  );
}

function Bloco({ titulo, children }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-sky-500/80">{titulo}</div>
      {children}
    </div>
  );
}

function RotaChips({ rota, paxDestinos }) {
  const codigos = codigosRota(rota);
  if (!codigos.length) return <span className="text-xs text-slate-500">Rota não informada</span>;
  const multi = destinosDaRota(rota).length > 1;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {codigos.map((c, i) => (
          <React.Fragment key={`${c}-${i}`}>
            {i > 0 && <span className="text-slate-500">→</span>}
            <span className={`rounded-md px-2 py-1 font-mono text-xs font-bold ${i === 0 ? 'bg-slate-700 text-slate-200' : 'bg-sky-900/50 text-sky-200'}`}>
              {c}
              {i > 0 && multi && paxDestinos && paxDestinos[c] !== undefined && (
                <span className="ml-1 text-[10px] font-normal text-sky-400">({paxDestinos[c]} pax)</span>
              )}
            </span>
          </React.Fragment>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] uppercase text-slate-500">Origem → destino{multi ? 's' : ''}</p>
    </div>
  );
}

// Cabeçalho e rodapé compartilhados pelas tiras de voo e de desembarque
function TiraCabecalho({ Icone, aeronave, matricula, data, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-slate-600 px-5 py-3">
      <div className="flex items-center gap-3">
        <div className="rounded-lg bg-sky-600/20 p-2 text-sky-300">
          <Icone size={18} />
        </div>
        <div>
          <h3 className="text-base font-bold uppercase leading-tight text-sky-400">{aeronave}</h3>
          <p className="text-[11px] uppercase text-slate-400">
            Matrícula: <b className="font-mono text-slate-100">{matricula || 'N/D'}</b>
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs uppercase text-slate-300">
        <CalendarDays size={14} className="text-sky-400" />
        <b className="font-mono text-slate-100">{fmtData(data)}</b> · {diaSemana(data)}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

function TiraRodape({ por, em, onEditar, onApagar }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-600 bg-[#1e242c]/50 px-5 py-2.5">
      <span className="text-[11px] uppercase text-slate-400">
        Última alt. por: <b className="font-mono text-slate-100">{por || '—'}</b> <span className="font-mono text-sky-300">({fmtTs(em)})</span>
      </span>
      <div className="flex items-center gap-4 text-xs font-bold uppercase">
        <button onClick={onEditar} className="flex items-center gap-1 text-sky-400 hover:text-sky-300">
          <Pencil size={14} /> Editar
        </button>
        <button onClick={onApagar} className="flex items-center gap-1 text-rose-400 hover:text-rose-300">
          <Trash2 size={14} /> Apagar
        </button>
      </div>
    </div>
  );
}

// Voo em forma de tira horizontal, organizada em blocos
function TiraVoo({ v, onEditar, onApagar }) {
  const ef = calcEfetividade(v.hora_chamada, v.hora_decolagem, v.hora_real);
  const corEf =
    ef === null
      ? 'border-slate-500 text-slate-400'
      : ef >= 100
      ? 'border-emerald-700 bg-emerald-950/40 text-emerald-400'
      : 'border-amber-700 bg-amber-950/40 text-amber-400';
  const pend = pendenciasSalvo(v);
  const { falta, divergente } = classificarPend(pend);
  const rotuloAlerta = falta && divergente ? 'Faltam dados · PAX divergente' : falta ? 'Faltam dados' : 'PAX divergente';
  const previsto = intervalo(v.hora_chamada, v.hora_decolagem);
  const executado = intervalo(v.hora_chamada, v.hora_real);

  return (
    <div className={`${C.painel} overflow-hidden border-l-4 ${pend.length ? 'border-l-amber-500' : 'border-l-sky-500'}`}>
      <TiraCabecalho Icone={Plane} aeronave={v.aeronave} matricula={v.matricula} data={v.data_voo}>
        <span className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold uppercase ${corEf}`}>
          <Zap size={13} /> Efetividade: {fmtEf(ef)}
        </span>
        {pend.length > 0 && (
          <span className="alerta-piscar flex items-center gap-1.5 rounded-lg border border-amber-500 bg-amber-950/60 px-2.5 py-1.5 text-[11px] font-bold uppercase text-amber-300">
            <AlertTriangle size={14} /> Atenção: {rotuloAlerta}
          </span>
        )}
      </TiraCabecalho>

      <div className="grid grid-cols-1 gap-x-8 gap-y-5 px-5 py-4 md:grid-cols-2 xl:grid-cols-[1.35fr_1.45fr_1.5fr_1.2fr]">
        <Bloco titulo="Rota e destinos">
          <RotaChips rota={v.rota} paxDestinos={v.pax_destinos} />
        </Bloco>

        <Bloco titulo="Horários">
          <div className="grid grid-cols-3 gap-2">
            <Celula rotulo="Chamada" valor={v.hora_chamada || '--:--'} />
            <Celula rotulo="Decolagem" valor={v.hora_decolagem || '--:--'} />
            <Celula rotulo="Hora real" valor={v.hora_real || '--:--'} />
          </div>
          <p className="mt-2 text-[11px] uppercase text-slate-400">
            Previsto <b className="font-mono text-slate-100">{fmtMin(previsto)}</b> · Real <b className="font-mono text-slate-100">{fmtMin(executado)}</b>
          </p>
        </Bloco>

        <Bloco titulo="Passageiros">
          <div className="flex items-end gap-4">
            <div>
              <div className="font-mono text-2xl font-extrabold leading-none text-slate-100">{v.pax}</div>
              <div className="mt-1 text-[10px] uppercase text-slate-400">PAX total</div>
            </div>
            <div className="grid flex-1 grid-cols-4 gap-1 text-center">
              <Mini rotulo="Previsto" valor={v.total_previsto ?? 0} />
              <Mini rotulo="Embarc." valor={v.embarcados ?? 0} cor="text-sky-400" />
              <Mini rotulo="Faltas" valor={v.faltas ?? 0} cor="text-amber-400" />
              <Mini rotulo="Extras" valor={v.extras ?? 0} cor="text-emerald-400" />
            </div>
          </div>
        </Bloco>

        <Bloco titulo="Carga">
          <div className="grid grid-cols-3 gap-2">
            <Celula rotulo="Peso pax" valor={`${v.peso_pax} KG`} />
            <Celula rotulo="Bagagem" valor={`${v.peso_bagagem} KG`} sub={`${v.qtd_bagagens} vol.`} />
            <Celula rotulo="Total" valor={`${v.total_peso} KG`} destaque />
          </div>
        </Bloco>
      </div>

      {pend.length > 0 && (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-1 border-t border-amber-900/50 bg-amber-950/20 px-5 py-2 text-[11px] text-amber-300">
          <span className="flex items-center gap-1 font-bold uppercase">
            <AlertTriangle size={13} /> Pendências:
          </span>
          {pend.map((t) => (
            <span key={t}>• {t}</span>
          ))}
        </div>
      )}

      <TiraRodape por={v.ultima_alt_por} em={v.ultima_alt_em} onEditar={() => onEditar(v)} onApagar={() => onApagar(v)} />
    </div>
  );
}

// Desembarque no mesmo padrão da tira de voo
function TiraDesemb({ d, onEditar, onApagar }) {
  return (
    <div className={`${C.painel} overflow-hidden border-l-4 border-l-emerald-500`}>
      <TiraCabecalho Icone={UserCheck} aeronave={d.aeronave} matricula={d.matricula} data={d.data_voo}>
        <span className="flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-950/40 px-2.5 py-1.5 text-xs font-bold uppercase text-emerald-400">
          <UserCheck size={13} /> Desembarque
        </span>
      </TiraCabecalho>
      <div className="grid grid-cols-1 gap-x-8 gap-y-5 px-5 py-4 md:grid-cols-3">
        <Bloco titulo="Rota / origem">
          <RotaChips rota={d.rota} />
        </Bloco>
        <Bloco titulo="Passageiros">
          <div className="font-mono text-2xl font-extrabold leading-none text-emerald-400">{d.desembarcados}</div>
          <div className="mt-1 text-[10px] uppercase text-slate-400">Desembarcados</div>
        </Bloco>
        <Bloco titulo="Data do voo">
          <Celula rotulo="Dia" valor={fmtData(d.data_voo)} sub={diaSemana(d.data_voo)} />
        </Bloco>
      </div>
      <TiraRodape por={d.ultima_alt_por} em={d.ultima_alt_em} onEditar={() => onEditar(d)} onApagar={() => onApagar(d)} />
    </div>
  );
}

// Paginação das listas (evita mostrar centenas de registos de uma vez)
function usePaginas(lista, chave, tamanhoInicial = 20) {
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanhoEstado] = useState(tamanhoInicial);
  useEffect(() => {
    setPagina(1);
  }, [chave]);
  const total = Math.max(1, Math.ceil(lista.length / tamanho));
  const atual = Math.min(pagina, total);
  const itens = useMemo(() => lista.slice((atual - 1) * tamanho, atual * tamanho), [lista, atual, tamanho]);
  const setTamanho = (t) => {
    setTamanhoEstado(t);
    setPagina(1);
  };
  return { itens, pagina: atual, total, tamanho, qtd: lista.length, setPagina, setTamanho };
}

function BarraPaginas({ p }) {
  if (p.qtd === 0) return null;
  const ini = (p.pagina - 1) * p.tamanho + 1;
  const fim = Math.min(p.pagina * p.tamanho, p.qtd);
  const ir = (n) => {
    p.setPagina(n);
    const main = document.querySelector('main');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const btn =
    'rounded-lg border border-slate-500 px-3 py-1.5 text-[11px] font-bold uppercase text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className={`${C.painel} flex flex-wrap items-center justify-between gap-3 px-5 py-3`}>
      <span className="font-mono text-[11px] uppercase text-slate-400">
        Mostrando {ini}–{fim} de {p.qtd}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="rounded-lg border border-slate-500 bg-[#1e242c] px-2 py-1.5 text-[11px] uppercase text-slate-300"
          value={p.tamanho}
          onChange={(e) => p.setTamanho(Number(e.target.value))}
        >
          {[10, 20, 50, 100].map((n) => (
            <option key={n} value={n}>{n} por página</option>
          ))}
        </select>
        <button className={btn} disabled={p.pagina <= 1} onClick={() => ir(1)}>« Primeira</button>
        <button className={btn} disabled={p.pagina <= 1} onClick={() => ir(p.pagina - 1)}>‹ Anterior</button>
        <span className="font-mono text-[11px] text-slate-100">{p.pagina} / {p.total}</span>
        <button className={btn} disabled={p.pagina >= p.total} onClick={() => ir(p.pagina + 1)}>Próxima ›</button>
        <button className={btn} disabled={p.pagina >= p.total} onClick={() => ir(p.total)}>Última »</button>
      </div>
    </div>
  );
}

function Modal({ dados, onCancelar, onConfirmar }) {
  const [ocupado, setOcupado] = useState(false);
  if (!dados) return null;
  const aviso = dados.tipo === 'aviso';
  const confirmar = async () => {
    setOcupado(true);
    await onConfirmar();
    setOcupado(false);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className={`${C.painel} w-full max-w-md space-y-4 p-6`}>
        <div className={`flex items-center gap-3 ${aviso ? 'text-amber-400' : 'text-rose-400'}`}>
          <AlertTriangle size={22} />
          <h3 className="text-sm font-bold uppercase">{dados.titulo}</h3>
        </div>
        <p className="text-xs leading-relaxed text-slate-300">{dados.texto}</p>
        {dados.itens && dados.itens.length > 0 && (
          <ul className="max-h-60 space-y-1.5 overflow-y-auto rounded-xl border border-amber-900/60 bg-amber-950/20 p-3 text-xs text-amber-200">
            {dados.itens.map((i) => (
              <li key={i} className="flex gap-2">
                <span>•</span>
                <span>{i}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-3 pt-2">
          <button
            onClick={onCancelar}
            className="flex-1 rounded-xl border border-slate-500 py-3 text-xs font-bold uppercase text-slate-300 hover:bg-slate-700"
          >
            {dados.botaoCancelar || 'Cancelar'}
          </button>
          <button
            onClick={confirmar}
            disabled={ocupado}
            className={`flex-1 rounded-xl py-3 text-xs font-bold uppercase text-slate-100 disabled:opacity-50 ${
              aviso ? 'bg-amber-600 hover:bg-amber-500' : 'bg-rose-600 hover:bg-rose-500'
            }`}
          >
            {dados.botao || 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   TELAS
   ================================================================ */
function TelaConfig() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#1e242c] p-6 text-slate-200">
      <div className={`${C.painel} max-w-lg space-y-3 p-8`}>
        <h1 className="text-sm font-bold uppercase text-amber-400">Banco de dados não configurado</h1>
        <p className="text-xs leading-relaxed text-slate-300">
          Faltam as variáveis <b className="font-mono">VITE_SUPABASE_URL</b> e{' '}
          <b className="font-mono">VITE_SUPABASE_ANON_KEY</b>. Cadastre as duas em Environment no Render e faça um novo
          deploy.
        </p>
      </div>
    </div>
  );
}

function TelaLogin({ onEntrar, onVerificar, online }) {
  const [nome, setNome] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [ver, setVer] = useState(false);
  const [verif, setVerif] = useState(null);
  const [verificando, setVerificando] = useState(false);

  const mudarNome = (e) => {
    setNome(e.target.value);
    setVerif(null);
    setErro('');
  };
  const mudarSenha = (e) => {
    setSenha(e.target.value);
    setVerif(null);
    setErro('');
  };

  const verificar = async () => {
    if (!nome.trim() || !senha) {
      setVerif({ tipo: 'aviso', texto: 'Preencha utilizador e senha para verificar.' });
      return;
    }
    setVerificando(true);
    const r = await onVerificar(nome, senha);
    setVerificando(false);
    if (r === 'ok') setVerif({ tipo: 'ok', texto: 'Senha correta. Pode clicar em Entrar.' });
    else if (r === 'erro') setVerif({ tipo: 'aviso', texto: 'Não foi possível verificar agora. Tente novamente.' });
    else setVerif({ tipo: 'erro', texto: 'Utilizador ou senha incorretos.' });
  };

  const enviar = async (e) => {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    const r = await onEntrar(nome, senha);
    if (r) {
      setErro(r);
      setOcupado(false);
    }
  };

  const corVerif = { ok: 'text-emerald-400', erro: 'text-rose-400', aviso: 'text-amber-400' };

  return (
    <>
      <FundoAeronaves />
      <div className="relative z-10 flex min-h-screen items-center justify-center p-4 text-slate-200">
        <form onSubmit={enviar} className={`${C.painel} w-full max-w-sm space-y-5 p-8`}>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-sky-600 p-2.5 text-slate-100">
              <Plane size={22} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold uppercase">
                PCAN<span className="text-sky-400">-BR</span>
              </h1>
              <p className="text-[10px] uppercase text-slate-400">Posto CAN BR — Base Aérea de Brasília</p>
            </div>
          </div>
          <Campo rotulo="Utilizador">
            <input className={C.input} value={nome} onChange={mudarNome} placeholder="EX: CAIO" autoCapitalize="characters" required />
          </Campo>
          <Campo rotulo="Senha">
            <div className="relative">
              <input
                type={ver ? 'text' : 'password'}
                className={`${C.input} pr-11 sem-caixa`}
                value={senha}
                onChange={mudarSenha}
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                onClick={() => setVer((v) => !v)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-sky-400"
                aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {ver ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Campo>
          <div className="space-y-2">
            <button type="button" onClick={verificar} disabled={verificando} className={`${C.botaoSec} flex w-full items-center justify-center gap-2 disabled:opacity-50`}>
              <ShieldCheck size={14} /> {verificando ? 'A verificar…' : 'Verificar senha'}
            </button>
            {verif && <p className={`text-xs font-bold ${corVerif[verif.tipo]}`}>{verif.texto}</p>}
          </div>
          {erro && <p className="text-xs font-bold text-rose-400">{erro}</p>}
          {!online && <p className="text-xs text-amber-400">A ligar ao servidor… se demorar, verifique a internet.</p>}
          <button type="submit" disabled={ocupado} className={`${C.botao} w-full`}>
            {ocupado ? 'A entrar…' : 'Entrar'}
          </button>
        </form>
        <p className="absolute bottom-4 left-0 right-0 text-center text-[11px] uppercase tracking-wide text-slate-500">
          {NOME_APP} · Criado por <b className="text-sky-300">{CRIADOR}</b>
        </p>
      </div>
    </>
  );
}

/* Mapa do Brasil (desenho estilizado) e aeroportos. Para incluir um aeroporto novo, copie uma linha de AEROPORTOS. */
const MAPA_W = 477;
const MAPA_H = 481;
const ESTADOS_BR = [{"uf": "AC", "nome": "Acre", "regiao": "Norte", "d": "M87.5 186.2L82.7 190.3L79.5 191.1L76.6 193.2L75.1 195.7L73.4 195.1L70.7 195.6L68.4 198.9L64.7 200.6L62.7 200.7L63.1 199.3L55.7 198.4L51.9 198.8L49.2 198.2L45.3 200L43.6 199.6L42.5 198.5L41.2 199.3L41.3 185.4L42.3 183.9L41.4 182L42.6 180.4L34.8 186.5L32.5 187.3L23.2 187.3L23.6 185.9L22.4 184.4L21.9 181.7L16 180.1L11.4 180.1L14.4 176.2L14.2 175L11.8 171.9L9.8 170.4L9.8 169L7.8 167.7L6.1 163.3L4.9 162.6L4.7 161.7L5.6 160.7L2.1 157.7L3.4 155.7L5.6 154.8L4.5 152.6L17.8 158.3L44.4 165.1L87.5 186.2Z", "cx": 45.1, "cy": 175.6}, {"uf": "AM", "nome": "Amazonas", "regiao": "Norte", "d": "M125.3 40.4L126.3 41.2L128.1 41.1L129.8 42.9L133.2 43.8L133.1 46.3L132.3 48L134.2 50.2L136.2 57.5L135.2 58.4L135.8 60.7L134.8 65.1L135.3 66.1L134.7 67L137.1 71.3L137.8 74.9L137 75.8L135.9 75.5L135.5 76.5L141.1 80.9L142.8 83.6L146 84.2L146.3 78.6L147.7 74.9L151.7 73.1L153.8 73.8L156.1 77.4L158.6 77.2L159.2 76.1L160.7 75.7L160.9 74.6L160.1 73.4L161 70L164.3 64.5L177.7 64.5L177.9 71.4L179.2 72.4L179.1 74.6L180.5 76.4L182.7 77.5L183.3 79.8L191.8 86.3L198.3 88.9L199.3 90.4L202.4 91.8L202.3 93.3L203.6 93.9L205.2 93.1L206.4 94.5L206.4 95.9L184.4 145.2L182.4 147.6L183.2 150.7L185.3 152.5L186.2 155.3L185.4 156.2L185.3 158.3L183.4 161L184.2 164.6L182.7 168.2L182.9 169.7L181.5 172.2L145.9 172.4L144.7 171.5L143.3 172.2L142.8 173.5L139.9 172.4L139.4 170.5L137.9 170.1L137.1 167.8L135.1 167.6L133 164L130.9 163.3L123.6 163.2L122.9 165.2L121.4 165.5L121.1 166.6L119.2 167.2L118.3 168.5L119.1 169.6L118.3 171.3L116.7 171.4L116.9 174.5L112.7 174.6L111.3 175.5L109.2 175L107.5 176.7L107.7 177.8L105.6 180.4L104 178.3L97.7 182L95.8 180.2L90.4 180.1L90.4 181.5L89.2 182.8L85.4 185.3L44.4 165.1L17.8 158.3L4.5 152.6L5 150L5.9 148.9L9.6 146.2L11.6 145.7L12.4 144.4L11.2 140.1L13.9 135.7L15.1 130.5L14.8 128.8L18.2 127.5L24.6 122.4L28.1 121L32.9 120.7L33.7 119.8L37.4 119.8L39 117.4L41.3 116.6L41.9 117.5L43.7 116.8L45.1 117.2L45.1 118.3L46.3 119.3L46.8 118.4L48.8 119L55.6 81.4L53 76L53.5 74.9L52.9 73.3L49.3 70.9L47.8 68.7L48 60.1L53.1 59.4L54.4 58.5L56 59.5L58.7 59.4L58.1 58.6L58.5 56.8L56.9 54.7L50.4 54.5L50.3 46.7L53.5 46L56.2 46.5L69.9 46.6L68.6 45.3L69.5 43.1L71.9 46.2L74.3 45.4L76.6 42.6L78.3 41.5L79.5 42.1L82.1 46.7L82.7 53.1L84.9 52.5L90.3 57.6L93.2 58.4L98 55.5L99.9 55.5L100.6 56.8L99.8 58.3L100.1 59.3L101.4 58.9L102.8 56.3L104.3 56.1L105.1 53.7L106.4 53.5L108.5 52L109.7 52.2L113.5 49.1L113.6 50.5L116.7 48.3L118.3 43.7L121 43.4L122.7 42L125 41.4L125.3 40.4Z", "cx": 114.2, "cy": 116.4}, {"uf": "RR", "nome": "Roraima", "regiao": "Norte", "d": "M125.3 40.4L125.3 38.1L117.7 37.5L118.2 34.7L115.6 29.7L115.9 24.1L112.1 20.9L108.8 16.2L109.6 15.7L111.4 17.8L114 17.4L116.8 18.2L117.5 20.3L118.3 20.6L119.7 19.8L122.6 20L123.9 20.9L124.9 19.6L126.5 20.1L130.6 24.4L132.7 23.3L132.5 19L134.9 18.8L135.2 17.7L136.9 17.1L139.2 18.1L144.7 16.2L146.4 16.2L147.7 14.2L149.6 13.8L149.6 12.9L152.9 13L154.1 10.8L157.5 8.4L156.8 4.7L159.3 5.1L162.1 4L164.8 6.2L164.2 10.5L162.9 13L165.2 13.1L168.2 14.6L167.8 17.1L170 20L168.3 22.8L166.5 23.9L166.7 26.8L165.1 30.4L164.6 34.9L165.7 38.9L167.6 40L167.5 45L168.7 45.1L168.3 46L169.5 46.5L173.4 50.7L176.5 51.4L177.7 64.5L164.3 64.5L161 70L160.1 73.4L160.9 74.6L160.7 75.7L159.2 76.1L158.6 77.2L156.1 77.4L153.8 73.8L151.7 73.1L147.7 74.9L146.3 78.6L146 84.2L142.8 83.6L141.1 80.9L135.5 76.5L135.9 75.5L137 75.8L137.8 74.9L137.1 71.3L134.7 67L135.3 66.1L134.8 65.1L135.8 60.7L135.2 58.4L136.2 57.5L134.2 50.2L132.3 48L133.1 46.3L133.2 43.8L129.8 42.9L128.1 41.1L126.3 41.2L125.3 40.4Z", "cx": 145.9, "cy": 44.6}, {"uf": "RO", "nome": "Rondônia", "regiao": "Norte", "d": "M156.2 231.2L152.7 229.6L152.5 228.8L151.3 229.4L143.2 229.6L139.4 224.6L136.4 224.7L133.5 222.8L132.1 223.1L130.1 221.5L128.9 219L127.1 219.6L125.2 219.2L122.2 216.9L120.5 216.7L119.2 217.7L113.6 216.7L112.5 215.7L112.8 214.3L109.9 213L109.1 211.6L106.6 211.1L105.9 208.3L104.3 208.1L104.1 205.4L103.2 205.3L102.1 201L103.1 199.1L102.9 197.6L102 197L101.6 194.7L103.3 189.8L103.1 185.1L102.3 183.7L101.4 183.4L99.9 185.2L98.4 184.3L87.5 186.2L85.4 185.3L89.2 182.8L90.4 181.5L90.4 180.1L95.8 180.2L97.7 182L104 178.3L105.6 180.4L107.7 177.8L107.5 176.7L109.2 175L111.3 175.5L112.7 174.6L116.9 174.5L116.7 171.4L118.3 171.3L119.1 169.6L118.3 168.5L119.2 167.2L121.1 166.6L121.4 165.5L122.9 165.2L123.6 163.2L130.9 163.3L133 164L135.1 167.6L137.1 167.8L137.9 170.1L139.4 170.5L139.9 172.4L142.8 173.5L143.3 172.2L144.7 171.5L147.4 174.2L146.8 177.9L145.9 179L147.4 182.8L146.5 183.9L147 185.5L146.5 190.3L147.5 192.4L147 198.6L147.5 199.2L159.5 199.2L160.2 200.4L164.6 200.9L165.6 203.8L163.4 206.4L163.9 210L164.8 210.2L166.6 215.8L163.6 222.4L161.5 224L160.2 228.3L156.2 231.2Z", "cx": 133.8, "cy": 195.5}, {"uf": "MT", "nome": "Mato Grosso", "regiao": "Centro-Oeste", "d": "M186.2 155.3L189 159.5L190.3 163.7L191.9 166L191.5 168.4L192.6 172.3L198.2 175.8L198.9 178L201.3 178.5L202.1 180L203.1 179.7L205.6 180.8L221.5 182L277.8 185.3L273.6 195.1L273.4 199.6L271.9 205.2L273 206.5L272.3 207.7L273.5 216.4L272.8 218.8L273.6 220.9L274.9 221.3L273.7 224.1L273.9 226L270.5 231.8L270.6 236.4L269.8 236.6L269 240L269.3 241.4L266.9 246.9L265.2 246.7L261.3 249.7L261.1 251.8L258.7 256.8L254.4 258.2L253.5 259.7L251.1 261.2L251.1 261.9L249.6 262.7L250 265.6L248 268.1L245.5 269.6L245.2 271.9L243.4 274.6L242.9 278L245.1 283.4L237.3 283.3L234.3 282L235.8 279.5L237.1 278.9L237.8 274.3L236.2 274.9L232.5 278.7L229.6 279.3L228 277.4L226.1 277.4L223.7 279L220.5 279.4L216.4 277.2L215.5 275.9L209.8 273.4L207.2 274.6L202.2 275L199.6 279.1L197.8 280.6L194.5 281.6L191 280L190.2 277.9L187.7 277.2L183.4 274.4L182.2 267.4L183.7 265.3L183.8 262.7L182.4 263.2L163.1 262.5L162.5 261.9L161.8 253.2L157.8 248.4L161.4 248.3L161.2 242.7L159.2 238.6L159.2 236.4L160.1 235.1L159.1 232.8L156.2 231.2L160.2 228.3L161.5 224L163.6 222.4L166.6 215.8L164.8 210.2L163.9 210L163.4 206.4L165.6 203.8L164.6 200.9L160.2 200.4L159.5 199.2L147.5 199.2L147 198.6L147.5 192.4L146.5 190.3L147 185.5L146.5 183.9L147.4 182.8L145.9 179L146.8 177.9L147.4 174.2L145.9 172.4L181.5 172.2L182.9 169.7L182.7 168.2L184.2 164.6L183.4 161L185.3 158.3L185.4 156.2L186.2 155.3Z", "cx": 213.0, "cy": 221.7}, {"uf": "PA", "nome": "Pará", "regiao": "Norte", "d": "M301.1 79.5L300.1 78.6L301.5 77L301.8 78.3L301.1 79.5ZM270.9 74.2L270.8 75.8L267.8 77.1L268.2 75.3L270.9 74.2ZM266.3 73.9L267.2 74.8L265.6 79.6L265.1 79.3L263.9 81.5L258.6 85L257.9 84.3L258.8 82.1L261.2 79.9L261.1 77.4L263.1 74.5L265.3 73.4L266.3 73.9ZM264.6 72.7L267 68.9L267.2 70.4L264.6 72.7ZM270.2 70.9L268.5 70L269.5 67.4L271.7 66.7L273.2 68.2L270.2 70.9ZM286.5 66.4L288.1 67.3L287 68.7L283.8 69L282.5 68.4L284.8 66.5L286.5 66.4ZM275.4 67.2L274 67.2L273.2 66.4L273.5 65L275.4 65.7L275.4 67.2ZM278 64L279.3 64.5L280.1 63.6L284.6 62.6L285.6 62.6L286 63.6L284.1 64.7L282.5 67.1L280.5 67.8L279.7 67L276.5 66.6L276.3 64.6L278 64ZM276.5 60.9L276.8 63.1L275.6 65.2L274.5 64.7L275.8 62.2L275.5 60.6L276.3 59.8L276.5 60.9ZM280.2 60.2L280 61.1L277.3 62.9L277 60.8L277.7 60.1L279.8 59.5L280.2 60.2ZM286 87.4L282.6 89L280.5 88.1L280.2 87.1L278.7 88.6L277.9 88.1L277.8 86.7L277.1 88.8L275.8 89.2L273.5 88.4L273.7 87.4L271.2 84.3L271.3 80.2L274 81.4L271.3 79.4L271.5 75.1L273.8 69.5L276.3 68.5L284.5 70.1L289.6 68.9L298.8 70.3L299.4 71.7L298.4 73L297.5 77.9L296 79.3L296.3 80.2L293.9 81.8L294.5 82.6L294.1 84.2L292.8 82.8L292.3 83.2L294 84.5L291.4 85.6L290.4 84L289.9 86.5L288.7 86.6L287.6 85.5L287.8 86.9L286.3 86.2L286 87.4ZM325.9 81.7L324.6 85L324.6 87.3L323.3 88L324.4 88.9L323.4 93.3L322.1 94.1L321.9 97.3L319.2 100.1L320.2 101.4L319.4 101.9L319.2 104.3L317.3 107.1L315.9 108L314.6 113.3L312 116.2L308.6 121.8L307.7 122.5L306 122.4L295.2 131.3L297.3 132.1L299.5 132L302.1 134.9L300.4 135.9L301.1 138.2L299.9 138.9L300.4 140.4L298.8 141.3L299.2 143.5L297.9 143.4L296.7 144.4L295.8 147.2L289.8 150L290 153.9L287.6 158.4L290.2 160.8L288.5 167.8L285.6 172.9L283.4 174.3L279.9 179L277.8 185.3L205.6 180.8L203.1 179.7L202.1 180L201.3 178.5L198.9 178L198.2 175.8L192.6 172.3L191.5 168.4L191.9 166L190.3 163.7L189 159.5L186.2 155.3L185.3 152.5L183.2 150.7L182.4 147.6L184.4 145.2L206.4 95.9L206.4 94.5L205.2 93.1L203.6 93.9L202.3 93.3L202.4 91.8L199.3 90.4L198.3 88.9L191.8 86.3L185.9 82L183.3 79.8L182.7 77.5L180.5 76.4L179.1 74.6L179.2 72.4L177.9 71.4L176.5 51.4L177.4 52.6L178.8 52.8L179.9 51.8L181.8 52L181.8 49.9L183.3 49.3L183.9 48.1L187.5 49L188 47.3L192.9 46.7L195.4 43.6L196.6 43.8L198.2 42.9L199.3 44.2L201.6 44.7L203.5 44L206.7 44L210.7 45.2L211.9 44.6L211.9 42.7L209.6 39.2L210.8 38.4L211.1 36.9L214.2 38.4L217.9 38.1L219 37L222.8 36.7L224 37.8L225.2 37.7L225.9 40L225 43.1L225.6 45.9L229.9 46.1L235.4 50.3L238.1 50.2L239.3 50.8L239.5 52.3L240.7 52.1L240.9 55.9L242.7 57.8L244.4 58.6L244.3 62.6L245.6 66.5L246.7 69.5L247.8 69.3L250.1 71.9L250 73.9L251.2 75L251.3 77.7L252.7 77.6L253.2 80L256.7 81.8L258.5 81.1L258.2 83.1L256.6 84.1L255.1 83.3L249.1 86.4L254.1 85.4L254.5 87.7L265.8 81.8L268.6 79.6L268.8 78.4L271 78.4L270.9 79.9L269.4 80.8L271 82L271.1 84.4L272.9 88.1L270.9 90.4L272.4 90.1L272.9 88.8L275.4 90.4L275.6 91.9L277.3 89.9L278.7 90.2L280.8 89.1L282 89.8L282.2 91.8L282.7 90L284.5 90.2L285.7 88.7L285.9 89.5L288.2 87.8L288.9 88.4L285.7 96.1L285.8 97.4L284.1 99.2L286 98.7L289.4 90.6L292.5 86.4L293.4 86.4L292.5 88.6L296.3 83.8L297.5 86.2L298.8 86.9L298.1 85.3L299.9 84.8L297.9 84.6L298.1 82.6L299.8 83L300.2 81.4L298.4 81.2L298.9 80.2L301.4 79.5L301.9 76.6L303.3 75.2L304.2 76.6L304.1 74.8L305.8 75.2L306.8 73.7L308.4 75.3L308.5 74.2L309.6 76.4L310.9 76.4L309.9 74.3L314.5 75.3L314.4 77.2L315.8 75.7L316.5 76.6L317.4 75.7L318.8 77.7L320 77.6L319.9 78.7L321.1 77.8L321.3 79.5L323.2 79.5L324.9 78.3L324.3 80.9L325.8 80.1L325.9 81.7Z", "cx": 244.9, "cy": 115.3}, {"uf": "AP", "nome": "Amapá", "regiao": "Norte", "d": "M279.7 56L279.4 55.7L281.4 54.4L279.3 58.1L277.3 58.2L277.9 56.9L279.7 56ZM275.2 41.8L275.1 41L276.9 43.9L275.2 44.6L274.5 43.2L275.2 41.8ZM258.5 81.1L256.7 81.8L253.2 80L252.7 77.6L251.3 77.7L251.2 75L250 73.9L250.1 71.9L247.8 69.3L246.7 69.5L245.6 66.5L244.3 62.6L244.4 58.6L242.7 57.8L240.9 55.9L240.7 52.1L239.5 52.3L239.3 50.8L238.1 50.2L235.4 50.3L229.9 46.1L225.6 45.9L225 43.1L225.9 40L225.2 37.7L226 37.8L226 39.3L227.6 39.4L228.6 40.6L232.6 41.9L236.1 39.5L239.6 40.3L241.8 39L243 40.2L246.2 41.1L249.2 38.9L250.9 36.3L250.7 35.5L253.2 29.6L259.8 19.4L261.6 18.4L262 16.6L263.2 18L262.4 14.9L262.9 13.9L266.3 17.2L266.9 23.4L267.6 20.3L268 20.6L267.9 26.7L272.6 41.2L275.1 45.4L278.4 45.4L281.6 47.2L282 50.9L281.5 51.9L278.9 52.9L281.4 52.6L281.8 53.2L276.9 57.4L271.4 65.2L269.8 65.3L268.1 67.4L265.3 68.3L266 68.7L263.8 72.8L260.9 76.2L260.5 79.7L258.5 81.1Z", "cx": 256.6, "cy": 50.9}, {"uf": "TO", "nome": "Tocantins", "regiao": "Norte", "d": "M327.5 191L329.7 191.2L328.5 192.8L323.4 196.3L324.2 197.8L322.6 198.8L320.3 203L322 205.2L325.9 206.4L325.7 207.2L324.1 207.9L324 209.3L325.1 209.2L326 210.4L323 212.8L323.2 216.3L325.1 217.3L324.2 220.8L319.4 222.3L317.3 224L314.3 224.3L309.1 226.8L307.9 224.6L306.9 225L307.4 227.5L301.8 225.4L302.1 224.1L299.5 225.5L296.1 225.4L295.8 227.3L294.7 227.4L294.1 221.7L292.2 220.2L291.9 219.1L290.5 220L287.7 226.2L284.2 225.3L277.8 222.4L277.3 220.6L278.8 216L276.4 217.7L274.9 221.3L273.6 220.9L272.8 218.8L273.5 216.4L272.3 207.7L273 206.5L271.9 205.2L273.4 199.6L273.6 195.1L278.8 183.6L279.9 179L283.4 174.3L285.6 172.9L288.5 167.8L290.2 160.8L287.6 158.4L290 153.9L289.8 150L295.8 147.2L296.7 144.4L297.9 143.4L299.2 143.5L298.8 141.3L300.4 140.4L299.9 138.9L301.1 138.2L300.4 135.9L302.1 134.9L299.5 132L295.3 131.5L296.7 131.2L297.9 129.4L299.8 129.2L301.9 130.3L305.3 130.6L305.6 131.8L309.1 133L309.9 134.2L311 142L310.6 145L309.4 151.3L306.7 153.5L307.8 154.9L309.4 154.6L309.5 156.6L315.1 163.7L316.8 162.7L320.3 162.1L321.2 162.8L321.5 164L320.6 167L321.1 168L317.7 168.4L316.7 170.2L316.4 173.2L314.4 175.6L316 176L318.2 180.1L320.4 181.2L320.7 181.9L319.1 184.2L321 185.5L322.9 189.2L325.9 189.7L327.5 191Z", "cx": 301.5, "cy": 188.3}, {"uf": "MA", "nome": "Maranhão", "regiao": "Nordeste", "d": "M344.1 101.1L344.3 102.6L343.2 103.9L343.8 100.1L344.1 101.1ZM375.1 100.4L375.1 103.6L370.8 108.4L367.5 108.6L365.4 111.6L364.8 114.3L361.8 118.1L363.3 121.2L362.2 124.5L363.9 129.1L363.6 131L360.5 134.7L360.8 139.9L363.4 142.2L362.7 147.2L361.9 148.1L356.3 149.3L353.8 147.6L349.6 148.4L346.5 152.5L344.9 153L341.8 156L340.6 155.5L333 159.3L331.8 165L327.1 174.3L328.1 179.1L329.3 180.7L327.5 191L325.9 189.7L322.9 189.2L321 185.5L319.1 184.2L320.7 181.9L320.4 181.2L318.2 180.1L316 176L314.4 175.6L316.4 173.2L316.7 170.2L317.7 168.4L321.1 168L320.6 167L321.5 164L321.2 162.8L320.3 162.1L316.8 162.7L315.1 163.7L309.5 156.6L309.4 154.6L307.8 154.9L306.7 153.5L309.4 151.3L310.6 145L311 142L309.9 134.2L309.1 133L305.6 131.8L305.3 130.6L301.9 130.3L299.8 129.2L297.9 129.4L296.7 131.2L295.2 131.3L306 122.4L307.7 122.5L308.6 121.8L312 116.2L314.6 113.3L315.9 108L317.3 107.1L319.2 104.3L319.4 101.9L320.2 101.4L319.2 100.1L321.9 97.3L322.1 94.1L323.4 93.3L324.4 90.3L324.4 88.9L323.3 88L324.6 87.3L324.6 85L327.3 80L326.9 81.6L328 81.3L329.5 82.4L330.1 80.8L330.7 83.6L332.2 82.4L332.4 84.2L333.1 83.6L332.8 85.3L334.9 83.1L335.1 84.2L334.2 84.9L334.7 88.2L335.9 87.4L336.1 85.5L337.4 84.8L339 85.2L340 84.2L339.5 85.8L340.8 87.7L344 89.4L344.2 91.6L342.1 94.4L344.3 93L345.5 93.6L345.9 94.9L345.5 96L344.2 95.6L342.8 99.6L342.2 103.3L342.9 103.8L341 106.2L345.1 102.6L345.8 97.8L349.3 96L349.5 97.9L346.2 100.6L347.9 100.3L347.8 101.6L348.7 100.3L349.4 100.5L351 97.8L352.8 97.5L352.3 96.6L353.7 94.4L354.7 94.3L354.4 95.5L356.4 97.8L356.9 96.7L356.4 95.3L358.1 95.4L365 97.9L368 100.2L370.2 100.3L370.5 101.2L373.9 101.2L373.1 100.1L370.4 100L370.5 99.4L372 100.4L372.2 99.3L375.1 100.4Z", "cx": 334.3, "cy": 129.2}, {"uf": "PI", "nome": "Piauí", "regiao": "Nordeste", "d": "M329.7 191.2L327.5 191L329.3 180.7L328.1 179.1L327.1 174.3L331.8 165L333 159.3L340.6 155.5L341.8 156L344.9 153L346.5 152.5L349.6 148.4L353.8 147.6L356.3 149.3L361.9 148.1L363.3 145L363.4 142.2L360.8 139.9L360.5 134.7L363.6 131L363.9 129.1L362.2 124.5L363.3 121.2L361.8 118.1L364.8 114.3L365.4 111.6L367.5 108.6L370.8 108.4L375.1 103.6L375.1 100.4L377.1 101.8L380.9 102.3L381.9 104.1L379.7 108.4L384 119.1L382.1 121.6L382.7 126.2L384.2 129.2L384 130.9L385.5 132.2L386.2 139.3L388.2 147.1L390.9 148L391.6 148.9L389.7 153.5L390.2 155.9L388.4 156.4L389.3 158.9L388.8 160.3L390.1 161.2L389.6 164.7L385.8 168.4L384.7 168.3L382.4 170.8L380.6 171.7L379.1 174.4L376.3 175L376.4 176.8L375 178.2L372.8 177.7L371.5 178.7L369.7 178.9L366.1 182L363.4 181.8L360.2 179.7L357.3 180.2L356.5 178.8L354.7 179.2L353.6 180.5L352.3 180.4L353.8 184.8L353.5 187.7L351.1 192.4L347.6 194.8L345.2 194.3L341.4 196.6L341 197.5L338 198L334.9 196.6L331.5 191.2L329.7 191.2Z", "cx": 365.1, "cy": 154.8}, {"uf": "CE", "nome": "Ceará", "regiao": "Nordeste", "d": "M413.6 143.8L412.1 147.5L412.5 148.3L411.2 149.9L411.8 153.1L413.5 154.7L411.6 158.6L410.2 159.2L408.4 161.4L407.2 161.5L406.8 160.2L404 157.8L400.5 155.7L390.2 155.9L389.7 153.5L391.6 148.9L390.9 148L388.2 147.1L387.5 145.1L385.5 132.2L384 130.9L384.2 129.2L382.7 126.2L382.1 121.6L384 119.1L379.7 108.4L381.9 104.1L381.7 101.7L390.7 100.6L396.6 101.4L408.2 108L412 111.3L414.1 111.6L418.4 117.1L422.3 120L424.2 122.5L427.5 123.5L428.5 125.1L425 126.4L422.9 127.9L419.1 134.6L418.2 137.7L416.2 140.1L414.8 139.9L412.9 142.4L412.6 144L413.6 143.8Z", "cx": 402.2, "cy": 128.9}, {"uf": "RN", "nome": "Rio Grande do Norte", "regiao": "Nordeste", "d": "M413.6 143.8L412.6 144L412.9 142.4L414.8 139.9L416.2 140.1L418.2 137.7L419.1 134.6L422.9 127.9L425 126.4L428.5 125.1L429.7 126.4L432.4 126.5L433.7 127.8L436.3 128.7L442.9 127.8L448.5 128.9L451.4 133L454.9 145.2L450.9 145.5L446.7 144.3L443.7 144.8L439.9 144.2L439.4 142.9L438.4 142.8L437.1 143.7L436.9 145L437.7 146.7L436.6 146.8L437 148.6L436.2 150.3L434.6 150.9L433.9 150.4L433.7 148.4L431.4 147.7L428.7 149.1L427.3 147.6L425.3 147.4L425.4 145.9L426.3 145.4L429.2 140.6L428.2 139.5L422.4 141.3L421.5 143.3L418.1 145.5L413.6 143.8Z", "cx": 434.9, "cy": 137.0}, {"uf": "PB", "nome": "Paraíba", "regiao": "Nordeste", "d": "M454.9 145.2L456.1 150.2L455.4 152.8L456.3 151.1L456.8 153.1L456.6 157.7L455.7 157.7L453.7 156.1L451.3 155.8L450.1 156.7L448.7 156.7L448 159L444.5 160.3L444.4 160.9L437.9 161.1L437.7 162.1L436.2 162.3L435.2 163.3L435.6 164.2L433.8 165.8L431.7 166.6L429.8 165.2L429.5 163L427.3 163.2L429.3 160.3L429 158.1L431.1 157.3L431 156L428.3 154.4L426.2 155.3L419.9 160.5L417.9 160.4L416.7 161.4L415.6 159.6L413.6 160.4L411.6 158.6L413.5 154.7L411.8 153.1L411.2 149.9L412.5 148.3L412.1 147.5L413.6 143.8L418.1 145.5L421.5 143.3L422.4 141.3L428.2 139.5L429.2 140.6L426.3 145.4L425.4 145.9L425.3 147.4L427.3 147.6L428.7 149.1L431.4 147.7L433.7 148.4L433.9 150.4L434.6 150.9L436.2 150.3L437 148.6L436.6 146.8L437.7 146.7L436.9 145L437.1 143.7L438.4 142.8L439.4 142.9L439.9 144.2L443.7 144.8L446.7 144.3L450.9 145.5L454.9 145.2Z", "cx": 434.9, "cy": 153.0}, {"uf": "PE", "nome": "Pernambuco", "regiao": "Nordeste", "d": "M452.7 174.1L449 173.2L446.1 174.2L445.2 173.7L442.7 173.9L438.8 177.6L436.1 178.7L433.2 178.4L432 179.5L429.2 178.1L425.2 174.5L423.3 175L422.5 173.5L420 176.9L416.9 179.2L415.9 175.1L414.9 175.6L413.7 174.6L413.5 173L412 174.8L411.5 173.3L409.8 172.4L408.4 172.7L403.4 169.6L400.1 171.1L400 172.6L397.7 173.2L397.7 174.9L395.1 176.4L393.3 176.4L392.7 179.4L389.2 181.1L387.7 180.7L388.5 179.3L388.3 177.8L386.6 177L386.1 173.5L383 171.7L380.6 171.7L382.4 170.8L384.7 168.3L385.8 168.4L389.6 164.7L390.1 161.2L388.8 160.3L389.3 158.9L388.4 156.4L400.5 155.7L404 157.8L406.8 160.2L407.2 161.5L408.4 161.4L410.2 159.2L411.6 158.6L413.6 160.4L415.6 159.6L416.7 161.4L417.9 160.4L419.9 160.5L426.2 155.3L428.3 154.4L431 156L431.1 157.3L429 158.1L429.3 160.3L427.3 163.2L429.5 163L429.8 165.2L431.7 166.6L433.8 165.8L435.6 164.2L435.2 163.3L436.2 162.3L437.7 162.1L437.9 161.1L444.4 160.9L444.5 160.3L448 159L448.7 156.7L450.1 156.7L451.3 155.8L453.7 156.1L456.7 158.7L456.6 162.1L452.7 174.1Z", "cx": 417.6, "cy": 168.6}, {"uf": "AL", "nome": "Alagoas", "regiao": "Nordeste", "d": "M452.7 174.1L446.4 183.3L445.2 182.2L445.1 184L438.1 193.2L437.5 192.1L436.3 192.1L435.6 190.2L433.3 189.8L432 188.4L431.9 187.4L428.7 186L427.8 184.9L419.7 181.5L417.4 180.1L416.9 179.2L420 176.9L422.5 173.5L423.3 175L425.2 174.5L429.2 178.1L432 179.5L433.2 178.4L436.1 178.7L438.8 177.6L442.7 173.9L445.2 173.7L446.1 174.2L449 173.2L452.7 174.1Z", "cx": 435.6, "cy": 182.0}, {"uf": "SE", "nome": "Sergipe", "regiao": "Nordeste", "d": "M438.1 193.2L432.4 196.5L427.6 204.1L426.2 204.1L425.6 205.4L422 205.5L419.6 203.5L419.9 202.1L417 198L417.4 195.8L420 196.3L422.2 194.7L421.5 192.3L422.2 188.2L420.1 185.7L419.1 182.5L419.7 181.5L427.8 184.9L428.7 186L431.9 187.4L432 188.4L433.3 189.8L435.6 190.2L436.3 192.1L437.5 192.1L438.1 193.2Z", "cx": 425.8, "cy": 194.3}, {"uf": "BA", "nome": "Bahia", "regiao": "Nordeste", "d": "M409.1 227.9L408.6 231.1L407.7 227.9L409.1 227.9ZM394.1 283L394.1 280.4L389.4 275.9L390.4 270.4L391 269.6L393 269.8L393.5 266L394.9 265.7L397.1 262.9L398 260.5L393.7 257L390.3 256.8L385.5 255.3L383 256.6L381 255.8L380.7 253.1L375.6 248.5L372.3 249.4L366 246.5L362.2 243.3L359 242.9L356 244.7L353.5 244L351.6 243.1L352.5 239.4L346.4 238.2L343.6 239.3L337.3 243.8L335.9 244.1L333.1 246.5L332.1 246.4L330.2 248.7L327.8 248.7L326 250.2L327.2 247L326.6 245.6L327.9 243.5L327.3 241.6L327.8 239.4L325.4 237.4L323.9 233.6L323.7 231.1L324.7 228.1L325.8 227.4L325.9 226.2L324.9 225.8L325.9 222.2L324.2 220.8L325.1 217.3L323.2 216.3L323 212.8L326 210.4L325.1 209.2L324 209.3L324.1 207.9L325.7 207.2L325.9 206.4L322 205.2L320.3 203L322.6 198.8L324.2 197.8L323.4 196.3L328.5 192.8L329.7 191.2L331.5 191.2L334.9 196.6L338 198L341 197.5L343.9 194.7L348.7 194.3L351.1 192.4L353.5 187.7L353.8 184.8L352.3 180.4L353.6 180.5L354.7 179.2L356.5 178.8L357.3 180.2L360.2 179.7L363.4 181.8L366.1 182L369.7 178.9L371.5 178.7L372.8 177.7L375 178.2L376.4 176.8L376.3 175L379.1 174.4L380.6 171.7L383 171.7L386.1 173.5L386.6 177L388.3 177.8L388.5 179.3L387.7 180.7L389.2 181.1L392.7 179.4L393.3 176.4L395.1 176.4L397.7 174.9L397.7 173.2L400 172.6L400.1 171.1L403.4 169.6L408.4 172.7L409.8 172.4L411.5 173.3L412 174.8L413.5 173L413.7 174.6L414.9 175.6L415.9 175.1L417.4 180.1L419.5 180.9L419.1 182.5L420.1 185.7L422.2 188.2L421.5 192.3L422.2 194.7L420 196.3L417.4 195.8L417 198L419.9 202.1L419.6 203.5L422 205.5L423.6 205.9L427 204.9L423.6 211.8L419 218.9L415.9 222.4L413.7 223.5L413.8 219.9L411.3 218.7L410.6 220.9L409.7 221.3L411.7 221.7L412.9 223L408.6 226.4L408.6 227.7L407.6 227.6L408.3 233.2L406.7 231.9L408 233.7L407.3 234.4L408.1 235.2L408.9 234L409 235.2L407.3 243.3L409.6 257.3L405.6 273.1L406.4 279.3L404.9 281.6L402.3 283.3L400.2 287.1L394.1 283Z", "cx": 375.4, "cy": 222.0}, {"uf": "GO", "nome": "Goiás", "regiao": "Centro-Oeste", "d": "M311.3 262.8L310.1 265.1L312.2 267.2L313.6 270.9L309.5 275.2L309.1 276.6L312 277.8L312.2 279.2L311.3 281.8L312.1 283.9L304.9 288.6L301.2 287.5L292.7 287.1L290.6 288.1L287.9 290.7L286.4 289.2L282.9 290.7L280.6 290.6L276.8 291.8L274.7 294.4L274.2 296.5L273 296.5L270.8 298.7L270.5 301L269.4 300.9L267.3 298.6L261.5 296.8L251.6 291.7L247.3 291.4L248.3 287.9L246.8 287.3L245.9 287.9L245.1 286.7L245.1 283.4L242.9 278L243.4 274.6L245.2 271.9L245.5 269.6L248 268.1L250 265.6L249.6 262.7L251.1 261.9L251.1 261.2L253.5 259.7L254.4 258.2L258.7 256.8L261.1 251.8L261.3 249.7L263 248L265.2 246.7L266.9 246.9L267.8 245.8L269.3 241.4L269 240L269.8 236.6L270.6 236.4L270.5 231.8L273.9 226L273.7 224.1L274.8 222.6L275.4 219.6L276.4 217.7L278.8 216L277.3 220.6L277.8 222.4L287.7 226.2L290.5 220L291.9 219.1L292.2 220.2L294.1 221.7L294.7 227.4L295.8 227.3L296.1 225.4L299.5 225.5L302.1 224.1L301.8 225.4L307.4 227.5L306.9 225L307.9 224.6L309.1 226.8L314.3 224.3L317.3 224L319.4 222.3L324.2 220.8L325.9 222.2L324.9 225.8L325.9 226.2L325.8 227.4L324.7 228.1L323.7 231.1L323.9 233.6L325.4 237.4L327.8 239.4L327.3 241.6L327.9 243.5L326.6 245.6L326 246.3L323.4 246.1L322.4 244.5L320.9 243.7L320.2 244.8L320.5 247.7L316.6 247.8L316.1 250L317 251.1L316 252.4L317.2 257.3L313.8 258.2L312.6 259.6L311.2 259L311.7 254.3L310.4 253.2L301.7 253.1L300.9 255.5L301.3 256L300.5 257.3L301.6 259.7L311.8 259.7L311.3 262.8Z", "cx": 286.9, "cy": 257.5}, {"uf": "MG", "nome": "Minas Gerais", "regiao": "Sudeste", "d": "M269 308.4L268.6 304.2L269.4 300.9L270.5 301L270.8 298.7L273 296.5L274.2 296.5L274.7 294.4L276.8 291.8L280.6 290.6L282.9 290.7L286.4 289.2L287.9 290.7L290.6 288.1L292.7 287.1L301.2 287.5L304.9 288.6L312.1 283.9L311.3 281.8L312.2 279.2L312 277.8L309.1 276.6L309.5 275.2L313.6 270.9L312.2 267.2L310.1 265.1L311.3 262.8L311.8 259.7L313.8 258.2L317.2 257.3L316 252.4L317 251.1L316.1 250L316.6 247.8L320.5 247.7L320.2 244.8L320.9 243.7L322.4 244.5L323.4 246.1L326 246.3L326.6 245.6L327.2 247L326 250.2L327.8 248.7L330.2 248.7L332.1 246.4L333.1 246.5L335.9 244.1L339.9 242.4L343.6 239.3L346.4 238.2L352 239L352.5 239.4L351.6 243.1L353.5 244L356 244.7L359 242.9L362.2 243.3L366 246.5L372.3 249.4L375.6 248.5L380.7 253.1L381 255.8L383 256.6L385.5 255.3L390.3 256.8L393.7 257L398 260.5L397.1 262.9L394.9 265.7L393.5 266L393 269.8L391 269.6L389.8 272.8L389.4 275.9L394.1 280.4L394.1 283L391.5 281.9L385.9 282.9L387.4 284.3L384.2 285.3L383.2 286.8L384.9 288.6L384.5 290.9L385.7 291.5L385.7 292.9L382.1 293.5L383.7 293.9L385.5 296.9L385.4 300.9L383.1 303.1L382.7 305.6L381.3 306.6L380.6 309.4L376.6 309.7L375 311.6L375.7 312.3L375.5 315L373.7 318.1L372.2 318.3L369 326.8L370 327.8L361.3 331.5L357.7 331.2L356.3 331.9L352.3 332L347.6 334.2L345 334.3L337.8 336.8L333.7 339L331 338.3L329.2 339.6L329.9 340.8L328.6 341.5L328 341L325.2 341.9L322.7 341.3L322.7 340.2L321.5 339.4L322.4 337.6L319.5 336.1L318.8 335.1L319.9 332.8L318.8 332L319.7 331L319.2 329L321.2 325.5L321 324.7L317.5 323.5L315.3 324L313.6 319L312.7 318.2L314.1 314.8L313.6 313.5L311.9 312.3L312.6 309.7L309.9 306.7L307.7 307.5L307 306.9L305.1 307.3L304.6 308.6L303.8 307.5L302.9 309L301.2 308.6L293.9 309.2L293.7 312.1L292.5 312L292.4 310L291.6 308.9L290.4 310.7L289.6 310.7L288.8 309.2L288.9 306.8L276.6 305.7L275.6 304.7L274.1 304.9L269 308.4Z", "cx": 340.6, "cy": 292.4}, {"uf": "ES", "nome": "Espírito Santo", "regiao": "Sudeste", "d": "M374.8 316.5L375.7 312.3L375 311.6L376.6 309.7L380.6 309.4L381.3 306.6L382.7 305.6L383.1 303.1L385.4 300.9L385.5 296.9L383.7 293.9L382.1 293.5L385.7 292.9L385.7 291.5L384.5 290.9L384.9 288.6L383.2 286.8L384.2 285.3L387.4 284.3L385.9 282.9L391.5 281.9L400.2 287.1L399.4 291.4L399.8 300.2L398.4 303.1L396.2 304.4L393.6 310.5L392.2 310L392.2 311.1L393.5 311L392.4 313.2L389.2 317.3L388 317.3L385.3 322.5L376.6 320.5L376.3 317.1L374.8 316.5Z", "cx": 388.8, "cy": 302.5}, {"uf": "RJ", "nome": "Rio de Janeiro", "regiao": "Sudeste", "d": "M341.6 347.4L340.1 345.7L340.9 343.1L346.9 341L348.2 339.6L347.6 338.3L342.7 338.4L340.4 336.1L345 334.3L347.6 334.2L352.3 332L356.3 331.9L357.7 331.2L361.3 331.5L370 327.8L369 326.8L372.2 318.3L373.7 318.1L374.8 316.5L376.3 317.1L376.6 320.5L385.3 322.5L384.1 325.5L384.9 331.4L377.2 334.6L373.7 337.6L373.4 339.6L374.5 340.6L373.4 341.1L372.6 342.7L361.3 342.9L360.2 341.9L361.3 340.5L360.8 339.2L358.5 340.2L359.8 341.9L359.1 343.1L350 344.3L354.7 343.3L351.7 342.1L350.5 342.3L347.4 344.1L349.2 345.2L346.3 345.9L345.8 345.2L347.3 344L347.3 343.2L345 343.2L342 344.5L341.9 345.8L344.2 346.5L343.3 347.5L341.6 347.4Z", "cx": 366.0, "cy": 333.9}, {"uf": "SP", "nome": "São Paulo", "regiao": "Sudeste", "d": "M335.9 352.4L335.5 354L334 354.4L333.3 353.7L334.7 351.9L335.9 352.4ZM243.8 339.6L246.1 336.7L253.1 332.4L253.7 330.5L256.8 327.2L256.1 325.8L258.9 323.3L258.8 321.3L261.6 317.7L261.8 315.6L265.2 311.6L267.4 310.8L270.4 307.2L272.9 306.2L274.1 304.9L275.6 304.7L276.6 305.7L288.9 306.8L288.8 309.2L289.6 310.7L290.4 310.7L291.6 308.9L292.4 310L292.5 312L293.7 312.1L293.9 309.2L301.2 308.6L302.9 309L303.8 307.5L304.6 308.6L305.1 307.3L307 306.9L307.7 307.5L309.9 306.7L312.6 309.7L311.9 312.3L313.6 313.5L314.1 314.8L312.7 318.2L313.6 319L315.3 324L317.5 323.5L321 324.7L321.2 325.5L319.2 329L319.7 331L318.8 332L319.9 332.8L318.8 335.1L319.5 336.1L322.4 337.6L321.5 339.4L322.7 340.2L322.7 341.3L325.2 341.9L328 341L328.6 341.5L329.9 340.8L329.2 339.6L331 338.3L333.7 339L340.4 336.1L342.7 338.4L347.6 338.3L348.2 339.6L346.9 341L340.9 343.1L340.1 345.7L341.6 347.4L339.7 347.3L337.9 348.3L337.7 349.4L336.8 349.1L336.2 350.1L333.5 351.2L333.8 353L328.5 352.3L325.2 353.3L325 355L322.9 354.8L320 356.3L315.7 358.8L315.3 360.1L308.9 364.1L305 367.7L305.7 365.9L304.5 367.6L305 367.9L304.3 369.6L302.7 370.9L303.3 369.9L302 369.9L301.1 367.4L298.9 366.7L297.8 368.2L297.1 367.9L297.4 364.9L298.1 364.2L296.6 363.4L291.8 362.8L291.1 363.5L288.7 363.2L288.5 361.6L289.5 359.2L285.1 353.6L285.7 351.7L284.6 349.3L284.7 346.3L283.7 344.5L281.6 343.6L280.9 342.2L271.4 342.5L270.3 341.1L264.8 339L262.6 339.4L256.6 337.4L254.8 338.9L246.4 338.1L243.8 339.6Z", "cx": 293.6, "cy": 335.1}, {"uf": "MS", "nome": "Mato Grosso do Sul", "regiao": "Centro-Oeste", "d": "M233.3 354.6L231.3 355.8L226.7 352.9L223.2 354.8L220.2 355.4L218 354.9L216.4 350.5L216.4 346L215.2 343.2L215.2 338.7L214 337.6L213.7 335.9L212.4 335L208.7 334.6L206.1 332.1L205 332.3L203.3 334.3L202.7 333.8L201.2 334.7L196.9 333.4L192.2 333.3L191.8 332.5L189.6 332.9L187.9 331.6L188.7 330.1L188.6 324.6L189.5 323.2L189.9 318.6L188.8 318.1L189.4 317.4L188.5 316.7L189.4 316.1L188 315.5L187.9 312.4L186.8 311.7L185.9 309.2L189.4 307L186.3 304L190.2 295.9L191.1 295.7L190.3 294.1L193 285.4L190.9 281.4L191 280L194.5 281.6L197.8 280.6L199.6 279.1L202.2 275L207.2 274.6L209.8 273.4L215.5 275.9L216.4 277.2L220.5 279.4L223.7 279L226.1 277.4L228 277.4L229.6 279.3L232.5 278.7L236.2 274.9L237.8 274.3L237.1 278.9L235.8 279.5L234.3 282L237.3 283.3L245.1 283.4L245.1 286.7L245.9 287.9L246.8 287.3L248.3 287.9L247.3 291.4L251.6 291.7L261.5 296.8L267.3 298.6L269.4 300.9L268.6 304.2L269 308.4L267.4 310.8L265.2 311.6L261.8 315.6L261.6 317.7L258.8 321.3L258.9 323.3L256.1 325.8L256.8 327.2L251.3 333.9L246.1 336.7L243.8 339.6L238.8 342.2L237.4 346.7L234.8 348.3L233.3 354.6Z", "cx": 224.5, "cy": 309.3}, {"uf": "PR", "nome": "Paraná", "regiao": "Sul", "d": "M238.1 382.3L236.2 378.9L235.2 374.8L232.7 373.8L232.9 373.2L228.8 374.9L227.2 374.1L227.1 372.4L229.3 371.6L228.9 370.8L232.2 370L229.8 369.7L229.7 368.8L230.9 367.8L229.6 367.3L229.8 365.5L230.9 366.2L230.3 364.8L231 363.9L232.4 363.8L231.1 363L231.5 358.7L230.7 357.2L231.3 355.8L233.3 354.6L234.8 348.3L237.4 346.7L238.8 342.2L246.4 338.1L254.8 338.9L256.6 337.4L262.6 339.4L264.8 339L270.3 341.1L271.4 342.5L280.9 342.2L281.6 343.6L283.7 344.5L284.7 346.3L284.6 349.3L285.7 351.7L285.1 353.6L289.5 359.2L288.5 361.6L288.7 363.2L291.1 363.5L291.8 362.8L296.6 363.4L298.1 364.2L297.4 364.9L297.1 367.9L297.8 368.2L298.9 366.7L301.1 367.4L302 369.9L303.3 369.9L301.3 372.7L299.5 373.5L299.9 369.9L299.5 370.9L298.4 370.2L298.9 372.1L298.4 372.9L296.3 372.5L295.1 371.6L296.6 373.6L299.5 374.1L298.7 374.7L297 379L290.8 379.1L285.3 381.9L281.1 379.3L273 380L272 382L270.1 382.5L268.1 382L266 383.4L265.6 384.3L266.2 386.5L264 387.6L263.1 386.4L257.3 386.2L255 384.6L247.9 383.3L244.3 383.6L241.6 382.1L240.4 382.7L238.1 382.3Z", "cx": 260.6, "cy": 364.4}, {"uf": "SC", "nome": "Santa Catarina", "regiao": "Sul", "d": "M297.4 401L297.7 396.3L298.8 395.8L299.3 396.7L297.4 401ZM297 384.2L295.6 383L297.4 381.2L298 382L297 384.2ZM297 379L297 381.1L295.2 381.9L294.6 380L294.9 382.7L296.7 384.4L295.8 387.8L297 388.5L296.7 392.4L297.7 392.7L298.1 393.7L296.7 393.9L297.3 395.3L296.2 396.9L297 398.3L296.2 399L297.1 401.5L296.1 405.7L294.7 409L294.5 407.7L293.6 407.3L293.8 408.9L294.7 409.5L294.3 410.5L288.1 414.3L283.9 419.1L281 417.5L279.6 418.1L279.9 419.5L278.6 418.6L278.6 417.6L279.7 416.3L280.5 416.4L281.1 412.7L284 410.4L283.4 408.8L278.6 409L273.3 407.7L268 401L263.7 398L262.5 398L261.2 396.9L258.5 397.2L257.1 395.2L255.3 394.4L254.7 395L252.2 393.8L249.2 394.5L247.3 393.2L246 393.8L245.1 392.4L242.1 393.5L242.5 392.6L241.5 392.1L240 392.7L239.9 393.5L236 393.2L237.5 389.7L237.3 383.7L238.1 382.3L240.4 382.7L241.6 382.1L244.3 383.6L247.9 383.3L255 384.6L257.3 386.2L263.1 386.4L264 387.6L266.2 386.5L265.6 384.3L266 383.4L268.1 382L270.1 382.5L272 382L273 380L281.1 379.3L285.3 381.9L290.8 379.1L297 379Z", "cx": 274.6, "cy": 394.9}, {"uf": "RS", "nome": "Rio Grande do Sul", "regiao": "Sul", "d": "M283.9 419.1L280 425L276.9 432.8L272.2 439.7L267.2 445L258.9 450.4L256.4 452.9L257.2 450.6L256.3 449.5L256.8 448.9L258.2 449.6L260.8 448.7L264.1 445.4L266.1 444.8L266.9 443.5L267.1 440L268.8 440L269.4 438.3L272 436.7L272.5 431.5L273.5 433L274.3 431.1L273.5 429.5L272.8 430.7L270.1 430.9L269.9 432.4L268.6 431.7L268.8 430.6L266.2 429.3L265.6 427.3L265.1 429.9L266.8 431.5L265.5 434.7L264.5 435.1L264.8 437.8L263.7 437.9L263.8 440.2L261.7 440.8L261.5 442.3L258.2 442.9L257.3 444.3L257.3 447L256.9 446L256.2 447.5L255 447.9L254.6 449.8L255.6 450.1L254.6 450.8L254.9 452.2L256.4 451.6L256.3 453.2L254.4 454.6L250.1 464.4L247.9 467.1L241.4 472.1L239.5 471L240.6 469.5L240.4 466L242 463.9L242.8 464.4L244.3 460.8L247.1 462.3L248.8 461.5L250.5 458.2L249.1 455.2L249.7 453.3L247.8 455.4L248.3 455.8L245.9 457.2L245.7 458.2L243.8 459.1L240.9 458L238.2 455.3L236.8 451.8L233.4 449.7L232.6 450.1L228.8 447.3L227.3 444.9L224.7 444.4L222.2 442.4L221.6 443.1L219.5 441.9L218.4 439.9L215.7 437.4L212.5 440.1L210.8 440.2L210.8 436.8L201.3 428.4L198.5 428.5L196.9 430.7L193.2 430.5L192.3 429.4L195.6 427L196 425L198.3 424.2L203.1 419L203.8 417.1L206.2 415.8L207.7 412.5L210.7 410.2L210.8 409.1L212.1 408.7L212.8 407.4L214.4 408.1L214.8 407.1L213.6 406L217.4 404.1L218.9 402.2L222.3 401.3L221.6 400.5L223.6 400L223.7 398.7L230.1 395.9L230.8 396.4L232.1 394.1L233.1 394.6L234.6 393L239.9 393.5L240 392.7L241.5 392.1L242.5 392.6L242.1 393.5L245.1 392.4L246 393.8L247.3 393.2L249.2 394.5L252.2 393.8L252.9 394.7L254.7 395L255.3 394.4L257.1 395.2L258.5 397.2L261.2 396.9L268 401L273.3 407.7L278.6 409L283.4 408.8L284 410.4L281.1 412.7L280.5 416.4L279.7 416.3L278.6 417.6L278.6 418.6L279.9 419.5L279.6 418.1L281 417.5L283.9 419.1Z", "cx": 242.4, "cy": 425.4}, {"uf": "DF", "nome": "Distrito Federal", "regiao": "Centro-Oeste", "d": "M311.8 259.7L301.6 259.7L300.5 257.3L301.3 256L300.9 255.5L301.7 253.1L310.4 253.2L311.7 254.3L311.2 259L311.8 259.7Z", "cx": 306.1, "cy": 256.6}];
const BRASILIA = { x: 304.6, y: 257.6 };
const AEROPORTOS = {"SBBR": {"n": "Brasília", "uf": "DF", "x": 304.6, "y": 257.6}, "SBGR": {"n": "Guarulhos", "uf": "SP", "x": 321.4, "y": 348.4}, "SBSP": {"n": "Congonhas", "uf": "SP", "x": 319.2, "y": 350.8}, "SBKP": {"n": "Campinas", "uf": "SP", "x": 313.7, "y": 343.2}, "SBMT": {"n": "Campo de Marte", "uf": "SP", "x": 319.5, "y": 349.3}, "SBGL": {"n": "Galeão", "uf": "RJ", "x": 358.8, "y": 340.9}, "SBRJ": {"n": "Santos Dumont", "uf": "RJ", "x": 359.8, "y": 342.1}, "SBAF": {"n": "Afonsos", "uf": "RJ", "x": 357.3, "y": 341.6}, "SBSC": {"n": "Santa Cruz", "uf": "RJ", "x": 353.3, "y": 342.4}, "SBCF": {"n": "Confins", "uf": "MG", "x": 350.4, "y": 302.6}, "SBBH": {"n": "Pampulha", "uf": "MG", "x": 350.7, "y": 305.4}, "SBSV": {"n": "Salvador", "uf": "BA", "x": 410.8, "y": 221.8}, "SBRF": {"n": "Recife", "uf": "PE", "x": 455.3, "y": 164.8}, "SBFZ": {"n": "Fortaleza", "uf": "CE", "x": 413.5, "y": 112.6}, "SBNT": {"n": "Natal", "uf": "RN", "x": 451.5, "y": 138.1}, "SBSG": {"n": "São Gonçalo do Amarante", "uf": "RN", "x": 450.1, "y": 136.4}, "SBJP": {"n": "João Pessoa", "uf": "PB", "x": 455.0, "y": 153.0}, "SBMO": {"n": "Maceió", "uf": "AL", "x": 445.2, "y": 181.3}, "SBAR": {"n": "Aracaju", "uf": "SE", "x": 430.4, "y": 199.0}, "SBSL": {"n": "São Luís", "uf": "MA", "x": 347.3, "y": 98.2}, "SBTE": {"n": "Teresina", "uf": "PI", "x": 363.8, "y": 127.9}, "SBBE": {"n": "Belém", "uf": "PA", "x": 298.1, "y": 83.8}, "SBMQ": {"n": "Macapá", "uf": "AP", "x": 268.1, "y": 66.6}, "SBEG": {"n": "Manaus", "uf": "AM", "x": 164.0, "y": 103.7}, "SBMN": {"n": "Manaus Ponta Pelada", "uf": "AM", "x": 164.6, "y": 105.0}, "SBBV": {"n": "Boa Vista", "uf": "RR", "x": 156.6, "y": 33.0}, "SBPV": {"n": "Porto Velho", "uf": "RO", "x": 120.9, "y": 175.3}, "SBRB": {"n": "Rio Branco", "uf": "AC", "x": 73.0, "y": 185.6}, "SBCY": {"n": "Cuiabá", "uf": "MT", "x": 209.6, "y": 255.0}, "SBCG": {"n": "Campo Grande", "uf": "MS", "x": 226.4, "y": 312.8}, "SBGO": {"n": "Goiânia", "uf": "GO", "x": 289.6, "y": 266.8}, "SBPJ": {"n": "Palmas", "uf": "TO", "x": 299.5, "y": 190.7}, "SBCT": {"n": "Curitiba", "uf": "PR", "x": 290.0, "y": 373.6}, "SBBI": {"n": "Bacacheri", "uf": "PR", "x": 289.5, "y": 372.0}, "SBFL": {"n": "Florianópolis", "uf": "SC", "x": 297.3, "y": 399.2}, "SBPA": {"n": "Porto Alegre", "uf": "RS", "x": 267.0, "y": 427.1}, "SBCO": {"n": "Canoas", "uf": "RS", "x": 267.3, "y": 426.6}, "SBVT": {"n": "Vitória", "uf": "ES", "x": 393.1, "y": 310.3}, "SBCR": {"n": "Corumbá", "uf": "MS", "x": 195.8, "y": 297.2}, "SBFI": {"n": "Foz do Iguaçu", "uf": "PR", "x": 228.5, "y": 374.4}, "SBLO": {"n": "Londrina", "uf": "PR", "x": 267.4, "y": 347.2}, "SBMG": {"n": "Maringá", "uf": "PR", "x": 257.2, "y": 349.0}, "SBCA": {"n": "Cascavel", "uf": "PR", "x": 240.0, "y": 367.2}, "SBSM": {"n": "Santa Maria", "uf": "RS", "x": 237.8, "y": 423.7}, "SBPK": {"n": "Pelotas", "uf": "RS", "x": 253.5, "y": 447.8}, "SBUG": {"n": "Uruguaiana", "uf": "RS", "x": 198.9, "y": 424.6}, "SBBG": {"n": "Bagé", "uf": "RS", "x": 232.9, "y": 443.9}, "SBNF": {"n": "Navegantes", "uf": "SC", "x": 296.2, "y": 389.8}, "SBJV": {"n": "Joinville", "uf": "SC", "x": 294.4, "y": 381.8}, "SBCH": {"n": "Chapecó", "uf": "SC", "x": 249.7, "y": 392.8}, "SBLJ": {"n": "Lages", "uf": "SC", "x": 277.3, "y": 400.6}, "SBCX": {"n": "Caxias do Sul", "uf": "RS", "x": 266.6, "y": 417.6}, "SBPF": {"n": "Passo Fundo", "uf": "RS", "x": 253.5, "y": 406.1}, "SBUR": {"n": "Uberaba", "uf": "MG", "x": 304.1, "y": 304.3}, "SBUL": {"n": "Uberlândia", "uf": "MG", "x": 301.0, "y": 293.8}, "SBMK": {"n": "Montes Claros", "uf": "MG", "x": 352.2, "y": 267.7}, "SBIP": {"n": "Ipatinga", "uf": "MG", "x": 367.6, "y": 300.8}, "SBJF": {"n": "Juiz de Fora", "uf": "MG", "x": 357.1, "y": 328.7}, "SBBQ": {"n": "Barbacena", "uf": "MG", "x": 352.9, "y": 322.4}, "SBRP": {"n": "Ribeirão Preto", "uf": "SP", "x": 306.4, "y": 320.9}, "SBSJ": {"n": "São José dos Campos", "uf": "SP", "x": 328.5, "y": 346.0}, "SBSR": {"n": "São José do Rio Preto", "uf": "SP", "x": 287.4, "y": 317.0}, "SBBU": {"n": "Bauru", "uf": "SP", "x": 291.5, "y": 335.3}, "SBLN": {"n": "Lins", "uf": "SP", "x": 283.5, "y": 327.1}, "SBDN": {"n": "Presidente Prudente", "uf": "SP", "x": 264.1, "y": 333.4}, "SBGW": {"n": "Guaratinguetá", "uf": "SP", "x": 336.2, "y": 340.7}, "SBTA": {"n": "Taubaté", "uf": "SP", "x": 332.5, "y": 343.7}, "SBYS": {"n": "Campo Fontenelle", "uf": "SP", "x": 311.4, "y": 331.0}, "SBAU": {"n": "Araçatuba", "uf": "SP", "x": 275.5, "y": 320.9}, "SBSN": {"n": "Santarém", "uf": "PA", "x": 225.0, "y": 96.4}, "SBMA": {"n": "Marabá", "uf": "PA", "x": 290.5, "y": 131.6}, "SBHT": {"n": "Altamira", "uf": "PA", "x": 254.4, "y": 106.2}, "SBCJ": {"n": "Carajás", "uf": "PA", "x": 280.5, "y": 140.6}, "SBIH": {"n": "Itaituba", "uf": "PA", "x": 211.0, "y": 118.1}, "SBAA": {"n": "Conceição do Araguaia", "uf": "PA", "x": 281.6, "y": 157.7}, "SBIZ": {"n": "Imperatriz", "uf": "MA", "x": 310.0, "y": 133.6}, "SBPB": {"n": "Parnaíba", "uf": "PI", "x": 376.4, "y": 101.9}, "SBJU": {"n": "Juazeiro do Norte", "uf": "CE", "x": 404.9, "y": 153.8}, "SBPL": {"n": "Petrolina", "uf": "PE", "x": 389.8, "y": 179.5}, "SBFN": {"n": "Fernando de Noronha", "uf": "PE", "x": 484.3, "y": 113.4}, "SBKG": {"n": "Campina Grande", "uf": "PB", "x": 444.0, "y": 154.4}, "SBMS": {"n": "Mossoró", "uf": "RN", "x": 427.0, "y": 129.6}, "SBUF": {"n": "Paulo Afonso", "uf": "BA", "x": 416.7, "y": 180.0}, "SBVC": {"n": "Vitória da Conquista", "uf": "BA", "x": 386.5, "y": 245.5}, "SBIL": {"n": "Ilhéus", "uf": "BA", "x": 407.7, "y": 245.0}, "SBPS": {"n": "Porto Seguro", "uf": "BA", "x": 403.4, "y": 259.6}, "SBLE": {"n": "Lençóis", "uf": "BA", "x": 381.6, "y": 217.0}, "SBLP": {"n": "Bom Jesus da Lapa", "uf": "BA", "x": 356.9, "y": 226.3}, "SBTC": {"n": "Una", "uf": "BA", "x": 403.9, "y": 248.0}, "SBBW": {"n": "Barra do Garças", "uf": "MT", "x": 252.8, "y": 257.5}, "SBSO": {"n": "Sorriso", "uf": "MT", "x": 214.7, "y": 217.0}, "SBSI": {"n": "Sinop", "uf": "MT", "x": 215.7, "y": 209.8}, "SBAT": {"n": "Alta Floresta", "uf": "MT", "x": 209.8, "y": 185.6}, "SBCN": {"n": "Caldas Novas", "uf": "GO", "x": 296.6, "y": 279.8}, "SBAN": {"n": "Anápolis", "uf": "GO", "x": 292.9, "y": 262.0}, "SBPP": {"n": "Ponta Porã", "uf": "MS", "x": 214.5, "y": 337.8}, "SBDO": {"n": "Dourados", "uf": "MS", "x": 223.4, "y": 333.6}, "SBTG": {"n": "Três Lagoas", "uf": "MS", "x": 256.3, "y": 315.2}, "SBPN": {"n": "Porto Nacional", "uf": "TO", "x": 299.0, "y": 195.8}, "SBCZ": {"n": "Cruzeiro do Sul", "uf": "AC", "x": 16.6, "y": 158.4}, "SBTT": {"n": "Tabatinga", "uf": "AM", "x": 49.4, "y": 118.2}, "SBTF": {"n": "Tefé", "uf": "AM", "x": 109.9, "y": 107.8}, "SBUA": {"n": "São Gabriel da Cachoeira", "uf": "AM", "x": 83.6, "y": 69.0}, "SBOI": {"n": "Oiapoque", "uf": "AP", "x": 259.7, "y": 20.9}, "SBVH": {"n": "Vilhena", "uf": "RO", "x": 158.8, "y": 216.5}, "SBJI": {"n": "Ji-Paraná", "uf": "RO", "x": 143.2, "y": 197.6}, "SBCP": {"n": "Campos dos Goytacazes", "uf": "RJ", "x": 381.4, "y": 327.6}, "SBME": {"n": "Macaé", "uf": "RJ", "x": 375.9, "y": 335.3}, "SBCC": {"n": "Cachimbo", "uf": "PA", "x": 223.0, "y": 179.2}, "SBLS": {"n": "Lagoa Santa", "uf": "MG", "x": 351.3, "y": 303.1}, "SBAV": {"n": "Alcântara", "uf": "MA", "x": 345.5, "y": 95.7}};

// Terminal de carga → aeroporto (para o mapa). Ex.: PCAN-AN → SBAN, BACG → SBCG, CTLA/TCTL-GL → Galeão.
const TERMINAL_ICAO = { CTLA: 'SBGL', PAMASP: 'SBMT', PAMALS: 'SBLS', AFA: 'SBYS', CLA: 'SBAV', CPBV: 'SBCC', 'DACTA I': 'SBBR' };
const terminalParaIcao = (t) => {
  const v = String(t || '').toUpperCase().trim();
  if (!v) return '';
  if (TERMINAL_ICAO[v]) return TERMINAL_ICAO[v];
  const m = v.match(/^BA([A-Z]{2})$/) || v.match(/^[A-Z0-9]+\s*-\s*([A-Z]{2})$/);
  if (m && AEROPORTOS[`SB${m[1]}`]) return `SB${m[1]}`;
  return '';
};


/* Contorno dos países vizinhos, rios e lagos (Natural Earth), na mesma escala do mapa dos estados */
const MAPA_VB = {"x":-191,"y":-51,"w":912,"h":609};
const MAPA_VIZINHOS = ["M155.1 -42.5L153.7 -42.1L155.1 -43.3L156.1 -43.2L155.1 -42.5ZM120 -66.4L120.4 -64.8L119.2 -63.4L113.6 -64.6L115.8 -65.8L117.9 -64.8L119.5 -66.8L120 -66.4ZM104.2 -63.7L101.8 -64L103.1 -64.5L104.2 -63.7ZM153 -39.2L152.3 -39L152.2 -40.2L154 -41.6L154.6 -40.2L153 -39.2ZM164.4 -35.4L166.6 -32.5L166.3 -31.8L165 -31.1L164.2 -29.4L160.2 -26.7L158.6 -26.6L156.2 -23.2L157.6 -20.7L157.3 -19.3L160.8 -18.4L160.5 -16.8L156.3 -14L154.5 -14.2L151.3 -13.1L150.7 -11.9L151.5 -7.4L148.5 -4.1L156.8 5.2L157.3 8.5L154.1 11L153 12.8L149.7 13L146.6 15.7L139.6 18L136.6 17.3L133.2 19L132.5 23.1L131.5 24.1L130.2 24.1L125.9 19.9L123.7 20.5L118 20L116 17.7L111.5 17.5L109.1 15.9L108.8 16.4L110.5 19L115.6 24.2L115.7 28.7L118.1 35.1L117.7 37.2L125.3 38.3L125.2 40.5L124.4 41.6L118.1 44L115.8 48.8L114.7 49.7L112.6 49.8L109.8 52.2L106.3 53.3L101.2 58.9L100.2 58.9L100.6 57.1L99.2 55.5L94.4 57.8L91.6 58.2L84.9 52.5L81 38.5L76.3 33.7L73.5 33.7L73.8 32.5L79.8 26.2L75.8 20.8L73.5 13.1L73.9 3.9L76 0.5L76.8 -2.8L78 -4L77.9 -7L73.5 -8.3L66.4 -6.7L61 -7.2L57.2 -6L55.3 -6.3L47.1 -16.2L40.1 -17.9L35.6 -16.6L25.4 -17.2L23.1 -21.2L20.9 -21.8L20 -23.1L20.3 -28.4L21.3 -30.6L20.6 -33.4L17.8 -36.3L16.2 -42.1L14.3 -42.4L13.2 -43.9L9.6 -43.1L13.8 -50.3L15.4 -58.7L17.5 -62.8L20.3 -66.2L22.6 -67.2L25.9 -72.8L33.4 -75.2L31.4 -73.4L26 -71.6L27.4 -67.1L29.6 -65L28.6 -64.7L30.2 -60.7L29.4 -58.1L24.2 -50.6L25.7 -47.4L28.2 -44.8L28 -43.8L29.1 -41.7L30.8 -41.4L34.3 -42.7L36.1 -45L36.5 -49.3L34 -54.5L32.6 -56L30.7 -62.2L31.7 -62.8L31.6 -64.4L46 -69.3L47.5 -71L50.9 -70.5L50.8 -72.9L46.4 -72.3L45.4 -75.4L46.3 -78L48.6 -78.9L50.3 -77.4L51.4 -72.9L53 -70.5L57.5 -71L62.3 -70L67.2 -66.7L68.7 -63.4L68.4 -61.1L70.2 -58.7L92.2 -60.4L93.8 -59.7L94 -58.5L96.8 -55.9L105.1 -53.6L108.4 -54L116.1 -58.3L120.1 -58.2L121.3 -58.8L119.8 -59.5L115.3 -59.3L114.8 -60.4L124.1 -60.5L133.3 -61.8L138.6 -61.2L142.8 -61.7L137 -59.4L130.8 -59.2L133.5 -56.3L133.8 -55.2L132.8 -53.5L134.5 -54.2L134.5 -55.4L135 -55.2L137.7 -50.2L138.8 -51.4L139.6 -50.7L139.6 -52.6L140.5 -52.5L142.5 -51.2L144.5 -48.4L144.1 -50.6L145.8 -50.6L146.2 -51.5L149.4 -48.4L152.9 -47.5L155.4 -45.1L152.7 -42.7L150.2 -36L145.8 -36L149.5 -33.7L155.3 -35.9L159 -35.4L160.6 -36.3L164.4 -35.4Z","M241.4 472.1L236.6 479.8L232.2 483.3L223.7 486.4L214.8 484.5L208.1 486L205.6 484.5L201.1 483.3L197.4 480.6L189.3 480.6L183.1 474.1L182.7 471.8L183.6 465.4L185.2 464.8L186.7 462.8L185.5 456.9L186.4 454.2L185.6 450.3L187.9 446.6L187.4 444.2L189 441.5L189 438.9L190 437.5L189.3 434.3L191.9 429.9L192.3 429.5L193 430.3L196.9 430.6L198 428.9L201.3 428.5L210.5 436.5L210.9 440.1L213.2 439.6L215.6 437.4L220.6 442.6L222.2 442.5L223.8 443.9L227.3 445L231.6 449.5L236.9 451.9L238.8 456L244.3 460L239.6 465.3L239.6 471.1L241.4 472.1Z","M155.8 -66.9L155.3 -67.3L156.4 -68.1L158.5 -68.7L155.8 -66.9ZM152.9 -54.4L151 -53.7L142.5 -53.6L147.2 -56L147.4 -60L145.4 -61.4L152.1 -62.8L154 -62.9L152.6 -60.8L153.4 -56.7L152.9 -54.4Z","M232.3 2.9L228.9 7L229 13.4L230.1 18.5L234.3 24.1L234 25.8L231.8 29.5L231.9 33.4L229.5 37.7L228 39.1L226.5 39.3L225.8 37.9L224 37.8L222.8 36L218.1 37.9L214.1 38.3L211.5 36.9L209.4 40.1L212 42.7L211.4 44.9L202.8 42.8L196.9 32.6L195.9 26.7L191.9 26.5L191.9 25L189.7 23.1L187.4 19.2L187.1 17.1L189.6 11.2L188.8 9.4L189.2 8.6L191.1 7.3L195.8 6.6L197 4.6L195.7 3.2L197.3 0.9L198.7 -4.1L199.7 -4.7L208.3 -3.4L211.7 -2.3L212.2 -1.2L212 -3.5L213 -4.3L224.5 -4.7L230 -3.7L233.5 -2.5L233.6 -0.1L232.3 2.9Z","M151 -90.7L149.8 -91.3L149.9 -92.3L151.4 -93.1L151 -90.7ZM150.4 -88.7L149.8 -88.8L150.7 -89.4L150.4 -88.7Z","M49.1 118L48 119.2L45.9 118.8L44 117L39.4 117.3L37.4 119.4L27.3 121.3L21.4 124.6L17.4 128L15.2 128.7L14.1 134.8L11.1 140.4L12.3 144.8L5.1 150.1L4.5 152.2L5.5 154.9L2.7 155.7L2.3 157.9L5.5 160.6L4.9 162.4L6.4 164.1L7.5 167.4L9.7 169L10.4 171L14.2 175.1L14.2 176.6L11.5 180.1L16.1 180.1L21.1 181.3L23.5 185.3L23.4 187.2L34.3 186.8L42.4 180.5L41.3 185.1L41.2 199.3L42.5 198.6L45.3 200L49.1 198.4L53.5 198.6L63.9 217.2L63.1 219.5L60.5 221.8L60.5 229.2L59.4 231.4L61.8 237.2L60.2 238.4L60.1 239.7L56.1 244.7L55.9 246.8L58.3 250L55.4 254.9L57.8 261L62.1 263.3L59.9 264.9L60 266.9L55.2 272.3L53 273.6L54.3 277.3L50.4 279.6L50.9 283.1L49.5 285.7L46.5 287.1L43.8 287.3L33.2 279.4L32.5 276.3L30.9 274.7L24.2 271.2L20.1 267.7L5.5 261.6L-10.5 252.1L-15.5 246L-20.1 242.8L-24.3 236.8L-24.3 234.6L-25.3 233.6L-23.9 232.8L-23 229.4L-23.5 227.7L-30.6 215.4L-34.3 211.9L-35 207.2L-39.8 202.7L-41 197.2L-46.3 188.3L-52.9 170.6L-55.8 165.7L-60.1 161.2L-62.8 154.7L-67.2 148.4L-80.5 139.9L-80.8 137.7L-79.9 137L-78.1 137.3L-77.5 134.8L-80.8 129.2L-80.1 127.5L-82.8 123.2L-81.6 118L-76.5 112L-71 107.9L-69.3 113.7L-70.8 115.3L-73 115.3L-72.9 117.2L-71.4 117.7L-72.8 120.4L-71.7 120.8L-68.9 118.8L-64.9 120.9L-63.1 120.7L-61.7 121.7L-61.5 123.3L-59.5 126.3L-56.1 126.8L-54.7 125.5L-54.6 123.8L-52.1 121.9L-52 119.1L-49 112.5L-48.1 108L-46.7 109.1L-45.9 108.8L-46.2 107.4L-42.5 103L-28.8 98L-21.9 92.8L-15.9 85.6L-14 78.3L-12.2 78.6L-12.3 74.3L-16.6 68.7L-13.2 68.9L-11.9 67.7L-7 69.6L-4.9 71.7L-2.6 74.2L-0.6 78.8L6.2 82.2L7.8 84.6L8.1 87.5L11.6 89.2L12.4 92.2L12.1 94.5L14.6 95.9L18.2 95.4L20.9 96.3L22.9 96L25.7 95.1L28.3 93L32.5 95.2L37.4 93.7L47.6 99.1L47.8 100.2L40.1 112.6L42.5 113.6L44.7 113L49.1 118Z","M185.9 309.2L189.8 319.2L188.4 325.1L188.3 332.5L191 332.4L192.8 333.4L200.1 334.4L203.6 334L205.8 332.1L208.1 334.4L212.7 334.9L215.4 339.3L215 341.8L217.7 354.6L221.6 355.2L226.9 352.9L231.3 355.8L230.5 356.7L230.9 358.9L229.1 368.7L227.1 372.4L226.8 379.3L225.4 385.6L221 390.4L217.6 391.3L214.3 396.2L209.1 395.1L205.9 397.8L204 396.8L198.1 396.8L185.8 394.5L180.8 395L180.6 392.8L184 389.5L185.5 386.8L185.4 383.8L186.5 381.4L189.1 379.3L190.6 375.6L192.8 373.6L191.9 371.1L188.3 367.8L183.5 366.7L174 361.9L165.8 356.3L158.8 354.8L152.6 352.3L150.6 349.9L143.7 345.4L138.9 338.6L133.9 334L138.2 320L138.2 313.9L142.4 307.9L144.2 302.9L164.5 298.8L175.2 298.6L185.7 305L185.9 309.2Z","M-36.8 -36.7L-38 -34.8L-34.8 -28.5L-36.5 -26.8L-36.6 -25.3L-38.7 -23.6L-39.3 -23.3L-41.3 -25.2L-41.1 -23.2L-42.9 -19.6L-46 -23.3L-49 -29.5L-47.4 -29.9L-47.3 -31.8L-45.7 -33.4L-41.3 -30.4L-44.2 -32.7L-45.3 -34.8L-46.7 -33.6L-48.7 -34.9L-48.8 -33.1L-50.1 -36.3L-56.7 -40.8L-61.6 -40.4L-63.7 -39L-65.1 -36.5L-64.4 -35.9L-72.6 -31.4L-72.6 -29.7L-68.1 -24.8L-67.4 -22.8L-70.6 -21.9L-72.3 -20.1L-75 -19.5L-77.1 -19.4L-77.7 -20.1L-79.6 -27.6L-80.7 -27.1L-81.4 -24.3L-82 -24.3L-84.7 -25.4L-87.3 -30.4L-90.2 -31.4L-92.3 -31.1L-93.2 -32.5L-98.3 -32.7L-100.5 -31.8L-100.6 -29.7L-102.4 -32.8L-100.4 -34.2L-101.1 -37.7L-98.9 -39.8L-101.3 -41.5L-101.3 -46.2L-99.8 -47.9L-97.9 -46.9L-97 -47.7L-94.8 -45.9L-94.4 -43.3L-92.6 -43.1L-93.3 -41.2L-91.4 -40L-87.9 -40.3L-89.2 -42.5L-85.2 -38.7L-83 -38.2L-77 -39.4L-73.6 -41.8L-68.8 -43.3L-62.4 -48L-57 -47.2L-54.9 -45.9L-49.9 -45.7L-45 -43.6L-36.8 -36.7ZM-54.5 -32.1L-54.7 -31.6L-55.3 -32.7L-55.2 -34L-54.3 -34.3L-53.8 -33L-54.5 -32.1ZM-85.9 -20.8L-88.7 -22.2L-88.3 -23.9L-87.3 -24.3L-86.9 -21.9L-85.9 -20.8ZM-93.2 -45.4L-93.3 -44.8L-94.2 -45.8L-93.2 -45.4ZM-56.4 -31.8L-56.9 -31.3L-56.8 -32.3L-56.4 -31.8Z","M-103.9 -112.7L-105.3 -110.5L-106 -111.6L-106.9 -110.7L-105.5 -109.8L-104.2 -104.9L-106.8 -100.8L-108.6 -92.7L-108 -81.7L-108.9 -81.5L-109.3 -82.3L-108.9 -85.4L-110.8 -82.8L-109.6 -80.2L-109.9 -77.1L-110.9 -77.5L-111.7 -75.1L-110.2 -74.7L-109.6 -72.5L-112.1 -68.4L-110.9 -64.9L-109.5 -63.8L-110.3 -62.2L-112.7 -61.6L-115.6 -62.2L-117.7 -64.5L-121.8 -65.4L-124.2 -64.2L-132 -67.1L-133.9 -65.5L-136.4 -68.8L-142.3 -73.7L-145.6 -78.7L-156.2 -87.7L-155.2 -89.3L-152.9 -87.8L-148 -89.4L-147.5 -91.5L-145.1 -92.6L-145.3 -98L-140.7 -98L-137.3 -101.4L-136.7 -100.4L-133.7 -99.1L-133.2 -100.6L-127.3 -104.9L-127.1 -107.1L-125.7 -108.1L-125.1 -109.8L-123.6 -110.5L-119.9 -108.4L-112.1 -110.3L-108.3 -112.5L-103.9 -112.7Z","M69.5 -78.5L68.9 -77.2L67.6 -80.4L69.3 -79.6L69.5 -78.5Z","M49.8 -82.2L47.9 -83.4L48.2 -84.2L49.8 -82.2Z","M63.1 -77.5L60.3 -78.5L58.5 -80.4L58.4 -81.4L63.1 -77.5Z","M-103.9 -112.7L-108.3 -112.5L-109.4 -111.3L-118.9 -108.5L-121.1 -108.7L-123.6 -110.5L-125.1 -109.8L-125.7 -108.1L-127.1 -107.1L-127.3 -104.9L-133.2 -100.6L-133.7 -99.1L-136.7 -100.4L-137.3 -101.4L-140.7 -98L-145.6 -97.8L-145.1 -92.6L-147 -92L-148 -89.4L-149.1 -88.7L-152.4 -88.5L-152.3 -89.8L-153.2 -90.3L-154.1 -93L-157.9 -93.6L-157 -94.2L-157.5 -95L-156.7 -98.5L-157.7 -99.5L-159.9 -99.4L-161.8 -100.7L-165.6 -99L-166 -100.5L-168.2 -101.2L-172.3 -104.8L-175.8 -105.8L-173.6 -108.1L-174.2 -111.2L-173.3 -113.7L-162.7 -121.5L-161.5 -121.2L-158.6 -123.4L-156.6 -123.7L-154.1 -122.3L-151.7 -122.8L-147.3 -121.9L-141 -122.2L-136.1 -124.2L-136.7 -125.1L-130.9 -123.6L-124.9 -124.7L-120.1 -122.4L-118.6 -122.8L-119.7 -123.3L-116.7 -122.7L-111 -118L-114.6 -118.9L-114.7 -117.6L-112.8 -117.5L-110.9 -115.4L-108.9 -116L-107.8 -115.5L-109.5 -117.2L-106.3 -115.7L-105.4 -113.8L-103.9 -112.7Z","M156 4.8L148.5 -4.1L151.5 -7.4L150.7 -11.9L151.3 -13.1L154.5 -14.2L156.3 -14L160.5 -16.8L160.8 -18.4L157.3 -19.3L157.6 -20.7L156.2 -23.2L158.6 -26.6L160.2 -26.7L164.2 -29.4L165 -31.1L166.3 -31.8L166.6 -32.5L164.4 -35.4L166.5 -33.3L168.5 -33.2L173.9 -29.7L178.4 -25.6L182.3 -20.7L182.2 -17.3L180 -9.5L183 -15L184.3 -15.3L188 -14.2L193.1 -8.8L196.7 -6.9L197.4 -3.4L197.1 0.6L195.7 3.2L196.9 4.9L195.5 7L191.1 7.3L189.2 8.6L188.8 9.4L189.6 11.2L187.1 18L189.7 23.1L191.9 25L191.9 26.5L195.9 26.7L197.1 33L202.8 42.8L205.4 43.9L201.3 44.6L198 43L195.7 43.6L193.1 46.5L188 47.4L187.4 49L183.8 48.2L183.2 49.4L181.9 49.9L181.8 51.8L179.8 51.8L178.7 52.7L173.5 50.7L167.6 44.7L167.4 39.9L165.9 38.8L164.7 34.9L164.9 31.3L166.6 27L166.3 24.2L168.3 22.8L169.8 20L167.6 16.5L168 14.6L166.5 13.5L162.9 12.8L164.2 10.3L164.7 6.2L163 4.3L156 4.8Z","M144.7 -76.9L143.9 -76.9L144.7 -79L146 -79.5L145.7 -77.4L144.7 -76.9Z","M227 39.3L229.5 37.7L231.9 33.4L231.8 29.5L234 25.8L234.3 24.1L230.1 18.5L228.7 8.2L230.3 4.9L233.2 2.3L235.1 -2L240.5 0.4L246.9 2.1L254 7.9L253.6 9.9L254.8 8.8L256.7 10.6L257.8 13L257.3 15L258.7 11.6L259.3 11.6L261.4 18.5L260 19.3L253.5 29L249.2 38.8L245.6 41L243.1 40.7L241.9 39.1L239.8 40.2L236.8 38.9L232.7 41.8L227 39.3Z","M-175.8 -105.8L-172.3 -104.8L-168.2 -101.2L-166 -100.5L-165.6 -99L-161.8 -100.7L-159.9 -99.4L-156.9 -98.9L-157.5 -95L-156.9 -94.6L-158.2 -93.4L-157.9 -92.2L-159.2 -91L-162.1 -90.8L-168 -92.2L-166 -91L-174.8 -94.5L-180.9 -95.5L-184.3 -97.6L-183.8 -99.7L-177.9 -103.7L-178.3 -105.5L-175.8 -105.8Z","M-12.6 68.5L-16.6 68.7L-12.3 74.3L-12.2 78.6L-14 78.3L-15.9 85.6L-21.9 92.8L-28.8 98L-42.5 103L-46.2 107.4L-45.9 108.8L-46.7 109.1L-48.1 108L-49 112.5L-52 119.1L-52.1 121.9L-54.6 123.8L-54.7 125.5L-56.1 126.8L-59.5 126.3L-61.5 123.3L-61.7 121.7L-63.1 120.7L-64.9 120.9L-68.9 118.8L-71.7 120.8L-72.8 120.4L-71.4 117.7L-72.9 117.2L-73 115.3L-70.8 115.3L-69.3 113.7L-71 107.9L-66.8 105.1L-64.1 98.1L-65.5 92L-66.4 97.8L-67.6 97.9L-67.3 95.4L-70.6 99.7L-78.1 94.4L-78.4 93.5L-76.2 92.1L-76.1 90.4L-76.9 86.8L-76.6 83.8L-77.7 80.2L-77 78.9L-73.7 77.4L-72.6 74.2L-70.5 74.7L-71.7 74.2L-72.8 71.6L-67.8 65.3L-68.3 57.8L-67.7 57.2L-64.3 55.4L-62.8 55.5L-54.5 52.7L-53.7 51.7L-54.1 49.7L-46.2 55.6L-42.1 57.3L-40.6 57.2L-40 58.5L-37.9 59.6L-37.1 62.5L-30.5 64.2L-26.6 64.4L-25.8 64.1L-25.4 62.3L-24.1 61.9L-18.3 66.1L-12.6 68.5ZM-68.8 102.9L-70.4 103.1L-69.9 100.2L-68.2 99.2L-66.2 99.9L-68.3 101.4L-68.8 102.9ZM-54.6 52.2L-55.6 51.7L-54.5 50.9L-54.6 52.2ZM-187.1 76.5L-189.5 75.3L-189.4 74.2L-186.3 73L-185.4 73.7L-185.4 75.1L-187.1 76.5ZM-176.5 78.1L-177.9 78.6L-178.7 77.9L-176.5 75.9L-174.9 75.5L-175 76.6L-176.5 78.1ZM-199.7 72.7L-201.9 72.5L-202.3 70.6L-200.1 70.3L-199.4 71.1L-199.7 72.7ZM-188.1 83.3L-189.2 82.8L-188.7 81.9L-187.6 82.7L-188.1 83.3ZM-198 66.9L-196.8 69.9L-194.5 72.2L-194.3 74.3L-192.5 76.2L-193.7 78.5L-196.3 79.4L-199.1 79.4L-200.6 77.5L-196.2 73.9L-199.1 70.7L-199.8 67.5L-201.7 67.2L-199 65.7L-198 66.9ZM-189.9 71.2L-192.6 71.2L-193.3 70.5L-192.3 69.1L-189.6 70.5L-189.9 71.2Z","M-97 -47.7L-97.9 -46.9L-99.8 -47.9L-101.3 -46.2L-101.3 -41.5L-98.9 -39.8L-101.1 -37.7L-100.4 -34.2L-102.4 -32.8L-100.6 -29.7L-103.5 -33L-103.9 -35.9L-105.4 -36.8L-107.5 -37.3L-105.5 -34.9L-105.4 -33.7L-109.1 -34.6L-110.6 -36.2L-109.2 -38.4L-109.4 -41.2L-110.6 -42.6L-116.2 -46.3L-120.4 -47.6L-121.3 -48.6L-121.1 -50.3L-121.9 -51.6L-125.5 -54.2L-128.3 -55.9L-127.1 -53L-124.8 -52L-123.9 -50.7L-126.6 -47.8L-128.9 -50.5L-132.5 -51.6L-135.1 -56.3L-132.9 -60.4L-133 -61.7L-135.8 -63.6L-132 -67.1L-124.2 -64.2L-121.8 -65.4L-117.7 -64.5L-115.6 -62.2L-112.7 -61.6L-110.3 -62.2L-109.5 -63.8L-106.1 -56.6L-99.5 -48.8L-97 -47.7Z","M33.4 -75.2L25.9 -72.8L22.6 -67.2L20.3 -66.2L17.5 -62.8L15.4 -58.7L13.8 -50.3L9.6 -43.1L13.2 -43.9L14.3 -42.4L16.2 -42.1L17.8 -36.3L20.6 -33.4L21.3 -30.6L20.3 -28.4L20 -23.1L20.9 -21.8L23.1 -21.2L25.4 -17.2L35.6 -16.6L40.1 -17.9L47.1 -16.2L55.3 -6.3L57.2 -6L61 -7.2L66.4 -6.7L73.5 -8.3L77.9 -7L78 -4L76.8 -2.8L76 0.5L73.9 3.9L73.5 13.1L75.8 20.8L79.8 26.2L73.8 32.5L73.5 33.7L76.3 33.7L81 38.5L84.8 50.9L84.9 52.5L82.5 53L82.4 47.8L78.8 41.8L77 42.3L74 45.7L72.6 46.2L69.6 43.4L68.9 45L69.8 46.6L56.5 46.5L54 45.9L50.4 46.7L50.4 54.5L56.6 54.6L58.4 56.8L58.5 59.5L57 59.7L54.8 58.4L48 60.3L47.9 68.9L52.9 73.3L53.2 76.4L55.6 81.5L49.1 118L44.7 113L42.5 113.6L40.1 112.6L47.8 100.2L47.6 99.1L37.4 93.7L32.5 95.2L28.3 93L25.7 95.1L22.9 96L20.9 96.3L18.2 95.4L14.6 95.9L12.1 94.5L12.4 92.2L11.6 89.2L8.1 87.5L7.8 84.6L6.2 82.2L-0.6 78.8L-2.6 74.2L-7 69.6L-8.7 69.5L-10.9 67.8L-12.6 68.5L-18.3 66.1L-24.1 61.9L-25.4 62.3L-25.8 64.1L-26.6 64.4L-30.5 64.2L-37.1 62.5L-37.9 59.6L-40 58.5L-40.6 57.2L-42.1 57.3L-47.7 54.7L-52 51.8L-56 47.7L-55.2 46.2L-53.3 45L-50.8 45.9L-50.5 44.1L-51.4 42.5L-50.9 38.9L-48.9 37.4L-44.8 37.1L-42.6 34.5L-41.9 34.6L-40.2 32.7L-40.5 30.7L-39 30.3L-37.3 27.1L-36.6 27L-33.4 20.2L-34.4 20.9L-35.5 20.5L-35.7 18.5L-36.7 19.9L-37.5 18.5L-37.2 16.2L-38.5 16.7L-36.6 14.4L-35.8 10.5L-36.8 3.3L-38.7 0.8L-35.4 -2.2L-38 -6.9L-38 -8.2L-37.1 -8.1L-36.8 -11.7L-37.6 -13.1L-38.6 -13.1L-42.9 -19.6L-41.1 -23.2L-41.3 -25.2L-39.3 -23.3L-38.7 -23.6L-36.6 -25.3L-36.5 -26.8L-34.8 -28.5L-38 -34.8L-37 -36.5L-30.8 -29.9L-31.6 -28.5L-30 -28L-29.9 -32.5L-31.6 -35.7L-24.1 -40.7L-21.2 -45.2L-16.7 -46.2L-16.3 -47.3L-17.2 -49.6L-15.5 -55.3L-17.5 -54.5L-15.7 -56.7L-14.5 -60.1L-7.5 -66.1L-1.6 -64.8L-3.4 -64L-3.7 -63.2L-2.4 -62L0.6 -68.7L10.3 -68.3L17.1 -73.3L22.3 -75.5L23.9 -79.1L28.8 -81.8L31.3 -82L34 -80.8L35.5 -77.4L33.4 -75.2ZM-45.4 36.7L-46.3 36.5L-46.2 35.4L-45.4 36.7Z","M-53.4 471L-55.6 471.1L-54.3 470.1L-53.4 471ZM43.8 287.3L46.5 287.1L49.5 285.7L50.9 283.1L50.4 279.6L54.3 277.3L56.6 282.5L59.2 283.8L58.6 284.9L60.6 294.8L66.5 300.4L63.8 303.8L65.3 306.8L64.9 307.7L63.1 308.3L63.9 310.9L63.1 312.2L66.2 314.7L65.3 315.8L65.4 318L66.8 318.6L69.6 322.8L69.7 326.6L73.2 337.1L73.2 341.1L76.7 341.9L81.2 341.1L83.3 343.2L79.3 355.6L68.9 359.9L65.3 364.2L67.4 368.3L66.1 369.2L65 372.2L67.1 381L65.2 383.4L65 384.8L68.1 389.7L68.1 390.9L65 392.9L62 393L58.3 402.3L52.7 408.2L50.7 416.4L48.4 419.1L49.5 424.4L49.1 428.1L50.5 429.3L49.2 431.5L46.9 431.5L44.6 438L45.1 439.5L44.1 440.6L42.6 441L41.9 446L43.4 449.3L45.7 450.7L44.4 452.2L44.9 454.4L46.7 456.9L47.3 460.9L48.4 461.8L47.6 463.5L47.7 465.6L48.4 466.5L50.7 466.6L49.9 472L50.4 477.9L48.1 478.8L45.3 484L44.1 489L42.2 490.2L43.9 493.5L44 499.9L40.3 502.6L40 503.9L36.4 505.5L34.8 509.3L35.7 512.6L34.8 514.8L35.5 516.5L35.1 520.4L36.8 523.7L37.4 528.6L38.8 529.7L37.6 532.1L32.4 534.4L32.2 538.6L30.8 542.4L28.7 542.8L29.4 547.5L27.6 549.3L29 551.2L27.7 552.5L26.2 556.7L26.9 557.9L26.5 567L28.4 571.8L27.1 573L25.2 573L24.2 574.2L24.9 576.9L23.8 578.1L24.3 584L28 585.2L28.4 586.1L26.6 587.4L26.6 588.5L28.4 590.3L28.5 591.7L27.9 592.2L29.2 594.3L27.7 596.5L27.6 599.8L34.6 600.5L35.2 601.9L34 604.3L24.7 604.5L25 606.1L30.2 607L33 610L33 611.2L31.2 613.3L28.4 614.1L28.4 617.3L29.7 618.6L26.9 621.1L28.2 623L29 627L26.2 629.2L26.6 633.6L25 634.1L21.5 637.1L19.5 641.7L19.6 642.9L21.7 644.5L22.1 645.9L21.4 647.6L18.4 649.4L18.4 652.7L13.5 655.4L12.2 657.4L12.3 658.8L8.5 659L7.2 662.2L8.4 664.7L7.7 666.1L8.1 668.7L9.4 670L12.1 676.1L19.6 674.5L21.5 675.4L22.3 678.1L21.1 680.3L21.9 682.8L20.7 685.7L26 689.8L25.8 690.8L49.1 691.3L66.5 694.7L66.7 695.5L57.5 693.7L55.1 694.4L53.1 696.8L39.4 700.4L37.3 707.7L37.1 712.5L33.6 713.8L23.4 710.8L21.1 708.9L20.7 707.4L21.9 706.2L26.2 706L27.2 706.6L27.4 708L26.7 709.5L27.9 709L28.5 706L33.7 703.6L35.2 701.9L34.4 700.9L32.6 700.4L22.2 704.8L19.8 706.7L19.1 708.7L13.3 706.1L14.8 704.7L15.2 701.7L17.1 700.3L20.2 701L24.1 699L27.8 699.4L31.1 698.5L22.9 697.4L20.4 698.7L19.6 697.9L17.2 697.6L16.2 699.8L13.6 701.9L13.6 703.5L12.5 704.1L10 703.9L6.4 701.2L11.1 699.7L13.1 697.6L12.5 697L11.8 697L11 698.7L9.5 698.3L7.1 699.4L2.1 698.9L1.9 696L0.5 695.8L-0.8 692.5L4.2 694L5.7 693.6L6 692.1L7.7 693L10.9 693.1L16.3 690.6L17.4 691L18.9 693.6L17.2 695.5L18.1 695.7L19.4 694.3L18.2 691.3L19.7 689.4L19.2 687.7L16.6 686.1L11.9 684.7L17.9 687.5L18.7 688L18.5 688.8L14.7 689.5L9.4 692L7.9 691.7L5.2 688.7L2.6 688.6L0 687.4L1.5 686.2L3.1 686.6L3 682.4L-7.2 679.9L-10.4 675.4L-5.6 675.1L-5.2 674.6L-6.7 672.8L-5.2 671.5L-1.9 673.1L0.7 677L4.5 678.5L4.3 677.2L5.3 675.6L6.7 675L5.8 674L6.3 673.1L2.5 677.1L-0 674.5L0.2 673L2.9 673.3L-2.6 671.4L-5 669.5L-1.6 666.9L2.8 667.1L-1.5 664.6L-1.1 662.4L1.1 661.9L4.2 662.5L1.2 660.4L2.1 656.3L3 655.4L1.9 655.5L-0.3 661.2L-2 660L-1.7 650.3L2.2 648.9L0.3 648.3L-1.7 649.1L-3.2 648.8L-4.4 646.5L-4.5 643.2L4 643.7L7.7 645.6L9.3 644.9L6.8 643.1L5.6 639.1L3 642.3L-0.3 642.8L-1.8 642.5L-2.1 641.2L-5.3 639.6L-3.9 638L-0.5 639.3L0.7 638.3L-3.3 636.4L0.4 633.4L-0.1 632.2L0.5 630.9L-1.3 628.7L-3 628.4L-3.6 629.8L-9.4 628.1L-9.9 626.7L-9.1 625.3L-15.6 627.6L-13.8 629.6L-14.3 630.4L-16.7 629.6L-17.5 627.7L-16.9 626.5L-8.4 621.1L-10.2 619.3L-10.1 617.7L0.4 616.4L1.3 615.3L0.9 613.2L2.8 612.1L4.3 612.6L1.6 618.6L2.1 619.9L1.3 620.8L-2.3 621.8L1.2 621.9L2.7 621.1L3.7 617.4L5.4 617L5.7 620.1L4.5 623.7L2.9 625.6L4.1 626L6.2 622.8L7 618L7 616.5L5.1 615.6L4.8 614.7L5.4 613L7.5 613L10.8 611.3L14.6 612.6L11.3 610.3L8.7 610.1L9.2 608.4L9.7 606.9L13 606.2L16.9 604L17.6 602.3L17.8 600.4L10.8 597.2L11.3 594L13.1 593.5L13.9 590.8L12.7 588.7L13 587.1L14.6 585.7L15.3 583.8L16.7 583.7L15.6 579.2L16.5 577.3L18.1 577.3L16.5 574.3L18.1 573.6L20.5 576.4L20.7 575.8L19.7 571L16.9 571.1L15.9 570.1L17.8 568.1L21.3 567L21.8 565.2L19.2 567.5L14.4 565.4L11.1 568.6L5.4 568.1L6.7 566.2L4 564.6L2.5 558.9L6.1 546.8L9.1 544.7L11.3 537.9L7.8 529.3L8.5 523.7L6.2 519.6L6.9 517L6.2 515.3L6.9 513.5L9.5 513.9L11.4 513.2L12.5 507.5L13.8 506.9L15.3 503.9L16.4 498.9L18.7 496.3L18.2 494.2L22.9 488.4L24.8 482.6L25.4 477.2L27.4 473L29.4 471L29.7 469.4L28.5 464.3L30.2 462.8L31.8 459.1L32.2 455.8L31.1 453.7L28.9 436.3L29.3 431.2L32.4 428.9L33.4 423L33.3 420.5L31.5 417.6L31 414.3L33.5 411.3L34.9 407.7L36 401L37.9 398.3L38.3 393.4L41.2 383.2L41.3 379.1L40.4 376.6L43.4 370.2L42 362.9L42.8 353.8L44.1 350L41.8 347.6L41.8 346.3L42.1 343.9L43.4 343.6L44.8 341.4L47.6 325.1L46.4 315.9L46.9 303.7L45.5 298.4L44.5 288L43.8 287.3ZM4.9 587.3L0.9 587.5L-2.2 586L-0.1 581.7L0.3 574.4L1.6 571.9L1.9 568.7L7.7 570L9 573.5L8.8 574.5L7.7 575L8.4 576.8L4.7 578.2L8.8 582.4L7.6 584.1L5.2 585.1L4.9 587.3ZM5.4 599.9L2.5 601.1L2.3 602.3L4.3 605.3L5.5 608.6L5.2 610.4L4 611.3L1.2 611.1L1.2 609.6L-4.9 603L-3.3 602.2L-3.5 600.9L1.2 599.9L1.3 597.4L2.4 596.9L3.5 596.8L5.7 598.5L5.4 599.9ZM-5.5 590.5L-7.1 590.7L-7.5 590L-6.4 589.6L-5.5 590.5ZM4.5 593.1L4.7 593.7L2.8 594.3L0.6 593.7L0.7 593.1L4 592.6L4.5 593.1Z","M54.3 277.3L53 273.6L55.2 272.3L60 266.9L59.9 264.9L62.1 263.3L57.8 261L55.4 254.9L58.3 250L55.9 246.8L56.1 244.7L60.1 239.7L60.2 238.4L61.8 237.2L59.4 231.4L60.5 229.2L60.5 221.8L63.1 219.5L63.9 217.2L53.5 198.6L62 199.3L63.4 200.7L64.6 200.5L68.2 198.9L71 195.6L75.1 195.4L78.6 191.9L82.2 190.4L88.4 186L95.9 184.6L100.2 184.8L102 183.7L103 185.7L103.2 189L101.4 193.3L102.9 199.5L102.1 202.2L104.6 207L104.5 208.2L105.6 208.1L106.7 210.9L112.3 214.2L113.3 216.5L118.9 217.6L121.8 216.9L125.8 219.4L129 219.2L129.6 220.9L132.5 223.2L140.1 225.1L143.9 229.5L152.1 229.1L158.7 232.7L159.9 235.4L159.1 237.4L161.1 242.6L161.4 248.3L157.8 248.4L161.8 253L162.6 262.4L181.5 263.1L183.8 262.6L183.7 265.1L182.3 267.6L183.2 274L187.9 277.3L189.7 277.3L192.6 284.7L193.6 285.8L192.7 286.6L190.3 294.2L190.9 294.2L191.1 295.7L190.1 296.2L186.3 304.1L189.4 306.9L186.7 309L185.9 309.2L185.7 305L175.2 298.6L164.5 298.8L144.2 302.9L142.4 307.9L138.2 313.9L138.2 320L133.9 334L131.7 331.2L119.9 331.3L118.5 332.1L114.5 341.1L111.2 333.9L106.7 332.5L97.7 332.4L92.5 328.8L90.8 332.6L86.8 333.8L85.8 336.1L83 337.8L81.2 341.1L75.2 341.9L73.2 341.1L73.2 337.1L69.7 326.6L69.6 322.8L66.8 318.6L65.4 318L65.3 315.8L66.2 314.7L63.1 312.2L63.9 310.9L63.1 308.3L64.9 307.7L65.3 306.8L63.8 303.8L66.4 300.1L60.6 294.8L58.6 284.9L59.2 283.8L56.6 282.5L54.3 277.3Z","M170.5 -89.8L169.1 -90L168.7 -92.4L171.2 -90.6L170.5 -89.8Z","M192.3 429.5L189.3 434.3L190 437.5L189 438.9L189 441.5L187.4 444.2L187.9 446.6L185.6 450.3L186.4 454.2L185.2 458L185.8 462.7L184.9 464.1L182.9 464.5L181.5 471.2L183.3 477.5L181.7 478.8L184.5 483.4L193 487.4L197.4 491.5L197.5 493.3L195.3 495.9L195 498L196.3 500.9L198.5 502.8L202.7 503.9L203.2 508L202.5 510.7L198.4 516.6L194.8 520.1L193 524.2L185.7 528.4L166.6 533.3L151.7 535.1L143.2 534.7L137.5 532.8L137 533.4L137.9 535.1L138 538.1L140.8 539.7L139.3 539.8L140.5 540.7L139.9 545.1L138.1 545.9L136.8 549.6L136.8 552.7L138.6 555.3L136.8 557.9L130.3 560.5L122.6 561.1L108.3 557L108.9 556.3L108.1 556L105.8 556.9L104.8 560.5L106.4 566L106 570.8L106.8 572.4L112 574.3L111.6 576.2L113.3 576.4L117.1 575.9L117.5 574.4L115.6 573.8L120.6 572.6L122.5 574.6L122.7 579.6L121.8 580.9L117.8 581.8L116.7 581.5L114.5 578.1L112.6 577.4L107 579.2L106.3 580.3L114.5 582.8L108.5 585.5L103.7 590.1L103.1 592.7L103.9 595.8L103 597.1L103.3 599.5L102.5 600.9L99.1 603.1L98.5 604.8L99.7 605.7L99.2 607.3L92.9 606.8L88.3 609.4L84.1 610.3L76.5 619.8L77.6 624.5L86 631.3L96.7 633.1L98.1 635.3L97.7 638L96.4 639.6L92.4 641.1L95.8 641.1L97.2 642.5L90.5 647.3L81.9 651.4L78 654.6L75.5 658.2L74.4 665.5L72.9 667L68.9 668.4L66.2 666.9L64.1 664.2L64.2 666.4L60.5 667.2L64.9 667.3L67 669.1L61 671.8L59.2 674.2L58.5 677.6L56.1 679.5L57.9 679.1L59.5 682.8L59.6 685.8L54.9 686.2L60.7 687.3L67.3 694.9L66.7 695.5L66.5 694.7L49.1 691.3L25.8 690.8L26 689.8L20.7 685.7L21.9 682.8L21.1 680.3L22.3 678.1L21.5 675.4L19.6 674.5L12.1 676.1L9.4 670L8.1 668.7L7.7 666.1L8.4 664.7L7.2 662.2L8.5 659L12.3 658.8L12.2 657.4L13.5 655.4L18.4 652.7L18.4 649.4L21.4 647.6L22.1 645.9L21.7 644.5L19.6 642.9L19.5 641.7L21.5 637.1L25 634.1L26.6 633.6L26.2 629.2L29 627L28.2 623L26.9 621.1L29.7 618.6L28.4 617.3L28.4 614.1L31.2 613.3L33 611.2L33 610L30.2 607L25 606.1L24.7 604.5L34 604.3L35.2 601.9L34.6 600.5L27.6 599.8L27.7 596.5L29.2 594.3L27.9 592.2L28.5 591.7L28.4 590.3L26.6 588.5L26.6 587.4L28.4 586.1L28 585.2L24.9 584.4L23.8 583.1L23.8 578.1L24.9 576.9L24.2 574.2L25.2 573L27.1 573L28.4 571.8L26.5 567L26.9 557.9L26.3 555.5L27.7 552.5L28.9 551.8L27.6 549.3L29.4 547.5L28.7 542.8L30.8 542.4L32.2 538.6L32.4 534.4L37.6 532.1L38.7 530.5L38.8 529.7L37.4 528.6L36.8 523.7L35.1 520.4L35.5 516.5L34.8 514.8L35.7 512.6L34.8 509.3L36.4 505.5L40 503.9L40.3 502.6L44 499.9L43.9 493.5L42.2 490.2L44.1 489L45.3 484L48.1 478.8L50.4 477.9L49.9 472L50.7 466.6L48.4 466.5L47.7 465.6L47.6 463.5L48.4 461.8L47.3 460.9L46.7 456.9L44.9 454.4L44.4 452.2L45.7 450.7L43.4 449.3L41.9 446L42.2 443L42.6 441L44.1 440.6L45.1 439.5L44.6 438L46.7 431.8L49.2 431.5L50.5 429.3L49.1 428.1L49.5 424.4L48.4 419.1L50.7 416.4L52.7 408.2L58.3 402.3L62 393L65 392.9L68.1 390.9L68.1 389.7L65 384.8L65.2 383.4L67.1 381L64.9 373L65.6 370L67.4 368.3L65.3 365.3L66 362.8L68.9 359.9L79.3 355.6L83.3 343.2L81.2 341.1L83 337.8L85.8 336.1L86.8 333.8L90.8 332.6L92.5 328.8L97.7 332.4L106.7 332.5L111.2 333.9L114.5 341.1L115.1 338.4L119.1 331.6L131.6 331.2L134.2 334.7L138.9 338.6L142.2 343.9L150.6 349.9L152.6 352.3L158.8 354.8L165.8 356.3L174 361.9L183.5 366.7L188.3 367.8L191.9 371.1L192.8 373.6L190.6 375.6L189.1 379.3L186.5 381.4L185.4 383.8L185.5 386.8L184 389.5L180.6 392.8L180.8 395L185.8 394.5L198.1 396.8L204 396.8L205.9 397.8L209.1 395.1L214.3 396.2L217.6 391.3L221 390.4L225.4 385.6L226.8 379.3L227 374.1L229 374.7L232.4 373.5L234 374.1L235.4 375.2L236.2 378.7L238 381.9L237 388.2L237.4 389.8L236 392.7L232.3 394.3L230.4 396.3L224.5 397.8L223.6 399.7L221.4 401.6L214.1 405.7L214.6 407.8L212.3 407.7L202 420.2L192.3 429.5ZM142.9 537.3L143 538L142.4 537.9L140.3 536.2L142.9 537.3Z"];
const MAPA_BRASIL_BASE = "M84.9 52.5L91 58L94.4 57.8L98.7 55.4L100.6 57.1L100.2 58.9L101.2 58.9L105.4 53.9L108.8 52.1L109.8 52.2L112.6 49.8L114.7 49.7L115.8 48.8L116.9 47.8L118.1 44L124.8 41.3L125.3 38.3L117.7 37.2L118.1 35.1L115.7 28.7L115.6 24.2L110.5 19L108.8 16.4L109.1 15.9L109.8 15.9L111.5 17.5L116 17.7L118 20L122.2 19.9L123.7 20.5L125.9 19.9L130.2 24.1L131.5 24.1L132.5 23.1L133.2 19L135.9 17.5L139.6 18L146.6 15.7L147.4 14.4L149.7 13L153 12.8L154.1 11L157.3 8.5L157.3 6.2L156 4.8L157 4.6L159.3 4.9L161.8 4.1L163 4.3L164.7 6.2L164.2 10.3L162.9 12.8L166.5 13.5L168 14.6L167.6 16.5L169.8 20L168.3 22.8L166.3 24.2L166.6 27L164.9 31.3L164.7 34.9L165.9 38.8L167.4 39.9L167.4 44.4L168.4 45.1L168.5 46.2L170 46.8L173.5 50.7L176.6 51.5L177.8 52.8L179.8 51.8L181.8 51.8L181.9 49.9L183.2 49.4L183.8 48.2L187.4 49L188 47.4L192.5 46.8L195.1 43.9L198 43L199.3 44.2L201.3 44.6L205.4 43.9L211.4 44.9L212 42.7L209.4 40.1L211.5 36.9L214.1 38.3L218.1 37.9L222.8 36L224 37.8L225.8 37.9L226.5 39.3L232.7 41.8L236.8 38.9L239.8 40.2L241.9 39.1L243.1 40.7L246.1 41L249.8 38.1L253.5 29L260 19.3L261.4 18.5L262.6 15.5L263.6 15.4L266.4 18.1L268.1 23.1L268.3 27.8L272.7 40.7L272.2 41.6L273.5 41.9L275.2 45.2L278.4 45.8L281 47.3L281.9 50.2L281.7 53.2L277.1 57.2L271.8 64.5L269.3 65.6L267.8 67.6L265.6 68.2L264.3 71.9L260.8 76.3L260.6 79.4L258.3 81.4L257.6 83.6L254.7 83.5L249.7 85.8L253.7 85.9L255.1 86.9L258 86.2L270.1 78.4L270.8 79.7L269.9 80.6L271.4 85.1L272.7 86.9L272.5 88.3L275.9 91.4L280.5 89.2L283.8 90.3L288.5 88L284.8 99.1L286.8 97.3L289.7 90.2L292.2 89.1L295.5 85L296.8 85.1L298.4 86.6L298.5 85.4L299.7 85L298.3 83.9L299 81.9L298.5 80.9L300.2 79.7L300 78.7L302.4 76L303.3 75.7L304.2 76.4L306 75.2L307.3 75.9L308.8 75.2L310.5 76.4L310.2 75L312.2 74.9L313.8 76.2L317.5 76.5L319.7 78.8L324.4 79.6L324.4 80.4L326.4 80.4L331 83.4L333.2 83.5L334.7 87.8L336.4 85.3L337.6 84.8L340.9 87.9L341.7 88L341.1 88.8L342.5 88.1L343.9 91.8L342.4 93.9L341.3 94.4L342.4 95.7L343.4 94L345 93.2L345.6 95.6L344.1 96.1L343.3 98.1L341.7 105.6L345 102.5L346.5 97.6L347.4 96.9L348.9 97.1L348.8 98.4L347.5 100.3L347.9 100.9L350.9 98.2L356.4 97.2L357.3 95.7L362.4 96.8L370.4 100.7L373.3 100.9L374.7 100.1L379.3 102.2L381.2 102.4L391 100.8L396.9 101.5L407.9 107.9L411.7 111L414.1 111.8L419.1 117.8L424 122.3L427.7 123.8L429.2 126.1L432.8 126.8L436 128.4L443.1 127.9L448.1 128.8L449.9 130.2L451.7 134L453.3 141.4L454.6 143.9L456.7 154.7L455.8 160.2L456.3 162.9L454.8 168.1L452.6 174.4L447.5 181.7L445.6 183.6L444.1 183.4L444.6 184.5L444.1 185.4L438.2 193L433.9 195.3L432 197L430.2 199.9L429.1 200L429.1 201.5L427.6 203.7L427.1 204L427.5 202.4L427.5 201.8L427.1 202.2L426.2 203.9L426.5 205.2L425.8 207L423.3 212.4L416.9 221.3L415 222.8L413.8 222.7L413.6 220.3L411.6 218.7L411 220.2L409.8 220.7L410.8 222.1L410 225L407.7 227.6L407 230.3L407.7 229.9L408.2 230.6L407.5 235.7L408 236.4L408.5 235.2L408.7 235.6L407.4 243.1L409.4 257.6L405.7 273.3L406.3 279.6L402.4 283.1L400.5 286.2L399.5 290.9L399.9 298.5L399 302.1L396.4 304.1L391.9 314L387.3 318.1L385.4 322.1L384.3 325.3L384.9 331.2L376.7 334.9L373.5 338.2L373.9 340.7L372.8 342.6L362.2 342.8L360.8 342L360.7 339.9L359.9 339.9L358.9 340.7L359.1 343.1L351.3 344.4L350.4 343.9L353.8 343.3L351.7 342.1L348.4 343.3L342.7 343.9L342.3 345.7L343.5 346.5L339.1 347.8L336 350.1L334.7 350.4L333.1 352.8L330.8 352.4L327.2 352.7L316.9 358L313.7 361.1L303.8 367.6L304.8 368L304.5 369.2L301.4 372.2L300.9 372L301.6 370.9L299 370.5L298.4 370.9L298.8 372L298.2 372.5L296.2 372.4L295.2 371.6L295.7 373.1L298.7 373.8L299.1 374.4L297.4 377L296 377.3L297 378.4L296.5 381.4L295 382.4L296.1 384.1L295.9 387.6L297.3 393.5L296.3 397.9L296.5 404.1L295.7 406.9L294.5 408.5L294.4 410.1L289 413.7L283.5 419.6L280.1 424.8L277.1 432.3L269.9 442.3L267.2 445L259.7 450L256.9 452.6L256.6 449.2L258.6 449.6L261 448.5L263.8 445.9L265.8 444.9L266.9 443.3L267.1 440.6L269.2 440.3L269.6 438L271.6 437L272.5 435.6L272.2 432.3L273.8 432.5L274 430.3L273 430L269.7 431.7L268.6 431.6L268.5 430.3L266.9 429.7L265.5 427.6L265.7 430.1L267.1 431.6L266.1 432.8L265.6 436.2L264.8 435.3L264.6 437.4L263.6 438.1L263.1 440.5L257.7 443.8L257 446.4L255.1 449.8L255.9 453.2L253.4 456.5L249.8 464.9L241.4 472.1L239.6 471.1L239.6 465.3L240.1 464L244.3 460L238.8 456L236.9 451.9L231.6 449.5L227.3 445L223.8 443.9L222.2 442.5L221.5 443L220.6 442.6L215.6 437.4L213.2 439.6L210.9 440.1L211 437.3L210.5 436.5L201.3 428.5L198 428.9L196.9 430.6L193 430.3L192.3 429.5L194.7 427.6L196.8 424.6L198.4 423.8L202 420.2L203.6 417.6L205.5 416.3L208.3 412L212.1 408.5L212.3 407.7L214.6 407.8L214.1 405.7L217 404.3L219.7 402L221.4 401.6L222.1 400.4L223.6 399.7L224.5 397.8L230.4 396.3L232.3 394.3L233.7 394.1L236 392.7L237.4 389.8L237 388.2L238 382.7L235.4 375.2L232.4 373.5L229 374.7L227 374.1L227.1 372.4L229.1 368.7L230.9 358.9L230.5 356.7L231.3 355.8L226.9 352.9L221.6 355.2L219.2 355.3L217.7 354.6L217.2 351.4L216.3 350.2L216.6 348.2L215 341.8L215.4 339.3L214.4 338.3L213.3 335.4L212.7 334.9L208.1 334.4L205.8 332.1L203.6 334L200.1 334.4L192.8 333.4L191 332.4L189.8 332.9L188.3 332.5L188.4 325.1L189.3 323.5L189.8 319.2L188.9 317.7L188.8 315.5L188 315.1L187.8 312.8L185.9 309.2L189.4 306.9L186.3 304.1L190.1 296.2L191.1 295.7L190.9 294.2L190.3 294.2L192.7 286.6L193.6 285.8L192.6 284.7L189.7 277.3L187.9 277.3L183.2 274L182.3 267.6L183.7 265.1L183.8 262.6L181.5 263.1L162.6 262.4L161.8 253L157.8 248.4L161.4 248.3L161.1 242.6L159.1 237.4L159.9 235.4L158.7 232.7L152.1 229.1L143.9 229.5L140.3 226.1L140.1 225.1L132.5 223.2L129.6 220.9L129 219.2L125.8 219.4L121.8 216.9L118.9 217.6L113.3 216.5L112.3 214.2L108.6 211.6L106.7 210.9L105.6 208.1L104.5 208.2L104.6 207L102.1 202.2L102.9 199.5L101.4 193.3L103.2 189L103 185.7L102 183.7L100.2 184.8L95.9 184.6L88.4 186L82.2 190.4L78.6 191.9L75.1 195.4L71 195.6L68.2 198.9L64.6 200.5L63.4 200.7L62 199.3L57.6 198.7L49.1 198.4L45.3 200L44.1 199.9L42.5 198.6L41.2 199.3L41.3 185.1L42.1 183.7L41.7 182.6L42.4 180.5L34.3 186.8L23.4 187.2L23.5 185.3L22.4 184.5L21.8 181.9L21.1 181.3L16.1 180.1L11.5 180.1L14.2 176.6L14.2 175.1L10.4 171L9.7 169L7.5 167.4L6.4 164.1L4.9 162.4L5.5 160.6L2.3 157.9L2.7 155.7L5.5 154.9L4.5 152.2L5.1 150.1L8.1 147.4L12.3 144.8L11.1 140.4L14.1 134.8L15.2 128.7L17.4 128L21.4 124.6L27.3 121.3L37.4 119.4L39.4 117.3L44 117L45.9 118.8L49 118.8L55.6 81.5L55 79.2L53.2 76.4L52.9 73.3L49.6 71L47.9 68.9L48 60.3L50.9 59.9L54.8 58.4L57 59.7L58.5 59.5L58.4 56.8L56.6 54.6L50.4 54.5L50.4 46.7L54 45.9L56.5 46.5L69.8 46.6L68.9 45L69.6 43.4L71.5 45.7L72.6 46.2L74 45.7L77 42.3L78.8 41.8L82.4 47.8L82.5 53L84.9 52.5ZM284.8 69.9L290.8 69.2L299.2 70.8L297.9 75.2L297.2 75.4L297.1 77.9L294 81.9L294.1 83.9L291.7 85.4L290.1 84.1L289.4 86.4L286.3 85.3L285.3 87.8L282.8 88.7L279.7 87.6L279.2 88.2L274.7 88.6L273.6 87.6L271.7 82.1L272.1 80.7L273.6 81L273.8 80.4L271.4 79.3L271.3 78.1L271.6 74.9L273 70.5L275.2 69.1L277.7 68.6L284.8 69.9ZM348.6 344.9L348.9 345.2L346.4 345.7L345.9 345.3L347.3 344.1L348.6 344.9ZM296.9 384L296 382.7L297.4 381.2L297.9 381.8L296.9 384ZM335.5 353.9L335.5 354.5L333.3 353.9L335 351.9L335.8 353.1L335.5 353.9ZM344.3 102.5L343.1 103.6L343.5 100.6L344.5 99.8L344.3 102.5ZM411 224.4L410.6 224.6L410.5 223.9L411.7 222.9L411.9 221.8L412.7 223.1L411 224.4ZM409.2 228.9L408.3 229.5L407.8 228.6L409.1 228L409.2 228.9ZM339.8 83L338.9 83.9L338.3 83.7L338.8 82.4L339.8 82.5L339.8 83ZM283.5 64L284 64.6L282.4 67.1L281.5 67.5L276.6 66.7L277.4 64.4L281.9 63.5L283.5 64ZM277.1 43.9L275.2 44.3L274.8 41.7L276.6 41.5L277.1 43.9ZM272.9 68.8L269.8 71.1L268.5 69.9L269 68.5L270.8 67.8L272.8 67.9L272.9 68.8ZM287 68.5L283.9 68.9L282.5 68.3L283.9 67L286.3 66.2L287.8 67.2L287 68.5ZM275.6 65.5L275.4 67.3L273.3 66.5L273.4 64.7L275.3 63.3L275.6 60.5L276.2 60.1L276.7 64.1L275.6 65.5ZM278.7 62.5L277.5 62.9L277.3 61L277.6 60.2L279.8 59.5L280.1 60.9L278.7 62.5ZM259.3 84.4L258 84.6L261 80.2L261.1 77.5L262.6 75L264 74L266 73.7L267.1 75.2L265.7 79.5L261.6 83.3L259.3 84.4ZM298.1 400.4L297.3 400.9L297.4 398.1L298.9 396L299.3 396.6L298.1 400.4Z";
const MAPA_RIOS = "M249.7 85.9L245.6 87.2L243.9 88.5L236 90.6L233.5 92.8L233.5 94.3L228.9 96.5L226.8 96.2L225.1 92.6L223 92.4L220.9 93.4L215.5 90.2L209.7 92.1L203.8 98L197.6 97.8L193.4 96L186.3 102.7L184.6 105.8L182.5 105.3L179.6 107.3L178.4 107.3L169.6 104.5L166.7 104.2L163.3 106.8L157.5 107L154.6 109.6L149.6 110.5L142.5 114.6L137 111.8L136.2 112.9L127.9 116.1L126.6 114.2L119.9 113.3L112.8 109.4L101.2 98.6L97.8 98.4L96.1 97.1L93.2 96.5L91.1 97.5L89 96.2L87 99.5L84.5 99.9L79 98.6L76.9 100.6L74.9 101.2L73.6 102.3L71.9 107L64.8 107.3L56.1 109.9L54.8 115.7L55.2 117.2L54 118.7L49.4 118.7L44.8 112.9L36.5 115L33.9 113.5L31 113.1L28.9 110.9L28.1 107.5L22.3 109.2L15.2 108.8L12.7 109.9L11.4 112.7L11.8 116.3L9.7 116.8L8.1 120.4M244.3 281.4L243.5 274.9L245.6 270.1L251.8 262.6L252.7 260.2L255.6 257.6L258.9 256.1L262.3 249L263.5 247.7L266.9 246.8L269.4 240.8L269.8 237.5L270.6 236.4L270.6 233L274.8 221.3L273.5 220.5L272.7 217.9L273.1 210.3L272.3 208.1L272.3 203.4L273.5 199.3L273.5 195.4L280.6 177.9L286.5 171.6L289 166.9L290.2 161.7L288.1 158.9L288.1 157.4L289.4 155.2L289.8 151.3L291.1 149.4L296.1 146.4L296.9 144.2L299 143.6L299 141L300.3 140.1L299.8 139.2L300.7 138.6L300.7 135.8L301.9 134.7L299 131.9L292.7 130.8M120.8 33L121.6 31.2L120.8 25.6L122 22.8L123.7 22.6L126.6 23.9L127 23.2L131.2 27.6L137 29.5L143.3 27.3L149.6 26.7L150 26L155 25.6L157.5 26.3L158.3 29.5L157.9 31.9L156.2 34.5L154.6 39.9L152.5 41.8L153.3 43.5L152.9 44.8L151.2 46.6L149.2 53.9L144.1 64.3L143.3 69L143.7 74.2L142.9 76.8L142.9 83.9M102 191.9L103.2 188.9L103.2 185.7L101.6 182.4L102.4 181.8L107.8 182.2L110.8 177.9L113.3 177.5L117.4 174.4L119.1 171.2L121.2 170.1L123.3 170.1L125.8 165.4L127 165.8L131.2 163.6L130 155.4L132 151.3L134.1 149.2L137 147.9L138.7 142.5L143.3 141.8L145.8 137.5L148.7 137.1L151.7 134.5L154.6 133.6L162.5 126.1L165 125.4L167.1 120.4L167.9 119.6L170 119.6L171.3 118.3L172.5 115.7L174.6 113.7L175 111.8L179.6 107.3M-28.2 186.1L-29.9 180.9L-29.5 178.3L-34.9 172.5L-39.5 165.2L-39.5 162.1L-45.8 145.5L-49.1 141L-50.8 140.3L-52.5 138.2L-51.2 133.8L-49.5 132.1L-49.5 130.4L-48.3 128.7L-48.7 126.7L-47.9 124.8L-46.6 123L-44.9 123L-38.7 120.4L-37.4 120.9L-36.2 123.9L-35.3 123.5L-27.4 125.2L-26.2 126.3L-16.6 128L-14.5 125.6L-7.4 123.5L-4.9 120.9L-1.5 123L1 120.9L4.3 122.4L8.1 120.4M44.8 42.5L57.3 39.9L62.3 40.7L66.1 38.6L67.3 39.4L73.6 33.6L76.1 33.6L81.1 38.6L81.9 43.1L84.9 50.9L84.9 55.9L81.9 56.5L80.7 58L79.9 62.3L80.3 65.4L82.4 68.6L90.7 71.6L97 70.3L106.6 72.7L116.6 71L120.8 71L129.5 75.7L131.2 77.7L136.2 80.9L142.1 83.7L145.8 84.6L148.7 90.4L150.8 92.1L152.5 95.6L159.2 103.6L165 105.1L165.8 104.7M735.6 -41.8L737.7 -45L736.4 -51.7L734.8 -55.8L735.6 -56.7L739.4 -58.9L742.3 -58.4L743.5 -59.7L749.8 -62.1L751.9 -65.6L754.4 -66.6L754.8 -69.9L756.5 -70.1L761.5 -74.4L766.5 -81.3L767.7 -84.3L769.4 -84.3L779.4 -92.8L786.5 -93.6L790.3 -97.3L793.2 -97.7L795.3 -99.5L799.9 -101L800.3 -101.8L809.1 -104.7L814.5 -112.4L814.9 -113.7L814.1 -116.1L815.7 -117L815.7 -118L814.5 -118.5L816.2 -120L815.3 -120.4L817 -121.5L817.4 -123.2L819.5 -125.4M124.9 38.8L122.4 39.4L119.9 41.4L118.3 41.4L106.6 37.7L104.5 36.2L104.5 34.7L101.2 29.7L95.7 29.3L93.6 31L90.3 30.1L85.7 23.9L84 22.8L83.2 20.4L74.9 18.3L73.6 13.1L74 4L78.2 -5.1L77.8 -6.1L81.9 -11.5L82.8 -17.2L91.6 -24.3L96.1 -25.4L99.1 -27.5L104.1 -27.1L108.2 -24.7L112.4 -26.7L112 -28.6L114.9 -29.7L118.3 -28.4L121.2 -30.3L125.4 -31L128.7 -32.5L132 -32.7L139.6 -36.6M221.8 239L217.6 239.5L208.8 243.4L207.2 244.4L205.1 247.7L210.1 255.5L209.3 256.8L212.2 260L211.3 261.5L211.8 263L206.3 266L203.8 269.7L204.2 272.1L201.7 275.8L198.4 280.1L195.1 281.8L194.2 283.8L195.1 287L194.6 289.2L191.3 294.1L191.7 295L195.5 296.5L195.9 299.5L194.2 301.5L194.2 303L192.1 303.8L191.3 305.6L185.9 309.2L187.6 311.8L188.4 315.5L189.2 315.7L188.8 317.9L189.6 318.5L188 333.9L190.1 336.7L190.1 339.3L188.8 340.1L190.1 342.9L193.8 347.5L195.9 352.4L195.9 354.8L197.6 356.8L198.4 361.7L196.7 366.9L193.4 368.4L192.1 370.2L191.7 371.2L193 373L190.5 375.6L189.2 379.2L186.3 381.4L185 387.9L180.5 392.8L180.9 395M89.9 299.7L91.6 297.1L95.3 299.5L97 299.3L99.9 296.7L104.5 299.5L107 299.7L108.7 301.7L111.6 309L111.6 311.2L112.4 312.5L114.1 312.9L116.6 317.9L117.8 318.3L119.9 321.3L126.6 323.5L129.5 325.7L132.9 333.2L139.1 338.6L142.1 343.8L145 346.4L150.4 349.9L152.5 352.2L158.8 354.8L163.3 355.3L165.8 356.3L171.7 360.7L183 365.8L183.4 366.7L188.4 367.8L191.7 371.2M20.6 197.3L23.1 198L26.4 197.1L27.7 195.8L34.8 192.4L37.7 186.1L46.1 176.6L53.1 176L60.2 172.1L63.6 172.7L65.3 175.5L70.7 175.7L79 171.4L79 166.9L81.1 162.6L82.8 160.4L83.6 160.4L83.6 159.5L89 158.7L89 158L90.7 157.4L94.9 159.5L98.6 159.5L101.6 158.5L103.2 156.5L104.9 156.1L105.3 154.8L109.1 154.1L111.6 151.8L110.8 150.3L111.6 149.4L111.2 148.5L114.9 144.9L115.3 142.3L114.1 138.4L112.8 137.5L114.5 134.7L115.8 134.3L116.6 135.1L119.1 134.3L120.4 135.6L122.4 135.8L122.9 136.9L127.4 135.1L129.1 136L129.1 134.1L130 133.8L130.4 132.5L131.6 132.3L131.6 129.1L132.9 126.7L135.4 125.6L137 123.7L139.1 123.7L141.2 122.4L141.2 120.4L146.6 117L148.3 113.1L147.5 111.4M96.6 357.6L97 362.8L101.6 369.5L103.2 370.4L106.2 368.6L109.9 371.5L112.8 370.4L115.3 368.2L117 369.9L121.2 380.3L120.8 381.2L122 387L121.6 392L123.7 396.9L123.7 400.4L129.1 408.2L132.5 410.8L135.4 417L141.2 419.8L145 418.8L154.6 423.7L156.2 425.5L156.2 429.8L157.1 431.3L156.7 433L157.5 436L155 437.1L155.4 439.9L154.2 442.5L155.8 446.4L155 449.9L156.2 450.7M180 198.9L180.9 195.2L184.2 190.4L185 187.4L184.6 182.4L183.8 180.9L181.7 180.1L180.5 177.5L180.9 174.7L183.8 171.4L183 171.2L183.8 160.6L186.3 155.2L183.4 150.7L182.5 147.2L184.6 144.9L190.5 142L191.7 139.2L198.8 132.3L203 124.1L206.3 123.5L209.3 119.1L214.7 115.5L218 110.7L222.6 96.2L226.8 96.2M290.2 258.3L285.6 252.9L285.6 250.1L290.2 244.2L291.5 243.8L292.3 241L291.9 238.6L294.4 236.7L296.9 237.1L299.4 235.1L299.8 233.2L301.9 232.3L302.8 230.4L301.5 228.9L301.9 224.3L300.3 218.7L301.1 216.8L297.7 211.6L296.1 205.6L298.2 202.3L297.3 200.6L299 196L298.6 190.4L299.8 187.2L299 181.8L302.3 171.9L301.9 164.5L303.6 164.1L304.4 161.7L306.9 159.8L309.4 156.1L309.4 154.8L307.3 154.6L306.9 153.5L309 151.5L310.7 144.2L309.4 133.2L305.3 131.5L305.3 130.6L299.4 129.3L295.2 131.5M29.4 251.1L29.4 249.8L30.2 249.2L29.8 247.5L31.9 243.6L31.4 239.9L30.2 237.1L26.4 233L22.7 232.1L16.4 228.5L11.4 228.2L7.2 223.9L6.4 220.2L1.8 213.1L1.8 207.7L-0.7 201.5L1 201L5.1 202.5L5.6 201.5L4.7 195.4L3.1 194.5L1.8 191.9L2.2 187.8L1.4 186.8L2.6 185.5L1 185.2L-0.3 181.1L-2.4 178.8L-2.4 176.8L-4 173.4L-2.4 170.6L-0.7 169.9L-0.7 169L-3.6 168.6L-4.5 164.9L-5.3 164.7L-4.9 163.6L-6.1 163L-6.1 162.1L-7.4 161.7L-8.2 162.4L-9 161.3L-9.5 155.7L-12.4 154.1L-12.4 152.8L-10.7 151.3L-11.1 150L-10.3 149.2L-10.7 145.7L-11.5 144.6L-11.5 141.2L-5.7 138.8L-4 136.2L-1.1 136L0.6 133.4L0.1 132.8L1.4 130.8L1 129.7L1.8 127.4L3.5 127.8L5.6 125.8L5.6 124.5L7.2 123.5L8.1 120.4M283.6 409.3L274 407.7L267.7 400.8L261.4 397.2L258.9 397.4L257.7 395.7L255.6 394.6L250.2 394.4L245.6 392.8L243.1 393.3L241.8 392.2L238.5 393.7L234.7 393.1L233.9 394.1L232.2 394.1L230.5 396.3L224.7 397.8L221.4 401.7L218.4 402.6L217.2 404.3L214.3 405.6L213.8 406.2L214.7 407.7L212.2 407.5L212.2 408.6L207.2 413.4L205.5 416.4L203.4 417.7L202.2 420.3L196.7 424.6L195.9 426.5L191.7 430L191.3 431.7L189.2 434.3L190.1 437.6L188.8 438.9L189.2 441.4L187.1 445.1L188 446.6L185.5 450.3L186.3 454.2L185.5 456.8M240.6 204.5L242.2 202.7L242.7 198.2L244.7 195.6L244.7 193L246 190.6L245.6 188.3L250.6 182.7L255.2 182.2L256.8 179L256 173.8L252.7 170.1L250.6 169.5L248.5 163.2L251.4 152.8L252.3 151.5L255.6 150.3L257.3 148.3L256 145.7L254.8 145.7L252.7 143.8L249.7 134.1L247.7 131.9L246.8 129.1L248.9 122.8L248.9 118.7L250.2 116.6L250.2 113.5";
const MAPA_LAGOS = "M-122.6 -66.2L-124.2 -65.1L-132.2 -67.7L-134.7 -70.5L-135.5 -72.9L-135.9 -75.3L-135.5 -78.1L-133 -77.6L-129.3 -75.1L-123.4 -68.8L-122.6 -66.2ZM59.8 265.6L59 265L59.8 264.3L59.8 262.6L61.5 262.2L60.2 260.4L59 260.2L58.6 261.9L56.5 262.2L54.4 261.1L55.2 260.6L55.2 259.6L52.3 258.5L50.6 257L50.2 257.2L50.6 258.3L48.6 257.4L49 255L51.1 255.5L49.4 252.4L50.6 250.9L52.3 250.3L54 251.6L59.8 256.8L60.2 258.3L62.7 258.9L61.5 260.2L62.3 261.5L65.3 262.6L61.1 264.5L61.9 265.2L61.9 266.3L59.8 265.6ZM14.3 562.6L13.9 560.9L15.6 559L17.3 559.6L18.5 561.3L14.3 562.6ZM138.7 436.5L132.9 438.2L130 435.4L134.1 433.5L137 433.7L138.7 435.2L138.7 436.5ZM223.9 9.8L223.4 11.1L224.3 11.8L222.6 12L220.9 13.7L218.9 12.9L220.9 7.2L225.1 8.5L223.9 9.8ZM22.3 550.3L22.3 550.8L18.9 550.5L18.9 549.7L21.8 548.8L22.3 550.3ZM-138 -79.4L-140.5 -78.9L-140.1 -79.8L-140.5 -80.2L-142.2 -80L-143.9 -81.8L-140.1 -82.4L-139.7 -81.3L-138 -80.7L-138 -79.4ZM227.2 372.3L226.8 370.8L228 369.1L225.5 368L228 367.8L228.5 366.7L225.1 365.6L228 365.6L228.9 364.8L228 364.1L229.7 363.5L229.3 361.7L230.5 359.6L229.7 357.6L231 355.9L231.4 358.7L231 362.8L232.2 363.7L230.5 364.5L231.8 366.3L230.5 365.8L229.7 366.3L230.5 368.2L229.7 369.3L231.8 370.2L229.3 370.8L229.3 371.9L227.2 372.3ZM-63.7 -42L-65.4 -41.4L-65 -42L-66.2 -42.7L-66.6 -41.1L-67.5 -41.6L-68.3 -40.9L-65.4 -44.6L-65 -44.6L-65.4 -43.3L-64.1 -42.2L-63.3 -42.4L-63.7 -42Z";
const MAPA_PAISES = [{"n":"VENEZUELA","x":100.8,"y":-28.8},{"n":"COLÔMBIA","x":12.7,"y":12},{"n":"EQUADOR","x":-37.1,"y":70.8},{"n":"PERU","x":-7,"y":148.8},{"n":"BOLÍVIA","x":115.9,"y":242.4},{"n":"CHILE","x":44,"y":328.8},{"n":"PARAGUAI","x":190.1,"y":328.8},{"n":"ARGENTINA","x":129.8,"y":410.4},{"n":"URUGUAI","x":211,"y":460.8}];
const MAPA_GRADE = {
  v: Array.from({ length: 13 }, (_, i) => +(11.5934 * (-90 + i * 5) + 860.2).toFixed(1)),
  h: Array.from({ length: 11 }, (_, i) => +(-12 * (15 - i * 5) + 67.2).toFixed(1))
};
// Avião visto de cima, apontando para a direita (gira conforme a rota)
const AVIAO_D = 'M10 0L4 -1.3L-1 -7.5L-3.2 -7.5L-0.2 -1.3L-6 -1.3L-8 -4.2L-9.6 -4.2L-8.3 0L-9.6 4.2L-8 4.2L-6 1.3L-0.2 1.3L-3.2 7.5L-1 7.5L4 1.3Z';

const REGIAO_UF = Object.fromEntries(ESTADOS_BR.map((e) => [e.uf, e.regiao]));

// Mapa do Brasil com as localidades atendidas como destino (partindo de Brasília)
function MapaBrasil({ voos, cargas = [], modoInicial = 'pax' }) {
  const [hover, setHover] = useState('');
  const [modo, setModo] = useState(modoInicial);
  useEffect(() => setModo(modoInicial), [modoInicial]);
  const carga = modo === 'carga';
  const reduzir = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const info = useMemo(() => {
    const destinos = {};
    const estados = {};
    const regioes = {};
    const semPosicao = {};
    const exterior = {};
    if (carga) {
      cargas.forEach((c) => {
        const icao = terminalParaIcao(c.terminal);
        if (icao === 'SBBR') return;
        const ap = AEROPORTOS[icao];
        const peso = Number(c.peso_total) || 0;
        if (!ap) {
          const t = String(c.terminal || 'SEM TERMINAL').toUpperCase();
          semPosicao[t] = (semPosicao[t] || 0) + 1;
          return;
        }
        const d = (destinos[icao] = destinos[icao] || { codigo: icao, ...ap, voos: 0, pax: 0, rec: 0, exp: 0 });
        d.voos += 1;
        d.pax += peso;
        if (c.tipo === 'recebido') d.rec += 1;
        else d.exp += 1;
        const e = (estados[ap.uf] = estados[ap.uf] || { voos: 0, pax: 0, locais: {} });
        e.voos += 1;
        e.pax += peso;
        e.locais[icao] = (e.locais[icao] || 0) + 1;
        const reg = REGIAO_UF[ap.uf];
        const g = (regioes[reg] = regioes[reg] || { voos: 0, pax: 0 });
        g.voos += 1;
        g.pax += peso;
      });
      return { destinos, estados, regioes, semPosicao, exterior };
    }
    voos.forEach((v) => {
      const todos = destinosDaRota(v.rota);
      const usarMapa = todos.length > 1;
      const ufsVoo = new Set();
      const regsVoo = new Set();
      todos.forEach((c) => {
        if (c === 'SBBR') return;
        const pax = usarMapa ? Number(v.pax_destinos?.[c]) || 0 : Number(v.pax) || 0;
        const ap = AEROPORTOS[c];
        if (!ap) {
          const alvo = /^S[BDIJNSW]/.test(c) ? semPosicao : exterior;
          alvo[c] = (alvo[c] || 0) + 1;
          return;
        }
        const d = (destinos[c] = destinos[c] || { codigo: c, ...ap, voos: 0, pax: 0 });
        d.voos += 1;
        d.pax += pax;
        const e = (estados[ap.uf] = estados[ap.uf] || { voos: 0, pax: 0, locais: {} });
        if (!ufsVoo.has(ap.uf)) {
          ufsVoo.add(ap.uf);
          e.voos += 1;
        }
        e.pax += pax;
        e.locais[c] = (e.locais[c] || 0) + 1;
        const reg = REGIAO_UF[ap.uf];
        const g = (regioes[reg] = regioes[reg] || { voos: 0, pax: 0 });
        if (!regsVoo.has(reg)) {
          regsVoo.add(reg);
          g.voos += 1;
        }
        g.pax += pax;
      });
    });
    return { destinos, estados, regioes, semPosicao, exterior };
  }, [voos, cargas, carga]);
  const rotQ = carga ? 'manifestos' : 'voos';
  const rotV = carga ? 'peso (kg)' : 'pax';
  const fmtV = (v) => (carga ? fmtNum(Math.round(v)) : v);

  const { destinos, estados, regioes, semPosicao, exterior } = info;
  const lista = useMemo(() => Object.values(destinos).sort((a, b) => b.voos - a.voos || b.pax - a.pax), [destinos]);
  const maxD = Math.max(1, ...lista.map((d) => d.voos));
  const maxE = Math.max(1, ...Object.values(estados).map((e) => e.voos));
  const ordem = useMemo(() => [...ESTADOS_BR].sort((a, b) => Number(a.uf === hover) - Number(b.uf === hover)), [hover]);

  const eh = hover ? ESTADOS_BR.find((e) => e.uf === hover) : null;
  const est = hover ? estados[hover] : null;
  const reg = eh ? regioes[eh.regiao] : null;

  const controle = (d) => {
    const dx = d.x - BRASILIA.x;
    const dy = d.y - BRASILIA.y;
    const dist = Math.hypot(dx, dy) || 1;
    let nx = -dy / dist;
    let ny = dx / dist;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const k = dist * 0.16;
    const cx = (BRASILIA.x + d.x) / 2 + nx * k;
    const cy = (BRASILIA.y + d.y) / 2 + ny * k;
    return { cx, cy };
  };
  const curva = (d) => {
    const { cx, cy } = controle(d);
    return `M${BRASILIA.x} ${BRASILIA.y} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${d.x} ${d.y}`;
  };
  // Ponto e direção ao longo da rota (para posicionar os aviões)
  const pontoCurva = (d, t) => {
    const { cx, cy } = controle(d);
    const u = 1 - t;
    const x = u * u * BRASILIA.x + 2 * u * t * cx + t * t * d.x;
    const y = u * u * BRASILIA.y + 2 * u * t * cy + t * t * d.y;
    const tx = 2 * u * (cx - BRASILIA.x) + 2 * t * (d.x - cx);
    const ty = 2 * u * (cy - BRASILIA.y) + 2 * t * (d.y - cy);
    return { x, y, ang: (Math.atan2(ty, tx) * 180) / Math.PI };
  };

  const listaTxt = (o) =>
    Object.entries(o)
      .sort((a, b) => b[1] - a[1])
      .map(([c, n]) => `${c} (${n})`)
      .join(', ');

  return (
    <div className={`${C.painel} space-y-4 p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={C.titulo}>
          <Plane size={14} /> Destinos atendidos — Brasil
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-2">
            {[['pax', 'Pax', Users], ['carga', 'Carga', Package]].map(([id, rot, Ic]) => (
              <button
                key={id}
                type="button"
                onClick={() => setModo(id)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] font-bold uppercase transition ${
                  modo === id ? 'border-sky-500 bg-sky-900/60 text-sky-100' : 'border-slate-500 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Ic size={12} /> {rot}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] uppercase text-slate-400">
            {lista.length} destinos · {carga ? 'carga recebida e expedida em Brasília (SBBR)' : 'linhas partem de Brasília (SBBR)'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className={`${C.caixa} overflow-hidden p-0`}>
          <svg viewBox={`${MAPA_VB.x} ${MAPA_VB.y} ${MAPA_VB.w} ${MAPA_VB.h}`} className="block w-full" style={{ background: '#081629' }}>
            <defs>
              <radialGradient id="mapaOceano" cx="58%" cy="52%" r="72%">
                <stop offset="0" stopColor="#0c2241" />
                <stop offset="1" stopColor="#071325" />
              </radialGradient>
              <filter id="mapaBrilho" x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur stdDeviation="6" />
              </filter>
              <filter id="mapaBrilhoRota" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.4" />
              </filter>
            </defs>

            {/* Oceano e grade */}
            <rect x={MAPA_VB.x} y={MAPA_VB.y} width={MAPA_VB.w} height={MAPA_VB.h} fill="url(#mapaOceano)" />
            <g stroke="#1b3a66" strokeWidth="0.6" opacity="0.35" pointerEvents="none">
              {MAPA_GRADE.v.map((x) => <line key={`v${x}`} x1={x} y1={MAPA_VB.y} x2={x} y2={MAPA_VB.y + MAPA_VB.h} />)}
              {MAPA_GRADE.h.map((y) => <line key={`h${y}`} x1={MAPA_VB.x} y1={y} x2={MAPA_VB.x + MAPA_VB.w} y2={y} />)}
            </g>

            {/* Países vizinhos */}
            <g fill="#111b2b" pointerEvents="none">
              {MAPA_VIZINHOS.map((d, i) => <path key={i} d={d} />)}
            </g>
            <path d={MAPA_BRASIL_BASE} fill="#16263d" pointerEvents="none" />

            {/* Brilho e contorno do Brasil */}
            <g filter="url(#mapaBrilho)" opacity="0.38" pointerEvents="none">
              {ESTADOS_BR.map((e) => <path key={e.uf} d={e.d} fill="#1f5aa8" stroke="#2a6cc4" strokeWidth="6" />)}
            </g>
            <g pointerEvents="none">
              {ESTADOS_BR.map((e) => <path key={e.uf} d={e.d} fill="none" stroke="#35557f" strokeWidth="1.8" strokeLinejoin="round" />)}
            </g>

            {/* Estados */}
            {ordem.map((e) => {
              const dado = estados[e.uf];
              const ativo = hover === e.uf;
              const fill = dado ? (ativo ? '#7cc0ff' : '#4da3ff') : ativo ? '#243a5e' : '#16263d';
              return (
                <g
                  key={e.uf}
                  onMouseEnter={() => setHover(e.uf)}
                  onMouseLeave={() => setHover('')}
                  onClick={() => setHover((h) => (h === e.uf ? '' : e.uf))}
                  style={{ cursor: 'pointer' }}
                >
                  <path
                    d={e.d}
                    fill={fill}
                    fillOpacity={dado && !ativo ? 0.78 + 0.22 * (dado.voos / maxE) : 1}
                    stroke={ativo ? '#bae6fd' : '#0e1828'}
                    strokeWidth={ativo ? 1.6 : 0.9}
                    strokeLinejoin="round"
                    style={{
                      transformBox: 'fill-box',
                      transformOrigin: 'center',
                      transform: ativo ? 'scale(1.045)' : 'scale(1)',
                      transition: 'transform .2s ease, fill .2s ease',
                      filter: ativo ? 'drop-shadow(0 0 6px rgba(77,163,255,.6))' : 'none'
                    }}
                  />
                  <path d={e.d} fill="none" stroke="transparent" strokeWidth="9" pointerEvents="stroke" />
                </g>
              );
            })}

            {/* Fronteiras (por cima dos estados, para a divisa com o Brasil ficar clara) */}
            <g fill="none" stroke="#a7b4c7" strokeWidth="1" strokeOpacity="0.7" strokeLinejoin="round" pointerEvents="none">
              {MAPA_VIZINHOS.map((d, i) => <path key={i} d={d} />)}
            </g>

            {/* Rios principais */}
            <path d={MAPA_RIOS} fill="none" stroke="#c3cfdf" strokeWidth="1.2" strokeOpacity="0.72" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
            <path d={MAPA_LAGOS} fill="#3a7fd4" stroke="#6aa6ee" strokeWidth="0.5" pointerEvents="none" />

            {/* Nomes dos países e siglas dos estados */}
            <g pointerEvents="none" fontWeight="600" textAnchor="middle">
              {MAPA_PAISES.map((p) => (
                <text key={p.n} x={p.x} y={p.y} fontSize="10" letterSpacing="2" fill="#6f7d92">
                  {p.n}
                </text>
              ))}
              {ESTADOS_BR.filter((e) => e.uf !== 'DF').map((e) => (
                <text
                  key={e.uf}
                  x={e.cx}
                  y={e.cy + 3.5}
                  fontSize={hover === e.uf ? 13 : 10}
                  fontWeight={hover === e.uf ? 800 : 700}
                  fill={hover === e.uf ? '#ffffff' : '#dbe3ee'}
                  stroke="#0b1424"
                  strokeWidth="2.4"
                  paintOrder="stroke"
                >
                  {e.uf}
                </text>
              ))}
            </g>

            {/* Linhas pontilhadas de Brasília até cada estado */}
            <g pointerEvents="none">
              {ESTADOS_BR.filter((e) => e.uf !== 'DF').map((e) => {
                const ang = (Math.atan2(e.cy - BRASILIA.y, e.cx - BRASILIA.x) * 180) / Math.PI;
                const px = BRASILIA.x + (e.cx - BRASILIA.x) * 0.62;
                const py = BRASILIA.y + (e.cy - BRASILIA.y) * 0.62;
                return (
                  <g key={e.uf}>
                    <line x1={BRASILIA.x} y1={BRASILIA.y} x2={e.cx} y2={e.cy} stroke="#e0b453" strokeWidth="1" strokeDasharray="0.1 5" strokeLinecap="round" opacity="0.4" />
                    {reduzir ? (
                      <path d={AVIAO_D} transform={`translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${ang.toFixed(0)}) scale(0.62)`} fill="#d9a93f" opacity="0.6" />
                    ) : (
                      <g opacity="0.55">
                        <animateMotion dur={`${(6 + Math.hypot(e.cx - BRASILIA.x, e.cy - BRASILIA.y) / 25).toFixed(1)}s`} repeatCount="indefinite" rotate="auto"
                          path={`M${BRASILIA.x} ${BRASILIA.y} L${e.cx} ${e.cy}`} begin={`-${((e.cx * 7 + e.cy * 3) % 9).toFixed(1)}s`} />
                        <path d={AVIAO_D} transform="scale(0.62)" fill="#d9a93f" />
                      </g>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Rotas reais (Brasília → destinos) */}
            <g pointerEvents="none" fill="none" strokeLinecap="round">
              {lista.map((d) => {
                const larg = 1.6 + 1.2 * (d.voos / maxD);
                const apagada = hover && d.uf !== hover;
                return (
                  <g key={d.codigo} opacity={apagada ? 0.15 : 1}>
                    <path d={curva(d)} stroke="#f5c451" strokeWidth={larg + 2} opacity="0.3" filter="url(#mapaBrilhoRota)" />
                    <path d={curva(d)} stroke="#2a1f08" strokeWidth={larg + 1.6} opacity="0.55" />
                    <path d={curva(d)} className="mapa-linha" stroke="#f2c14e" strokeWidth={larg} />
                    {reduzir
                      ? [0.38, 0.72].map((t) => {
                          const p = pontoCurva(d, t);
                          return <path key={t} d={AVIAO_D} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.ang.toFixed(0)}) scale(0.78)`} fill="#f7d27a" stroke="#2a1f08" strokeWidth="0.6" />;
                        })
                      : (() => {
                          // Ida (SBBR → destino) e volta (destino → SBBR). Na carga: expedida = ida, recebida = volta.
                          const dur = 4 + Math.hypot(d.x - BRASILIA.x, d.y - BRASILIA.y) / 22;
                          const sentidos = carga ? [d.exp > 0 && 'ida', d.rec > 0 && 'volta'].filter(Boolean) : ['ida', 'volta'];
                          return sentidos.map((s, k) => (
                            <g key={s}>
                              <animateMotion
                                dur={`${dur.toFixed(1)}s`}
                                repeatCount="indefinite"
                                path={curva(d)}
                                rotate={s === 'ida' ? 'auto' : 'auto-reverse'}
                                keyPoints={s === 'ida' ? '0;1' : '1;0'}
                                keyTimes="0;1"
                                calcMode="linear"
                                begin={`-${((k * dur) / 2 + (d.x % 3)).toFixed(1)}s`}
                              />
                              <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.92;1" dur={`${dur.toFixed(1)}s`} repeatCount="indefinite"
                                begin={`-${((k * dur) / 2 + (d.x % 3)).toFixed(1)}s`} />
                              <path d={AVIAO_D} transform="scale(0.85)" fill={s === 'ida' ? '#f7d27a' : '#ffffff'} stroke="#2a1f08" strokeWidth="0.6" />
                            </g>
                          ));
                        })()}
                  </g>
                );
              })}
            </g>

            {/* Destinos e etiquetas */}
            <g pointerEvents="none">
              {lista.map((d) => (
                <circle key={d.codigo} cx={d.x} cy={d.y} r="3.4" fill="#0b0f16" stroke="#ffffff" strokeWidth="1.2" />
              ))}
              {lista.slice(0, 14).map((d) => {
                const w = d.codigo.length * 7.4 + 12;
                return (
                  <g key={`t-${d.codigo}`} transform={`translate(${d.x + 7} ${d.y - 6})`} opacity={hover && d.uf !== hover ? 0.25 : 1}>
                    <rect x="0" y="-8" width={w} height="16" rx="3.5" fill="#12161d" stroke="#d4a73f" strokeWidth="1" />
                    <text x={w / 2} y="3.6" textAnchor="middle" fontSize="10" fontWeight="800" letterSpacing="0.5" fill="#f3c95a">
                      {d.codigo}
                    </text>
                  </g>
                );
              })}

              {/* Brasília */}
              <circle cx={BRASILIA.x} cy={BRASILIA.y} r="12" fill="none" stroke="#f2c14e" strokeWidth="1" opacity="0.45" />
              <circle cx={BRASILIA.x} cy={BRASILIA.y} r="8" fill="none" stroke="#f2c14e" strokeWidth="1.2" opacity="0.7" />
              <circle cx={BRASILIA.x} cy={BRASILIA.y} r="5" fill="none" stroke="#f2c14e" strokeWidth="1">
                <animate attributeName="r" values="5;18;5" dur="2.4s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.9;0;0.9" dur="2.4s" repeatCount="indefinite" />
              </circle>
              <circle cx={BRASILIA.x} cy={BRASILIA.y} r="5" fill="#f7d27a" stroke="#ffffff" strokeWidth="1.4" />
              <g transform={`translate(${BRASILIA.x} ${BRASILIA.y - 27})`}>
                <rect x="-58" y="-9.5" width="116" height="19" rx="9.5" fill="#12161d" stroke="#d4a73f" strokeWidth="1.1" />
                <text x="0" y="3.8" textAnchor="middle" fontSize="10.5" fontWeight="800" letterSpacing="0.6" fill="#f3c95a">
                  BRASÍLIA - SBBR
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="min-w-0 space-y-4">
          <div className={`${C.caixa} min-h-[160px] space-y-3 p-4`}>
            {eh ? (
              <>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-sky-500/80">Estado em destaque</div>
                  <div className="text-base font-extrabold uppercase text-slate-100">
                    {eh.uf} — {eh.nome}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Caixa rotulo={`Estado · ${rotQ}`} valor={est ? est.voos : 0} destaque />
                  <Caixa rotulo={`Estado · ${rotV}`} valor={est ? fmtV(est.pax) : 0} destaque />
                  <Caixa rotulo={`Região ${eh.regiao} · ${rotQ}`} valor={reg ? reg.voos : 0} />
                  <Caixa rotulo={`Região ${eh.regiao} · ${rotV}`} valor={reg ? fmtV(reg.pax) : 0} />
                </div>
                <p className="text-[11px] uppercase text-slate-400">
                  {est ? `Destinos: ${listaTxt(est.locais)}` : `Sem ${carga ? 'carga' : 'voos'} para este estado nos filtros atuais.`}
                </p>
              </>
            ) : (
              <>
                <div className="text-[10px] font-bold uppercase tracking-widest text-sky-500/80">Resumo</div>
                <p className="text-xs text-slate-300">
                  {carga
                    ? 'Carga por localidade (pelo terminal do manifesto). Aviões amarelos: carga expedida de Brasília; brancos: carga recebida em Brasília. Passe o mouse sobre um estado para ver o total.'
                    : 'Passe o mouse (ou toque) sobre um estado para destacá-lo e ver o total dele e da região. Quanto mais forte a cor do estado e mais grossa a linha, mais voos foram para lá. Aviões amarelos: ida; brancos: volta.'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {['Norte', 'Nordeste', 'Centro-Oeste', 'Sudeste', 'Sul'].map((r) => (
                    <Caixa key={r} rotulo={r} valor={`${regioes[r]?.voos || 0} ${carga ? 'manif.' : 'voos'}`} />
                  ))}
                </div>
              </>
            )}
          </div>

          <div>
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-sky-500/80">Principais destinos</div>
            {lista.length === 0 ? (
              <p className="text-xs uppercase text-slate-500">Nenhum destino encontrado para os filtros atuais.</p>
            ) : (
              <div className={`${C.caixa} divide-y divide-slate-600`}>
                {lista.slice(0, 10).map((d) => (
                  <div
                    key={d.codigo}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    onMouseEnter={() => setHover(d.uf)}
                    onMouseLeave={() => setHover('')}
                  >
                    <span className="min-w-0 truncate">
                      <b className="font-mono text-sky-300">{d.codigo}</b>{' '}
                      <span className="uppercase text-slate-300">{d.n} · {d.uf}</span>
                    </span>
                    <span className="shrink-0 font-mono text-slate-300">{carga ? `${d.voos} manif. · ${fmtNum(Math.round(d.pax))} kg` : `${d.voos} voos · ${d.pax} pax`}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {Object.keys(semPosicao).length > 0 && (
            <p className="text-[11px] text-slate-500">
              {carga ? 'Terminais sem posição no mapa' : 'Sem posição no mapa (aeroporto ainda não cadastrado na lista AEROPORTOS)'}: {listaTxt(semPosicao)}
            </p>
          )}
          {Object.keys(exterior).length > 0 && (
            <p className="text-[11px] text-slate-500">Destinos no exterior (fora do mapa): {listaTxt(exterior)}</p>
          )}
        </div>
      </div>
    </div>
  );
}

const DASH_PREF = { tipo: 'pax' };

function TelaDashboard({ voos, desembarques, aeronaves, cargas = [] }) {
  const filtro = useFiltro('dashboard');
  const f = filtro.aplicado;
  const [mostrarEstat, setMostrarEstat] = useState(false);
  const [destaque, setDestaque] = useState('');
  const [tipo, setTipoEstado] = useState(DASH_PREF.tipo);
  const setTipo = (t) => {
    DASH_PREF.tipo = t;
    setTipoEstado(t);
    setDestaque('');
  };
  const ehCarga = tipo === 'carga';
  const filtrados = useMemo(() => filtrarVoos(voos, f), [voos, f]);
  const filtDesemb = useMemo(() => filtrarVoos(desembarques, f), [desembarques, f]);
  // A carga ganha uma "rota" SBBR → aeroporto do terminal, para o filtro de localidade funcionar igual ao pax
  const cargasRota = useMemo(
    () => cargas.map((c) => ({ ...c, rota: terminalParaIcao(c.terminal) ? `SBBR ${terminalParaIcao(c.terminal)}` : '' })),
    [cargas]
  );
  const filtCargas = useMemo(() => filtrarVoos(cargasRota, f), [cargasRota, f]);

  const localidades = useMemo(
    () =>
      [...new Set((ehCarga ? cargasRota : [...voos, ...desembarques]).flatMap((v) => codigosRota(v.rota)))]
        .filter((c) => c !== 'SBBR')
        .sort(),
    [voos, desembarques, cargasRota, ehCarga]
  );

  const gruposCarga = useMemo(() => {
    const nomes = [...new Set(filtCargas.map((c) => c.aeronave || 'SEM AERONAVE'))];
    return nomes
      .map((nome) => {
        const l = filtCargas.filter((c) => (c.aeronave || 'SEM AERONAVE') === nome);
        return {
          aeronave: nome,
          missoes: contarMissoesCarga(l),
          recebidos: l.filter((c) => c.tipo === 'recebido').length,
          expedidos: l.filter((c) => c.tipo === 'expedido').length,
          manifestos: l.length,
          volumes: somar(l, 'qtd_volumes'),
          peso: Math.round(somar(l, 'peso_total')),
          cubagem: Math.round(somar(l, 'cubagem_total') * 100) / 100
        };
      })
      .sort((a, b) => b.peso - a.peso);
  }, [filtCargas]);

  const grupos = useMemo(() => {
    const nomes = [...new Set([...filtrados.map((v) => v.aeronave), ...filtDesemb.map((d) => d.aeronave)])];
    return nomes.map((nome) => {
      const lv = filtrados.filter((v) => v.aeronave === nome);
      const ld = filtDesemb.filter((d) => d.aeronave === nome);
      const efs = lv
        .map((v) => calcEfetividade(v.hora_chamada, v.hora_decolagem, v.hora_real))
        .filter((e) => e !== null);
      return {
        aeronave: nome,
        voos: lv.length,
        pax: somar(lv, 'pax'),
        desemb: somar(ld, 'desembarcados'),
        pesoPax: somar(lv, 'peso_pax'),
        bagagem: somar(lv, 'peso_bagagem'),
        total: somar(lv, 'total_peso'),
        ef: efs.length ? Math.round((efs.reduce((a, b) => a + b, 0) / efs.length) * 10) / 10 : null
      };
    });
  }, [filtrados, filtDesemb]);

  const gd = grupos.find((g) => g.aeronave === destaque);
  const gc = gruposCarga.find((g) => g.aeronave === destaque);
  const alternar = (nome) => setDestaque((d) => (d === nome ? '' : nome));
  const dados = (campo) =>
    (ehCarga ? gruposCarga : grupos).map((g) => ({ rotulo: g.aeronave.split(' ')[0], nome: g.aeronave, valor: g[campo] }));
  const somaG = (campo) => gruposCarga.reduce((a, g) => a + g[campo], 0);
  const cartoesCarga = [
    ['Aeronaves que transportaram carga (missões)', somaG('missoes'), '', TEMAS.sky, 'missoes'],
    ['Manifestos recebidos', somaG('recebidos'), '', TEMAS.emerald, 'recebidos'],
    ['Manifestos expedidos', somaG('expedidos'), '', TEMAS.cyan, 'expedidos'],
    ['Quantidade de volumes', somaG('volumes'), '', TEMAS.indigo, 'volumes'],
    ['Peso de carga transportado', fmtNum(somaG('peso')), 'KG', TEMAS.amber, 'peso'],
    ['Cubagem total', fmtNum(somaG('cubagem'), 2), 'M³', TEMAS.rose, 'cubagem']
  ];

  const cartoes = [
    ['Total de voos', filtrados.length, '', TEMAS.sky, 'voos'],
    ['Total de passageiros (PAX)', somar(filtrados, 'pax'), '', TEMAS.emerald, 'pax'],
    ['Total desembarcados', somar(filtDesemb, 'desembarcados'), '', TEMAS.cyan, 'desemb'],
    ['Peso total pax', somar(filtrados, 'peso_pax'), 'KG', TEMAS.indigo, 'pesoPax'],
    ['Peso total de bagagem', somar(filtrados, 'peso_bagagem'), 'KG', TEMAS.amber, 'bagagem'],
    ['Peso total transp.', somar(filtrados, 'total_peso'), 'KG', TEMAS.rose, 'total']
  ];

  return (
    <div className="space-y-6">
      <div className={`${C.painel} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className={C.titulo}>
            <Filter size={14} /> Filtros operacionais — Posto CAN BR
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase text-slate-400">Dados de:</span>
            {[['pax', 'Pax (passageiros)', Users], ['carga', 'Carga', Package]].map(([id, rot, Ic]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTipo(id)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold uppercase transition ${
                  tipo === id ? 'border-sky-500 bg-sky-900/60 text-sky-100' : 'border-slate-500 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Ic size={13} /> {rot}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <CamposFiltro f={filtro.rascunho} setF={filtro.setRascunho} aeronaves={ehCarga ? [...aeronaves, ...['TERRESTRE', 'OUTROS'].filter((m) => !aeronaves.some((a) => a.modelo === m)).map((modelo) => ({ modelo }))] : aeronaves} />
        </div>
        <div className="grid grid-cols-1 gap-4 border-t border-slate-600 pt-4 lg:grid-cols-2">
          <MultiSelecao
            rotulo={ehCarga ? 'Filtrar carga por localidade (terminal)' : 'Filtrar pax por localidade / destino'}
            opcoes={localidades}
            valor={filtro.rascunho.locais}
            onChange={(v) => filtro.setRascunho({ ...filtro.rascunho, locais: v })}
            todasRotulo="TODAS AS LOCALIDADES"
          />
        </div>
        <BotoesFiltro filtro={filtro} />
      </div>

      <div className={`${C.painel} flex flex-wrap items-center justify-between gap-4 p-5`}>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-sky-600 p-2.5 text-slate-100"><PieChart size={18} /></div>
          <div>
            <h3 className="text-xs font-extrabold uppercase text-slate-100">Perfil estatística operacional</h3>
            <p className="text-[11px] text-slate-400">Gere a visão consolidada por tipo de aeronave aplicando os filtros acima.</p>
          </div>
        </div>
        <button onClick={() => setMostrarEstat((x) => !x)} className={`${C.botao} flex items-center gap-2 rounded-full`}>
          <PieChart size={14} /> {mostrarEstat ? 'Ocultar estatística' : 'Gerar estatística'}
        </button>
      </div>

      {mostrarEstat && ehCarga && (
        <div className={`${C.painel} overflow-x-auto p-5`}>
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-600 text-[10px] uppercase text-slate-400">
                {['Aeronave', 'Missões', 'Recebidos', 'Expedidos', 'Volumes', 'Peso', 'Cubagem'].map((h) => (
                  <th key={h} className="px-2 py-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono">
              {gruposCarga.length === 0 && (
                <tr><td colSpan="7" className="px-2 py-4 text-center text-slate-500">Sem carga para os filtros atuais.</td></tr>
              )}
              {gruposCarga.map((g) => (
                <tr key={g.aeronave} className="border-b border-slate-600/60">
                  <td className="px-2 py-2 font-bold text-sky-400">{g.aeronave}</td>
                  <td className="px-2 py-2">{g.missoes}</td>
                  <td className="px-2 py-2">{g.recebidos}</td>
                  <td className="px-2 py-2">{g.expedidos}</td>
                  <td className="px-2 py-2">{fmtNum(g.volumes)}</td>
                  <td className="px-2 py-2">{fmtNum(g.peso)} kg</td>
                  <td className="px-2 py-2 text-emerald-400">{fmtNum(g.cubagem, 2)} m³</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mostrarEstat && !ehCarga && (
        <div className={`${C.painel} overflow-x-auto p-5`}>
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-600 text-[10px] uppercase text-slate-400">
                {['Aeronave', 'Voos', 'Pax', 'Desemb.', 'Peso pax', 'Bagagem', 'Total', 'Efetividade média'].map((h) => (
                  <th key={h} className="px-2 py-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono">
              {grupos.length === 0 && (
                <tr><td colSpan="8" className="px-2 py-4 text-center text-slate-500">Sem voos para os filtros atuais.</td></tr>
              )}
              {grupos.map((g) => (
                <tr key={g.aeronave} className="border-b border-slate-600/60">
                  <td className="px-2 py-2 font-bold text-sky-400">{g.aeronave}</td>
                  <td className="px-2 py-2">{g.voos}</td>
                  <td className="px-2 py-2">{g.pax}</td>
                  <td className="px-2 py-2">{g.desemb}</td>
                  <td className="px-2 py-2">{g.pesoPax} kg</td>
                  <td className="px-2 py-2">{g.bagagem} kg</td>
                  <td className="px-2 py-2">{g.total} kg</td>
                  <td className="px-2 py-2 text-emerald-400">{fmtEf(g.ef)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {ehCarga && gc && (
        <div className={`${C.painel} flex flex-wrap items-center gap-4 p-5`}>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Aeronave em destaque</div>
            <div className="text-sm font-extrabold uppercase text-sky-400">{gc.aeronave}</div>
          </div>
          <div className="grid min-w-[280px] flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Caixa rotulo="Missões" valor={gc.missoes} />
            <Caixa rotulo="Recebidos" valor={gc.recebidos} />
            <Caixa rotulo="Expedidos" valor={gc.expedidos} />
            <Caixa rotulo="Volumes" valor={fmtNum(gc.volumes)} />
            <Caixa rotulo="Peso" valor={`${fmtNum(gc.peso)} KG`} destaque />
            <Caixa rotulo="Cubagem" valor={`${fmtNum(gc.cubagem, 2)} M³`} destaque />
          </div>
          <button onClick={() => setDestaque('')} className="text-[11px] font-bold uppercase text-rose-400 underline">
            Limpar destaque
          </button>
        </div>
      )}

      {!ehCarga && gd && (
        <div className={`${C.painel} flex flex-wrap items-center gap-4 p-5`}>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Aeronave em destaque</div>
            <div className="text-sm font-extrabold uppercase text-sky-400">{gd.aeronave}</div>
          </div>
          <div className="grid min-w-[280px] flex-1 grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            <Caixa rotulo="Voos" valor={gd.voos} />
            <Caixa rotulo="Pax" valor={gd.pax} />
            <Caixa rotulo="Desemb." valor={gd.desemb} />
            <Caixa rotulo="Peso pax" valor={`${gd.pesoPax} KG`} />
            <Caixa rotulo="Bagagem" valor={`${gd.bagagem} KG`} />
            <Caixa rotulo="Total" valor={`${gd.total} KG`} destaque />
            <Caixa rotulo="Efetividade" valor={fmtEf(gd.ef)} destaque />
          </div>
          <button onClick={() => setDestaque('')} className="text-[11px] font-bold uppercase text-rose-400 underline">
            Limpar destaque
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {(ehCarga ? cartoesCarga : cartoes).map(([titulo, total, unidade, tema, campo]) => (
          <CartaoMetrica
            key={`${tipo}-${titulo}`}
            titulo={titulo}
            total={total}
            unidade={unidade}
            tema={tema}
            dados={dados(campo)}
            destaque={destaque}
            onSelecionar={alternar}
          />
        ))}
      </div>

      <MapaBrasil voos={filtrados} cargas={filtCargas} modoInicial={tipo} />
    </div>
  );
}

const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

function TelaPainel({ voos, aeronaves, onEditar, onApagar }) {
  const filtro = useFiltro('painel');
  const [todosMeses, setTodosMesesEstado] = useState(PAINEL_PREF.todosMeses);
  const setTodosMeses = (v) =>
    setTodosMesesEstado((t) => {
      const n = typeof v === 'function' ? v(t) : v;
      PAINEL_PREF.todosMeses = n;
      return n;
    });
  const a = filtro.aplicado;
  const soPendencia = a.pendencia === 'com';
  const setSoPendencia = (v) => filtro.aplicarCampo('pendencia', (typeof v === 'function' ? v(soPendencia) : v) ? 'com' : '');
  // Sem filtro de data aplicado, o painel mostra só os voos do mês vigente
  const temFiltroData = !!(a.inicial || a.final || a.data || a.mes);
  const mesVigente = hoje().slice(0, 7);
  const soMesVigente = !temFiltroData && !todosMeses;
  const nomeMes = `${MESES[Number(mesVigente.slice(5, 7)) - 1]}/${mesVigente.slice(0, 4)}`;
  const lista = useMemo(() => {
    const l = filtrarVoos(voos, a);
    return soMesVigente ? l.filter((v) => String(v.data_voo || '').startsWith(mesVigente)) : l;
  }, [voos, a, soMesVigente, mesVigente]);
  const comAtencao = useMemo(() => lista.filter((v) => pendenciasSalvo(v).length > 0).length, [lista]);
  const pag = usePaginas(lista, `${JSON.stringify(a)}|${soMesVigente}`);
  const chip = (ativo) =>
    `flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase transition ${
      ativo ? 'border-sky-500 bg-sky-900/60 text-sky-100' : 'border-slate-500 text-slate-300 hover:bg-slate-700'
    }`;
  return (
    <div className="space-y-6">
      <div className={`${C.painel} space-y-4 p-5`}>
        <div className={C.titulo}>
          <Filter size={14} /> Filtros operacionais — Posto CAN BR
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <CamposFiltro f={filtro.rascunho} setF={filtro.setRascunho} aeronaves={aeronaves} comPendencia />
        </div>
        <BotoesFiltro filtro={filtro} />
      </div>
      <div className={`${C.painel} flex flex-wrap items-center justify-between gap-3 px-5 py-4`}>
        <div className="space-y-1">
          <h3 className="text-xs font-bold uppercase text-slate-100">Painel de registo de voos — Posto CAN BR</h3>
          <p className="text-[11px] uppercase text-slate-400">
            {soMesVigente
              ? `Mostrando os voos do mês vigente: ${nomeMes}`
              : temFiltroData
                ? 'Mostrando os voos do período filtrado'
                : 'Mostrando os voos de todos os meses'}
            {a.pendencia === 'com' && ' — somente com pendência'}
            {a.pendencia === 'sem' && ' — somente sem pendência'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {comAtencao > 0 && !a.pendencia && (
            <button
              type="button"
              onClick={() => setSoPendencia(true)}
              className="alerta-piscar flex items-center gap-1.5 rounded-lg border border-amber-500 bg-amber-950/60 px-2.5 py-1 text-[11px] font-bold uppercase text-amber-300"
              title="Clique para ver só esses voos"
            >
              <AlertTriangle size={13} /> {comAtencao} {comAtencao === 1 ? 'voo precisa' : 'voos precisam'} de atenção
            </button>
          )}
          <button type="button" onClick={() => setSoPendencia((s) => !s)} className={chip(soPendencia)}>
            <AlertTriangle size={13} /> Somente com pendência
          </button>
          <button
            type="button"
            onClick={filtro.desfazer}
            disabled={!filtro.podeDesfazer}
            className={`${chip(false)} disabled:cursor-not-allowed disabled:opacity-40`}
            title="Volta ao filtro aplicado anteriormente"
          >
            <RotateCcw size={13} /> Desfazer filtro
          </button>
          {!temFiltroData && (
            <button type="button" onClick={() => setTodosMeses((t) => !t)} className={chip(todosMeses)}>
              <CalendarDays size={13} /> {todosMeses ? 'Voltar ao mês vigente' : 'Ver todos os meses'}
            </button>
          )}
          <span className="font-mono text-[11px] uppercase text-slate-400">{lista.length} registos</span>
        </div>
      </div>
      {lista.length === 0 ? (
        <p className="py-10 text-center text-xs uppercase text-slate-500">
          {soPendencia ? 'Nenhum voo com pendência.' : a.pendencia === 'sem' ? 'Nenhum voo sem pendência.' : soMesVigente ? `Nenhum voo registado em ${nomeMes}.` : 'Nenhum voo encontrado.'}
        </p>
      ) : (
        <>
          <div className="space-y-3">
            {pag.itens.map((v) => (
              <TiraVoo key={v.id} v={v} onEditar={onEditar} onApagar={onApagar} />
            ))}
          </div>
          <BarraPaginas p={pag} />
        </>
      )}
    </div>
  );
}

function FormVoo({ aeronaves, voo, onSalvar, onCancelar, avisar }) {
  const [f, setF] = useState(() =>
    voo
      ? {
          aeronave: voo.aeronave,
          matricula: voo.matricula || '',
          rota: voo.rota || '',
          data_voo: voo.data_voo,
          hora_chamada: voo.hora_chamada || '',
          hora_decolagem: voo.hora_decolagem || '',
          hora_real: voo.hora_real || '',
          pax: String(voo.pax ?? ''),
          peso_pax: String(voo.peso_pax ?? ''),
          peso_bagagem: String(voo.peso_bagagem ?? ''),
          qtd_bagagens: String(voo.qtd_bagagens ?? '')
        }
      : {
          aeronave: '', matricula: '', rota: `${ORIGEM_PADRAO}-`, data_voo: hoje(),
          hora_chamada: '', hora_decolagem: '', hora_real: '',
          pax: '', peso_pax: '', peso_bagagem: '', qtd_bagagens: ''
        }
  );
  const [prev, setPrev] = useState(voo?.lista_prevista || '');
  const [real, setReal] = useState(voo?.lista_real || '');
  const [paxDest, setPaxDest] = useState(() =>
    Object.fromEntries(Object.entries(voo?.pax_destinos || {}).map(([k, x]) => [k, String(x)]))
  );
  const [salvando, setSalvando] = useState(false);
  const [alerta, setAlerta] = useState(null);
  const pendente = useRef(null);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setHora = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value.replace(/[^\d:]/g, '').slice(0, 5) }));
  const fecharHora = (k) => () => setF((s) => ({ ...s, [k]: normHora(s[k]) }));
  const mudarRota = (e) => setF((s) => ({ ...s, rota: formatarRota(e.target.value, s.rota) }));
  const fecharRotaCampo = () => setF((s) => ({ ...s, rota: fecharRota(s.rota) }));

  const totalPeso = (Number(f.peso_pax) || 0) + (Number(f.peso_bagagem) || 0);
  const temListas = Boolean(prev.trim() || real.trim());
  const cruz = useMemo(
    () =>
      temListas
        ? cruzar(prev, real)
        : {
            total_previsto: voo?.total_previsto || 0,
            embarcados: voo?.embarcados || 0,
            faltas: voo?.faltas || 0,
            extras: voo?.extras || 0
          },
    [prev, real, voo, temListas]
  );
  const pctFaltas = cruz.total_previsto ? ((cruz.faltas / cruz.total_previsto) * 100).toFixed(1) : '0.0';

  // PAX por destino (só quando a rota tem mais de um destino)
  const destinos = useMemo(() => destinosDaRota(f.rota), [f.rota]);
  const multi = destinos.length > 1;
  const somaDest = destinos.reduce((s, c) => s + (Number(paxDest[c]) || 0), 0);
  const paxTotal = Number(f.pax) || 0;
  const divergente = multi && somaDest !== paxTotal;
  const paxDestinos = multi ? Object.fromEntries(destinos.map((c) => [c, Number(paxDest[c]) || 0])) : {};

  const listaPend = pendenciasVoo({
    rota: f.rota,
    pax: f.pax,
    hora_chamada: normHora(f.hora_chamada),
    hora_decolagem: normHora(f.hora_decolagem),
    hora_real: normHora(f.hora_real),
    peso_pax: f.peso_pax,
    peso_bagagem: f.peso_bagagem,
    qtd_bagagens: f.qtd_bagagens,
    nomes_previsto: cruz.total_previsto,
    nomes_real: (cruz.embarcados || 0) + (cruz.extras || 0),
    pax_destinos: paxDestinos
  });

  const montarDados = () => ({
    aeronave: f.aeronave || aeronaves[0]?.modelo,
    matricula: f.matricula.trim().toUpperCase(),
    rota: fecharRota(f.rota.trim().toUpperCase()),
    data_voo: f.data_voo,
    hora_chamada: normHora(f.hora_chamada),
    hora_decolagem: normHora(f.hora_decolagem),
    hora_real: normHora(f.hora_real),
    pax: Number(f.pax) || 0,
    peso_pax: Number(f.peso_pax) || 0,
    peso_bagagem: Number(f.peso_bagagem) || 0,
    total_peso: totalPeso,
    qtd_bagagens: Number(f.qtd_bagagens) || 0,
    lista_prevista: prev.toUpperCase(),
    lista_real: real.toUpperCase(),
    pax_destinos: paxDestinos,
    ...cruz
  });

  const salvar = async (dados) => {
    setSalvando(true);
    await onSalvar(dados, voo?.id);
    setSalvando(false);
  };

  const enviar = async (e) => {
    e.preventDefault();
    const dados = montarDados();
    if (!dados.aeronave) return avisar('Cadastre uma aeronave antes de adicionar voos.', 'erro');
    if (listaPend.length > 0) {
      pendente.current = dados;
      setAlerta({
        tipo: 'aviso',
        titulo: 'Voo não está totalmente preenchido',
        texto: 'Foram encontradas as pendências abaixo. Deseja salvar mesmo assim?',
        itens: listaPend,
        botao: 'Salvar mesmo assim',
        botaoCancelar: 'Voltar e corrigir'
      });
      return;
    }
    await salvar(dados);
  };

  const num = (k) => ({ type: 'number', min: '0', inputMode: 'numeric', className: C.input, value: f[k], onChange: set(k), placeholder: '0' });
  const hora = (k, ph) => ({ className: C.input, value: f[k], onChange: setHora(k), onBlur: fecharHora(k), placeholder: ph, inputMode: 'numeric' });

  return (
    <>
      <form onSubmit={enviar} className={`${C.painel} mx-auto max-w-4xl space-y-6 p-6`}>
        <div className="flex items-center justify-between">
          <div className={C.titulo}>
            <PlusCircle size={15} /> {voo ? 'Editar voo' : 'Adicionar voo'} — Posto CAN BR
          </div>
          {voo && (
            <button type="button" onClick={onCancelar} className="text-[11px] font-bold uppercase text-rose-400 underline">
              Cancelar edição
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Campo rotulo="Tipo de aeronave FAB">
            <select className={C.input} value={f.aeronave || aeronaves[0]?.modelo || ''} onChange={set('aeronave')}>
              {aeronaves.map((a) => (
                <option key={a.id} value={a.modelo}>{a.modelo}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Matrícula (não obrigatória)">
            <input className={C.input} value={f.matricula} onChange={set('matricula')} placeholder="EX: FAB 2310" />
          </Campo>
          <Campo rotulo="Rota (ex: SBBR-SBGR-SBGL)">
            <input className={C.input} value={f.rota} onChange={mudarRota} onBlur={fecharRotaCampo} placeholder="SBBR-SBGR-SBGL" />
          </Campo>

          <Campo rotulo="Data do voo">
            <input type="date" required className={C.input} value={f.data_voo} onChange={set('data_voo')} />
          </Campo>
          <Campo rotulo="Hora de chamada">
            <input {...hora('hora_chamada', '1330')} />
          </Campo>
          <Campo rotulo="Hora de decolagem (prevista)">
            <input {...hora('hora_decolagem', '1530')} />
          </Campo>

          <Campo rotulo="Hora real (atendimento)">
            <input {...hora('hora_real', '1430')} />
          </Campo>
          <Campo rotulo="Total de passageiros (PAX)"><input {...num('pax')} /></Campo>
          <Campo rotulo="Peso de PAX (kg)"><input {...num('peso_pax')} /></Campo>

          <Campo rotulo="Peso de bagagem (kg)"><input {...num('peso_bagagem')} /></Campo>
          <Campo rotulo="Total de peso (auto)">
            <div className={`${C.input} font-bold text-sky-400`}>{totalPeso} KG</div>
          </Campo>
          <Campo rotulo="Quantidade de bagagens"><input {...num('qtd_bagagens')} /></Campo>
        </div>

        {multi && (
          <div className={`${C.caixa} space-y-3 p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase text-sky-400">PAX por destino</span>
              <span className={`font-mono text-xs font-bold ${divergente ? 'text-amber-400' : 'text-emerald-400'}`}>
                Soma dos destinos: {somaDest} · PAX total: {paxTotal}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {destinos.map((c) => (
                <Campo key={c} rotulo={c}>
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    className={C.input}
                    value={paxDest[c] ?? ''}
                    onChange={(e) => setPaxDest((s) => ({ ...s, [c]: e.target.value }))}
                    placeholder="0"
                  />
                </Campo>
              ))}
            </div>
            {divergente && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-700 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>
                  ALERTA: a soma dos PAX por destino ({somaDest}) é diferente do PAX total ({paxTotal}).
                </span>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 border-t border-slate-600 pt-5 md:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase text-sky-400">
              <FileText size={13} /> 1. Copiar & colar relação principal
            </div>
            <p className="mb-2 text-[10px] text-slate-500">Patentes (2S, SGT, CEL) são ignoradas no cruzamento de nomes</p>
            <textarea rows="5" className={C.input} value={prev} onChange={(e) => setPrev(e.target.value)} placeholder={'2S JOAO DA SILVA\nSGT MARIA OLIVEIRA\nCEL CARLOS SOUZA'} />
            <p className={`mt-1 text-[10px] ${contarNomes(prev) === 0 ? 'text-amber-400' : 'text-slate-500'}`}>{contarNomes(prev)} nomes</p>
          </div>
          <div>
            <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase text-emerald-400">
              <Users size={13} /> 2. Copiar & colar efetivamente embarcados
            </div>
            <p className="mb-2 text-[10px] text-slate-500">O nome limpo coincidirá mesmo se omitir a patente nesta lista</p>
            <textarea rows="5" className={C.input} value={real} onChange={(e) => setReal(e.target.value)} placeholder={'JOAO DA SILVA\nMARIA OLIVEIRA\nNOVO PASSAGEIRO'} />
            <p className={`mt-1 text-[10px] ${contarNomes(real) === 0 ? 'text-amber-400' : 'text-slate-500'}`}>{contarNomes(real)} nomes</p>
          </div>
        </div>

        <div className={`${C.caixa} grid grid-cols-2 gap-4 p-4 text-center sm:grid-cols-5`}>
          {[
            ['Total previsto', cruz.total_previsto, 'text-slate-100'],
            ['Embarcados', cruz.embarcados, 'text-sky-400'],
            ['Faltas', cruz.faltas, 'text-amber-400'],
            ['Extras (+)', cruz.extras, 'text-emerald-400'],
            ['% Faltas', `${pctFaltas}%`, 'text-rose-400']
          ].map(([r, v, cor]) => (
            <div key={r}>
              <div className="text-[10px] uppercase text-slate-500">{r}</div>
              <div className={`font-mono text-lg font-bold ${cor}`}>{v}</div>
            </div>
          ))}
        </div>
        {voo && !temListas && (
          <p className="text-[10px] text-slate-500">Os números acima são os já guardados. Cole as listas novamente apenas se quiser recalcular.</p>
        )}

        <button type="submit" disabled={salvando} className={`${C.botao} w-full py-4`}>
          {salvando ? 'A guardar…' : voo ? 'Salvar alterações do voo' : 'Salvar voo e gerar relatório do Posto CAN BR'}
        </button>
      </form>

      <Modal
        dados={alerta}
        onCancelar={() => setAlerta(null)}
        onConfirmar={async () => {
          setAlerta(null);
          await salvar(pendente.current);
        }}
      />
    </>
  );
}

const NOVO_DESEMB = () => ({ aeronave: '', matricula: '', rota: '', data_voo: hoje(), desembarcados: '' });

function TelaDesembarque({ desembarques, aeronaves, onSalvar, onApagar, avisar }) {
  const filtro = useFiltro('desembarque');
  const [f, setF] = useState(NOVO_DESEMB);
  const [editando, setEditando] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const formRef = useRef(null);

  const lista = useMemo(() => filtrarVoos(desembarques, filtro.aplicado), [desembarques, filtro.aplicado]);
  const pag = usePaginas(lista, JSON.stringify(filtro.aplicado));
  const total = somar(lista, 'desembarcados');
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const mudarRota = (e) => setF((s) => ({ ...s, rota: formatarRota(e.target.value, s.rota) }));
  const fecharRotaCampo = () => setF((s) => ({ ...s, rota: fecharRota(s.rota) }));

  const editar = (d) => {
    setEditando(d);
    setF({
      aeronave: d.aeronave,
      matricula: d.matricula || '',
      rota: d.rota || '',
      data_voo: d.data_voo,
      desembarcados: String(d.desembarcados ?? '')
    });
    if (formRef.current) formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const cancelar = () => {
    setEditando(null);
    setF(NOVO_DESEMB());
  };

  const enviar = async (e) => {
    e.preventDefault();
    const aeronave = f.aeronave || aeronaves[0]?.modelo;
    if (!aeronave) return avisar('Cadastre uma aeronave antes de incluir voos.', 'erro');
    const qtd = Number(f.desembarcados);
    if (f.desembarcados === '' || !Number.isFinite(qtd) || qtd < 0) {
      return avisar('Informe a quantidade de desembarcados.', 'erro');
    }
    setSalvando(true);
    const ok = await onSalvar(
      {
        aeronave,
        matricula: f.matricula.trim().toUpperCase(),
        rota: fecharRota(f.rota.trim().toUpperCase()),
        data_voo: f.data_voo,
        desembarcados: Math.floor(qtd)
      },
      editando?.id
    );
    setSalvando(false);
    if (ok) cancelar();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <form ref={formRef} onSubmit={enviar} className={`${C.painel} space-y-4 p-5`}>
        <div className="flex items-center justify-between">
          <div className={C.titulo}>
            <UserCheck size={15} /> {editando ? 'Editar voo de desembarque' : 'Incluir voo de desembarque'}
          </div>
          {editando && (
            <button type="button" onClick={cancelar} className="text-[11px] font-bold uppercase text-rose-400 underline">
              Cancelar edição
            </button>
          )}
        </div>
        <p className="text-[11px] text-slate-400">
          Registe o voo e informe quantos passageiros desembarcaram nele. Este registo é independente dos voos adicionados
          no Painel de Voos.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Campo rotulo="Tipo de aeronave FAB">
            <select className={C.input} value={f.aeronave || aeronaves[0]?.modelo || ''} onChange={set('aeronave')}>
              {aeronaves.map((a) => (
                <option key={a.id} value={a.modelo}>{a.modelo}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Data do voo">
            <input type="date" required className={C.input} value={f.data_voo} onChange={set('data_voo')} />
          </Campo>
          <Campo rotulo="Matrícula (opcional)">
            <input className={C.input} value={f.matricula} onChange={set('matricula')} placeholder="EX: FAB 2310" />
          </Campo>
          <Campo rotulo="Rota / origem (opcional)">
            <input className={C.input} value={f.rota} onChange={mudarRota} onBlur={fecharRotaCampo} placeholder="SBGR-SBBR" />
          </Campo>
          <Campo rotulo="Qtd desembarcados">
            <input
              type="number"
              min="0"
              inputMode="numeric"
              required
              className={C.input}
              value={f.desembarcados}
              onChange={set('desembarcados')}
              placeholder="0"
            />
          </Campo>
        </div>
        <button type="submit" disabled={salvando} className={`${C.botao} w-full py-4`}>
          {salvando ? 'A guardar…' : editando ? 'Salvar alterações do desembarque' : 'Incluir voo de desembarque'}
        </button>
      </form>

      <div className={`${C.painel} space-y-4 p-5`}>
        <div className={C.titulo}>
          <Filter size={14} /> Filtros de desembarque
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <CamposFiltro f={filtro.rascunho} setF={filtro.setRascunho} aeronaves={aeronaves} />
        </div>
        <BotoesFiltro filtro={filtro} />
      </div>

      <div className={`${C.painel} flex flex-wrap items-center justify-between gap-3 px-5 py-4`}>
        <h3 className="text-xs font-bold uppercase text-slate-100">Voos de desembarque registados</h3>
        <div className="flex items-center gap-4 font-mono text-[11px] uppercase text-slate-400">
          <span>{lista.length} voos</span>
          <span className="text-sky-300">
            Total desembarcados: <b className="text-slate-100">{total}</b>
          </span>
        </div>
      </div>

      {lista.length === 0 ? (
        <p className="py-10 text-center text-xs uppercase text-slate-500">Nenhum desembarque encontrado.</p>
      ) : (
        <>
          <div className="space-y-3">
            {pag.itens.map((d) => (
              <TiraDesemb key={d.id} d={d} onEditar={editar} onApagar={onApagar} />
            ))}
          </div>
          <BarraPaginas p={pag} />
        </>
      )}
    </div>
  );
}

function TelaAeronaves({ aeronaves, onAdicionar, onEditar, onRemover }) {
  const [modelo, setModelo] = useState('');
  const [editando, setEditando] = useState(null);
  const [propagar, setPropagar] = useState(true);
  const cancelar = () => {
    setEditando(null);
    setModelo('');
    setPropagar(true);
  };
  const iniciarEdicao = (a) => {
    setEditando(a);
    setModelo(a.modelo);
    setPropagar(true);
  };
  const enviar = async (e) => {
    e.preventDefault();
    const novo = modelo.trim().toUpperCase();
    if (!novo) return;
    if (editando) {
      if (novo === editando.modelo) return cancelar();
      const ok = await onEditar(editando, novo, propagar);
      if (ok) cancelar();
      return;
    }
    const ok = await onAdicionar(novo);
    if (ok) setModelo('');
  };
  return (
    <div className={`${C.painel} mx-auto max-w-xl space-y-5 p-6`}>
      <div className={C.titulo}>
        <Plane size={15} /> Registar e gerir aeronaves FAB
      </div>
      <form onSubmit={enviar} className="space-y-4">
        {editando && (
          <div className="rounded-xl border border-amber-600/60 bg-amber-950/40 px-3 py-2 text-[11px] font-bold uppercase text-amber-300">
            Editando: {editando.modelo}
          </div>
        )}
        <Campo rotulo={editando ? 'Novo nome do modelo' : 'Modelo da aeronave'}>
          <input className={C.input} value={modelo} onChange={(e) => setModelo(e.target.value)} placeholder="EX: C-130 HÉRCULES" required />
        </Campo>
        {editando && (
          <label className="flex cursor-pointer items-start gap-2 text-[11px] uppercase text-slate-300">
            <input type="checkbox" className="sem-caixa mt-0.5" checked={propagar} onChange={(e) => setPropagar(e.target.checked)} />
            Atualizar também os voos e desembarques já registados com o nome antigo
          </label>
        )}
        <div className="flex gap-3">
          <button type="submit" className={`${C.botao} flex-1`}>{editando ? 'Salvar alteração' : 'Adicionar aeronave'}</button>
          {editando && (
            <button type="button" onClick={cancelar} className={C.botaoSec}>Cancelar</button>
          )}
        </div>
      </form>
      <div className="space-y-2 border-t border-slate-600 pt-5">
        <h3 className="text-xs font-bold uppercase text-slate-100">Aeronaves registradas:</h3>
        {aeronaves.map((a) => (
          <div key={a.id} className={`${C.caixa} flex items-center justify-between px-3 py-3 ${editando?.id === a.id ? 'border-amber-500' : ''}`}>
            <span className="font-mono text-xs font-bold uppercase text-sky-300">{a.modelo}</span>
            <div className="flex items-center gap-3">
              <ShieldCheck size={15} className="text-emerald-400" />
              <button type="button" onClick={() => iniciarEdicao(a)} className="text-sky-400 hover:text-sky-300" title="Editar">
                <Pencil size={15} />
              </button>
              <button type="button" onClick={() => onRemover(a)} className="text-rose-400 hover:text-rose-300" title="Remover">
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TelaRelatorio({ voos, desembarques, aeronaves }) {
  const filtro = useFiltro('relatorio');
  const lista = useMemo(() => filtrarVoos(voos, filtro.aplicado), [voos, filtro.aplicado]);
  const listaDesemb = useMemo(() => filtrarVoos(desembarques, filtro.aplicado), [desembarques, filtro.aplicado]);

  const relatorio = (
    <div className="rounded-2xl bg-white p-8 text-slate-900 print:rounded-none print:p-0">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-900 pb-4">
        <div>
          <h2 className="text-2xl font-extrabold uppercase">Comando da Aeronáutica</h2>
          <p className="text-sm font-bold uppercase">Base Aérea de Brasília — Posto CAN BR</p>
          <p className="text-xs uppercase text-slate-500">Relatório operacional de voos</p>
        </div>
        <div className="text-right font-mono text-[11px] uppercase text-slate-500">
          <div>Emitido em: {fmtData(hoje())}</div>
          <div>Voos: {lista.length}</div>
          <div>Voos de desembarque: {listaDesemb.length}</div>
        </div>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead>
            <tr className="bg-[#29303a] text-[10px] uppercase text-slate-100">
              {['Data / Dia', 'Aeronave / Matr.', 'Rota', 'Pax', 'Peso total', 'Efetividade'].map((h) => (
                <th key={h} className="px-3 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map((v) => (
              <tr key={v.id} className="border-b border-slate-200">
                <td className="px-3 py-3 font-mono">
                  {v.data_voo}
                  <div className="text-[9px] uppercase text-slate-500">{diaSemana(v.data_voo)}</div>
                </td>
                <td className="px-3 py-3 font-bold uppercase">
                  {v.aeronave}{v.matricula ? ` (${v.matricula})` : ''}
                </td>
                <td className="px-3 py-3 font-mono">{v.rota}</td>
                <td className="px-3 py-3 font-mono font-bold">{v.pax}</td>
                <td className="px-3 py-3 font-mono font-bold">{v.total_peso} KG</td>
                <td className="px-3 py-3 font-mono font-bold text-emerald-700">
                  {fmtEf(calcEfetividade(v.hora_chamada, v.hora_decolagem, v.hora_real))}
                </td>
              </tr>
            ))}
            {lista.length > 0 && (
              <tr className="bg-slate-100 font-bold">
                <td className="px-3 py-3 uppercase" colSpan="3">Total</td>
                <td className="px-3 py-3 font-mono">{somar(lista, 'pax')}</td>
                <td className="px-3 py-3 font-mono">{somar(lista, 'total_peso')} KG</td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {listaDesemb.length > 0 && (
        <div className="mt-8 overflow-x-auto">
          <h3 className="mb-2 text-xs font-extrabold uppercase">Desembarques registados</h3>
          <table className="w-full min-w-[480px] text-left text-xs">
            <thead>
              <tr className="bg-[#29303a] text-[10px] uppercase text-slate-100">
                {['Data / Dia', 'Aeronave / Matr.', 'Rota', 'Desembarcados'].map((h) => (
                  <th key={h} className="px-3 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {listaDesemb.map((d) => (
                <tr key={d.id} className="border-b border-slate-200">
                  <td className="px-3 py-3 font-mono">
                    {d.data_voo}
                    <div className="text-[9px] uppercase text-slate-500">{diaSemana(d.data_voo)}</div>
                  </td>
                  <td className="px-3 py-3 font-bold uppercase">
                    {d.aeronave}{d.matricula ? ` (${d.matricula})` : ''}
                  </td>
                  <td className="px-3 py-3 font-mono">{d.rota}</td>
                  <td className="px-3 py-3 font-mono font-bold">{d.desembarcados}</td>
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold">
                <td className="px-3 py-3 uppercase" colSpan="3">Total desembarcados</td>
                <td className="px-3 py-3 font-mono">{somar(listaDesemb, 'desembarcados')}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-16 flex items-end justify-between border-t border-slate-300 pt-4 text-[11px] uppercase">
        <div>
          <div className="mb-1 w-64 border-b border-slate-900" />
          <b>Chefe do Posto CAN BR (SBBR)</b>
        </div>
        <span className="text-slate-500">Sistema PCAN-BR — Controlo operacional</span>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className={`${C.painel} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-600 pb-4">
          <div className={C.titulo}>
            <Printer size={15} /> Gerador e impressão de relatório — Posto CAN BR
          </div>
          <button onClick={() => window.print()} className={`${C.botao} flex items-center gap-2`}>
            <Printer size={14} /> Imprimir / Exportar PDF
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CamposFiltro
            f={filtro.rascunho}
            setF={filtro.setRascunho}
            aeronaves={aeronaves}
            comMes={false}
            rotulos={{ inicial: 'Data inicial (período)', final: 'Data final (período)', data: 'Data específica (dia comum)' }}
          />
        </div>
        <BotoesFiltro filtro={filtro} />
      </div>
      {relatorio}
      {createPortal(<div className="print-only">{relatorio}</div>, document.body)}
    </div>
  );
}

function TelaUsuarios({ usuario, usuarios, onSenha, onCriar, onRemover, onResetar }) {
  const [novaSenha, setNovaSenha] = useState('');
  const [nome, setNome] = useState('');
  const [senha, setSenha] = useState('');
  const [perfil, setPerfil] = useState('operador');
  const [resetId, setResetId] = useState(null);
  const [senhaReset, setSenhaReset] = useState('');

  const trocar = async () => {
    if (await onSenha(novaSenha)) setNovaSenha('');
  };
  const criar = async (e) => {
    e.preventDefault();
    if (await onCriar(nome, senha, perfil)) {
      setNome('');
      setSenha('');
      setPerfil('operador');
    }
  };
  const gerarTemp = () => {
    const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = crypto.getRandomValues(new Uint32Array(8));
    setSenhaReset(Array.from(bytes, (n) => alfabeto[n % alfabeto.length]).join(''));
  };
  const abrirReset = (u) => {
    setResetId((atual) => (atual === u.id ? null : u.id));
    setSenhaReset('');
  };
  const salvarReset = async (u) => {
    if (await onResetar(u, senhaReset)) {
      setResetId(null);
      setSenhaReset('');
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className={`${C.painel} space-y-4 p-6`}>
        <div className={C.titulo}>
          <KeyRound size={15} /> Segurança e senha do administrador {usuario.nome}
        </div>
        <Campo rotulo={`Nova senha para o administrador ${usuario.nome}`}>
          <input type="password" className={C.input} value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} placeholder="DIGITE A NOVA SENHA" />
        </Campo>
        <button onClick={trocar} className={`${C.botao} w-full`}>Atualizar senha do administrador</button>
      </div>

      <form onSubmit={criar} className={`${C.painel} space-y-4 p-6`}>
        <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-400">
          <UserPlus size={15} /> Cadastrar novo utilizador / operador
        </div>
        <Campo rotulo="Nome do utilizador">
          <input className={C.input} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="EX: 2S OLIVEIRA" required />
        </Campo>
        <Campo rotulo="Senha de acesso">
          <input type="password" className={C.input} value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="MÍNIMO 6 CARACTERES" required />
        </Campo>
        <Campo rotulo="Perfil (operador, carga, gerente carga ou administrador)">
          <select className={C.input} value={perfil} onChange={(e) => setPerfil(e.target.value)}>
            <option value="operador">OPERADOR</option>
            <option value="carga">CARGA (SÓ A ABA CARGA)</option>
            <option value="gerente_carga">GERENTE CARGA (DASHBOARD, CARGA, PRESTAÇÃO, RELATÓRIO, LIXEIRA)</option>
            <option value="admin">ADMINISTRADOR</option>
          </select>
        </Campo>
        <button type="submit" className="w-full rounded-xl bg-emerald-600 py-3 text-xs font-bold uppercase text-slate-100 hover:bg-emerald-500">
          Cadastrar utilizador
        </button>
      </form>

      <div className={`${C.painel} space-y-3 p-6`}>
        <h3 className="text-xs font-bold uppercase text-slate-100">Utilizadores com acesso ao sistema ({usuarios.length})</h3>
        {usuarios.map((u) => (
          <div key={u.id} className={`${C.caixa} px-3 py-3`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold uppercase text-sky-300">{u.nome}</div>
                <div className="mt-0.5 text-[11px] uppercase text-slate-400">
                  Último acesso:{' '}
                  <span className="font-mono text-slate-100">{u.ultimo_acesso ? fmtTs(u.ultimo_acesso) : 'nunca acessou'}</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded border border-sky-800 bg-sky-950/50 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-300">
                  {ROTULO_PERFIL[u.perfil] || 'Operador'}
                </span>
                <button
                  type="button"
                  onClick={() => abrirReset(u)}
                  className="flex items-center gap-1 text-[11px] font-bold uppercase text-amber-400 hover:text-amber-300"
                >
                  <KeyRound size={13} /> Redefinir senha
                </button>
                {u.id !== usuario.id && (
                  <button type="button" onClick={() => onRemover(u)} className="text-rose-400 hover:text-rose-300" title="Remover">
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
            {resetId === u.id && (
              <div className="mt-3 space-y-2 border-t border-slate-600 pt-3">
                <div className="text-[11px] uppercase text-slate-400">Nova senha para {u.nome} (mínimo 6 caracteres)</div>
                <div className="flex flex-wrap gap-2">
                  <input
                    className={`${C.input} sem-caixa min-w-[160px] flex-1`}
                    value={senhaReset}
                    onChange={(e) => setSenhaReset(e.target.value)}
                    placeholder="Digite ou gere uma senha"
                  />
                  <button type="button" onClick={gerarTemp} className={C.botaoSec}>Gerar senha</button>
                  <button type="button" onClick={() => salvarReset(u)} className={C.botao}>Salvar</button>
                </div>
                <p className="text-[10px] text-slate-500">
                  Anote e repasse a nova senha ao utilizador. Depois de salvar ela não poderá ser consultada novamente.
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function TelaLixeira({ voos, onRestaurar, onExcluirDef, cargas = [], onRestaurarCarga, onExcluirDefCarga, mostrarVoos = true }) {
  const [secao, setSecao] = useState(mostrarVoos ? 'voos' : 'cargas');
  const verVoos = mostrarVoos && secao === 'voos';
  const total = verVoos ? voos.length : cargas.length;
  const acoes = (aoRestaurar, aoExcluir) => (
    <div className="flex items-center justify-end gap-5 border-t border-slate-600 pt-3 text-[11px] font-bold uppercase">
      <button onClick={aoRestaurar} className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300">
        <RotateCcw size={13} /> Restaurar
      </button>
      <button onClick={aoExcluir} className="flex items-center gap-1 text-rose-400 hover:text-rose-300">
        <Trash2 size={13} /> Excluir definitivamente
      </button>
    </div>
  );
  const excluidoPor = (r) => (
    <div className="rounded-lg border border-rose-900/60 bg-rose-950/20 px-3 py-2 text-[11px] uppercase text-rose-300">
      Excluído por <b className="font-mono text-slate-100">{r.excluido_por || '—'}</b>{' '}
      <span className="font-mono">({fmtTs(r.excluido_em)})</span>
    </div>
  );
  return (
    <div className="space-y-6">
      <div className={`${C.painel} flex flex-wrap items-center justify-between gap-3 px-5 py-4`}>
        <div className="flex items-center gap-2 text-xs font-bold uppercase text-rose-400">
          <Trash2 size={15} /> Lixeira — {verVoos ? 'voos excluídos' : 'cargas excluídas'}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {mostrarVoos && (
            <div className="flex gap-2">
              {[['voos', `Voos (${voos.length})`, Plane], ['cargas', `Carga (${cargas.length})`, Package]].map(([id, rot, Ic]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSecao(id)}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] font-bold uppercase transition ${
                    secao === id ? 'border-sky-500 bg-sky-900/60 text-sky-100' : 'border-slate-500 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Ic size={12} /> {rot}
                </button>
              ))}
            </div>
          )}
          <span className="font-mono text-[11px] uppercase text-slate-400">{total} registos</span>
        </div>
      </div>
      {total === 0 ? (
        <p className="py-10 text-center text-xs uppercase text-slate-500">A lixeira está vazia.</p>
      ) : verVoos ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {voos.map((v) => (
            <div key={v.id} className={`${C.painel} space-y-4 p-5`}>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold uppercase text-sky-400">{v.aeronave}</h3>
                  <p className="mt-1 text-[11px] uppercase text-slate-400">
                    Matrícula: <b className="font-mono text-slate-100">{v.matricula || 'N/D'}</b>
                  </p>
                </div>
                <div className="text-right">
                  <span className="rounded-md bg-slate-700/80 px-2 py-1 font-mono text-[11px] font-bold text-sky-300">{v.rota || '—'}</span>
                  <p className="mt-1 font-mono text-[10px] text-slate-500">{v.data_voo}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Caixa rotulo="Pax" valor={v.pax} />
                <Caixa rotulo="Bagagem" valor={`${v.peso_bagagem} KG`} />
                <Caixa rotulo="Total" valor={`${v.total_peso} KG`} destaque />
              </div>
              {excluidoPor(v)}
              {acoes(() => onRestaurar(v), () => onExcluirDef(v))}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {cargas.map((c) => (
            <div key={c.id} className={`${C.painel} space-y-4 p-5`}>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold uppercase text-sky-400">{c.aeronave || '—'}</h3>
                  <p className="mt-1 text-[11px] uppercase text-slate-400">
                    Matrícula: <b className="font-mono text-slate-100">{c.matricula || 'N/D'}</b>
                  </p>
                  <p className="mt-1 text-[11px] uppercase text-slate-400">
                    Manifesto: <b className="font-mono text-slate-100">{c.manual ? 'MANUAL' : c.manifesto || '—'}</b>
                  </p>
                </div>
                <div className="text-right">
                  <span className={`rounded-md px-2 py-1 font-mono text-[11px] font-bold uppercase ${c.tipo === 'expedido' ? 'bg-amber-900/50 text-amber-300' : 'bg-emerald-900/50 text-emerald-300'}`}>
                    {c.tipo === 'expedido' ? 'Expedida' : 'Recebida'}
                  </span>
                  <p className="mt-1 font-mono text-[10px] text-slate-500">{c.data_voo}</p>
                  <p className="mt-0.5 font-mono text-[10px] uppercase text-slate-400">{c.terminal || '—'}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Caixa rotulo="Volumes" valor={fmtNum(c.qtd_volumes)} />
                <Caixa rotulo="Peso" valor={`${fmtNum(c.peso_total, 1)} KG`} destaque />
                <Caixa rotulo="Cubagem" valor={`${fmtNum(c.cubagem_total, 3)} M³`} />
              </div>
              {excluidoPor(c)}
              {acoes(() => onRestaurarCarga(c), () => onExcluirDefCarga(c))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TelaHistorico({ historico }) {
  const [tabela, setTabela] = useState('');
  const [autor, setAutor] = useState('');
  const [mostrar, setMostrar] = useState(30);
  const autores = useMemo(() => [...new Set(historico.map((h) => h.usuario))].sort(), [historico]);
  const lista = useMemo(
    () => historico.filter((h) => (!tabela || h.tabela === tabela) && (!autor || h.usuario === autor)),
    [historico, tabela, autor]
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className={`${C.painel} space-y-4 p-5`}>
        <div className={C.titulo}>
          <Clock size={15} /> Histórico de alterações — quem alterou, quando e o quê
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Tipo de registo">
            <select className={C.input} value={tabela} onChange={(e) => setTabela(e.target.value)}>
              <option value="">TODOS</option>
              <option value="voos">VOOS</option>
              <option value="desembarques">DESEMBARQUES</option>
              <option value="cargas">CARGAS</option>
              <option value="aeronaves">AERONAVES</option>
              <option value="usuarios">UTILIZADORES</option>
            </select>
          </Campo>
          <Campo rotulo="Feito por">
            <select className={C.input} value={autor} onChange={(e) => setAutor(e.target.value)}>
              <option value="">TODOS</option>
              {autores.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </Campo>
        </div>
        <p className="text-[11px] text-slate-500">Mostra as últimas 300 alterações registadas.</p>
      </div>

      {lista.length === 0 ? (
        <p className="py-10 text-center text-xs uppercase text-slate-500">Nenhuma alteração registada.</p>
      ) : (
        <div className="space-y-3">
          {lista.slice(0, mostrar).map((h) => {
            const alts = Array.isArray(h.alteracoes) ? h.alteracoes : [];
            return (
              <div key={h.id} className={`${C.painel} space-y-2 px-5 py-4`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${COR_ACAO[h.acao] || 'border-slate-500 text-slate-300'}`}>
                      {h.acao}
                    </span>
                    <span className="text-xs font-bold uppercase text-sky-300">{ROTULO_TABELA[h.tabela] || h.tabela}</span>
                    <span className="text-xs uppercase text-slate-100">{h.resumo}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {fmtTs(h.criado_em)} · <b className="text-slate-100">{h.usuario}</b>
                  </span>
                </div>
                {alts.length > 0 && (
                  <ul className="space-y-1 border-t border-slate-600 pt-2 text-xs">
                    {alts.map((d) => (
                      <li key={d.campo} className="flex flex-wrap items-center gap-x-2 text-slate-300">
                        <b className="uppercase text-slate-400">{d.campo}:</b>
                        {d.texto ? (
                          <span>{d.texto}</span>
                        ) : (
                          <>
                            <span className="font-mono text-rose-300 line-through">{d.de}</span>
                            <span>→</span>
                            <span className="font-mono text-emerald-300">{d.para}</span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          {lista.length > mostrar && (
            <button onClick={() => setMostrar((m) => m + 30)} className={`${C.botaoSec} w-full`}>
              Mostrar mais ({lista.length - mostrar} restantes)
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------
   CARGA — manifestos recebidos e expedidos pelo Posto CAN BR
   Um registo por manifesto; cada manifesto tem uma lista de volumes.
   --------------------------------------------------------------- */
const AERONAVES_EXTRA_CARGA = ['TERRESTRE', 'OUTROS'];
const TERMINAIS_PADRAO = [
  'BAAN', 'BABV', 'BACG', 'BAGL', 'BANT', 'CTLA', 'PCAN-AF', 'PCAN-AN', 'PCAN-BE', 'PCAN-BV', 'PCAN-CC', 'PCAN-CG',
  'PCAN-CO', 'PCAN-GR', 'PCAN-LS', 'PCAN-MN', 'PCAN-NT', 'PCAN-PV', 'PCAN-RF', 'PCAN-SJ', 'PCAN-SM', 'PCAN-SV', 'PCAN-YS', 'TCTL-GL'
];
const NOVO_VOLUME = () => ({ volume: '', qtd: '', peso: '', cubagem: '', obs: '', ciente: false });
const CAMPOS_VOLUME = ['volume', 'qtd', 'peso', 'cubagem', 'obs'];
const volumePreenchido = (v) => CAMPOS_VOLUME.some((k) => String(v[k] ?? '').trim() !== '');
// Cubagem discrepante do peso: mais de 50 m³ num volume, ou mais de 1 m³ por kg
const cubagemDiscrepante = (v) => {
  const kg = Number(v.peso) || 0;
  const m3 = Number(v.cubagem) || 0;
  return kg > 0 && m3 > 0 && (m3 > 50 || m3 / kg > 1);
};
const NOVA_CARGA = (tipo = 'recebido') => ({
  tipo, manifesto: '', manual: false, data_voo: hoje(), aeronave: '', matricula: '', voo_id: '', terminal: ''
});
const fmtNum = (n, casas = 0) =>
  Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const totaisVolumes = (vols) =>
  (vols || []).reduce(
    (t, v) => ({ qtd: t.qtd + (Number(v.qtd) || 0), peso: t.peso + (Number(v.peso) || 0), cubagem: t.cubagem + (Number(v.cubagem) || 0) }),
    { qtd: 0, peso: 0, cubagem: 0 }
  );
const resumoVooCarga = (v) => [v.aeronave, v.matricula, v.rota].filter(Boolean).join(' · ');

// Pendências de um manifesto de carga (alerta ao salvar e alerta piscando na tira)
const pendenciasCarga = (c) => {
  const p = [];
  if (!c.manual && !String(c.manifesto || '').trim()) p.push('Número do manifesto não informado');
  if (!String(c.terminal || '').trim()) p.push(c.tipo === 'expedido' ? 'Terminal de destino não informado' : 'Terminal de origem não informado');
  const vols = c.volumes || [];
  if (vols.length === 0) p.push('Nenhum volume informado');
  vols.forEach((v, i) => {
    const n = `Volume ${i + 1}`;
    if (!String(v.volume || '').trim()) p.push(`${n}: número do volume não informado`);
    if (!(Number(v.qtd) > 0)) p.push(`${n}: quantidade de volumes não informada`);
    if (!(Number(v.peso) > 0)) p.push(`${n}: peso não informado`);
    if (cubagemDiscrepante(v) && !v.ciente) {
      p.push(`${n}: cubagem discrepante do peso (${fmtNum(Number(v.cubagem), 3)} m³ para ${fmtNum(Number(v.peso), 1)} kg) sem confirmação de ciência`);
    }
  });
  return p;
};

function TiraCarga({ c, voo, onEditar, onApagar }) {
  const exp = c.tipo === 'expedido';
  const pend = pendenciasCarga(c);
  const [aberto, setAberto] = useState(false);
  const vols = c.volumes || [];
  return (
    <div className={`${C.painel} overflow-hidden border-l-4 ${pend.length ? 'border-l-amber-500' : exp ? 'border-l-sky-500' : 'border-l-emerald-500'}`}>
      <TiraCabecalho Icone={Package} aeronave={c.aeronave} matricula={c.matricula} data={c.data_voo}>
        <span
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold uppercase ${
            exp ? 'border-sky-700 bg-sky-950/40 text-sky-300' : 'border-emerald-700 bg-emerald-950/40 text-emerald-400'
          }`}
        >
          {exp ? <ArrowUpFromLine size={13} /> : <ArrowDownToLine size={13} />} {exp ? 'Expedido' : 'Recebido'}
        </span>
        {pend.length > 0 && (
          <span className="alerta-piscar flex items-center gap-1.5 rounded-lg border border-amber-500 bg-amber-950/60 px-2.5 py-1.5 text-[11px] font-bold uppercase text-amber-300">
            <AlertTriangle size={14} /> Atenção: Faltam dados
          </span>
        )}
      </TiraCabecalho>

      <div className="grid grid-cols-1 gap-x-8 gap-y-5 px-5 py-4 md:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1.5fr_1.4fr]">
        <Bloco titulo="Manifesto">
          <div className="font-mono text-sm font-bold text-slate-100">{c.manual ? 'MANUAL' : c.manifesto || '—'}</div>
          <p className="mt-1 text-[11px] uppercase text-slate-400">
            {exp ? 'Destino' : 'Origem'}: <b className="font-mono text-sky-300">{c.terminal || 'N/D'}</b>
          </p>
        </Bloco>

        <Bloco titulo="Volumes">
          <div className="font-mono text-2xl font-extrabold leading-none text-slate-100">{fmtNum(c.qtd_volumes)}</div>
          <div className="mt-1 text-[10px] uppercase text-slate-400">{c.qtd_itens ?? vols.length} {Number(c.qtd_itens ?? vols.length) === 1 ? 'item' : 'itens'} no manifesto</div>
        </Bloco>

        <Bloco titulo="Peso e cubagem">
          <div className="grid grid-cols-2 gap-2">
            <Celula rotulo="Peso total" valor={`${fmtNum(c.peso_total, 1)} KG`} destaque />
            <Celula rotulo="Cubagem" valor={`${fmtNum(c.cubagem_total, 3)} M³`} />
          </div>
        </Bloco>

        <Bloco titulo="Voo vinculado">
          {voo ? (
            <p className="flex items-start gap-1.5 text-xs uppercase text-slate-200">
              <Link2 size={13} className="mt-0.5 shrink-0 text-sky-400" />
              <span className="font-mono">{resumoVooCarga(voo)}</span>
            </p>
          ) : (
            <span className="text-xs uppercase text-slate-500">{c.aeronave === 'TERRESTRE' ? 'Transporte terrestre' : 'Sem voo vinculado'}</span>
          )}
        </Bloco>
      </div>

      {vols.length > 0 && (
        <div className="border-t border-slate-600 px-5 py-2">
          <button type="button" onClick={() => setAberto((a) => !a)} className="flex items-center gap-1 text-[11px] font-bold uppercase text-sky-400 hover:text-sky-300">
            <ChevronDown size={13} className={aberto ? 'rotate-180' : ''} /> {aberto ? 'Ocultar volumes' : `Ver volumes (${vols.length})`}
          </button>
          {aberto && (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-600 text-[10px] uppercase text-slate-400">
                    {['Nº do volume', 'Qtd', 'Peso', 'Cubagem', 'Observação'].map((h) => (
                      <th key={h} className="px-2 py-1.5">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {vols.map((v, i) => (
                    <tr key={i} className="border-b border-slate-600/60">
                      <td className="px-2 py-1.5 text-slate-100">{v.volume || '—'}</td>
                      <td className="px-2 py-1.5">{v.qtd}</td>
                      <td className="px-2 py-1.5">{fmtNum(v.peso, 1)} kg</td>
                      <td className="px-2 py-1.5">
                        {fmtNum(v.cubagem, 3)} m³
                        {cubagemDiscrepante(v) && (
                          <span
                            className={`ml-1.5 rounded border px-1 py-0.5 text-[9px] font-bold uppercase ${v.ciente ? 'border-amber-800 text-amber-300' : 'border-amber-500 text-amber-400'}`}
                            title={v.ciente ? 'Cubagem discrepante do peso — quem lançou marcou que está ciente' : 'Cubagem discrepante do peso sem confirmação'}
                          >
                            {v.ciente ? 'Discrepante · ciente' : 'Discrepante'}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 font-sans uppercase text-amber-300">{v.obs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {pend.length > 0 && (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-1 border-t border-amber-900/50 bg-amber-950/20 px-5 py-2 text-[11px] text-amber-300">
          <span className="flex items-center gap-1 font-bold uppercase">
            <AlertTriangle size={13} /> Pendências:
          </span>
          {pend.map((t) => (
            <span key={t}>• {t}</span>
          ))}
        </div>
      )}

      <TiraRodape por={c.ultima_alt_por} em={c.ultima_alt_em} onEditar={() => onEditar(c)} onApagar={() => onApagar(c)} />
    </div>
  );
}

function TelaCarga({ cargas, voos, aeronaves, pronta, onSalvar, onApagar, avisar }) {
  const filtro = useFiltro('carga');
  const [tipoFiltro, setTipoFiltro] = useState('');
  const [f, setF] = useState(() => NOVA_CARGA());
  const [vols, setVols] = useState(() => [NOVO_VOLUME()]);
  const [editando, setEditando] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [alerta, setAlerta] = useState(null);
  const pendente = useRef(null);
  const formRef = useRef(null);

  const opcoesAeronave = useMemo(
    () => [...aeronaves.map((a) => a.modelo), ...AERONAVES_EXTRA_CARGA.filter((x) => !aeronaves.some((a) => a.modelo === x))],
    [aeronaves]
  );
  const terminais = useMemo(
    () => [...new Set([...TERMINAIS_PADRAO, ...cargas.map((c) => c.terminal).filter(Boolean)])].sort(),
    [cargas]
  );
  const voosDoDia = useMemo(() => voos.filter((v) => v.data_voo === f.data_voo), [voos, f.data_voo]);
  const vooPorId = useMemo(() => Object.fromEntries(voos.map((v) => [v.id, v])), [voos]);

  const lista = useMemo(
    () => filtrarVoos(cargas, filtro.aplicado).filter((c) => !tipoFiltro || c.tipo === tipoFiltro),
    [cargas, filtro.aplicado, tipoFiltro]
  );
  const pag = usePaginas(lista, `${JSON.stringify(filtro.aplicado)}|${tipoFiltro}`);
  const rec = lista.filter((c) => c.tipo !== 'expedido');
  const exp = lista.filter((c) => c.tipo === 'expedido');

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const aeronaveAtual = f.aeronave || opcoesAeronave[0] || '';
  const escolherVoo = (e) => {
    const id = e.target.value;
    const v = vooPorId[id];
    setF((s) => ({ ...s, voo_id: id, ...(v ? { aeronave: v.aeronave, matricula: v.matricula || s.matricula } : {}) }));
  };
  const setVol = (i, k) => (e) => setVols((l) => l.map((v, j) => (j === i ? { ...v, [k]: e.target.value } : v)));
  const t = totaisVolumes(vols);
  const listaPend = pendenciasCarga({ ...f, volumes: vols });

  const limpar = (tipo = f.tipo) => {
    setEditando(null);
    setF(NOVA_CARGA(tipo));
    setVols([NOVO_VOLUME()]);
  };
  const editar = (c) => {
    setEditando(c);
    setF({
      tipo: c.tipo,
      manifesto: c.manifesto || '',
      manual: Boolean(c.manual),
      data_voo: c.data_voo,
      aeronave: c.aeronave,
      matricula: c.matricula || '',
      voo_id: c.voo_id || '',
      terminal: c.terminal || ''
    });
    setVols((c.volumes || []).length ? c.volumes.map((v) => ({ ...NOVO_VOLUME(), ...v, qtd: String(v.qtd ?? ''), peso: String(v.peso ?? ''), cubagem: String(v.cubagem ?? '') })) : [NOVO_VOLUME()]);
    if (formRef.current) formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const montarDados = () => {
    const volumes = vols
      .filter(volumePreenchido)
      .map((v) => ({
        volume: String(v.volume).trim().toUpperCase(),
        qtd: Number(v.qtd) || 0,
        peso: Number(v.peso) || 0,
        cubagem: Number(v.cubagem) || 0,
        obs: String(v.obs).trim().toUpperCase(),
        ciente: cubagemDiscrepante(v) ? Boolean(v.ciente) : false
      }));
    const tt = totaisVolumes(volumes);
    return {
      tipo: f.tipo,
      manifesto: f.manual ? '' : f.manifesto.trim().toUpperCase(),
      manual: f.manual,
      data_voo: f.data_voo,
      aeronave: aeronaveAtual,
      matricula: f.matricula.trim().toUpperCase(),
      voo_id: f.voo_id || null,
      terminal: f.terminal.trim().toUpperCase(),
      volumes,
      qtd_itens: volumes.length,
      qtd_volumes: tt.qtd,
      peso_total: Math.round(tt.peso * 100) / 100,
      cubagem_total: Math.round(tt.cubagem * 1000) / 1000
    };
  };

  const salvar = async (dados) => {
    setSalvando(true);
    const ok = await onSalvar(dados, editando?.id);
    setSalvando(false);
    if (ok) limpar(dados.tipo);
  };

  const enviar = async (e) => {
    e.preventDefault();
    if (!pronta) return avisar('A tabela de cargas ainda não foi criada no Supabase.', 'erro');
    const dados = montarDados();
    if (!dados.aeronave) return avisar('Cadastre uma aeronave antes de registar carga.', 'erro');
    const semCiencia = dados.volumes.map((v, i) => (cubagemDiscrepante(v) && !v.ciente ? i + 1 : null)).filter(Boolean);
    if (semCiencia.length > 0) {
      return avisar(
        `Cubagem discrepante do peso no volume ${semCiencia.join(', ')}. Corrija ou marque a caixa "Estou ciente" abaixo do volume.`,
        'erro'
      );
    }
    const pend = pendenciasCarga(dados);
    if (pend.length > 0) {
      pendente.current = dados;
      setAlerta({
        tipo: 'aviso',
        titulo: 'Manifesto não está totalmente preenchido',
        texto: 'Foram encontradas as pendências abaixo. Deseja salvar mesmo assim?',
        itens: pend,
        botao: 'Salvar mesmo assim',
        botaoCancelar: 'Voltar e corrigir'
      });
      return;
    }
    await salvar(dados);
  };

  const exped = f.tipo === 'expedido';
  const botaoTipo = (tipo, Icone, rotulo, ativoCls) => (
    <button
      type="button"
      onClick={() => setF((s) => ({ ...s, tipo }))}
      className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold uppercase transition ${
        f.tipo === tipo ? ativoCls : 'border-slate-600 text-slate-400 hover:bg-slate-700'
      }`}
    >
      <Icone size={15} /> {rotulo}
    </button>
  );
  const num = (i, k, passo) => ({ type: 'number', min: '0', step: passo, inputMode: 'decimal', className: C.input, value: vols[i][k], onChange: setVol(i, k), placeholder: '0' });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {!pronta && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-700 bg-amber-950/30 px-4 py-3 text-xs text-amber-300">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>
            A tabela <b className="font-mono">cargas</b> ainda não existe no Supabase. Execute o ficheiro <b className="font-mono">supabase/carga.sql</b> no SQL Editor do Supabase para ativar esta aba.
          </span>
        </div>
      )}

      <form ref={formRef} onSubmit={enviar} className={`${C.painel} space-y-5 p-6`}>
        <div className="flex items-center justify-between">
          <div className={C.titulo}>
            <Package size={15} /> {editando ? 'Editar manifesto de carga' : 'Registar carga'} — Posto CAN BR
          </div>
          {editando && (
            <button type="button" onClick={() => limpar()} className="text-[11px] font-bold uppercase text-rose-400 underline">
              Cancelar edição
            </button>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          {botaoTipo('recebido', ArrowDownToLine, 'Carga recebida', 'border-emerald-600 bg-emerald-950/40 text-emerald-400')}
          {botaoTipo('expedido', ArrowUpFromLine, 'Carga expedida', 'border-sky-600 bg-sky-950/40 text-sky-300')}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Campo rotulo="Data">
            <input type="date" required className={C.input} value={f.data_voo} onChange={(e) => setF((s) => ({ ...s, data_voo: e.target.value, voo_id: '' }))} />
          </Campo>
          <Campo rotulo="Voo do painel de voos (opcional)">
            <select className={C.input} value={f.voo_id} onChange={escolherVoo}>
              <option value="">{voosDoDia.length ? 'SEM VOO VINCULADO' : 'NENHUM VOO REGISTADO NESTA DATA'}</option>
              {voosDoDia.map((v) => (
                <option key={v.id} value={v.id}>{resumoVooCarga(v)}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Tipo de aeronave FAB">
            <select className={C.input} value={aeronaveAtual} onChange={set('aeronave')}>
              {opcoesAeronave.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </Campo>

          <Campo rotulo="Matrícula (não obrigatória)">
            <input className={C.input} value={f.matricula} onChange={set('matricula')} placeholder="EX: FAB 2310" />
          </Campo>
          <Campo rotulo="Nº do manifesto">
            <input
              className={`${C.input} disabled:opacity-50`}
              value={f.manual ? 'MANUAL' : f.manifesto}
              onChange={set('manifesto')}
              disabled={f.manual}
              inputMode="numeric"
              placeholder="EX: 202632900001"
            />
            <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] uppercase text-slate-300">
              <input type="checkbox" className="sem-caixa" checked={f.manual} onChange={(e) => setF((s) => ({ ...s, manual: e.target.checked }))} />
              Manifesto manual (sem número)
            </label>
          </Campo>
          <Campo rotulo={exped ? 'Terminal de destino' : 'Terminal de origem'}>
            <input className={C.input} list="lista-terminais" value={f.terminal} onChange={set('terminal')} placeholder="EX: PCAN-GR" />
            <datalist id="lista-terminais">
              {terminais.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </Campo>
        </div>

        <div className="space-y-3 border-t border-slate-600 pt-5">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-sky-400">
            <Package size={13} /> Volumes do manifesto
          </div>
          {vols.map((v, i) => (
            <div key={i} className={`${C.caixa} grid grid-cols-2 gap-3 p-3 sm:grid-cols-[1.4fr_0.7fr_0.9fr_0.9fr_1.6fr_auto]`}>
              <Campo rotulo={`Nº do volume ${i + 1}`} className="col-span-2 sm:col-span-1">
                <input className={C.input} value={v.volume} onChange={setVol(i, 'volume')} placeholder="EX: 261329000001" inputMode="numeric" />
              </Campo>
              <Campo rotulo="Qtd volumes"><input {...num(i, 'qtd', '1')} /></Campo>
              <Campo rotulo="Peso (kg)"><input {...num(i, 'peso', '0.01')} /></Campo>
              <Campo rotulo="Cubagem (m³)"><input {...num(i, 'cubagem', '0.001')} /></Campo>
              <Campo rotulo="Observação" className="col-span-2 sm:col-span-1">
                <input className={C.input} value={v.obs} onChange={setVol(i, 'obs')} placeholder="EX: VOLUME 003 FALTANTE" />
              </Campo>
              <div className="col-span-2 flex items-end justify-end sm:col-span-1">
                <button
                  type="button"
                  onClick={() => setVols((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [NOVO_VOLUME()]))}
                  className="rounded-xl border border-slate-600 p-3 text-rose-400 hover:bg-slate-700"
                  title="Remover volume"
                  aria-label={`Remover volume ${i + 1}`}
                >
                  <X size={15} />
                </button>
              </div>
              {cubagemDiscrepante(v) && (
                <label
                  className={`col-span-2 flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-[11px] uppercase sm:col-span-6 ${
                    v.ciente ? 'border-amber-800 bg-amber-950/20 text-amber-200' : 'alerta-piscar border-amber-500 bg-amber-950/50 text-amber-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
                    checked={Boolean(v.ciente)}
                    onChange={(e) => setVols((l) => l.map((x, j) => (j === i ? { ...x, ciente: e.target.checked } : x)))}
                  />
                  <span>
                    <b>Cubagem discrepante do peso</b> ({fmtNum(Number(v.cubagem), 3)} m³ para {fmtNum(Number(v.peso), 1)} kg). Estou ciente de que a
                    cubagem está discrepante do peso e confirmo os valores informados.
                  </span>
                </label>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setVols((l) => [...l, NOVO_VOLUME()])} className={`${C.botaoSec} flex items-center gap-2`}>
            <PlusCircle size={14} /> Adicionar volume
          </button>
        </div>

        <div className={`${C.caixa} grid grid-cols-2 gap-4 p-4 text-center sm:grid-cols-4`}>
          {[
            ['Itens', vols.filter(volumePreenchido).length, 'text-slate-100'],
            ['Qtd volumes', fmtNum(t.qtd), 'text-sky-400'],
            ['Peso total', `${fmtNum(t.peso, 1)} KG`, exped ? 'text-sky-400' : 'text-emerald-400'],
            ['Cubagem total', `${fmtNum(t.cubagem, 3)} M³`, 'text-slate-100']
          ].map(([r, val, cor]) => (
            <div key={r}>
              <div className="text-[10px] uppercase text-slate-500">{r}</div>
              <div className={`font-mono text-lg font-bold ${cor}`}>{val}</div>
            </div>
          ))}
        </div>
        {listaPend.length > 0 && (
          <p className="text-[11px] text-amber-400">{listaPend.length} {listaPend.length === 1 ? 'pendência' : 'pendências'} — serão listadas ao salvar.</p>
        )}

        <button type="submit" disabled={salvando} className={`${C.botao} w-full py-4`}>
          {salvando ? 'A guardar…' : editando ? 'Salvar alterações do manifesto' : exped ? 'Salvar carga expedida' : 'Salvar carga recebida'}
        </button>
      </form>

      <div className={`${C.painel} space-y-4 p-5`}>
        <div className={C.titulo}>
          <Filter size={14} /> Filtros de carga — Posto CAN BR
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <CamposFiltro f={filtro.rascunho} setF={filtro.setRascunho} aeronaves={opcoesAeronave.map((modelo) => ({ modelo }))} />
          <Campo rotulo="Recebida / expedida">
            <select className={C.input} value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)}>
              <option value="">TODAS AS CARGAS</option>
              <option value="recebido">SOMENTE RECEBIDAS</option>
              <option value="expedido">SOMENTE EXPEDIDAS</option>
            </select>
          </Campo>
        </div>
        <BotoesFiltro filtro={filtro} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Caixa rotulo="Manifestos recebidos" valor={`${rec.length} · ${fmtNum(somar(rec, 'qtd_volumes'))} vol.`} />
        <Caixa rotulo="Peso recebido" valor={`${fmtNum(somar(rec, 'peso_total'), 1)} KG`} destaque />
        <Caixa rotulo="Manifestos expedidos" valor={`${exp.length} · ${fmtNum(somar(exp, 'qtd_volumes'))} vol.`} />
        <Caixa rotulo="Peso expedido" valor={`${fmtNum(somar(exp, 'peso_total'), 1)} KG`} destaque />
      </div>

      <div className={`${C.painel} flex flex-wrap items-center justify-between gap-3 px-5 py-4`}>
        <h3 className="text-xs font-bold uppercase text-slate-100">Manifestos de carga registados</h3>
        <span className="font-mono text-[11px] uppercase text-slate-400">{lista.length} registos</span>
      </div>

      {lista.length === 0 ? (
        <p className="py-10 text-center text-xs uppercase text-slate-500">Nenhuma carga encontrada.</p>
      ) : (
        <>
          <div className="space-y-3">
            {pag.itens.map((c) => (
              <TiraCarga key={c.id} c={c} voo={c.voo_id ? vooPorId[c.voo_id] : null} onEditar={editar} onApagar={onApagar} />
            ))}
          </div>
          <BarraPaginas p={pag} />
        </>
      )}

      <Modal
        dados={alerta}
        onCancelar={() => setAlerta(null)}
        onConfirmar={async () => {
          setAlerta(null);
          await salvar(pendente.current);
        }}
      />
    </div>
  );
}

/* ---------------------------------------------------------------
   PRESTAÇÃO DE CONTAS — missões, PAX e carga mês a mês, comparando anos
   Missões, PAX e Carga (planilha) vêm da tabela estatistica_mensal (editável aqui).
   Manifestos e peso de carga são calculados da aba Carga.
   --------------------------------------------------------------- */
const MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const INDICADORES = [
  { id: 'missoes', rotulo: 'Missões (PAX)', unidade: '', fonte: 'estat' },
  { id: 'pax', rotulo: 'Passageiros transportados (PAX)', unidade: '', fonte: 'estat' },
  { id: 'missoesCarga', rotulo: 'Missões de carga', unidade: '', fonte: 'carga' },
  { id: 'peso', rotulo: 'Carga movimentada (toneladas)', unidade: 't', fonte: 'carga' },
  { id: 'manifestos', rotulo: 'Manifestos de carga (recebidos + expedidos)', unidade: '', fonte: 'carga' },
  { id: 'carga', rotulo: 'Carga (planilha)', unidade: '', fonte: 'estat' }
];
// Paleta no estilo The Economist: azul forte para o ano de referência, azul-acinzentado claro para comparação
const COR_ANO_A = '#a8c5d6';
const COR_ANO_B = '#006ba2';
const COR_ANO_B_ESCURO = '#00466b';
const COR_ALTA = '#2e8b57';
const COR_QUEDA = '#d1352b';

// Valor muito acima do normal do ano (mais de 4× a mediana) fica destacado para conferência
const valorSuspeito = (valor, serie) => {
  const v = serie.filter((x) => x > 0).sort((a, b) => a - b);
  if (v.length < 4 || !(valor > 0)) return false;
  const mediana = v[Math.floor(v.length / 2)];
  return valor > mediana * 4;
};

// Escala "redonda" para o eixo (0, 50, 100, 150…)
const escalaEixo = (maximo) => {
  if (!(maximo > 0)) return { topo: 1, passo: 0.25 };
  const bruto = maximo / 4;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto);
  return { topo: passo * Math.ceil(maximo / passo), passo };
};

const acumular = (s) => s.reduce((acc, v, i) => [...acc, (acc[i - 1] || 0) + v], []);

// Missão de carga = cada aeronave (matrícula, ou nome se não houver) num dia com manifesto lançado
const contarMissoesCarga = (lista) =>
  new Set(lista.map((c) => `${c.data_voo}|${(c.matricula || '').trim() || (c.aeronave || '').trim()}`)).size;

// Gera um PNG exatamente do SVG do gráfico (título, legenda, barras e fonte já estão dentro dele)
const pngDoGrafico = (svgEl) =>
  new Promise((resolve, reject) => {
    const w = svgEl.viewBox.baseVal.width;
    const h = svgEl.viewBox.baseVal.height;
    const escala = 2;
    const margem = 28;
    const clone = svgEl.cloneNode(true);
    clone.setAttribute('width', w);
    clone.setAttribute('height', h);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.querySelectorAll('[style]').forEach((el) => {
      el.style.transform = 'none';
      el.style.opacity = '';
      el.style.transition = 'none';
    });
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = (w + margem * 2) * escala;
      cv.height = (h + margem * 2) * escala;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.scale(escala, escala);
      ctx.drawImage(img, margem, margem);
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png');
    };
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  });

const baixarBlob = (blob, nome) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

function BotaoSeg({ ativo, onClick, children, titulo }) {
  return (
    <button
      type="button"
      title={titulo}
      onClick={onClick}
      className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[10px] font-bold uppercase transition ${
        ativo ? 'bg-sky-900/60 text-sky-100' : 'text-slate-400 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

/* Gráfico no padrão das grandes redações (The Economist, Financial Times, Datawrapper):
   fundo branco, barras retas e sólidas, título + linha de conclusão, eixo à direita,
   só linhas horizontais leves, rótulos diretos e fonte no rodapé. Tudo fica dentro do SVG,
   então "Copiar" leva exatamente o que se vê. */
const FONTE_GRAF = "Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function GraficoAnual({ titulo, unidade, anoA, anoB, serieA, serieB, claro = false, ampliado = false, onFechar }) {
  const ref = useRef(null);
  const svgRef = useRef(null);
  const [largura, setLargura] = useState(720);
  const [tipo, setTipo] = useState('barras');
  const [acumulado, setAcumulado] = useState(false);
  const [foco, setFoco] = useState(null);
  const [montado, setMontado] = useState(claro);
  const [copia, setCopia] = useState('');
  const [grande, setGrande] = useState(false);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setLargura(Math.max(300, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const chaveDados = `${serieA.join()}|${serieB.join()}`;
  useEffect(() => {
    if (claro) return undefined;
    setMontado(false);
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setMontado(true)));
    return () => cancelAnimationFrame(t);
  }, [claro, tipo, acumulado, anoA, anoB, chaveDados]);
  useEffect(() => {
    if (!ampliado) return undefined;
    const esc = (e) => e.key === 'Escape' && onFechar && onFechar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [ampliado, onFechar]);

  const casas = unidade === 't' ? 1 : 0;
  const fmt = (v) => fmtNum(v, casas);
  const comUn = (v) => `${fmt(v)}${unidade ? ` ${unidade}` : ''}`;
  const sA = acumulado ? acumular(serieA) : serieA;
  const sB = acumulado ? acumular(serieB) : serieB;
  const dif = sB.map((b, i) => b - (sA[i] || 0));
  const totA = serieA.reduce((a, b) => a + b, 0);
  const totB = serieB.reduce((a, b) => a + b, 0);
  const varPct = totA ? ((totB - totA) / totA) * 100 : null;
  const estreito = largura < 560;

  // Linha de conclusão (como o subtítulo das reportagens)
  const conclusao =
    varPct === null
      ? `Total de ${anoB}: ${comUn(totB)}`
      : `${anoB} somou ${comUn(totB)}, ${varPct >= 0 ? 'alta' : 'queda'} de ${fmtNum(Math.abs(varPct), 1)}% sobre ${anoA} (${comUn(totA)})`;
  const tituloSvg = `${titulo}${acumulado ? ', acumulado no ano' : ', por mês'}${tipo === 'diferenca' ? ` — diferença ${anoB} × ${anoA}` : ''}`;

  // Geometria
  const topoCab = estreito ? 112 : 96;
  const H = claro ? 380 : ampliado ? Math.max(460, Math.min(640, (typeof window !== 'undefined' ? window.innerHeight : 800) - 200)) : 420;
  const pl = 4, pr = estreito ? 40 : 48, pt = topoCab + 16, pb = 46;
  const larguraPlot = largura - pl - pr;
  const passo = larguraPlot / 12;
  const xc = (i) => pl + passo * i + passo / 2;
  let y, marcas;
  if (tipo === 'diferenca') {
    const lim = escalaEixo(Math.max(1, ...dif.map(Math.abs)) * 1.12);
    y = (v) => pt + (H - pt - pb) * (0.5 - v / (2 * lim.topo));
    marcas = [];
    for (let v = -lim.topo; v <= lim.topo + 1e-9; v += lim.passo) marcas.push(v);
  } else {
    const esc = escalaEixo(Math.max(1, ...sA, ...sB));
    y = (v) => pt + (H - pt - pb) * (1 - v / esc.topo);
    marcas = [];
    for (let v = 0; v <= esc.topo + 1e-9; v += esc.passo) marcas.push(v);
  }
  const grupo = Math.min(passo * 0.72, 64);
  const bw = (grupo - 2) / 2;
  const tr = (atraso) => (claro ? 'none' : `transform 450ms cubic-bezier(.25,.8,.25,1) ${atraso}ms`);
  const cresce = (atraso, origem = 'bottom') => ({
    transformBox: 'fill-box',
    transformOrigin: origem,
    transform: montado ? 'scaleY(1)' : 'scaleY(0)',
    transition: tr(atraso)
  });
  const rotuloMes = (m) => (passo < 30 ? m[0] : m.charAt(0) + m.slice(1).toLowerCase());

  const moverFoco = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) * (largura / r.width);
    const py = (e.clientY - r.top) * (H / r.height);
    const i = Math.floor((px - pl) / passo);
    setFoco(py > pt - 10 && i >= 0 && i < 12 ? i : null);
  };
  const teclado = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const atual = foco === null ? (e.key === 'ArrowRight' ? -1 : 12) : foco;
      setFoco(Math.min(11, Math.max(0, atual + (e.key === 'ArrowRight' ? 1 : -1))));
    }
    if (e.key === 'Escape') setFoco(null);
  };

  const nomeArquivo = `${titulo} ${anoA}x${anoB}${acumulado ? ' acumulado' : ''}${tipo === 'diferenca' ? ' diferenca' : ''}`;
  const avisar = (t) => {
    setCopia(t);
    setTimeout(() => setCopia(''), 2500);
  };
  const preparar = async () => {
    setFoco(null);
    setMontado(true);
    await new Promise((r) => setTimeout(r, 40));
  };
  const copiar = async () => {
    await preparar();
    const blob = pngDoGrafico(svgRef.current);
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      avisar('Copiado! Cole com Ctrl+V');
    } catch {
      baixarBlob(await blob, `${nomeArquivo}.png`);
      avisar('Navegador não deixou copiar: imagem baixada');
    }
  };
  const baixar = async () => {
    await preparar();
    baixarBlob(await pngDoGrafico(svgRef.current), `${nomeArquivo}.png`);
  };

  // Dica (simples, como no Datawrapper)
  const dica = foco !== null && !claro && (() => {
    const a = sA[foco] || 0;
    const b = sB[foco] || 0;
    const d = b - a;
    const pct = a ? (d / a) * 100 : null;
    const escalaTela = ref.current ? ref.current.clientWidth / largura : 1;
    const larg = ref.current ? ref.current.clientWidth : largura;
    const esquerda = Math.min(Math.max(xc(foco) * escalaTela, 90), larg - 90);
    return (
      <div
        className="pointer-events-none absolute z-10 w-44 -translate-x-1/2 rounded-md border border-slate-300 bg-white px-3 py-2 text-[12px] leading-5 text-slate-800 shadow-lg"
        style={{ left: esquerda, top: (topoCab - 6) * (ref.current ? ref.current.clientHeight / H : 1), fontFamily: FONTE_GRAF }}
      >
        <div className="font-bold text-slate-900">{MESES_CURTOS[foco].charAt(0) + MESES_CURTOS[foco].slice(1).toLowerCase()}{acumulado ? ' (acumulado)' : ''}</div>
        <div className="flex justify-between"><span><span className="mr-1.5 inline-block h-2.5 w-2.5" style={{ background: COR_ANO_A }} />{anoA}</span><b className="tabular-nums">{comUn(a)}</b></div>
        <div className="flex justify-between"><span><span className="mr-1.5 inline-block h-2.5 w-2.5" style={{ background: COR_ANO_B }} />{anoB}</span><b className="tabular-nums">{comUn(b)}</b></div>
        <div className={`mt-1 border-t border-slate-200 pt-1 tabular-nums ${d >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
          {d >= 0 ? '+' : ''}{fmt(d)}{pct !== null ? ` (${d >= 0 ? '+' : ''}${fmtNum(pct, 1)}%)` : ''}
        </div>
      </div>
    );
  })();

  const legenda = tipo === 'diferenca'
    ? [[`${anoB} acima de ${anoA}`, COR_ALTA], [`${anoB} abaixo de ${anoA}`, COR_QUEDA]]
    : [[String(anoA), COR_ANO_A], [String(anoB), COR_ANO_B]];
  let lx = 0;
  const itensLegenda = legenda.map(([rot, cor]) => {
    const x = lx;
    lx += 26 + rot.length * 7.2;
    return (
      <g key={rot} transform={`translate(${x},0)`}>
        <rect width="12" height="12" y="-10" fill={cor} />
        <text x="18" y="0" fontSize="12.5" fill="#333">{rot}</text>
      </g>
    );
  });

  const svg = (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      width="100%"
      height={H}
      viewBox={`0 0 ${largura} ${H}`}
      role="img"
      tabIndex={claro ? undefined : 0}
      aria-label={`${tituloSvg}. ${conclusao}`}
      onPointerMove={claro ? undefined : moverFoco}
      onPointerLeave={() => setFoco(null)}
      onKeyDown={claro ? undefined : teclado}
      className="outline-none"
      style={{ display: 'block', touchAction: 'pan-y', fontFamily: FONTE_GRAF }}
      fontFamily={FONTE_GRAF}
    >
      <rect width={largura} height={H} fill="#ffffff" />
      {/* Cabeçalho: régua de destaque, título, conclusão e legenda */}
      <rect x="0" y="0" width={largura} height="1" fill="#121212" />
      <rect x="0" y="0" width="44" height="6" fill={COR_ANO_B} />
      <text x="0" y="34" fontSize={estreito ? 16 : 19} fontWeight="700" fill="#121212">{tituloSvg}</text>
      {estreito ? (
        <>
          <text x="0" y="56" fontSize="12.5" fill="#555">{conclusao.slice(0, conclusao.indexOf(',') + 1)}</text>
          <text x="0" y="74" fontSize="12.5" fill="#555">{conclusao.slice(conclusao.indexOf(',') + 2)}</text>
        </>
      ) : (
        <text x="0" y="58" fontSize="14" fill="#555">{conclusao}</text>
      )}
      <g transform={`translate(0,${topoCab - 10})`}>{itensLegenda}</g>

      {/* Destaque do mês sob o mouse */}
      {foco !== null && <rect x={pl + passo * foco} y={pt - 8} width={passo} height={H - pt - pb + 8} fill="#f2f2f2" />}

      {/* Linhas de grade horizontais e eixo à direita (valores sobre a linha) */}
      {marcas.map((v) => (
        <g key={v}>
          <line x1={pl} x2={largura} y1={y(v)} y2={y(v)} stroke={v === 0 ? '#121212' : '#d9d9d9'} strokeWidth={v === 0 ? 1.25 : 1} />
          <text x={largura} y={y(v) - 4} textAnchor="end" fontSize="11.5" fill="#666" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {v > 0 && tipo === 'diferenca' ? '+' : ''}{fmt(v)}
          </text>
        </g>
      ))}

      {tipo === 'barras' && MESES_CURTOS.map((m, i) => {
        const a = sA[i] || 0;
        const b = sB[i] || 0;
        const x0 = xc(i) - grupo / 2;
        return (
          <g key={m}>
            <rect x={x0} y={y(a)} width={bw} height={Math.max(0, y(0) - y(a))} fill={COR_ANO_A} style={cresce(i * 18)} />
            <rect x={x0 + bw + 2} y={y(b)} width={bw} height={Math.max(0, y(0) - y(b))} fill={foco === i ? COR_ANO_B_ESCURO : COR_ANO_B} style={cresce(i * 18 + 40)} />
            {!acumulado && passo > 46 && b > 0 && (
              <text x={x0 + bw + 2 + bw / 2} y={y(b) - 5} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#121212"
                style={{ fontVariantNumeric: 'tabular-nums', opacity: montado ? 1 : 0, transition: claro ? 'none' : 'opacity 200ms 450ms' }}>{fmt(b)}</text>
            )}
          </g>
        );
      })}

      {tipo === 'linhas' && (
        <g style={{ opacity: montado ? 1 : 0, transition: claro ? 'none' : 'opacity 400ms' }}>
          <polyline points={sA.map((v, i) => `${xc(i)},${y(v)}`).join(' ')} fill="none" stroke={COR_ANO_A} strokeWidth="2.5" strokeLinejoin="round" />
          <polyline points={sB.map((v, i) => `${xc(i)},${y(v)}`).join(' ')} fill="none" stroke={COR_ANO_B} strokeWidth="3" strokeLinejoin="round" />
          {foco !== null && (
            <>
              <circle cx={xc(foco)} cy={y(sA[foco] || 0)} r="4.5" fill={COR_ANO_A} stroke="#fff" strokeWidth="1.5" />
              <circle cx={xc(foco)} cy={y(sB[foco] || 0)} r="5" fill={COR_ANO_B} stroke="#fff" strokeWidth="1.5" />
            </>
          )}
          {/* Rótulo direto no fim de cada linha */}
          {(() => {
            let yb = y(sB[11] || 0) + 4;
            let ya = y(sA[11] || 0) + 4;
            if (Math.abs(yb - ya) < 13) {
              const meio = (yb + ya) / 2;
              const cima = (sB[11] || 0) >= (sA[11] || 0);
              yb = meio + (cima ? -6.5 : 6.5);
              ya = meio + (cima ? 6.5 : -6.5);
            }
            return (
              <>
                <text x={xc(11) + 6} y={yb} fontSize="11.5" fontWeight="700" fill={COR_ANO_B}>{anoB}</text>
                <text x={xc(11) + 6} y={ya} fontSize="11.5" fontWeight="700" fill="#7a8b99">{anoA}</text>
              </>
            );
          })()}
        </g>
      )}

      {tipo === 'diferenca' && MESES_CURTOS.map((m, i) => {
        const d = dif[i];
        const w = Math.min(passo * 0.55, 40);
        const topo = Math.min(y(0), y(d));
        return (
          <g key={m}>
            <rect x={xc(i) - w / 2} y={topo} width={w} height={Math.abs(y(d) - y(0))} fill={d >= 0 ? COR_ALTA : COR_QUEDA} opacity={foco === null || foco === i ? 1 : 0.55}
              style={cresce(i * 18, d >= 0 ? 'bottom' : 'top')} />
            {passo > 40 && d !== 0 && (
              <text x={xc(i)} y={d >= 0 ? y(d) - 5 : y(d) + 14} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#121212"
                style={{ fontVariantNumeric: 'tabular-nums', opacity: montado ? 1 : 0, transition: claro ? 'none' : 'opacity 200ms 450ms' }}>
                {d > 0 ? '+' : ''}{fmt(d)}
              </text>
            )}
          </g>
        );
      })}

      {/* Meses */}
      {MESES_CURTOS.map((m, i) => (
        <text key={m} x={xc(i)} y={H - pb + 18} textAnchor="middle" fontSize="11.5" fontWeight={foco === i ? 700 : 400} fill={foco === i ? '#121212' : '#555'}>{rotuloMes(m)}</text>
      ))}
      {/* Rodapé com a fonte, como nas reportagens */}
      <text x="0" y={H - 6} fontSize="10.5" fill="#888">{estreito ? 'Fonte: Sistema PCAN-BR' : 'Fonte: Sistema PCAN-BR — Posto CAN BR (Base Aérea de Brasília)'}</text>
    </svg>
  );

  const cartao = (
    <div ref={ref} className={`relative w-full ${claro ? '' : 'rounded-xl bg-white p-4 sm:p-6'}`}>
      {dica}
      {svg}
    </div>
  );

  if (claro) return <div className="break-inside-avoid">{cartao}</div>;

  const cabecalho = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className={C.titulo}>
        <BarChart3 size={14} /> {titulo} — {anoA} × {anoB}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-slate-600 bg-[#1e242c] p-0.5">
          <BotaoSeg ativo={tipo === 'barras'} onClick={() => setTipo('barras')} titulo="Barras lado a lado"><BarChart3 size={12} /> Barras</BotaoSeg>
          <BotaoSeg ativo={tipo === 'linhas'} onClick={() => setTipo('linhas')} titulo="Linhas"><LineChart size={12} /> Linhas</BotaoSeg>
          <BotaoSeg ativo={tipo === 'diferenca'} onClick={() => setTipo('diferenca')} titulo={`Quanto ${anoB} ficou acima ou abaixo de ${anoA}`}><TrendingUp size={12} /> Diferença</BotaoSeg>
        </div>
        <div className="flex rounded-lg border border-slate-600 bg-[#1e242c] p-0.5">
          <BotaoSeg ativo={!acumulado} onClick={() => setAcumulado(false)} titulo="Valor de cada mês">Mensal</BotaoSeg>
          <BotaoSeg ativo={acumulado} onClick={() => setAcumulado(true)} titulo="Soma do ano até o mês">Acumulado</BotaoSeg>
        </div>
        <div className="flex rounded-lg border border-slate-600 bg-[#1e242c] p-0.5">
          <BotaoSeg ativo={false} onClick={copiar} titulo="Copiar o gráfico como imagem (depois Ctrl+V no Word, PowerPoint, WhatsApp…)"><Copy size={12} /> Copiar</BotaoSeg>
          <BotaoSeg ativo={false} onClick={baixar} titulo="Baixar o gráfico como imagem PNG"><Download size={12} /> Baixar</BotaoSeg>
          {ampliado ? (
            <BotaoSeg ativo={false} onClick={onFechar} titulo="Fechar (Esc)"><X size={12} /> Fechar</BotaoSeg>
          ) : (
            <BotaoSeg ativo={false} onClick={() => setGrande(true)} titulo="Ver em tela cheia"><Maximize2 size={12} /> Ampliar</BotaoSeg>
          )}
        </div>
        {copia && <span className="text-[10px] font-bold uppercase text-emerald-400">{copia}</span>}
      </div>
    </div>
  );
  if (ampliado) {
    return (
      <div className={`${C.painel} w-full max-w-7xl space-y-3 p-5`} onClick={(e) => e.stopPropagation()}>
        {cabecalho}
        {cartao}
      </div>
    );
  }
  return (
    <div className={`${C.painel} space-y-3 p-5`}>
      {cabecalho}
      {cartao}
      {grande && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4" onClick={() => setGrande(false)}>
          <GraficoAnual titulo={titulo} unidade={unidade} anoA={anoA} anoB={anoB} serieA={serieA} serieB={serieB} ampliado onFechar={() => setGrande(false)} />
        </div>,
        document.body
      )}
    </div>
  );
}

function TelaPrestacao({ estat, pronta, cargas, onSalvar }) {
  const anoAtual = Number(hoje().slice(0, 4));
  const anosCarga = useMemo(() => [...new Set(cargas.map((c) => Number(String(c.data_voo).slice(0, 4))))], [cargas]);
  const anos = useMemo(
    () => [...new Set([...estat.map((e) => e.ano), ...anosCarga, anoAtual])].filter(Boolean).sort((a, b) => a - b),
    [estat, anosCarga, anoAtual]
  );
  const [anoB, setAnoB] = useState(anoAtual);
  const [anoA, setAnoA] = useState(anoAtual - 1);
  const [mostrar, setMostrar] = useState(['missoes', 'pax', 'missoesCarga', 'peso']);
  const [periodoDe, setPeriodoDe] = useState(`${anoAtual}-01`);
  const [periodoAte, setPeriodoAte] = useState(hoje().slice(0, 7));
  const [copiouResumo, setCopiouResumo] = useState(false);
  const [anoEdicao, setAnoEdicao] = useState(anoAtual);
  const [grade, setGrade] = useState({});
  const [salvando, setSalvando] = useState(false);

  const serie = useCallback(
    (ind, ano) => {
      const def = INDICADORES.find((i) => i.id === ind);
      if (def.fonte === 'estat') {
        return MESES_CURTOS.map((_, m) => Number(estat.find((e) => e.ano === ano && e.mes === m + 1)?.[ind]) || 0);
      }
      const doAno = cargas.filter((c) => String(c.data_voo).startsWith(`${ano}-`));
      return MESES_CURTOS.map((_, m) => {
        const doMes = doAno.filter((c) => Number(String(c.data_voo).slice(5, 7)) === m + 1);
        if (ind === 'manifestos') return doMes.length;
        if (ind === 'missoesCarga') return contarMissoesCarga(doMes);
        return Math.round(somar(doMes, 'peso_total') / 100) / 10;
      });
    },
    [estat, cargas]
  );

  // Grade de edição do ano escolhido
  useEffect(() => {
    const g = {};
    MESES_CURTOS.forEach((_, m) => {
      const e = estat.find((x) => x.ano === anoEdicao && x.mes === m + 1) || {};
      g[m + 1] = { missoes: e.missoes ?? '', pax: e.pax ?? '', carga: e.carga ?? '' };
    });
    setGrade(g);
  }, [estat, anoEdicao]);
  const setCel = (mes, campo) => (e) => setGrade((g) => ({ ...g, [mes]: { ...g[mes], [campo]: e.target.value } }));
  const salvarGrade = async () => {
    setSalvando(true);
    const linhas = Object.entries(grade)
      .filter(([, v]) => v.missoes !== '' || v.pax !== '' || v.carga !== '')
      .map(([mes, v]) => ({
        ano: anoEdicao,
        mes: Number(mes),
        missoes: v.missoes === '' ? null : Number(v.missoes),
        pax: v.pax === '' ? null : Number(v.pax),
        carga: v.carga === '' ? null : Number(v.carga)
      }));
    await onSalvar(anoEdicao, linhas);
    setSalvando(false);
  };

  const graficos = (claro) =>
    INDICADORES.filter((i) => mostrar.includes(i.id)).map((i) => (
      <GraficoAnual
        key={i.id}
        titulo={i.rotulo}
        unidade={i.unidade}
        anoA={anoA}
        anoB={anoB}
        serieA={serie(i.id, anoA)}
        serieB={serie(i.id, anoB)}
        claro={claro}
      />
    ));

  const resumo = useMemo(() => {
    const [de, ate] = periodoDe <= periodoAte ? [periodoDe, periodoAte] : [periodoAte, periodoDe];
    const chave = (ano, mes) => `${ano}-${String(mes).padStart(2, '0')}`;
    const est = estat.filter((e) => chave(e.ano, e.mes) >= de && chave(e.ano, e.mes) <= ate);
    const car = cargas.filter((c) => String(c.data_voo).slice(0, 7) >= de && String(c.data_voo).slice(0, 7) <= ate);
    return {
      de,
      ate,
      missoes: est.reduce((a, e) => a + (Number(e.missoes) || 0), 0),
      pax: est.reduce((a, e) => a + (Number(e.pax) || 0), 0),
      missoesCarga: contarMissoesCarga(car),
      toneladas: somar(car, 'peso_total') / 1000,
      manifestos: car.length,
      recebidos: car.filter((c) => c.tipo === 'recebido').length,
      expedidos: car.filter((c) => c.tipo === 'expedido').length
    };
  }, [estat, cargas, periodoDe, periodoAte]);
  const fmtMes = (am) => `${MESES_CURTOS[Number(am.slice(5, 7)) - 1]}/${am.slice(0, 4)}`;
  const copiarResumo = async () => {
    const r = resumo;
    const texto = [
      `POSTO CAN BR — ESTATÍSTICA DE ${fmtMes(r.de)} A ${fmtMes(r.ate)}`,
      `Missões (PAX): ${fmtNum(r.missoes)}`,
      `Passageiros transportados: ${fmtNum(r.pax)}`,
      `Missões de carga: ${fmtNum(r.missoesCarga)}`,
      `Carga movimentada: ${fmtNum(r.toneladas, 1)} t`,
      `Manifestos: ${fmtNum(r.manifestos)} (${fmtNum(r.recebidos)} recebidos, ${fmtNum(r.expedidos)} expedidos)`
    ].join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      setCopiouResumo(true);
      setTimeout(() => setCopiouResumo(false), 2500);
    } catch {
      window.prompt('Copie o texto:', texto);
    }
  };

  const suspeitos = [];
  anos.forEach((ano) =>
    ['missoes', 'pax', 'carga'].forEach((ind) => {
      const s = serie(ind, ano);
      s.forEach((v, m) => {
        if (valorSuspeito(v, s)) suspeitos.push(`${INDICADORES.find((x) => x.id === ind).rotulo} de ${MESES_CURTOS[m]}/${ano}: ${fmtNum(v)}`);
      });
    })
  );

  const relatorio = (
    <div className="space-y-4 rounded-2xl bg-white p-8 text-slate-900 print:rounded-none print:p-0">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-900 pb-4">
        <div>
          <h2 className="text-2xl font-extrabold uppercase">Comando da Aeronáutica</h2>
          <p className="text-sm font-bold uppercase">Base Aérea de Brasília — Posto CAN BR</p>
          <p className="text-xs uppercase text-slate-500">Prestação de contas — {anoA} × {anoB}</p>
        </div>
        <div className="text-right font-mono text-[11px] uppercase text-slate-500">Emitido em: {fmtData(hoje())}</div>
      </div>
      <div className="grid grid-cols-1 gap-4">{graficos(true)}</div>
      <div className="mt-10 flex items-end justify-between border-t border-slate-300 pt-4 text-[11px] uppercase">
        <div>
          <div className="mb-1 w-64 border-b border-slate-900" />
          <b>Chefe do Posto CAN BR (SBBR)</b>
        </div>
        <span className="text-slate-500">Sistema PCAN-BR — Controlo operacional</span>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {!pronta && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-700 bg-amber-950/30 px-4 py-3 text-xs text-amber-300">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>
            A tabela <b className="font-mono">estatistica_mensal</b> ainda não existe no Supabase. Execute o ficheiro{' '}
            <b className="font-mono">supabase/prestacao.sql</b> no SQL Editor para carregar missões, PAX e carga. Os gráficos de manifestos e peso já funcionam.
          </span>
        </div>
      )}

      <div className={`${C.painel} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-600 pb-4">
          <div className={C.titulo}>
            <FileText size={15} /> Prestação de contas — Posto CAN BR
          </div>
          <button onClick={() => window.print()} className={`${C.botao} flex items-center gap-2`}>
            <Printer size={14} /> Imprimir / Exportar PDF
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Ano de comparação">
            <select className={C.input} value={anoA} onChange={(e) => setAnoA(Number(e.target.value))}>
              {anos.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Ano de referência">
            <select className={C.input} value={anoB} onChange={(e) => setAnoB(Number(e.target.value))}>
              {anos.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Campo>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-600 pt-4">
          <span className="text-[11px] font-bold uppercase text-slate-400">Gráficos:</span>
          {INDICADORES.map((i) => {
            const on = mostrar.includes(i.id);
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => setMostrar((l) => (on ? l.filter((x) => x !== i.id) : INDICADORES.map((x) => x.id).filter((x) => x === i.id || l.includes(x))))}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase transition ${
                  on ? 'border-sky-500 bg-sky-900/60 text-sky-100' : 'border-slate-500 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {i.rotulo}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`${C.painel} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-600 pb-4">
          <div className={C.titulo}>
            <CalendarDays size={15} /> Estatística do período — {fmtMes(resumo.de)} a {fmtMes(resumo.ate)}
          </div>
          <button type="button" onClick={copiarResumo} className={`${C.botao} flex items-center gap-2`}>
            <Copy size={14} /> {copiouResumo ? 'Copiado!' : 'Copiar números'}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="De (mês)">
            <input type="month" className={C.input} value={periodoDe} onChange={(e) => e.target.value && setPeriodoDe(e.target.value)} />
          </Campo>
          <Campo rotulo="Até (mês)">
            <input type="month" className={C.input} value={periodoAte} onChange={(e) => e.target.value && setPeriodoAte(e.target.value)} />
          </Campo>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Caixa rotulo="Missões (PAX)" valor={fmtNum(resumo.missoes)} destaque />
          <Caixa rotulo="PAX transportados" valor={fmtNum(resumo.pax)} destaque />
          <Caixa rotulo="Missões de carga" valor={fmtNum(resumo.missoesCarga)} destaque />
          <Caixa rotulo="Carga (toneladas)" valor={`${fmtNum(resumo.toneladas, 1)} t`} destaque />
        </div>
        <p className="text-[11px] text-slate-400">
          Missões e PAX: números mensais lançados abaixo. Missões de carga e toneladas: calculados da aba Carga ({fmtNum(resumo.manifestos)} manifestos no período — {fmtNum(resumo.recebidos)} recebidos, {fmtNum(resumo.expedidos)} expedidos); cada aeronave num dia com manifesto conta como uma missão.
        </p>
      </div>

      {suspeitos.length > 0 && (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-1 rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-[11px] text-amber-300">
          <span className="flex items-center gap-1 font-bold uppercase">
            <AlertTriangle size={13} /> Conferir (muito acima do normal):
          </span>
          {suspeitos.map((t) => <span key={t}>• {t}</span>)}
        </div>
      )}

      <div className="space-y-6">{graficos(false)}</div>

      <div className={`${C.painel} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className={C.titulo}>
            <Pencil size={14} /> Lançar números mensais (missões, PAX e carga)
          </div>
          <div className="flex items-center gap-2">
            <select className="rounded-lg border border-slate-500 bg-[#1e242c] px-2 py-1.5 text-[11px] uppercase text-slate-300" value={anoEdicao} onChange={(e) => setAnoEdicao(Number(e.target.value))}>
              {[...new Set([...anos, anoAtual + 1])].sort((a, b) => a - b).map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-600 text-[10px] uppercase text-slate-400">
                <th className="px-2 py-2">Mês</th>
                <th className="px-2 py-2">Missões</th>
                <th className="px-2 py-2">PAX</th>
                <th className="px-2 py-2">Carga</th>
              </tr>
            </thead>
            <tbody>
              {MESES_CURTOS.map((m, i) => {
                const g = grade[i + 1] || { missoes: '', pax: '', carga: '' };
                return (
                  <tr key={m} className="border-b border-slate-600/60">
                    <td className="px-2 py-1.5 font-mono font-bold text-sky-400">{m}</td>
                    {['missoes', 'pax', 'carga'].map((campo) => {
                      const s = serie(campo, anoEdicao);
                      const alerta = valorSuspeito(Number(g[campo]), s);
                      return (
                        <td key={campo} className="px-2 py-1.5">
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            className={`${C.input} py-2 ${alerta ? 'border-amber-500 text-amber-300' : ''}`}
                            value={g[campo]}
                            onChange={setCel(i + 1, campo)}
                            placeholder="—"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button onClick={salvarGrade} disabled={salvando || !pronta} className={`${C.botao} w-full`}>
          {salvando ? 'A guardar…' : `Salvar números de ${anoEdicao}`}
        </button>
      </div>

      {createPortal(<div className="print-only">{relatorio}</div>, document.body)}
    </div>
  );
}

/* ================================================================
   APLICATIVO PRINCIPAL
   ================================================================ */
const MENU = [
  { id: 'dashboard', rotulo: 'Dashboard', Icone: BarChart3, gerente: true },
  { id: 'voos', rotulo: 'Painel de Voos', Icone: Database },
  { id: 'adicionar', rotulo: 'Adicionar Voo', Icone: PlusCircle },
  { id: 'desembarque', rotulo: 'Desembarque', Icone: UserCheck },
  { id: 'carga', rotulo: 'Carga', Icone: Package, carga: true, gerente: true },
  { id: 'aeronaves', rotulo: 'Adicionar Aeronave', Icone: Plane },
  { id: 'relatorio', rotulo: 'Imprimir Relatório', Icone: Printer, gerente: true },
  { id: 'prestacao', rotulo: 'Prestação de Contas', Icone: FileText, admin: true, gerente: true },
  { id: 'historico', rotulo: 'Histórico', Icone: Clock },
  { id: 'usuarios', rotulo: 'Utilizadores', Icone: Users, admin: true },
  { id: 'lixeira', rotulo: 'Lixeira', Icone: Trash2, admin: true, gerente: true }
];

// Quem vê cada aba: o administrador vê tudo; o perfil CARGA vê só as abas marcadas com carga: true;
// o GERENTE CARGA vê as marcadas com gerente: true (dashboard, carga, prestação, relatório e lixeira);
// o operador vê as abas que não são de administrador nem exclusivas de carga.
const podeVer = (m, perfil) =>
  perfil === 'admin'
    ? true
    : perfil === 'carga'
      ? Boolean(m.carga)
      : perfil === 'gerente_carga'
        ? Boolean(m.gerente)
        : !m.admin && m.id !== 'carga';

// Colunas leves dos voos (as listas de nomes só são buscadas ao editar um voo)
const VOO_COLS =
  'id,aeronave,matricula,rota,data_voo,hora_chamada,hora_decolagem,hora_real,pax,peso_pax,peso_bagagem,total_peso,qtd_bagagens,total_previsto,embarcados,faltas,extras,desembarcados,pax_destinos,ultima_alt_por,ultima_alt_em,excluido,excluido_em,excluido_por,criado_em';

// O Supabase devolve no máximo 1000 linhas por consulta: busca em páginas até trazer tudo
const buscarTudo = async (montar) => {
  const tam = 1000;
  let todos = [];
  for (let i = 0; i < 100; i += 1) {
    const { data, error } = await montar().range(i * tam, i * tam + tam - 1);
    if (error) return { data: null, error };
    todos = todos.concat(data);
    if (data.length < tam) break;
  }
  return { data: todos, error: null };
};

// Atualização incremental: só o registo que mudou é trocado na lista (economiza tráfego do Supabase)
const cmpDataVoo = (a, b) =>
  String(b.data_voo || '').localeCompare(String(a.data_voo || '')) || String(b.criado_em || '').localeCompare(String(a.criado_em || ''));
const cmpHistorico = (a, b) => String(b.criado_em || '').localeCompare(String(a.criado_em || ''));
const cmpNome = (a, b) => String(a.modelo ?? a.nome ?? '').localeCompare(String(b.modelo ?? b.nome ?? ''));
const mesclar = (lista, linha, cmp, limite) => {
  const nova = [...lista.filter((x) => x.id !== linha.id), linha].sort(cmp);
  return limite ? nova.slice(0, limite) : nova;
};
const semId = (lista, id) => lista.filter((x) => x.id !== id);
const semListas = ({ lista_prevista, lista_real, ...resto }) => resto;
const semSenha = ({ senha_hash, ...resto }) => resto;

export default function App() {
  const [usuario, setUsuario] = useState(() => lerLocal('flightops_sessao', null));
  const [aba, setAba] = useState('dashboard');
  const [menuAberto, setMenuAberto] = useState(() => window.innerWidth >= 1024);
  const [voos, setVoos] = useState([]);
  const [desembarques, setDesembarques] = useState([]);
  const [cargas, setCargas] = useState([]);
  const [cargaPronta, setCargaPronta] = useState(true);
  const [estat, setEstat] = useState([]);
  const [estatPronta, setEstatPronta] = useState(true);
  const [aeronaves, setAeronaves] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [historico, setHistorico] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [online, setOnline] = useState(false);
  const [vooEditando, setVooEditando] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [confirmacao, setConfirmacao] = useState(null);
  const timerAviso = useRef(null);
  const bootstrapFeito = useRef(false);
  const acessoRegistrado = useRef(false);
  const ultimaCarga = useRef(0);

  const avisar = useCallback((texto, tipo = 'ok') => {
    setAviso({ texto, tipo });
    clearTimeout(timerAviso.current);
    timerAviso.current = setTimeout(() => setAviso(null), 4000);
  }, []);

  /* ---------- carregar dados + sincronização em tempo real ---------- */
  const carregarTudo = useCallback(async () => {
    if (!supabase) return;
    try {
      const [v, d, a, u, h] = await Promise.all([
        buscarTudo(() => supabase.from('voos').select(VOO_COLS).order('data_voo', { ascending: false }).order('criado_em', { ascending: false }).order('id')),
        buscarTudo(() => supabase.from('desembarques').select('*').order('data_voo', { ascending: false }).order('criado_em', { ascending: false }).order('id')),
        supabase.from('aeronaves').select('*').order('modelo'),
        supabase.from('usuarios').select('id,nome,perfil,criado_em,ultimo_acesso').order('nome'),
        supabase.from('historico').select('*').order('criado_em', { ascending: false }).limit(300)
      ]);
      // A tabela de cargas é buscada à parte: se ainda não existir no Supabase, o resto do sistema continua a funcionar
      const c = await buscarTudo(() => supabase.from('cargas').select('*').order('data_voo', { ascending: false }).order('criado_em', { ascending: false }).order('id'));
      if (c.error) {
        setCargaPronta(false);
      } else {
        setCargas(c.data);
        setCargaPronta(true);
      }
      // Números mensais da prestação de contas (tabela à parte, como a de cargas)
      const e = await supabase.from('estatistica_mensal').select('*').order('ano').order('mes');
      if (e.error) {
        setEstatPronta(false);
      } else {
        setEstat(e.data);
        setEstatPronta(true);
      }
      if (v.error || d.error || a.error || u.error || h.error) {
        setOnline(false);
        return;
      }
      setVoos(v.data);
      setDesembarques(d.data);
      setAeronaves(a.data);
      setUsuarios(u.data);
      setHistorico(h.data);
      ultimaCarga.current = Date.now();
      setOnline(true);
      setCarregando(false);
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;
    carregarTudo();
    let conectouAntes = false;
    const tratar = (aoMudar, aoApagar) => (p) => {
      if (p.eventType === 'DELETE') aoApagar(p.old?.id);
      else aoMudar(p.new);
    };
    const canal = supabase
      .channel('flightops-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'voos' },
        tratar((r) => setVoos((l) => mesclar(l, semListas(r), cmpDataVoo)), (id) => setVoos((l) => semId(l, id))))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'desembarques' },
        tratar((r) => setDesembarques((l) => mesclar(l, r, cmpDataVoo)), (id) => setDesembarques((l) => semId(l, id))))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cargas' },
        tratar((r) => setCargas((l) => mesclar(l, r, cmpDataVoo)), (id) => setCargas((l) => semId(l, id))))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'aeronaves' },
        tratar((r) => setAeronaves((l) => mesclar(l, r, cmpNome)), (id) => setAeronaves((l) => semId(l, id))))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'usuarios' },
        tratar((r) => setUsuarios((l) => mesclar(l, semSenha(r), cmpNome)), (id) => setUsuarios((l) => semId(l, id))))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'historico' },
        tratar((r) => setHistorico((l) => mesclar(l, r, cmpHistorico, 300)), (id) => setHistorico((l) => semId(l, id))))
      .subscribe((status) => {
        // Se a ligação em tempo real cair e voltar, recarrega tudo uma vez para não perder nada
        if (status === 'SUBSCRIBED') {
          if (conectouAntes) carregarTudo();
          conectouAntes = true;
        }
      });
    const aoVoltar = () => {
      if (document.visibilityState === 'visible' && Date.now() - ultimaCarga.current > 120000) carregarTudo();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('online', carregarTudo);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') carregarTudo();
    }, 600000); // rede de segurança a cada 10 minutos
    return () => {
      supabase.removeChannel(canal);
      document.removeEventListener('visibilitychange', aoVoltar);
      window.removeEventListener('online', carregarTudo);
      clearInterval(timer);
    };
  }, [carregarTudo]);

  /* ---------- cria o administrador CAIO no primeiro uso ---------- */
  useEffect(() => {
    if (!supabase || carregando || usuarios.length > 0 || bootstrapFeito.current) return;
    bootstrapFeito.current = true;
    (async () => {
      const senha_hash = await hashSenha('CAIO', 'admin123');
      await supabase.from('usuarios').insert({ nome: 'CAIO', senha_hash, perfil: 'admin' });
      carregarTudo();
    })();
  }, [carregando, usuarios.length, carregarTudo]);

  /* ---------- regista o último acesso de quem entra no sistema ---------- */
  useEffect(() => {
    if (!supabase || !usuario || acessoRegistrado.current) return;
    acessoRegistrado.current = true;
    supabase
      .from('usuarios')
      .update({ ultimo_acesso: new Date().toISOString() })
      .eq('id', usuario.id)
      .then(() => {});
  }, [usuario]);

  const sair = useCallback(() => {
    Object.keys(FILTROS_SALVOS).forEach((k) => delete FILTROS_SALVOS[k]);
    PAINEL_PREF.todosMeses = false;
    setUsuario(null);
    gravarLocal('flightops_sessao', null);
    setAba('dashboard');
    acessoRegistrado.current = false;
  }, []);

  // Se o utilizador logado foi removido, encerra a sessão
  useEffect(() => {
    if (usuario && !carregando && usuarios.length > 0 && !usuarios.some((u) => u.id === usuario.id)) sair();
  }, [usuario, usuarios, carregando, sair]);

  const ativos = useMemo(() => voos.filter((v) => !v.excluido), [voos]);
  const lixeira = useMemo(() => voos.filter((v) => v.excluido), [voos]);
  const cargasAtivas = useMemo(() => cargas.filter((c) => !c.excluido), [cargas]);
  const lixeiraCargas = useMemo(() => cargas.filter((c) => c.excluido), [cargas]);
  const ehAdmin = usuario?.perfil === 'admin';
  const perfilAtual = usuario?.perfil || 'operador';
  const ultima = historico[0];

  /* ---------- ações ---------- */
  // "log" (opcional) grava a alteração na aba Histórico
  const gravar = async (consulta, msgOk, log, aplicar) => {
    const { data, error } = await consulta;
    if (error) {
      avisar(error.code === '23505' ? 'Já existe um registo com esse nome.' : `Erro: ${error.message}`, 'erro');
      return false;
    }
    if (aplicar) aplicar(data);
    if (log) {
      const l = typeof log === 'function' ? log(data) : log;
      const { data: h } = await supabase.from('historico').insert({ usuario: usuario.nome, ...l }).select().single();
      if (h) setHistorico((lista) => mesclar(lista, h, cmpHistorico, 300));
    }
    if (msgOk) avisar(msgOk);
    return true;
  };
  const aplicarVoo = (row) => row && setVoos((l) => mesclar(l, row, cmpDataVoo));
  const aplicarDesemb = (row) => row && setDesembarques((l) => mesclar(l, row, cmpDataVoo));
  const aplicarCarga = (row) => row && setCargas((l) => mesclar(l, row, cmpDataVoo));
  const aplicarAeronave = (row) => row && setAeronaves((l) => mesclar(l, row, cmpNome));
  const aplicarUsuario = (row) => row && setUsuarios((l) => mesclar(l, row, cmpNome));
  const agora = () => new Date().toISOString();
  const carimbo = () => ({ ultima_alt_por: usuario.nome, ultima_alt_em: agora() });

  const entrar = async (nome, senha) => {
    const { data, error } = await supabase
      .from('usuarios')
      .select('id,nome,perfil,senha_hash')
      .eq('nome', nome.trim().toUpperCase())
      .maybeSingle();
    if (error) return 'Falha de ligação ao servidor. Tente novamente.';
    if (!data) return 'Utilizador ou senha inválidos.';
    if ((await hashSenha(nome, senha)) !== data.senha_hash) return 'Utilizador ou senha inválidos.';
    const sessao = { id: data.id, nome: data.nome, perfil: data.perfil };
    setUsuario(sessao);
    gravarLocal('flightops_sessao', sessao);
    return null;
  };

  // Confere utilizador e senha sem entrar no sistema
  const verificarSenha = async (nome, senha) => {
    const { data, error } = await supabase
      .from('usuarios')
      .select('senha_hash')
      .eq('nome', nome.trim().toUpperCase())
      .maybeSingle();
    if (error) return 'erro';
    if (!data) return 'invalida';
    return (await hashSenha(nome, senha)) === data.senha_hash ? 'ok' : 'invalida';
  };

  const salvarVoo = async (dados, id) => {
    const payload = { ...dados, ...carimbo() };
    let ok;
    if (id) {
      const antes = vooEditando && vooEditando.id === id ? vooEditando : voos.find((v) => v.id === id);
      const depois = { ...antes, ...payload };
      ok = await gravar(supabase.from('voos').update(payload).eq('id', id).select(VOO_COLS).single(), 'Voo atualizado.', {
        acao: 'alterou', tabela: 'voos', registro_id: id, resumo: resumoVoo(depois), alteracoes: diferencas(antes, depois)
      }, aplicarVoo);
    } else {
      ok = await gravar(supabase.from('voos').insert(payload).select(VOO_COLS).single(), 'Voo guardado.', (row) => ({
        acao: 'incluiu', tabela: 'voos', registro_id: row.id, resumo: resumoVoo(row)
      }), aplicarVoo);
    }
    if (ok) {
      setVooEditando(null);
      setAba('voos');
    }
  };

  const pedirExclusao = (v) =>
    setConfirmacao({
      titulo: 'Excluir voo?',
      texto: `Deseja realmente excluir o voo ${v.aeronave} de ${fmtData(v.data_voo)}? Ele será movido para a Lixeira e poderá ser restaurado por um administrador.`,
      botao: 'Sim, excluir',
      aoConfirmar: () =>
        gravar(
          supabase.from('voos').update({ excluido: true, excluido_em: agora(), excluido_por: usuario.nome }).eq('id', v.id).select(VOO_COLS).single(),
          'Voo movido para a Lixeira.',
          { acao: 'excluiu', tabela: 'voos', registro_id: v.id, resumo: `${resumoVoo(v)} → movido para a lixeira` },
          aplicarVoo
        )
    });

  const restaurarVoo = (v) =>
    gravar(
      supabase.from('voos').update({ excluido: false, excluido_em: null, excluido_por: null, ...carimbo() }).eq('id', v.id).select(VOO_COLS).single(),
      'Voo restaurado.',
      { acao: 'restaurou', tabela: 'voos', registro_id: v.id, resumo: `${resumoVoo(v)} → restaurado da lixeira` },
      aplicarVoo
    );

  const pedirExclusaoDefinitiva = (v) =>
    setConfirmacao({
      titulo: 'Excluir definitivamente?',
      texto: `O voo ${v.aeronave} de ${fmtData(v.data_voo)} será apagado para sempre. Esta ação não pode ser desfeita.`,
      botao: 'Excluir definitivamente',
      aoConfirmar: () =>
        gravar(supabase.from('voos').delete().eq('id', v.id), 'Voo excluído definitivamente.', {
          acao: 'excluiu', tabela: 'voos', registro_id: v.id, resumo: `${resumoVoo(v)} → excluído definitivamente`
        }, () => setVoos((l) => semId(l, v.id)))
    });

  const salvarDesemb = (dados, id) => {
    const payload = { ...dados, ...carimbo() };
    if (id) {
      const antes = desembarques.find((d) => d.id === id);
      const depois = { ...antes, ...payload };
      return gravar(supabase.from('desembarques').update(payload).eq('id', id).select().single(), 'Desembarque atualizado.', {
        acao: 'alterou', tabela: 'desembarques', registro_id: id, resumo: resumoDesemb(depois), alteracoes: diferencas(antes, depois)
      }, aplicarDesemb);
    }
    return gravar(supabase.from('desembarques').insert(payload).select().single(), 'Voo de desembarque incluído.', (row) => ({
      acao: 'incluiu', tabela: 'desembarques', registro_id: row.id, resumo: resumoDesemb(row)
    }), aplicarDesemb);
  };

  const pedirExclusaoDesemb = (d) =>
    setConfirmacao({
      titulo: 'Excluir desembarque?',
      texto: `Excluir o registo de ${d.desembarcados} desembarcados do voo ${d.aeronave} de ${fmtData(d.data_voo)}? Esta ação não pode ser desfeita.`,
      botao: 'Sim, excluir',
      aoConfirmar: () =>
        gravar(supabase.from('desembarques').delete().eq('id', d.id), 'Registo excluído.', {
          acao: 'excluiu', tabela: 'desembarques', registro_id: d.id, resumo: resumoDesemb(d)
        }, () => setDesembarques((l) => semId(l, d.id)))
    });

  const salvarCarga = (dados, id) => {
    const payload = { ...dados, ...carimbo() };
    if (id) {
      const antes = cargas.find((c) => c.id === id);
      const depois = { ...antes, ...payload };
      return gravar(supabase.from('cargas').update(payload).eq('id', id).select().single(), 'Carga atualizada.', {
        acao: 'alterou', tabela: 'cargas', registro_id: id, resumo: resumoCarga(depois), alteracoes: diferencas(antes, depois)
      }, aplicarCarga);
    }
    return gravar(supabase.from('cargas').insert(payload).select().single(), payload.tipo === 'expedido' ? 'Expedição registada.' : 'Recebimento registado.', (row) => ({
      acao: 'incluiu', tabela: 'cargas', registro_id: row.id, resumo: resumoCarga(row)
    }), aplicarCarga);
  };

  const salvarEstat = async (ano, linhas) => {
    if (!linhas.length) {
      avisar('Preencha pelo menos um mês.', 'erro');
      return false;
    }
    return gravar(
      supabase.from('estatistica_mensal').upsert(linhas.map((l) => ({ ...l, ...carimbo() })), { onConflict: 'ano,mes' }).select(),
      `Números de ${ano} salvos.`,
      { acao: 'alterou', tabela: 'estatistica_mensal', resumo: `Prestação de contas ${ano}: ${linhas.length} meses atualizados` },
      (rows) => rows && setEstat((l) => [...l.filter((x) => !(x.ano === ano && rows.some((r) => r.mes === x.mes))), ...rows].sort((a, b) => a.ano - b.ano || a.mes - b.mes))
    );
  };

  const nomeManifesto = (c) => `${c.manual ? 'MANUAL' : c.manifesto || 'sem número'} (${c.tipo === 'expedido' ? 'expedido' : 'recebido'}) de ${fmtData(c.data_voo)}`;
  // A carga excluída vai para a Lixeira; lá pode ser restaurada ou apagada de vez
  const pedirExclusaoCarga = (c) =>
    setConfirmacao({
      titulo: 'Excluir carga?',
      texto: `Excluir o manifesto ${nomeManifesto(c)}? Ele será movido para a Lixeira e poderá ser restaurado pelo administrador ou pelo gerente de carga.`,
      botao: 'Sim, excluir',
      aoConfirmar: async () => {
        const { data, error } = await supabase
          .from('cargas')
          .update({ excluido: true, excluido_em: agora(), excluido_por: usuario.nome })
          .eq('id', c.id)
          .select()
          .single();
        if (error && /excluido/i.test(error.message || '')) {
          avisar('Falta rodar o ficheiro supabase/gerente_carga.sql no Supabase para a carga ir para a Lixeira.', 'erro');
          return false;
        }
        return gravar(Promise.resolve({ data, error }), 'Carga movida para a Lixeira.', {
          acao: 'excluiu', tabela: 'cargas', registro_id: c.id, resumo: `${resumoCarga(c)} → movida para a lixeira`
        }, aplicarCarga);
      }
    });
  const restaurarCarga = (c) =>
    gravar(
      supabase.from('cargas').update({ excluido: false, excluido_em: null, excluido_por: null, ...carimbo() }).eq('id', c.id).select().single(),
      'Carga restaurada.',
      { acao: 'restaurou', tabela: 'cargas', registro_id: c.id, resumo: `${resumoCarga(c)} → restaurada da lixeira` },
      aplicarCarga
    );
  const pedirExclusaoDefinitivaCarga = (c) =>
    setConfirmacao({
      titulo: 'Excluir definitivamente?',
      texto: `O manifesto ${nomeManifesto(c)} será apagado para sempre. Esta ação não pode ser desfeita.`,
      botao: 'Excluir definitivamente',
      aoConfirmar: () =>
        gravar(supabase.from('cargas').delete().eq('id', c.id), 'Carga excluída definitivamente.', {
          acao: 'excluiu', tabela: 'cargas', registro_id: c.id, resumo: `${resumoCarga(c)} → excluída definitivamente`
        }, () => setCargas((l) => semId(l, c.id)))
    });

  const adicionarAeronave = (modelo) =>
    gravar(supabase.from('aeronaves').insert({ modelo }).select().single(), 'Aeronave adicionada.', (row) => ({
      acao: 'incluiu', tabela: 'aeronaves', registro_id: row.id, resumo: modelo
    }), aplicarAeronave);
  const editarAeronave = async (a, novo, propagar) => {
    const ok = await gravar(supabase.from('aeronaves').update({ modelo: novo }).eq('id', a.id).select().single(), 'Aeronave atualizada.', {
      acao: 'alterou', tabela: 'aeronaves', registro_id: a.id, resumo: `${a.modelo} → ${novo}`
    }, (row) => {
      if (!row) return;
      setAeronaves((l) => mesclar(semId(l, a.id), row, cmpNome));
    });
    if (!ok || !propagar) return ok;
    const rv = await supabase.from('voos').update({ aeronave: novo }).eq('aeronave', a.modelo).select(VOO_COLS);
    const rd = await supabase.from('desembarques').update({ aeronave: novo }).eq('aeronave', a.modelo).select();
    if (rv.error || rd.error) {
      avisar(`Aeronave renomeada, mas houve erro ao atualizar os registos: ${(rv.error || rd.error).message}`, 'erro');
      return ok;
    }
    (rv.data || []).forEach(aplicarVoo);
    (rd.data || []).forEach(aplicarDesemb);
    const n = (rv.data || []).length + (rd.data || []).length;
    if (n) avisar(`Aeronave atualizada em ${n} ${n === 1 ? 'registo' : 'registos'}.`);
    return ok;
  };
  const pedirRemoverAeronave = (a) =>
    setConfirmacao({
      titulo: 'Remover aeronave?',
      texto: `Remover ${a.modelo} da lista? Os voos já registados com este modelo não são alterados.`,
      botao: 'Sim, remover',
      aoConfirmar: () =>
        gravar(supabase.from('aeronaves').delete().eq('id', a.id), 'Aeronave removida.', {
          acao: 'excluiu', tabela: 'aeronaves', registro_id: a.id, resumo: a.modelo
        }, () => setAeronaves((l) => semId(l, a.id)))
    });

  const trocarSenha = async (nova) => {
    if (nova.length < 6) {
      avisar('A senha deve ter no mínimo 6 caracteres.', 'erro');
      return false;
    }
    const senha_hash = await hashSenha(usuario.nome, nova);
    return gravar(supabase.from('usuarios').update({ senha_hash }).eq('id', usuario.id), 'Senha atualizada.', {
      acao: 'alterou', tabela: 'usuarios', registro_id: usuario.id, resumo: `Senha de ${usuario.nome} alterada`
    });
  };
  // Só o administrador redefine a senha de outro utilizador (a senha antiga nunca é exibida)
  const resetarSenha = async (u, nova) => {
    if (!ehAdmin) return false;
    if (nova.length < 6) {
      avisar('A senha deve ter no mínimo 6 caracteres.', 'erro');
      return false;
    }
    const senha_hash = await hashSenha(u.nome, nova);
    return gravar(supabase.from('usuarios').update({ senha_hash }).eq('id', u.id), `Senha de ${u.nome} redefinida.`, {
      acao: 'alterou', tabela: 'usuarios', registro_id: u.id, resumo: `Senha de ${u.nome} redefinida pelo administrador`
    });
  };
  const criarUsuario = async (nome, senha, perfil) => {
    if (senha.length < 6) {
      avisar('A senha deve ter no mínimo 6 caracteres.', 'erro');
      return false;
    }
    const senha_hash = await hashSenha(nome, senha);
    const nomeFinal = nome.trim().toUpperCase();
    return gravar(supabase.from('usuarios').insert({ nome: nomeFinal, senha_hash, perfil }).select('id,nome,perfil,criado_em,ultimo_acesso').single(), 'Utilizador cadastrado.', {
      acao: 'incluiu', tabela: 'usuarios', resumo: `${nomeFinal} (${perfil === 'admin' ? 'administrador' : perfil === 'carga' ? 'carga' : perfil === 'gerente_carga' ? 'gerente carga' : 'operador'})`
    }, aplicarUsuario);
  };
  const pedirRemoverUsuario = (u) =>
    setConfirmacao({
      titulo: 'Remover utilizador?',
      texto: `${u.nome} deixará de conseguir entrar no sistema.`,
      botao: 'Sim, remover',
      aoConfirmar: () =>
        gravar(supabase.from('usuarios').delete().eq('id', u.id), 'Utilizador removido.', {
          acao: 'excluiu', tabela: 'usuarios', registro_id: u.id, resumo: u.nome
        }, () => setUsuarios((l) => semId(l, u.id)))
    });

  const ir = (id) => {
    if (id === 'adicionar') setVooEditando(null);
    setAba(id);
    if (window.innerWidth < 1024) setMenuAberto(false);
  };
  // Ao editar, busca as listas de nomes do voo (não vêm na lista geral)
  const editar = async (v) => {
    const { data } = await supabase.from('voos').select('lista_prevista,lista_real').eq('id', v.id).maybeSingle();
    setVooEditando({ ...v, lista_prevista: data?.lista_prevista || '', lista_real: data?.lista_real || '' });
    setAba('adicionar');
  };

  /* ---------- renderização ---------- */
  if (!supabaseConfigurado) return <TelaConfig />;
  if (!usuario) return <TelaLogin onEntrar={entrar} onVerificar={verificarSenha} online={online} />;

  const abaAtual = MENU.find((m) => m.id === aba && podeVer(m, perfilAtual)) ? aba : perfilAtual === 'carga' ? 'carga' : 'dashboard';

  return (
    <>
      <FundoAeronaves />
      <div id="app-shell" className="relative z-10 flex h-screen flex-col font-sans text-slate-200">
        <style>{`
          .print-only{display:none}
          @media print{
            @page{margin:12mm}
            #root{display:none!important}
            body{background:#fff!important}
            .print-only{display:block!important;color:#000}
            .print-only *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
          }
        `}</style>

        {/* CABEÇALHO */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-600 bg-[#252b34] px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMenuAberto((m) => !m)}
              className="rounded-xl border border-slate-500 p-2 text-slate-200 hover:bg-slate-700"
              aria-label="Menu"
            >
              <Menu size={18} />
            </button>
            <div className="rounded-xl bg-sky-600 p-2 text-slate-100 shadow-lg shadow-sky-600/30">
              <Plane size={20} />
            </div>
            <div>
              <h1 className="text-base font-extrabold uppercase leading-tight tracking-wide text-slate-100">
                PCAN<span className="text-sky-400">-BR</span>
              </h1>
              <p className="hidden text-[10px] uppercase text-slate-400 sm:block">Posto CAN BR — Base Aérea de Brasília (SBBR)</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`hidden items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase sm:flex ${
                online ? 'border-emerald-900 bg-emerald-950/40 text-emerald-400' : 'border-amber-800 bg-amber-950/40 text-amber-400'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'animate-pulse bg-amber-400'}`} />
              {online ? 'Posto CAN BR operacional' : 'Sem ligação — a tentar…'}
            </span>
            <button
              onClick={sair}
              className="flex items-center gap-2 rounded-full border border-slate-500 px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-sky-300 hover:bg-slate-700"
              title="Sair"
            >
              {usuario.nome} ({ROTULO_PERFIL[usuario.perfil] || 'Operador'}) <LogOut size={14} className="text-rose-400" />
            </button>
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1">
          {menuAberto && <div className="absolute inset-0 z-20 bg-black/60 lg:hidden" onClick={() => setMenuAberto(false)} />}

          {/* MENU LATERAL */}
          {menuAberto && (
            <aside className="absolute left-0 top-0 z-30 flex h-full w-60 shrink-0 flex-col justify-between border-r border-slate-600 bg-[#252b34] p-3 lg:static">
              <nav className="space-y-1">
                {MENU.filter((m) => podeVer(m, perfilAtual)).map(({ id, rotulo, Icone }) => (
                  <button
                    key={id}
                    onClick={() => ir(id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition ${
                      abaAtual === id ? 'bg-sky-600 text-slate-100' : 'text-slate-400 hover:bg-slate-700 hover:text-slate-100'
                    }`}
                  >
                    <Icone size={16} />
                    <span className="flex-1">{rotulo}</span>
                    {id === 'lixeira' && lixeira.length > 0 && (
                      <span className="rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-slate-100">{lixeira.length}</span>
                    )}
                  </button>
                ))}
              </nav>
              <button
                onClick={() => setMenuAberto(false)}
                className="flex items-center justify-center gap-2 rounded-lg bg-slate-700/70 py-2.5 text-xs text-slate-300 hover:bg-slate-700"
              >
                <ChevronLeft size={14} /> Ocultar Menu
              </button>
            </aside>
          )}

          {/* CONTEÚDO */}
          <main className="min-w-0 flex-1 overflow-y-auto p-4 lg:p-8">
            {carregando ? (
              <p className="py-20 text-center text-xs uppercase text-slate-500">A carregar dados…</p>
            ) : (
              <>
                {abaAtual === 'dashboard' && <TelaDashboard voos={ativos} desembarques={desembarques} aeronaves={aeronaves} cargas={cargasAtivas} />}
                {abaAtual === 'voos' && <TelaPainel voos={ativos} aeronaves={aeronaves} onEditar={editar} onApagar={pedirExclusao} />}
                {abaAtual === 'adicionar' && (
                  <FormVoo
                    key={vooEditando?.id || 'novo'}
                    aeronaves={aeronaves}
                    voo={vooEditando}
                    onSalvar={salvarVoo}
                    onCancelar={() => {
                      setVooEditando(null);
                      setAba('voos');
                    }}
                    avisar={avisar}
                  />
                )}
                {abaAtual === 'desembarque' && (
                  <TelaDesembarque
                    desembarques={desembarques}
                    aeronaves={aeronaves}
                    onSalvar={salvarDesemb}
                    onApagar={pedirExclusaoDesemb}
                    avisar={avisar}
                  />
                )}
                {abaAtual === 'carga' && (
                  <TelaCarga
                    cargas={cargasAtivas}
                    voos={ativos}
                    aeronaves={aeronaves}
                    pronta={cargaPronta}
                    onSalvar={salvarCarga}
                    onApagar={pedirExclusaoCarga}
                    avisar={avisar}
                  />
                )}
                {abaAtual === 'prestacao' && <TelaPrestacao estat={estat} pronta={estatPronta} cargas={cargasAtivas} onSalvar={salvarEstat} />}
                {abaAtual === 'aeronaves' && <TelaAeronaves aeronaves={aeronaves} onAdicionar={adicionarAeronave} onEditar={editarAeronave} onRemover={pedirRemoverAeronave} />}
                {abaAtual === 'relatorio' && <TelaRelatorio voos={ativos} desembarques={desembarques} aeronaves={aeronaves} />}
                {abaAtual === 'historico' && <TelaHistorico historico={historico} />}
                {abaAtual === 'usuarios' && (
                  <TelaUsuarios
                    usuario={usuario}
                    usuarios={usuarios}
                    onSenha={trocarSenha}
                    onCriar={criarUsuario}
                    onRemover={pedirRemoverUsuario}
                    onResetar={resetarSenha}
                  />
                )}
                {abaAtual === 'lixeira' && (
                  <TelaLixeira
                    voos={perfilAtual === 'admin' ? lixeira : []}
                    mostrarVoos={perfilAtual === 'admin'}
                    onRestaurar={restaurarVoo}
                    onExcluirDef={pedirExclusaoDefinitiva}
                    cargas={lixeiraCargas}
                    onRestaurarCarga={restaurarCarga}
                    onExcluirDefCarga={pedirExclusaoDefinitivaCarga}
                  />
                )}
              </>
            )}
          </main>
        </div>

        {/* RODAPÉ: criador e última alteração */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-600 bg-[#252b34] px-4 py-2 text-[11px] uppercase tracking-wide text-slate-400">
          <span>
            {NOME_APP} · Criado por <b className="text-sky-300">{CRIADOR}</b>
          </span>
          <button
            onClick={() => ir('historico')}
            className="flex min-w-0 items-center gap-2 text-left hover:text-slate-100"
            title="Ver histórico de alterações"
          >
            <Clock size={12} className="shrink-0" />
            {ultima ? (
              <span className="max-w-[70vw] truncate">
                Última alteração: <b className="text-slate-100">{ultima.usuario}</b>{' '}
                <span className="font-mono text-sky-300">({fmtTs(ultima.criado_em)})</span> — {ultima.acao}{' '}
                {ROTULO_TABELA[ultima.tabela] || ultima.tabela}: {ultima.resumo}
              </span>
            ) : (
              <span>Nenhuma alteração registada</span>
            )}
          </button>
        </footer>

        <Modal
          dados={confirmacao}
          onCancelar={() => setConfirmacao(null)}
          onConfirmar={async () => {
            await confirmacao.aoConfirmar();
            setConfirmacao(null);
          }}
        />

        {aviso && (
          <div
            className={`fixed bottom-14 right-4 z-50 max-w-xs rounded-xl border px-4 py-3 text-xs font-bold shadow-xl ${
              aviso.tipo === 'erro' ? 'border-rose-800 bg-rose-950 text-rose-200' : 'border-emerald-800 bg-emerald-950 text-emerald-200'
            }`}
          >
            {aviso.texto}
          </div>
        )}
      </div>
    </>
  );
}
