import { Link, useLocation } from 'react-router-dom';
import { useProgress } from '../store/useProgress.js';
import { topics } from '../data/topics.js';

export default function Navbar() {
  const location = useLocation();
  const total = topics.length;
  const done  = useProgress((s) => s.completed.length);

  const isHome = location.pathname === '/';

  return (
    <nav style={styles.nav}>
      <div style={styles.inner}>
        <Link to="/" style={styles.logo}>
          <span>🏗️</span>
          <span style={styles.logoText}>System Design</span>
          {!isHome && <span style={styles.logoSub}>/ Aprendizado Interativo</span>}
        </Link>

        <div style={styles.right}>
          <div style={styles.progressPill}>
            <span style={styles.progressText}>{done}/{total} tópicos</span>
            <div style={styles.track}>
              <div style={{ ...styles.fill, width: `${(done / total) * 100}%` }} />
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}

const styles = {
  nav: {
    position: 'sticky',
    top: 0,
    zIndex: 100,
    background: 'rgba(6,11,24,0.85)',
    backdropFilter: 'blur(12px)',
    borderBottom: '1px solid rgba(148,163,184,0.10)',
  },
  inner: {
    maxWidth: 1200,
    margin: '0 auto',
    padding: '0 24px',
    height: 60,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    fontSize: '1.1rem',
  },
  logoText: {
    fontWeight: 700,
    color: '#f0f4ff',
  },
  logoSub: {
    color: 'var(--text-3)',
    fontSize: '0.9rem',
    fontWeight: 400,
  },
  right: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
  },
  progressPill: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    background: 'var(--bg-2)',
    border: '1px solid var(--border)',
    borderRadius: 20,
    padding: '6px 14px',
  },
  progressText: {
    fontSize: '0.8rem',
    fontWeight: 600,
    color: 'var(--text-2)',
    whiteSpace: 'nowrap',
  },
  track: {
    width: 60,
    height: 4,
    background: 'var(--bg-3)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
    borderRadius: 2,
    transition: 'width 0.6s ease',
  },
};
