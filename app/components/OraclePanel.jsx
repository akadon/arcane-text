import { useRef, useState, useCallback } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { Oracle } from '../../ai/index';
import { runLoreOracleAgent } from '../../ai/agents/index';

const LIKELIHOODS = [
  { id: 'certain', label: 'Certain', desc: 'Nearly guaranteed' },
  { id: 'very likely', label: 'Very Likely', desc: 'Strong odds' },
  { id: 'likely', label: 'Likely', desc: 'Better than even' },
  { id: 'even', label: 'Even', desc: 'Fifty-fifty' },
  { id: 'unlikely', label: 'Unlikely', desc: 'Against the odds' },
  { id: 'very unlikely', label: 'Very Unlikely', desc: 'Long shot' },
  { id: 'impossible', label: 'Impossible', desc: 'Nearly hopeless' },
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
      yes_and: 'Yes, and...',
      yes: 'Yes.',
      yes_but: 'Yes, but...',
      no_but: 'No, but...',
      no_and: 'No, and...',
    };
    let text = map[answer] || 'Uncertain...';
    if (twist) text += ' [Twist!]';
    return text;
  };

  const history = state.oracleHistory || [];

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="oracle-panel">
        <div className="oracle-header">
          <span className="oracle-title">Oracle</span>
          <button className="oracle-close" onClick={onClose}>&times;</button>
        </div>
        <div className="oracle-body">
          <p className="oracle-intro">
            Ask a yes/no question of fate. The oracle answers with degrees of certainty.
          </p>

          <div className="oracle-input-group">
            <label className="setup-label">Your Question</label>
            <input
              className="setup-input"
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
          </div>

          <div className="oracle-likelihood">
            <span className="setup-label">Likelihood</span>
            <div className="likelihood-grid">
              {LIKELIHOODS.map(l => (
                <button
                  key={l.id}
                  className={`likelihood-btn ${likelihood === l.id ? 'active' : ''}`}
                  onClick={() => setLikelihood(l.id)}
                  title={l.desc}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <button className="btn-primary oracle-ask-btn" onClick={askOracle} disabled={!question.trim()}>
            Ask the Oracle
          </button>

          {result && (
            <div className="oracle-result">
              <div className="oracle-result-q">"{result.question}"</div>
              <div className={`oracle-result-a ${result.answer}`}>
                {formatAnswer(result.answer, result.twist)}
              </div>
              <div className="oracle-result-roll">
                d20: {result.naturalRoll} + {result.roll - result.naturalRoll} = {result.roll}
              </div>
              {!state.guidedMode && (
                <button
                  type="button"
                  className="btn-tiny"
                  style={{ marginTop: 6 }}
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
                  {interpreting ? 'Reading omen…' : 'Interpret for this scene'}
                </button>
              )}
              {interpretation && <p className="oracle-interp" style={{ marginTop: 6, fontSize: 12, opacity: 0.9 }}>{interpretation}</p>}
            </div>
          )}

          {history.length > 0 && (
            <>
              <div className="oracle-divider" />
              <div className="oracle-history">
                <span className="setup-label">Recent Questions</span>
                {history.slice(-5).reverse().map((h, i) => (
                  <div key={i} className="oracle-history-item">
                    <span className="oracle-hist-q">"{h.question}"</span>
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
