import { requestStory } from '../narrator/ai-narrate.js';
import { stripNarrativeArtifacts } from '../narrator/ai-parser.js';

/**
 * Creative Canon-Weaving Enricher for NPCs, Locations, and Items inspected in StoryInfo.
 * Preserves every already-established fact while inventing vivid, setting-consistent details
 * (species/ancestry such as fox-kin/lupine/human/elven, physical look, attire, voice, vibe)
 * and returning structured canon fields so the main non-OOC narrator & ComfyUI scene artist
 * automatically adopt them in future turns.
 */
export async function enrichSubjectCanon(
  state,
  { name, type = 'npc', existingDesc = '', mention = '', question = '' } = {},
  signal = null,
) {
  const passages = (state?.history || [])
    .filter(e => e?.type === 'narration')
    .slice(-3)
    .map(e => String(e.text || '').slice(0, 360));

  const isNpc = String(type || '').toLowerCase() === 'npc' || !type;
  const promptTask = question
    ? `Player OOC question / creative direction about ${name}: "${question}"`
    : `Flesh out ${name} with vivid, memorable, world-consistent details that haven't been stated yet.`;

  const systemPrompt = isNpc
    ? 'You are a Tabletop RPG Worldbuilder & Canon Weaver for a rich fantasy/furry/magitek realm (featuring humans, fox-kin/kitsune, wolf-kin, felinids, elves, synths, etc.). Keep EVERY established fact intact — NEVER contradict what was already narrated. For details not yet described (species/ancestry, fur/hair/eyes, build, clothing, voice, mannerisms, first impression), INVENT vivid, natural details (honoring any player preference in their question, e.g., making them a fox lady if asked!). Do NOT spoil hidden plot secrets or advance the scene. Return ONLY valid JSON: {"answer":"vivid 2-4 sentence description answering the player","species":"concise species/ancestry e.g. Russet Fox-kin","role":"short role","appearance":"concise visual traits for narrator & art (no proper names)","canonSummary":"1-2 sentence canon bio merging old + new facts"}.'
    : 'You are a Tabletop RPG Worldbuilder & Canon Weaver. Keep EVERY established fact intact — NEVER contradict existing lore. Invent rich sensory details, craftsmanship, atmosphere, or local history for what is not yet described (honoring any player direction in their question). Do NOT advance the scene or reveal hidden traps/spoilers. Return ONLY valid JSON: {"answer":"vivid 2-4 sentence description","species":"","role":"short category","appearance":"concise visual cues","canonSummary":"1-2 sentence canon summary merging old + new facts"}.';

  const raw = await requestStory({
    stream: false,
    max_tokens: 1800,
    temperature: 0.65,
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: JSON.stringify({
          subject: name,
          type,
          location: state?.currentLocation || 'Aurelia Crossing',
          realm: state?.locationEnvironment || 'town',
          existingDescription: existingDesc || '',
          lastMention: mention || '',
          recentScene: passages,
          task: promptTask,
        }),
      },
    ],
  }, signal);

  const cleaned = stripNarrativeArtifacts(raw);
  const match = String(raw || '').match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      const answer = String(parsed.answer || parsed.canonSummary || cleaned).trim();
      return {
        ok: true,
        answer,
        species: String(parsed.species || '').trim().slice(0, 60),
        role: String(parsed.role || '').trim().slice(0, 60),
        appearance: String(parsed.appearance || '').trim().slice(0, 180),
        canonSummary: String(parsed.canonSummary || answer).trim().slice(0, 260),
      };
    } catch { /* fall through to plain text */ }
  }
  return {
    ok: true,
    answer: cleaned,
    species: '',
    role: '',
    appearance: cleaned.slice(0, 160),
    canonSummary: cleaned.slice(0, 240),
  };
}
