import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ─── Layout constants ───────────────────────────────────────── */
const W = 760;
const H = 440;

const NODES = {
  user:      { cx: 70,  cy: 240, label: 'User',         icon: '👤', w: 90,  h: 44 },
  lb:        { cx: 230, cy: 240, label: 'Load Balancer', icon: '⚖️', w: 130, h: 44 },
  api:       { cx: 420, cy: 240, label: 'API Server',    icon: '🖥️', w: 120, h: 44 },
  redis:     { cx: 420, cy: 370, label: 'Redis Cache',   icon: '⚡', w: 120, h: 44 },
  db:        { cx: 630, cy: 240, label: 'Primary DB',    icon: '🗄️', w: 120, h: 44 },
  replica:   { cx: 630, cy: 370, label: 'Replica DB',    icon: '🗄️', w: 120, h: 44 },
  idgen:     { cx: 630, cy: 100, label: 'ID Generator',  icon: '🔑', w: 120, h: 44 },
  kafka:     { cx: 420, cy: 100, label: 'Kafka Queue',   icon: '📨', w: 120, h: 44 },
  analytics: { cx: 230, cy: 100, label: 'Analytics DB',  icon: '📊', w: 120, h: 44 },
};

/* Edge definitions: [fromNode, toNode, label] */
const EDGES = [
  ['user',    'lb',        ''],
  ['lb',      'api',       ''],
  ['api',     'redis',     ''],
  ['api',     'db',        ''],
  ['api',     'idgen',     ''],
  ['api',     'kafka',     ''],
  ['db',      'replica',   'replica'],
  ['kafka',   'analytics', ''],
  ['redis',   'replica',   'cache miss'],
];

/* Flows: each step is { node, label } */
const FLOWS = {
  create: [
    { node: 'user',    label: '① Usuário envia a URL longa para encurtar' },
    { node: 'lb',      label: '② Load Balancer distribui para um API Server' },
    { node: 'api',     label: '③ API Server valida e processa a requisição' },
    { node: 'idgen',   label: '④ Solicita ID único ao Snowflake Generator' },
    { node: 'api',     label: '⑤ Converte ID → Base62  (ex: 1234567 → "w7e2K")' },
    { node: 'db',      label: '⑥ Persiste (short_code, long_url) no PostgreSQL' },
    { node: 'redis',   label: '⑦ Popula o cache Redis: SET w7e2K → url (TTL 24h)' },
    { node: 'api',     label: '⑧ Monta resposta com a URL curta' },
    { node: 'lb',      label: '⑨ Retorna pela mesma rota' },
    { node: 'user',    label: '✅ Recebe: https://short.ly/w7e2K' },
  ],
  redirect: [
    { node: 'user',    label: '① Usuário clica em short.ly/w7e2K' },
    { node: 'lb',      label: '② Load Balancer roteia a requisição' },
    { node: 'api',     label: '③ API extrai o short_code "w7e2K"' },
    { node: 'redis',   label: '④ Cache HIT! Redis retorna a URL original em < 1ms' },
    { node: 'api',     label: '⑤ Registra o clique no Kafka (assíncrono)' },
    { node: 'kafka',   label: '⑥ Kafka faz stream do evento para Analytics' },
    { node: 'api',     label: '⑦ Prepara resposta HTTP 302 Redirect' },
    { node: 'lb',      label: '⑧ Resposta retorna ao Load Balancer' },
    { node: 'user',    label: '✅ Navegador redireciona para a URL original (< 100ms!)' },
  ],
};

/* ─── Helper: get edge endpoints from center coords ─────────── */
function getEdgePoints(from, to) {
  const f = NODES[from];
  const t = NODES[to];
  return { x1: f.cx, y1: f.cy, x2: t.cx, y2: t.cy };
}

/* ─── Component ──────────────────────────────────────────────── */
export default function ArchitectureDiagram() {
  const [activeFlow,  setActiveFlow]  = useState(null);  // 'create' | 'redirect'
  const [step,        setStep]        = useState(-1);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const timerRef = useRef(null);

  const flow    = activeFlow ? FLOWS[activeFlow] : [];
  const current = step >= 0 && step < flow.length ? flow[step] : null;
  const activeNode = current?.node ?? null;

  /* Set of nodes visited so far */
  const visited = new Set(flow.slice(0, step + 1).map((s) => s.node));

  function startFlow(flowKey) {
    clearAutoPlay();
    setActiveFlow(flowKey);
    setStep(0);
    setAutoPlaying(false);
  }

  function nextStep() {
    setStep((s) => {
      const next = s + 1;
      return next < flow.length ? next : s;
    });
  }

  function prevStep() {
    setStep((s) => Math.max(0, s - 1));
  }

  function clearAutoPlay() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function toggleAuto() {
    if (autoPlaying) {
      clearAutoPlay();
      setAutoPlaying(false);
    } else {
      setAutoPlaying(true);
      timerRef.current = setInterval(() => {
        setStep((s) => {
          const next = s + 1;
          if (next >= flow.length) {
            clearAutoPlay();
            setAutoPlaying(false);
            return s;
          }
          return next;
        });
      }, 1200);
    }
  }

  function reset() {
    clearAutoPlay();
    setAutoPlaying(false);
    setActiveFlow(null);
    setStep(-1);
  }

  /* ─── Render node ────────────────────────────────────────── */
  function renderNode(key) {
    const n = NODES[key];
    const isActive  = key === activeNode;
    const isVisited = visited.has(key) && key !== activeNode;
    const rx = n.cx - n.w / 2;
    const ry = n.cy - n.h / 2;

    let fill   = '#131c35';
    let stroke = 'rgba(148,163,184,0.15)';
    let textColor = '#94a3b8';

    if (isActive)  { fill = 'rgba(14,165,233,0.25)'; stroke = '#0ea5e9'; textColor = '#e0f2fe'; }
    if (isVisited) { fill = 'rgba(16,185,129,0.12)'; stroke = 'rgba(16,185,129,0.5)'; textColor = '#6ee7b7'; }

    return (
      <g key={key}>
        <motion.rect
          x={rx} y={ry} width={n.w} height={n.h} rx={8}
          fill={fill}
          stroke={stroke}
          strokeWidth={isActive ? 1.5 : 1}
          animate={{ fill, stroke }}
          transition={{ duration: 0.3 }}
          style={isActive ? { filter: 'drop-shadow(0 0 8px rgba(14,165,233,0.6))' } : {}}
        />
        <text x={n.cx} y={n.cy - 6} textAnchor="middle" fontSize={11} fill={textColor} fontFamily="Inter,sans-serif">
          {n.icon} {n.label}
        </text>
      </g>
    );
  }

  /* ─── Render edge ────────────────────────────────────────── */
  function renderEdge(from, to, label) {
    const { x1, y1, x2, y2 } = getEdgePoints(from, to);
    const isActive =
      activeNode !== null &&
      ((from === activeNode) ||
       (to === activeNode && visited.has(from)));

    return (
      <g key={`${from}-${to}`}>
        <line
          x1={x1} y1={y1} x2={x2} y2={y2}
          stroke={isActive ? 'rgba(14,165,233,0.5)' : 'rgba(148,163,184,0.12)'}
          strokeWidth={isActive ? 1.5 : 1}
          strokeDasharray="4 4"
          markerEnd="url(#arrow)"
        />
        {label && (
          <text
            x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6}
            textAnchor="middle" fontSize={9}
            fill="rgba(148,163,184,0.5)"
            fontFamily="Inter,sans-serif"
          >
            {label}
          </text>
        )}
      </g>
    );
  }

  /* ─── Animated packet ────────────────────────────────────── */
  const packetNode = current ? NODES[current.node] : null;

  return (
    <div style={wrapper}>
      {/* Controls */}
      <div style={controlsRow}>
        <button
          className={`btn btn-sm ${activeFlow === 'create' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => startFlow('create')}
        >
          ➕ Criar URL
        </button>
        <button
          className={`btn btn-sm ${activeFlow === 'redirect' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => startFlow('redirect')}
        >
          ↪️ Redirecionar
        </button>
        {activeFlow && (
          <button className="btn btn-ghost btn-sm" onClick={reset}>
            ✕ Resetar
          </button>
        )}
      </div>

      {/* SVG Diagram */}
      <div style={svgWrapper}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
          <defs>
            <marker id="arrow" markerWidth={8} markerHeight={8} refX={6} refY={3} orient="auto">
              <path d="M0,0 L0,6 L8,3 z" fill="rgba(148,163,184,0.4)" />
            </marker>
          </defs>

          {/* Background grid */}
          <defs>
            <pattern id="grid" width={40} height={40} patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={1} />
            </pattern>
          </defs>
          <rect width={W} height={H} fill="url(#grid)" rx={12} />

          {/* Edges */}
          {EDGES.map(([f, t, l]) => renderEdge(f, t, l))}

          {/* Nodes */}
          {Object.keys(NODES).map(renderNode)}

          {/* Animated packet */}
          <AnimatePresence>
            {packetNode && (
              <motion.circle
                key={`${activeFlow}-${step}`}
                r={9}
                fill="#0ea5e9"
                initial={{ cx: packetNode.cx, cy: packetNode.cy, opacity: 0, scale: 0 }}
                animate={{ cx: packetNode.cx, cy: packetNode.cy, opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0 }}
                transition={{ duration: 0.5, type: 'spring', stiffness: 120, damping: 14 }}
                style={{ filter: 'drop-shadow(0 0 10px rgba(14,165,233,0.9))' }}
              />
            )}
          </AnimatePresence>
        </svg>
      </div>

      {/* Step description */}
      <AnimatePresence mode="wait">
        {current ? (
          <motion.div
            key={`${activeFlow}-${step}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            style={stepBox}
          >
            <div style={stepNode}>
              <span style={{ fontSize: '1.2rem' }}>{NODES[current.node]?.icon}</span>
              <span style={{ fontWeight: 700, color: 'var(--accent)' }}>
                {NODES[current.node]?.label}
              </span>
            </div>
            <p style={{ margin: 0, color: 'var(--text-1)', fontSize: '0.95rem' }}>
              {current.label}
            </p>
            <div style={stepCounter}>
              Passo {step + 1} / {flow.length}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={idleBox}
          >
            Selecione um fluxo acima para ver a animação passo a passo
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation */}
      {activeFlow && (
        <div style={navRow}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={prevStep}
            disabled={step <= 0}
          >
            ← Anterior
          </button>

          <button
            className={`btn btn-sm ${autoPlaying ? 'btn-primary' : 'btn-ghost'}`}
            onClick={toggleAuto}
          >
            {autoPlaying ? '⏸ Pausar' : '▶ Auto-play'}
          </button>

          <button
            className="btn btn-ghost btn-sm"
            onClick={nextStep}
            disabled={step >= flow.length - 1}
          >
            Próximo →
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── Styles ──────────────────────────────────────────────────── */

const wrapper = {
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
};

const controlsRow = {
  display: 'flex',
  gap: 10,
  flexWrap: 'wrap',
};

const svgWrapper = {
  background: 'var(--bg-1)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r)',
  overflow: 'hidden',
};

const stepBox = {
  background: 'var(--bg-2)',
  border: '1px solid var(--border-accent)',
  borderRadius: 'var(--r-sm)',
  padding: '16px 20px',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
};

const stepNode = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const stepCounter = {
  fontSize: '0.78rem',
  color: 'var(--text-3)',
  marginTop: 4,
};

const idleBox = {
  textAlign: 'center',
  padding: '20px',
  color: 'var(--text-3)',
  fontSize: '0.9rem',
  background: 'var(--bg-1)',
  borderRadius: 'var(--r-sm)',
  border: '1px solid var(--border)',
};

const navRow = {
  display: 'flex',
  justifyContent: 'center',
  gap: 12,
  flexWrap: 'wrap',
};
