import { useGame } from '../context/GameContext';
import CharacterSheet from './CharacterSheet';
import Inventory from './Inventory';
import QuestLog from './QuestLog';
import Codex from './Codex';

const TABS = [
  { id: 'character', label: 'Character' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'quests', label: 'Quests' },
  { id: 'codex', label: 'Codex' },
];

export default function Sidebar({ activeTab, onTabChange, collapsed }) {
  const { state } = useGame();
  const invCount = state.inventory?.length || 0;
  const activeQuests = state.quests?.active?.length || 0;

  const renderPanel = () => {
    switch (activeTab) {
      case 'character': return <CharacterSheet />;
      case 'inventory': return <Inventory />;
      case 'quests': return <QuestLog />;
      case 'codex': return <Codex />;
      default: return <CharacterSheet />;
    }
  };

  return (
    <aside className={`right-panel ${collapsed ? 'collapsed' : ''}`}>
      <div className="panel-tabs">
        {TABS.map(t => {
          let badge = null;
          if (t.id === 'inventory' && invCount > 0) badge = invCount;
          if (t.id === 'quests' && activeQuests > 0) badge = activeQuests;
          return (
            <button
              key={t.id}
              className={`panel-tab ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => onTabChange(t.id)}
            >
              {t.label}
              {badge && <span className="tab-badge">{badge}</span>}
            </button>
          );
        })}
      </div>
      <div className="panel-content">
        {renderPanel()}
      </div>
    </aside>
  );
}
