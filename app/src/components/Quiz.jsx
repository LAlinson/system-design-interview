import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function Quiz({ questions, topicId, onComplete }) {
  const [current, setCurrent]   = useState(0);
  const [selected, setSelected] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore]       = useState(0);
  const [done, setDone]         = useState(false);

  const q = questions[current];

  const handleSelect = (idx) => {
    if (revealed) return;
    setSelected(idx);
  };

  const handleConfirm = () => {
    if (selected === null) return;
    setRevealed(true);
    if (selected === q.correct) setScore((s) => s + 1);
  };

  const handleNext = () => {
    if (current + 1 >= questions.length) {
      const finalScore = score + (selected === q.correct ? 1 : 0);
      onComplete(finalScore);
      setDone(true);
    } else {
      setCurrent((c) => c + 1);
      setSelected(null);
      setRevealed(false);
    }
  };

  if (done) {
    const finalScore = score;
    const pct = Math.round((finalScore / questions.length) * 100);
    const passed = pct >= 60;

    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        style={resultCard}
      >
        <div style={{ fontSize: '4rem', marginBottom: 16 }}>
          {passed ? '🏆' : '📚'}
        </div>
        <h2 style={{ marginBottom: 8 }}>
          {passed ? 'Parabéns!' : 'Continue praticando!'}
        </h2>
        <p style={{ color: 'var(--text-2)', marginBottom: 24 }}>
          Você acertou {finalScore} de {questions.length} questões ({pct}%)
        </p>

        {/* Score bar */}
        <div style={scoreBarTrack}>
          <motion.div
            style={{ ...scoreBarFill, background: passed ? 'var(--success)' : 'var(--warning)' }}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
          />
        </div>

        {passed && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            style={badgeBox}
          >
            <span style={{ fontSize: '1.5rem' }}>🔗</span>
            <div>
              <div style={{ fontWeight: 700, color: '#f0f4ff' }}>URL Shortener Dominado!</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}>
                Badge desbloqueado · {new Date().toLocaleDateString('pt-BR')}
              </div>
            </div>
          </motion.div>
        )}

        <button
          className="btn btn-primary"
          style={{ marginTop: 24, width: '100%' }}
          onClick={() => {
            setCurrent(0); setSelected(null);
            setRevealed(false); setScore(0); setDone(false);
          }}
        >
          Tentar novamente
        </button>
      </motion.div>
    );
  }

  return (
    <div style={quizWrapper}>
      {/* Progress */}
      <div style={progressRow}>
        <span style={{ color: 'var(--text-2)', fontSize: '0.85rem' }}>
          Questão {current + 1} de {questions.length}
        </span>
        <div style={dotRow}>
          {questions.map((_, i) => (
            <div
              key={i}
              style={{
                ...dot,
                background: i < current ? 'var(--success)'
                  : i === current ? 'var(--accent)'
                  : 'var(--bg-4)',
              }}
            />
          ))}
        </div>
      </div>

      {/* Question */}
      <AnimatePresence mode="wait">
        <motion.div
          key={current}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.25 }}
        >
          <h3 style={{ marginBottom: 24, lineHeight: 1.5 }}>{q.question}</h3>

          <div style={optionsGrid}>
            {q.options.map((opt, i) => {
              const isSelected = selected === i;
              const isCorrect  = i === q.correct;

              let bg = 'var(--bg-2)';
              let border = 'var(--border)';
              let color = 'var(--text-1)';

              if (revealed) {
                if (isCorrect) { bg = 'rgba(16,185,129,0.15)'; border = 'var(--success)'; color = 'var(--success)'; }
                else if (isSelected) { bg = 'rgba(239,68,68,0.15)'; border = 'var(--danger)'; color = 'var(--danger)'; }
              } else if (isSelected) {
                bg = 'rgba(14,165,233,0.12)'; border = 'var(--accent)'; color = 'var(--accent)';
              }

              return (
                <motion.button
                  key={i}
                  onClick={() => handleSelect(i)}
                  whileHover={!revealed ? { scale: 1.01 } : {}}
                  whileTap={!revealed ? { scale: 0.99 } : {}}
                  style={{ ...optionBtn, background: bg, borderColor: border, color }}
                >
                  <span style={optionLetter}>{String.fromCharCode(65 + i)}</span>
                  {opt}
                </motion.button>
              );
            })}
          </div>

          {/* Explanation */}
          <AnimatePresence>
            {revealed && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                style={explanationBox}
              >
                <span style={{ fontSize: '1.1rem' }}>
                  {selected === q.correct ? '✅' : '❌'}
                </span>
                <p style={{ margin: 0, color: 'var(--text-2)', fontSize: '0.9rem' }}>
                  {q.explanation}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </AnimatePresence>

      {/* Action buttons */}
      <div style={actionRow}>
        {!revealed ? (
          <button
            className="btn btn-primary"
            onClick={handleConfirm}
            disabled={selected === null}
            style={{ minWidth: 140 }}
          >
            Confirmar
          </button>
        ) : (
          <button
            className="btn btn-primary"
            onClick={handleNext}
            style={{ minWidth: 140 }}
          >
            {current + 1 >= questions.length ? 'Ver resultado →' : 'Próxima →'}
          </button>
        )}
      </div>
    </div>
  );
}

const quizWrapper = {
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
};

const progressRow = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: 8,
};

const dotRow = {
  display: 'flex',
  gap: 6,
};

const dot = {
  width: 10,
  height: 10,
  borderRadius: '50%',
  transition: 'background 0.3s',
};

const optionsGrid = {
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
};

const optionBtn = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '14px 18px',
  border: '1px solid',
  borderRadius: 'var(--r-sm)',
  background: 'var(--bg-2)',
  cursor: 'pointer',
  textAlign: 'left',
  fontSize: '0.9rem',
  fontFamily: 'var(--font)',
  transition: 'all 0.15s',
  lineHeight: 1.5,
};

const optionLetter = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 28,
  height: 28,
  borderRadius: '50%',
  background: 'rgba(255,255,255,0.07)',
  fontSize: '0.8rem',
  fontWeight: 700,
  flexShrink: 0,
};

const explanationBox = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 12,
  padding: '16px',
  background: 'var(--bg-1)',
  borderRadius: 'var(--r-sm)',
  border: '1px solid var(--border)',
  overflow: 'hidden',
  marginTop: 8,
};

const actionRow = {
  display: 'flex',
  justifyContent: 'flex-end',
};

const resultCard = {
  textAlign: 'center',
  padding: '48px 32px',
  background: 'var(--bg-2)',
  borderRadius: 'var(--r-lg)',
  border: '1px solid var(--border)',
};

const scoreBarTrack = {
  width: '100%',
  height: 8,
  background: 'var(--bg-3)',
  borderRadius: 4,
  overflow: 'hidden',
  marginBottom: 32,
};

const scoreBarFill = {
  height: '100%',
  borderRadius: 4,
};

const badgeBox = {
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  padding: '20px 24px',
  background: 'rgba(16,185,129,0.08)',
  border: '1px solid rgba(16,185,129,0.25)',
  borderRadius: 'var(--r)',
  textAlign: 'left',
};
