import { motion } from 'framer-motion';
import { useProgress } from '../store/useProgress.js';
import { topics } from '../data/topics.js';
import TopicCard from '../components/TopicCard.jsx';

export default function Home() {
  const done  = useProgress((s) => s.completed.length);
  const total = topics.length;
  const pct   = Math.round((done / total) * 100);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      {/* Hero */}
      <div style={heroSection}>
        <div style={heroBg} aria-hidden />
        <div className="container" style={heroContent}>
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            style={{ textAlign: 'center' }}
          >
            <div style={heroTag}>🎓 Plataforma de Aprendizado</div>
            <h1 style={heroTitle}>
              System Design{' '}
              <span style={heroHighlight}>Interativo</span>
            </h1>
            <p style={heroSub}>
              Aprenda os 10 designs mais pedidos em entrevistas técnicas.<br />
              Diagramas animados, demos interativas e quizzes para fixar o conteúdo.
            </p>

            {/* Global progress */}
            <div style={globalProgress}>
              <div style={progressHeader}>
                <span style={{ color: 'var(--text-2)', fontSize: '0.9rem' }}>
                  Progresso geral
                </span>
                <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
                  {done}/{total} &nbsp;·&nbsp; {pct}%
                </span>
              </div>
              <div className="progress-bar-track">
                <motion.div
                  className="progress-bar-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut', delay: 0.3 }}
                />
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="container" style={{ paddingBottom: 80 }}>
        <div style={sectionHeader}>
          <h2 style={{ fontSize: '1.25rem', color: '#f0f4ff' }}>Tópicos</h2>
          <span style={{ color: 'var(--text-3)', fontSize: '0.85rem' }}>
            Comece pelo URL Shortener — é o mais acessível para iniciantes ⬇️
          </span>
        </div>

        <div style={grid}>
          {topics.map((topic, i) => (
            <TopicCard key={topic.id} topic={topic} index={i} />
          ))}
        </div>

        {/* Path guide */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
          style={pathCard}
        >
          <h3 style={{ marginBottom: 16, color: '#f0f4ff' }}>🗺️ Caminho recomendado</h3>
          <div style={pathSteps}>
            {[
              { emoji: '🟢', label: 'Iniciante', items: 'URL Shortener → Rate Limiter → API Gateway' },
              { emoji: '🟡', label: 'Intermediário', items: 'Notification System → Web Crawler → File Sharing' },
              { emoji: '🔴', label: 'Avançado', items: 'News Feed → Chat System → Booking System → Recommendation' },
            ].map((step) => (
              <div key={step.label} style={pathStep}>
                <span>{step.emoji}</span>
                <div>
                  <strong style={{ color: '#f0f4ff', fontSize: '0.9rem' }}>{step.label}</strong>
                  <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-2)' }}>{step.items}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

/* ─── Styles ──────────────────────────────────────────────────── */

const heroSection = {
  position: 'relative',
  padding: '64px 24px 48px',
  overflow: 'hidden',
};

const heroBg = {
  position: 'absolute',
  inset: 0,
  background:
    'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(14,165,233,0.12) 0%, transparent 70%),' +
    'radial-gradient(ellipse 40% 40% at 80% 80%, rgba(139,92,246,0.08) 0%, transparent 60%)',
  pointerEvents: 'none',
};

const heroContent = {
  position: 'relative',
  zIndex: 1,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
};

const heroTag = {
  display: 'inline-block',
  padding: '6px 16px',
  background: 'rgba(14,165,233,0.12)',
  border: '1px solid rgba(14,165,233,0.25)',
  borderRadius: 20,
  fontSize: '0.8rem',
  color: 'var(--accent)',
  fontWeight: 600,
  marginBottom: 20,
  letterSpacing: '0.5px',
};

const heroTitle = {
  fontSize: 'clamp(2rem, 5vw, 3rem)',
  fontWeight: 800,
  marginBottom: 16,
  letterSpacing: '-0.5px',
};

const heroHighlight = {
  background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
  WebkitBackgroundClip: 'text',
  WebkitTextFillColor: 'transparent',
  backgroundClip: 'text',
};

const heroSub = {
  fontSize: '1.05rem',
  color: 'var(--text-2)',
  maxWidth: 560,
  margin: '0 auto 32px',
  lineHeight: 1.7,
  textAlign: 'center',
};

const globalProgress = {
  background: 'var(--bg-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r)',
  padding: '20px 28px',
  maxWidth: 480,
  margin: '0 auto',
  width: '100%',
};

const progressHeader = {
  display: 'flex',
  justifyContent: 'space-between',
  marginBottom: 10,
};

const sectionHeader = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: 24,
  paddingTop: 8,
};

const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
  gap: 20,
  marginBottom: 48,
};

const pathCard = {
  background: 'var(--bg-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-lg)',
  padding: '28px 32px',
};

const pathSteps = {
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
};

const pathStep = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 14,
  fontSize: '0.9rem',
};
