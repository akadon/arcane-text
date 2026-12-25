/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useReducer, useCallback } from 'react';
import { initialState, reducer } from './reducer';

/**
 * @typedef {Object} GameState
 * @property {'setup'|'game'} screen
 * @property {string} username
 * @property {Object|null} story
 * @property {Object} character
 * @property {Array<{type:string, text:string, turn:number}>} history
 * @property {number} turn
 * @property {Object<string,any>} flags
 * @property {string} currentLocation
 * @property {Array<Object>} inventory
 * @property {Object<string,Object>} equipment
 * @property {{active:Array, completed:Array, failed:Array}} quests
 * @property {Array<Object>} codex.npcs
 * @property {Array<Object>} codex.locations
 * @property {Array<Object>} codex.factions
 * @property {Array<Object>} codex.terms
 * @property {number} level
 * @property {number} xp
 * @property {boolean} loading
 * @property {'dark'|'light'} theme
 * @property {'small'|'medium'|'large'} fontSize
 * @property {string|null} activeModal
 * @property {string|null} toast
 * @property {'exploration'|'combat'|'dialogue'|'downtime'} sceneType
 * @property {number} act
 * @property {'Easy'|'Medium'|'Hard'} difficulty
 * @property {'classic'|'enhanced'|'literary'} narrativeVerbosity
 * @property {boolean} tutorialSeen
 * @property {Object<string,Object>} puzzleNodes
 * @property {Array<{name:string, bond:number, relationship:number, description:string}>} companions
 * @property {Object<string,number>} reputation
 * @property {'morning'|'afternoon'|'evening'|'night'} timeOfDay
 * @property {number} day
 * @property {string} weather
 * @property {Array<{name:string, description:string}>} craftingMaterials
 * @property {'none'|'rain'|'campfire'|'dungeon'|'forest'|'tavern'} ambientSound
 * @property {{rations:number, torches:number, ammo:number, gold:number, components:number}} resources
 * @property {Array<{name:string, source:string, duration:number}>} conditions
 * @property {{successes:number, failures:number, stable:boolean}} deathSaves
 * @property {Array<{id:string, name:string, type:string, progress:number, max:number}>} progressTracks
 * @property {Array<{id:string, name:string, description:string, unlockedAt:number}>} achievements
 * @property {Array<{question:string, answer:string, roll:number, twist:boolean}>} oracleHistory
 * @property {Array<Object>} undoStack
 * @property {Array<{name:string, standing:number, description:string}>} factions
 * @property {{day:number, month:number, year:number, holiday:string|null}} calendar
 * @property {Object<string,{conversationHistory:Array,lastMet:number,relationship:number,knowledgeAbout:Array}>} npcMemory
 * @property {{level1:{max:number,used:number},level2:{max:number,used:number},level3:{max:number,used:number},level4:{max:number,used:number},level5:{max:number,used:number},level6:{max:number,used:number},level7:{max:number,used:number},level8:{max:number,used:number},level9:{max:number,used:number}}} spellSlots
 * @property {Array<{name:string,level:number,school:string,prepared:boolean}>} knownSpells
 * @property {{action:string,trigger:string,expiresTurn:number}|null} readyAction
 * @property {Array<{activity:string,progress:number,target:number,description:string}>} downtimeActivities
 * @property {Object<string,{morale:number,disposition:string,conditions:Array}>} moraleState
 * @property {Array<{id:string,theme:string,text:string,discovered:boolean,pieces:number,found:number}>} loreFragments
 * @property {Array<{id:string,name:string,type:string,dc:number,detected:boolean,disarmed:boolean,clues:Array}>} activeTraps
 * @property {Object<string,any>} legacyWorld
 * @property {{tension:number,milestones:Array,antagonistName:string,antagonistLevel:number,actClimax:boolean}} campaignArc
 * @property {Array<{turn:number,choice:string,consequence:string,resolved:boolean}>} playerChoices
 * @property {Object<string,{rule:string,establishedTurn:number}>} establishedRules
 * @property {Object<string,{tone:string,vocabulary:string,mannerisms:string,topics:Array}>} npcVoices
 * @property {{opponent:string,stakes:string,progress:number,target:number,phase:string}|null} socialCombat
 * @property {Array<{description:string,prompt:string}>} sceneIllustrations
 * @property {Array<{id:string,title:string,description:string,status:'active'|'completed'|'failed'|'sidetracked',createdAt:number,resolvedAt:number|null,resolution:string}>} playerGoals
 * @property {number} proficiencyBonus
 * @property {Array<string>} skillProficiencies
 * @property {Array<string>} saveProficiencies
 * @property {Array<string>} skillExpertise
 * @property {Array<string>} featList
 * @property {Object<string,number>} classes
 * @property {number} hitDiceCurrent
 * @property {number} hitDiceMax
 * @property {number} exhaustion
 * @property {Array<string>} damageResistances
 * @property {Array<string>} damageVulnerabilities
 * @property {Array<string>} damageImmunities
 * @property {Array<string>} languages
 * @property {{darkvision:number,special:string|null}} senses
 * @property {number} armorClass
 * @property {string} armorType
 * @property {boolean} shield
 * @property {string|null} concentrating
 */

const GameContext = createContext(null);

export function GameProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const act = useCallback((type, payload) => dispatch({ type, payload }), []);

  return (
    <GameContext.Provider value={{ state, dispatch: act }}>
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be inside GameProvider');
  return ctx;
}
