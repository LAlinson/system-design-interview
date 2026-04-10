import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const BASE62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function encodeBase62(num) {
  if (num === 0) return '0';
  const steps = [];
  let n = num;
  while (n > 0) {
    const rem = n % 62;
    steps.push({ quotient: Math.floor(n / 62), remainder: rem, char: BASE62[rem] });
    n = Math.floor(n / 62);
  }
  return { code: steps.map((s) => s.char).reverse().join(''), steps: steps.reverse() };
}

const EXAMPLES = [
  'https://example.com/very/long/path?param=value&utm_source=email',
  'https://github.com/anthropics/claude-code/issues/new?template=bug_report',
  'https://docs.google.com/spreadsheets/d/1abc123def456/edit#gid=0',
];

export default function Base62Demo() {
  const [url,        setUrl]        = useState(EXAMPLES[0]);
  const [result,     setResult]     = useState(null);
  const [running,    setRunning]    = useState(false);
  const [phase,      setPhase]      = useState(0);   // 0=idle 1=hashing 2=encoding 3=done
  const [displayId,  setDisplayId]  = useState(0);
  const [revealedChars, setRevealedChars] = useState(0);
  const animRef = useRef(null);

  function handleEncode() {
    if (running) return;
    setRunning(true);
    setPhase(1);
    setResult(null);
    setDisplayId(0);
    setRevealedChars(0);

    // Simulate ID generation (animates counter)
    const targetId = Math.floor(Math.random() * 9_000_000) + 1_000_000;
    const encoded  = encodeBase62(targetId);
    const duration = 1200;
    const start    = performance.now();

    function animateCounter(ts) {
      const elapsed = ts - start;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplayId(Math.floor(ease * targetId));

      if (progress < 1) {
        animRef.current = requestAnimationFrame(animateCounter);
      } else {
        setDisplayId(targetId);
        setPhase(2);

        // Reveal Base62 chars one by one
        let charIndex = 0;
        const charTimer = setInterval(() => {
          charIndex++;
          setRevealedChars(charIndex);
          if (charIndex >= encoded.code.length) {
            clearInterval(charTimer);
            setPhase(3);
            setRunning(false);
          }
        }, 200);

        setResult({ id: targetId, ...encoded });
      }
    }
    animRef.current = requestAnimationFrame(animateCounter);
  }

  useEffect(() => () => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
  }, []);

  const shortUrl = result ? `https://sys.ly/${result.code}` : null;

  return (
    <div style={wrapper}>
      <p style={{ color: 'var(--text-2)', marginBottom: 24, fontSize: '0.95rem' }}>
        Digite qualquer URL longa e veja como ela é convertida em um código curto usando o algoritmo <strong style={{ color: 'var(--accent)' }}>Base62</strong>.
      </p>

      {/* URL Input */}
      <div style={inputGroup}>
        <label style={label}>URL longa</label>
        <div style={inputRow}>
          <input
            type="text"
            value={url}
            onChange={(e) => { setUrl(e.target.value); setResult(null); setPhase(0); }}
            placeholder="https://..."
            style={input}
          />
          <button
            className="btn btn-primary"
            onClick={handleEncode}
            disabled={running || !url}
            style={{ flexShrink: 0 }}
          >
            {running ? '⏳ Processando...' : '⚡ Encurtar'}
          </button>
        </div>
        <div style={examplesRow}>
          {EXAMPLES.map((ex, i) => (
            <button
              key={i}
              className="tag"
              style={{ cursor: 'pointer' }}
              onClick={() => { setUrl(ex); setResult(null); setPhase(0); }}
            >
              Exemplo {i + 1}
            </button>
          ))}
        </div>
      </div>

      {/* Pipeline visualization */}
      <AnimatePresence>
        {phase >= 1 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            style={pipeline}
          >
            {/* Step 1: ID Generation */}
            <div style={pipelineStep}>
              <div style={pipelineHeader}>
                <span style={stepNumber}>1</span>
                <span style={{ fontWeight: 600, color: '#f0f4ff' }}>Gerar ID único (Snowflake)</span>
                {phase >= 2 && <span style={checkBadge}>✓</span>}
              </div>
              <div style={pipelineBody}>
                <span style={idDisplay}>
                  ID = <span className="mono" style={{ color: 'var(--accent)', fontSize: '1.1em' }}>
                    {displayId.toLocaleString('pt-BR')}
                  </span>
                </span>
                {phase >= 2 && result && (
                  <span style={{ color: 'var(--text-3)', fontSize: '0.8rem', marginLeft: 12 }}>
                    (bits: {result.id.toString(2).length} bits)
                  </span>
                )}
              </div>
            </div>

            {/* Step 2: Base62 Division */}
            {phase >= 2 && result && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                style={pipelineStep}
              >
                <div style={pipelineHeader}>
                  <span style={stepNumber}>2</span>
                  <span style={{ fontWeight: 600, color: '#f0f4ff' }}>
                    Converter para Base62 (÷ por 62 repetidamente)
                  </span>
                  {phase >= 3 && <span style={checkBadge}>✓</span>}
                </div>
                <div style={divisionsGrid}>
                  {result.steps.map((s, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.08 }}
                      style={divisionCard}
                    >
                      <span style={{ color: 'var(--text-3)', fontSize: '0.75rem' }}>
                        ÷ 62 = rem <strong style={{ color: 'var(--warning)' }}>{s.remainder}</strong>
                      </span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--accent-2)', fontFamily: 'var(--mono)' }}>
                        '{s.char}'
                      </span>
                    </motion.div>
                  ))}
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginTop: 8 }}>
                  Leitura: reverter os restos (da última divisão para a primeira)
                </p>
              </motion.div>
            )}

            {/* Step 3: Result */}
            {phase >= 3 && result && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                style={resultStep}
              >
                <div style={pipelineHeader}>
                  <span style={{ ...stepNumber, background: 'var(--success)' }}>3</span>
                  <span style={{ fontWeight: 600, color: '#f0f4ff' }}>URL curta gerada!</span>
                </div>

                {/* Character reveal */}
                <div style={codeReveal}>
                  <span style={{ color: 'var(--text-2)', fontSize: '0.9rem' }}>
                    https://sys.ly/
                  </span>
                  {result.code.split('').map((ch, i) => (
                    <motion.span
                      key={i}
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: i < revealedChars ? 1 : 0, y: i < revealedChars ? 0 : -10 }}
                      transition={{ duration: 0.2 }}
                      style={codeChar}
                    >
                      {ch}
                    </motion.span>
                  ))}
                </div>

                {/* Stats */}
                <div style={statsRow}>
                  <StatCard label="Chars no código" value={result.code.length} color="var(--accent)" />
                  <StatCard label="URL original" value={`${url.length} chars`} color="var(--text-2)" />
                  <StatCard label="Redução" value={`${Math.round((1 - result.code.length / url.length) * 100)}%`} color="var(--success)" />
                  <StatCard label="Capacidade" value="56B URLs" color="var(--accent-2)" />
                </div>

                {/* Copy */}
                <div style={copyRow}>
                  <span className="mono" style={copyBox}>{shortUrl}</span>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Capacity explainer */}
      <div style={explainer}>
        <h4 style={{ color: '#f0f4ff', marginBottom: 12 }}>📐 Por que Base62?</h4>
        <div style={capacityGrid}>
          {[
            { chars: 4, cap: '14 milhões', emoji: '🟥' },
            { chars: 5, cap: '916 milhões', emoji: '🟧' },
            { chars: 6, cap: '56 bilhões',  emoji: '🟨', highlight: true },
            { chars: 7, cap: '3,5 trilhões', emoji: '🟩' },
          ].map((r) => (
            <div key={r.chars} style={{ ...capacityRow, background: r.highlight ? 'rgba(14,165,233,0.08)' : 'var(--bg-2)', border: r.highlight ? '1px solid rgba(14,165,233,0.3)' : '1px solid var(--border)' }}>
              <span>{r.emoji}</span>
              <span className="mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>{r.chars} chars</span>
              <span style={{ color: 'var(--text-2)', fontSize: '0.85rem' }}>62^{r.chars} = {r.cap}</span>
              {r.highlight && <span style={{ color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 600 }}>← padrão</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }) {
  return (
    <div style={statCard}>
      <div style={{ fontSize: '1.2rem', fontWeight: 700, color }}>{value}</div>
      <div style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>{label}</div>
    </div>
  );
}

/* ─── Styles ─────────────────────────────────────────────────── */

const wrapper = { display: 'flex', flexDirection: 'column', gap: 24 };

const inputGroup = { display: 'flex', flexDirection: 'column', gap: 8 };

const label = { fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-2)' };

const inputRow = { display: 'flex', gap: 10 };

const input = {
  flex: 1,
  background: 'var(--bg-1)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-sm)',
  padding: '10px 14px',
  color: 'var(--text-1)',
  fontSize: '0.875rem',
  fontFamily: 'var(--mono)',
  outline: 'none',
  transition: 'border-color 0.2s',
};

const examplesRow = { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 };

const pipeline = {
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  overflow: 'hidden',
};

const pipelineStep = {
  background: 'var(--bg-1)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-sm)',
  padding: '16px 20px',
};

const pipelineHeader = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  marginBottom: 12,
};

const pipelineBody = {
  display: 'flex',
  alignItems: 'center',
};

const stepNumber = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 24,
  height: 24,
  borderRadius: '50%',
  background: 'var(--accent)',
  color: '#fff',
  fontSize: '0.75rem',
  fontWeight: 700,
  flexShrink: 0,
};

const checkBadge = {
  marginLeft: 'auto',
  color: 'var(--success)',
  fontWeight: 700,
};

const idDisplay = {
  fontSize: '1.1rem',
  fontFamily: 'var(--mono)',
};

const divisionsGrid = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
};

const divisionCard = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 4,
  padding: '8px 12px',
  background: 'var(--bg-2)',
  borderRadius: 'var(--r-sm)',
  border: '1px solid var(--border)',
  minWidth: 72,
};

const resultStep = {
  background: 'rgba(16,185,129,0.06)',
  border: '1px solid rgba(16,185,129,0.2)',
  borderRadius: 'var(--r-sm)',
  padding: '16px 20px',
};

const codeReveal = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 2,
  marginBottom: 20,
  padding: '12px 16px',
  background: 'var(--bg-0)',
  borderRadius: 'var(--r-sm)',
  fontFamily: 'var(--mono)',
  fontSize: '1.15rem',
};

const codeChar = {
  display: 'inline-block',
  color: '#34d399',
  fontWeight: 700,
};

const statsRow = {
  display: 'grid',
  gridTemplateColumns: 'repeat(4, 1fr)',
  gap: 10,
  marginBottom: 16,
};

const statCard = {
  textAlign: 'center',
  padding: '12px 8px',
  background: 'var(--bg-1)',
  borderRadius: 'var(--r-sm)',
  border: '1px solid var(--border)',
};

const copyRow = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
};

const copyBox = {
  flex: 1,
  padding: '8px 14px',
  background: 'var(--bg-0)',
  borderRadius: 'var(--r-sm)',
  border: '1px solid var(--border)',
  color: '#34d399',
  fontSize: '0.9rem',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  display: 'block',
};

const explainer = {
  background: 'var(--bg-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r)',
  padding: '20px 24px',
};

const capacityGrid = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
};

const capacityRow = {
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  padding: '10px 16px',
  borderRadius: 'var(--r-sm)',
};
