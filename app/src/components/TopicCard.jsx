import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useProgress } from '../store/useProgress.js';

function Stars({ count, max = 5 }) {
  return (
    <div className="stars">
      {Array.from({ length: max }).map((_, i) => (
        <span key={i} className={`star ${i < count ? 'star-filled' : 'star-empty'}`}>
          ⭐
        </span>
      ))}
    </div>
  );
}

export default function TopicCard({ topic, index }) {
  const navigate  = useNavigate();
  const completed = useProgress((s) => s.isCompleted(topic.id));
  const score     = useProgress((s) => s.getScore(topic.id));
  const locked    = !topic.available;

  const handleClick = () => {
    if (!locked) navigate(`/topic/${topic.id}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.4 }}
      onClick={handleClick}
      style={{
        ...cardStyle,
        opacity: locked ? 0.5 : 1,
        cursor: locked ? 'not-allowed' : 'pointer',
        '--topic-color': topic.color,
      }}
      whileHover={locked ? {} : { y: -4, scale: 1.01 }}
      whileTap={locked   ? {} : { scale: 0.98 }}
    >
      {/* Top color bar */}
      <div style={{ ...colorBar, background: topic.color }} />

      {/* Header */}
      <div style={header}>
        <span style={emojiStyle}>{topic.emoji}</span>
        <div style={{ flex: 1 }}>
          <h3 style={{ color: '#f0f4ff', marginBottom: 2 }}>{topic.title}</h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', margin: 0 }}>
            {topic.subtitle}
          </p>
        </div>
        {locked && <span style={lockIcon}>🔒</span>}
        {completed && <span style={checkIcon}>✅</span>}
      </div>

      {/* Difficulty */}
      <div style={row}>
        <Stars count={topic.difficulty} />
        <span style={minutesBadge}>⏱ {topic.estimatedMinutes} min</span>
      </div>

      {/* Concepts */}
      <div style={tagsRow}>
        {topic.concepts.map((c) => (
          <span key={c} className="tag">{c}</span>
        ))}
      </div>

      {/* Score if completed */}
      {completed && score !== null && (
        <div style={scoreLine}>
          <span style={{ color: 'var(--success)', fontWeight: 600, fontSize: '0.85rem' }}>
            Quiz: {score}/5 ✓
          </span>
        </div>
      )}

      {/* CTA */}
      <div style={{ marginTop: 'auto', paddingTop: 16 }}>
        {locked ? (
          <span className="badge badge-locked">Em breve</span>
        ) : completed ? (
          <button className="btn btn-ghost btn-sm" style={{ width: '100%' }}>
            Revisar →
          </button>
        ) : (
          <button
            className="btn btn-primary btn-sm"
            style={{ width: '100%', background: topic.color, border: 'none' }}
          >
            Iniciar →
          </button>
        )}
      </div>
    </motion.div>
  );
}

const cardStyle = {
  display: 'flex',
  flexDirection: 'column',
  background: 'var(--bg-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-lg)',
  overflow: 'hidden',
  transition: 'border-color 0.2s, box-shadow 0.2s',
  minHeight: 260,
};

const colorBar = {
  height: 4,
  flexShrink: 0,
};

const header = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 12,
  padding: '20px 20px 12px',
};

const emojiStyle = {
  fontSize: '2rem',
  lineHeight: 1,
  flexShrink: 0,
};

const lockIcon = { fontSize: '1.1rem', marginLeft: 'auto' };
const checkIcon = { fontSize: '1.1rem', marginLeft: 'auto' };

const row = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '0 20px 12px',
};

const minutesBadge = {
  fontSize: '0.78rem',
  color: 'var(--text-3)',
  fontWeight: 500,
};

const tagsRow = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
  padding: '0 20px 16px',
};

const scoreLine = {
  padding: '0 20px',
};
