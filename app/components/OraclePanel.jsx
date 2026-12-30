import { useRef, useState, useCallback } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { Oracle } from '../../ai/index';
import { runLoreOracleAgent } from '../../ai/agents/index';

const LIKELIHOODS = [
  { id: 'certain', label: 'Certain', odds: '90%' },
  { id: 'very likely', label: 'Very Likely', odds: '75%' },
  { id: 'likely', label: 'Likely', odds: '65%' },
  { id: 'even', label: 'Even', odds: '50%' },
  { id: 'unlikely', label: 'Unlikely', odds: '35%' },
  { id: 'very unlikely', label: 'Very Unlikely', odds: '25%' },
  { id: 'impossible', label: 'Impossible', odds: '10%' },
];

const SAMPLE_QUESTIONS = [
  'Is someone watching us?',
  'Is the door locked?',
  'Does this hide a secret?',
];

export default function OraclePanel({ onClose }) {
  const { state, dispatch } = useGame();
  const [question, setQuestion] = useState('');
  const [likelihood, setLikelihood] = useState('even');
  const [result, setResult] = useState(null);
  const [interpretation, setInterpretation] = useState('');
  const [interpreting, setInterpreting] = useState(false);
  const lastAskRef = useRef({ question: '', at: 0 });

  const askOracle = useCallback(() => {
    const cleanQuestion = question.trim();
    if (!cleanQuestion) return;
    const now = Date.now();
    if (lastAskRef.current.question === cleanQuestion && now - lastAskRef.current.at < 2500) return;
    lastAskRef.current = { question: cleanQuestion, at: now };
    const res = Oracle.ask(likelihood);
    setResult({ ...res, question: cleanQuestion });
    setInterpretation('');
    dispatch('ADD_ORACLE_ENTRY', {
      question: cleanQuestion,
      answer: res.answer,
      roll: res.roll,
      twist: res.twist,
    });
  }, [question, likelihood, dispatch]);

  const formatAnswer = (answer, twist) => {
    const map = {
      yes_and: 'Yes, and…',
      yes: 'Yes.',
      yes_but: 'Yes, but…',
      no_but: 'No, but…',
      no_and: 'No, and…',
    };
    let text = map[answer] || 'Uncertain…';
    if (twist) text += ' ✦ Twist!';
    return text;
  };

  const history = state.oracleHistory || [];

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="oracle-panel oracle-v3">
        <div className="oracle-header">
          <div>
            <span className="arcane-modal-kicker">Solo GM Divination</span>
            <div className="oracle-title">✦ Oracle of Fate</div>
          </div>
          <button className="arcane-close-btn" onClick={onClose} aria-label="Close oracle">&times;</button>
        </div>
        <div className="oracle-body">
          <p className="oracle-intro">
            Ask a yes/no question to decide uncertain details or spark surprises without spending a turn.
          </p>

          <div className="oracle-input-group">
            <label className="setup-label">Your Question</label>
            <input
              className="setup-input arcane-input"
              type="text"
              value={question}
              onChange={e => setQuestion(e.target.value)}
              onKeyDown={e => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (!e.repeat) askOracle();
              }}
              placeholder="Is the door trapped?"
              autoFocus
            />
            <div className="quick-chip-row">
              {SAMPLE_QUESTIONS.map(q => (
                <button key={q} type="button" className="quick-chip" onClick={() => setQuestion(q)}>{q}</button>
              ))}
            </div>
          </div>

          <div className="oracle-likelihood">
            <span className="setup-label">How likely is “Yes”?</span>
            <div className="likelihood-grid">
              {LIKELIHOODS.map(l => (
                <button
                  key={l.id}
                  type="button"
                  className={`likelihood-btn ${likelihood === l.id ? 'active' : ''}`}
                  onClick={() => setLikelihood(l.id)}
                >
                  <span>{l.label}</span>
                  <small>{l.odds}</small>
                </button>
              ))}
            </div>
          </div>

          <button className="btn-primary oracle-ask-btn arcane-btn-primary" onClick={askOracle} disabled={!question.trim()}>
            ✦ Consult the Oracle
          </button>

          {result && (
            <div className="oracle-result oracle-verdict-card">
              <div className="oracle-result-q">“{result.question}”</div>
              <div className={`oracle-result-a ${result.answer}`}>
                {formatAnswer(result.answer, result.twist)}
              </div>
              <div className="oracle-result-roll">
                d20 ({result.naturalRoll}) {result.roll - result.naturalRoll >= 0 ? `+ ${result.roll - result.naturalRoll}` : `- ${Math.abs(result.roll - result.naturalRoll)}`} = {result.roll}
              </div>
              {!state.guidedMode && (
                <button
                  type="button"
                  className="arcane-btn"
                  style={{ marginTop: 8 }}
                  disabled={interpreting}
                  onClick={async () => {
                    setInterpreting(true);
                    const res = await runLoreOracleAgent(state, {
                      question: result.question,
                      oracleRoll: { answer: result.answer, twist: result.twist },
                      mode: 'oracle_interpret',
                    });
                    setInterpretation(res?.data?.answer || '');
                    setInterpreting(false);
                  }}
                >
                  {interpreting ? 'Reading omen…' : '✨ Interpret for this scene'}
                </button>
              )}
              {interpretation && <p className="oracle-interp">{interpretation}</p>}
            </div>
          )}

          {history.length > 0 && (
            <>
              <div className="oracle-divider" />
              <div className="oracle-history">
                <span className="setup-label">Recent Divinations</span>
                {history.slice(-5).reverse().map((h, i) => (
                  <div key={i} className="oracle-history-item">
                    <span className="oracle-hist-q">“{h.question}”</span>
                    <span className={`oracle-hist-a ${h.answer}`}>
                      {formatAnswer(h.answer, h.twist)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
