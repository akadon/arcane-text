/**
 * Compact 1-line Scene Framing Card allowing the player to spend 1 Fate Spark
 * to swap weather or time-of-day framing before acting.
 */

const WEATHERS = ['clear', 'fog', 'rain', 'storm'];
const TIMES = ['morning', 'afternoon', 'evening', 'night'];

export function SceneFramingCard({ state, dispatch }) {
  if (!state || state.guidedMode || state.combat?.active) return null;
  const spark = state.fate?.spark ?? 0;

  const swapWeather = () => {
    if (spark < 1) return;
    const idx = WEATHERS.indexOf(state.weather || 'clear');
    const next = WEATHERS[(idx + 1) % WEATHERS.length];
    dispatch('ADJUST_SPARK', -1);
    dispatch('SET_WEATHER', next);
    dispatch('ADD_SYSTEM', { text: `✦ Scene Framing (-1 Spark): Weather shifts to ${next}.` });
  };

  const swapTime = () => {
    if (spark < 1) return;
    const idx = TIMES.indexOf(state.timeOfDay || 'morning');
    const next = TIMES[(idx + 1) % TIMES.length];
    dispatch('ADJUST_SPARK', -1);
    dispatch('SET_TIME', next);
    dispatch('ADD_SYSTEM', { text: `✦ Scene Framing (-1 Spark): Time shifts to ${next}.` });
  };

  return (
    <div
      className="scene-framing-card"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.45rem',
        padding: '0.24rem 0.6rem',
        fontSize: '0.75rem',
        opacity: 0.84,
        flexWrap: 'wrap',
      }}
    >
      <span>{state.currentLocation || 'Aurelia Crossing'} · {state.timeOfDay || 'morning'} · {state.weather || 'clear'}</span>
      {state.intensityDirector?.phase && (
        <span style={{ opacity: 0.7 }}>· Pacing: {state.intensityDirector.phase.replace('_', ' ')}</span>
      )}
      {spark >= 1 && (
        <>
          <button type="button" className="btn-tiny" onClick={swapTime} title="Spend 1 Spark to shift time of day">
            Shift Time (1✦)
          </button>
          <button type="button" className="btn-tiny" onClick={swapWeather} title="Spend 1 Spark to shift weather">
            Shift Weather (1✦)
          </button>
        </>
      )}
    </div>
  );
}
