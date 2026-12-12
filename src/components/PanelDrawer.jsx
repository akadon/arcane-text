import { useGame } from '../context/GameContext';
import CharacterSheet from './CharacterSheet';
import Inventory from './Inventory';
import QuestLog from './QuestLog';
import Codex from './Codex';
import Spellbook from './Spellbook';

const TABS = [
  { id: 'character', label: 'Character' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'spells', label: 'Spells' },
  { id: 'quests', label: 'Quests' },
  { id: 'codex', label: 'Codex' },
];

export default function PanelDrawer({ activeTab, onTabChange, onClose }) {
  const { state } = useGame();
  const invCount = state.inventory?.length || 0;
  const activeQuests = state.quests?.active?.length || 0;

  const renderPanel = () => {
    switch (activeTab) {
      case 'character': return <CharacterSheet />;
      case 'inventory': return <Inventory />;
      case 'spells': return <Spellbook />;
      case 'quests': return <QuestLog />;
      case 'codex': return <Codex />;
      default: return <CharacterSheet />;
    }
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="panel-drawer">
        <div className="panel-drawer-header">
          <span className="panel-drawer-title">
            {TABS.find(t => t.id === activeTab)?.label || 'Character'}
          </span>
          <button className="panel-drawer-close" onClick={onClose}>&times;</button>
        </div>

        <div className="drawer-tabs">
          {TABS.map(t => {
            let badge = null;
            if (t.id === 'inventory' && invCount > 0) badge = invCount;
            if (t.id === 'quests' && activeQuests > 0) badge = activeQuests;
            return (
              <button
                key={t.id}
                className={`drawer-tab ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => onTabChange(t.id)}
              >
                {t.label}
                {badge && <span className="drawer-tab-badge">{badge}</span>}
              </button>
            );
          })}
        </div>

        <div className="drawer-content">
          {renderPanel()}
        </div>
      </div>
    </>
  );
}
