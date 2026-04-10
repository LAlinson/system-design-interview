import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useProgress } from '../../store/useProgress.js';
import ArchitectureDiagram from './ArchitectureDiagram.jsx';
import Base62Demo from './Base62Demo.jsx';
import Quiz from '../../components/Quiz.jsx';
import { quizData } from './quiz.js';

const TABS = [
  { id: 'overview',     label: '📋 Visão Geral' },
  { id: 'architecture', label: '🏗️ Arquitetura' },
  { id: 'demo',         label: '🎮 Demo Base62' },
  { id: 'tradeoffs',    label: '⚖️ Trade-offs' },
  { id: 'quiz',         label: '🧪 Quiz' },
];

export default function UrlShortener() {
  const [tab, setTab]     = useState('overview');
  const navigate          = useNavigate();
  const complete          = useProgress((s) => s.complete);
  const saveScore         = useProgress((s) => s.saveScore);
  const isCompleted       = useProgress((s) => s.isCompleted('url-shortener'));
  const score             = useProgress((s) => s.getScore('url-shortener'));

  function handleQuizComplete(finalScore) {
    saveScore('url-shortener', finalScore);
    if (finalScore >= 3) complete('url-shortener');
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      {/* Hero Banner */}
      <div style={banner}>
        <div style={bannerBg} aria-hidden />
        <div style={bannerContent}>
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/')} style={{ marginBottom: 20 }}>
            ← Voltar
          </button>
          <div style={bannerMeta}>
            <span style={topicEmoji}>🔗</span>
            <div>
              <div style={topicTag}>⭐⭐ Iniciante · 45 min</div>
              <h1 style={bannerTitle}>URL Shortener</h1>
              <p style={bannerSub}>
                Como o bit.ly, TinyURL e t.co funcionam por dentro: geração de IDs, cache, sharding e analytics.
              </p>
              <div style={companiesRow}>
                {['bit.ly', 'TinyURL', 'goo.gl', 't.co', 'short.io'].map((c) => (
                  <span key={c} className="tag">{c}</span>
                ))}
              </div>
            </div>
          </div>

          {isCompleted && (
            <div style={completedBadge}>
              ✅ Concluído &nbsp;·&nbsp; Quiz: {score}/5
            </div>
          )}
        </div>
      </div>

      {/* Tab bar */}
      <div style={tabBarWrapper}>
        <div style={tabBarInner}>
          <div className="tabs">
            {TABS.map((t) => (
              <button
                key={t.id}
                className={`tab-btn ${tab === t.id ? 'active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="page-content">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
          >
            {tab === 'overview'     && <OverviewTab    onStart={() => setTab('architecture')} />}
            {tab === 'architecture' && <ArchitectureTab onNext={() => setTab('demo')} />}
            {tab === 'demo'         && <DemoTab         onNext={() => setTab('tradeoffs')} />}
            {tab === 'tradeoffs'    && <TradeoffsTab    onNext={() => setTab('quiz')} />}
            {tab === 'quiz'         && <QuizTab onComplete={handleQuizComplete} score={score} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/* ─── Overview Tab ───────────────────────────────────────────── */
function OverviewTab({ onStart }) {
  return (
    <div style={sectionWrapper}>
      <h2 className="section-title">O que é um URL Shortener?</h2>
      <p className="section-subtitle">
        Um serviço que transforma URLs longas em versões curtas e fáceis de compartilhar, com analytics e alta disponibilidade.
      </p>

      {/* Use cases */}
      <div style={grid2}>
        {[
          { icon: '🐦', title: 'Redes Sociais', desc: 'Twitter/X tem limite de caracteres — URLs curtas economizam espaço.' },
          { icon: '📊', title: 'Analytics', desc: 'Rastrear cliques, dispositivos, países e horários de acesso.' },
          { icon: '📱', title: 'QR Codes', desc: 'URLs curtas geram QR codes mais simples, mais fáceis de ler.' },
          { icon: '📣', title: 'Marketing', desc: 'Links memoráveis como curta.io/black-friday em campanhas.' },
        ].map((c) => (
          <InfoCard key={c.title} {...c} />
        ))}
      </div>

      {/* Scale numbers */}
      <h3 style={{ marginBottom: 16, marginTop: 32 }}>📊 Estimativas de Escala</h3>
      <div style={scaleGrid}>
        {[
          { value: '100M',   label: 'URLs criadas / mês',     color: 'var(--accent)' },
          { value: '100:1',  label: 'Razão leitura:escrita',   color: 'var(--accent-2)' },
          { value: '4000/s', label: 'Redirecionamentos (pico)', color: 'var(--success)' },
          { value: '3 TB',   label: 'Storage em 5 anos',       color: 'var(--warning)' },
        ].map((s) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1 }}
            style={scaleCard}
          >
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: s.color, fontFamily: 'var(--mono)' }}>
              {s.value}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-2)', marginTop: 4 }}>{s.label}</div>
          </motion.div>
        ))}
      </div>

      {/* Functional requirements */}
      <h3 style={{ marginBottom: 16, marginTop: 32 }}>✅ Requisitos Funcionais</h3>
      <div style={reqList}>
        {[
          { icon: '🔗', req: 'Encurtamento', desc: 'POST /shorten → retorna short_code único em Base62' },
          { icon: '↪️', req: 'Redirecionamento', desc: 'GET /{code} → HTTP 302 para a URL original em < 100ms' },
          { icon: '✏️', req: 'Alias customizado', desc: 'Usuário pode escolher o short_code (ex: /meu-link)' },
          { icon: '⏰', req: 'Expiração (TTL)', desc: 'Links podem expirar após data configurável' },
          { icon: '📈', req: 'Analytics', desc: 'Contagem de cliques, dispositivo, país via Kafka + ClickHouse' },
        ].map((r) => (
          <div key={r.req} style={reqRow}>
            <span style={{ fontSize: '1.3rem' }}>{r.icon}</span>
            <div>
              <strong style={{ color: '#f0f4ff', fontSize: '0.9rem' }}>{r.req}</strong>
              <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-2)' }}>{r.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <button className="btn btn-primary" onClick={onStart} style={{ marginTop: 32, width: '100%' }}>
        Ver Arquitetura →
      </button>
    </div>
  );
}

/* ─── Architecture Tab ───────────────────────────────────────── */
function ArchitectureTab({ onNext }) {
  return (
    <div style={sectionWrapper}>
      <h2 className="section-title">Arquitetura do Sistema</h2>
      <p className="section-subtitle">
        Clique em "Criar URL" ou "Redirecionar" para ver o fluxo animado passo a passo.
      </p>

      <ArchitectureDiagram />

      {/* Component descriptions */}
      <h3 style={{ marginTop: 40, marginBottom: 16 }}>🔍 Componentes principais</h3>
      <div style={grid2}>
        {[
          { icon: '⚖️', title: 'Load Balancer', desc: 'Distribui tráfego com round-robin. Redireciona até 12.000 req/s no pico.' },
          { icon: '🖥️', title: 'API Servers',   desc: 'Stateless. Escalam horizontalmente. Lidam com criação e redirecionamento.' },
          { icon: '⚡', title: 'Redis Cache',   desc: 'LRU + TTL 24h. 80% das leituras servidas do cache (20/80 rule).' },
          { icon: '🗄️', title: 'PostgreSQL',    desc: 'Primary para escrita. Read Replicas para os 4.000 redirecionamentos/s.' },
          { icon: '🔑', title: 'ID Generator',  desc: 'Snowflake: timestamp + machine ID + sequence. Sem coordenação central.' },
          { icon: '📨', title: 'Kafka + ClickHouse', desc: 'Analytics assíncrono. Eventos de clique não bloqueiam o redirecionamento.' },
        ].map((c) => <InfoCard key={c.title} {...c} />)}
      </div>

      <button className="btn btn-primary" onClick={onNext} style={{ marginTop: 32, width: '100%' }}>
        Experimentar a Demo Base62 →
      </button>
    </div>
  );
}

/* ─── Demo Tab ───────────────────────────────────────────────── */
function DemoTab({ onNext }) {
  return (
    <div style={sectionWrapper}>
      <h2 className="section-title">Demo Interativa — Base62</h2>
      <p className="section-subtitle">
        Veja cada passo do algoritmo: geração de ID → divisão por 62 → código final.
      </p>

      <Base62Demo />

      <button className="btn btn-primary" onClick={onNext} style={{ marginTop: 32, width: '100%' }}>
        Ver Trade-offs →
      </button>
    </div>
  );
}

/* ─── Trade-offs Tab ─────────────────────────────────────────── */
function TradeoffsTab({ onNext }) {
  return (
    <div style={sectionWrapper}>
      <h2 className="section-title">Trade-offs e Decisões</h2>
      <p className="section-subtitle">
        Cada decisão de design tem vantagens e desvantagens. Aqui estão as principais.
      </p>

      {/* 301 vs 302 */}
      <h3 style={{ marginBottom: 16 }}>↪️ Redirect: 301 vs 302</h3>
      <div className="table-wrapper" style={{ marginBottom: 32 }}>
        <table>
          <thead>
            <tr>
              <th>Aspecto</th>
              <th>301 Permanente</th>
              <th>302 Temporário</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Cache do browser</td><td style={{ color: 'var(--success)' }}>✅ Cacheia — mais rápido</td><td style={{ color: 'var(--danger)' }}>❌ Sempre consulta servidor</td></tr>
            <tr><td>Analytics</td><td style={{ color: 'var(--danger)' }}>❌ Pode perder cliques</td><td style={{ color: 'var(--success)' }}>✅ Captura todos os cliques</td></tr>
            <tr><td>SEO PageRank</td><td style={{ color: 'var(--success)' }}>✅ Transfere autoridade</td><td style={{ color: 'var(--danger)' }}>❌ Não transfere</td></tr>
            <tr><td>Recomendação</td><td>URLs permanentes sem analytics</td><td style={{ color: 'var(--accent)', fontWeight: 600 }}>⭐ Padrão para shorteners</td></tr>
          </tbody>
        </table>
      </div>

      {/* SQL vs NoSQL */}
      <h3 style={{ marginBottom: 16 }}>🗄️ SQL vs NoSQL</h3>
      <div className="table-wrapper" style={{ marginBottom: 32 }}>
        <table>
          <thead>
            <tr>
              <th>Aspecto</th>
              <th>PostgreSQL (SQL)</th>
              <th>Cassandra (NoSQL)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Consistência</td><td style={{ color: 'var(--success)' }}>✅ ACID garantido</td><td style={{ color: 'var(--warning)' }}>⚠️ Eventual consistency</td></tr>
            <tr><td>Escalabilidade</td><td>Manual (sharding)</td><td style={{ color: 'var(--success)' }}>✅ Horizontal nativa</td></tr>
            <tr><td>Queries complexas</td><td style={{ color: 'var(--success)' }}>✅ JOINs, agregações</td><td>Limitado</td></tr>
            <tr><td>Recomendação</td><td style={{ color: 'var(--accent)', fontWeight: 600 }}>⭐ Começar aqui</td><td>Migrar se &gt; 10M URLs/dia</td></tr>
          </tbody>
        </table>
      </div>

      {/* ID Generation */}
      <h3 style={{ marginBottom: 16 }}>🔑 Geração de IDs</h3>
      <div style={grid2}>
        {[
          { icon: '#️⃣', title: 'Hash (MD5)', desc: 'Simples mas tem colisões. Precisa verificar o banco a cada geração.', pros: false },
          { icon: '🔢', title: 'Auto-increment', desc: 'Sem colisões mas previsível — usuários adivinham próximas URLs.', pros: false },
          { icon: '⚡', title: 'Redis INCR', desc: 'Atômico e rápido, mas Redis vira single point of failure.', pros: false },
          { icon: '❄️', title: 'Snowflake ✓', desc: '41b timestamp + 10b machine + 12b seq. Sem coordenação, escalável.', pros: true },
        ].map((c) => (
          <div key={c.title} style={{ ...infoCardStyle, border: c.pros ? '1px solid rgba(16,185,129,0.3)' : '1px solid var(--border)' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <span style={{ fontSize: '1.3rem' }}>{c.icon}</span>
              <div>
                <strong style={{ color: c.pros ? 'var(--success)' : '#f0f4ff', fontSize: '0.9rem' }}>{c.title}</strong>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-2)' }}>{c.desc}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <button className="btn btn-primary" onClick={onNext} style={{ marginTop: 32, width: '100%' }}>
        Fazer o Quiz →
      </button>
    </div>
  );
}

/* ─── Quiz Tab ───────────────────────────────────────────────── */
function QuizTab({ onComplete, score }) {
  return (
    <div style={sectionWrapper}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h2 className="section-title" style={{ marginBottom: 4 }}>Quiz — URL Shortener</h2>
          <p style={{ color: 'var(--text-2)', margin: 0, fontSize: '0.9rem' }}>
            5 questões geradas a partir do conteúdo. Acerte 3+ para desbloquear o badge.
          </p>
        </div>
        {score !== null && (
          <div style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: 8, padding: '8px 16px', color: 'var(--success)', fontWeight: 600, fontSize: '0.9rem', whiteSpace: 'nowrap' }}>
            Melhor: {score}/5
          </div>
        )}
      </div>
      <Quiz questions={quizData} topicId="url-shortener" onComplete={onComplete} />
    </div>
  );
}

/* ─── Shared sub-components ──────────────────────────────────── */
function InfoCard({ icon, title, desc }) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      style={infoCardStyle}
    >
      <span style={{ fontSize: '1.5rem' }}>{icon}</span>
      <div>
        <strong style={{ color: '#f0f4ff', fontSize: '0.9rem' }}>{title}</strong>
        <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-2)' }}>{desc}</p>
      </div>
    </motion.div>
  );
}

/* ─── Styles ──────────────────────────────────────────────────── */

const banner = {
  position: 'relative',
  overflow: 'hidden',
  padding: '48px 24px 36px',
  borderBottom: '1px solid var(--border)',
};

const bannerBg = {
  position: 'absolute',
  inset: 0,
  background:
    'radial-gradient(ellipse 70% 80% at 0% 50%, rgba(14,165,233,0.10) 0%, transparent 60%),' +
    'radial-gradient(ellipse 40% 40% at 100% 20%, rgba(139,92,246,0.07) 0%, transparent 50%)',
  pointerEvents: 'none',
};

const bannerContent = {
  position: 'relative',
  zIndex: 1,
  maxWidth: 1000,
  margin: '0 auto',
};

const bannerMeta = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 24,
};

const topicEmoji = {
  fontSize: '3.5rem',
  lineHeight: 1,
  flexShrink: 0,
};

const topicTag = {
  display: 'inline-block',
  padding: '3px 10px',
  background: 'rgba(14,165,233,0.12)',
  border: '1px solid rgba(14,165,233,0.25)',
  borderRadius: 12,
  fontSize: '0.78rem',
  color: 'var(--accent)',
  fontWeight: 600,
  marginBottom: 8,
};

const bannerTitle = {
  fontSize: '2rem',
  fontWeight: 800,
  marginBottom: 8,
  letterSpacing: '-0.5px',
};

const bannerSub = {
  color: 'var(--text-2)',
  maxWidth: 600,
  fontSize: '0.95rem',
  marginBottom: 12,
};

const companiesRow = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
};

const completedBadge = {
  display: 'inline-flex',
  alignItems: 'center',
  marginTop: 20,
  padding: '8px 18px',
  background: 'rgba(16,185,129,0.12)',
  border: '1px solid rgba(16,185,129,0.3)',
  borderRadius: 20,
  color: 'var(--success)',
  fontWeight: 600,
  fontSize: '0.9rem',
};

const tabBarWrapper = {
  position: 'sticky',
  top: 60,
  zIndex: 50,
  background: 'rgba(6,11,24,0.90)',
  backdropFilter: 'blur(10px)',
  borderBottom: '1px solid var(--border)',
};

const tabBarInner = {
  maxWidth: 1000,
  margin: '0 auto',
  padding: '10px 24px',
};

const sectionWrapper = {
  display: 'flex',
  flexDirection: 'column',
};

const grid2 = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
  gap: 14,
};

const scaleGrid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
  gap: 14,
};

const scaleCard = {
  padding: '20px 16px',
  background: 'var(--bg-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r)',
  textAlign: 'center',
};

const reqList = {
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
};

const reqRow = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 14,
  padding: '14px 18px',
  background: 'var(--bg-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-sm)',
};

const infoCardStyle = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 12,
  padding: '16px 18px',
  background: 'var(--bg-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-sm)',
  transition: 'transform 0.2s',
};
