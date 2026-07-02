export const EMOTE_DURATION_MS = 2800;
export const EMOTE_COOLDOWN_MS = 1400;

export const EMOTE_DEFS = {
  thumbs_up: { id: 'thumbs_up', label: 'Thumbs Up', icon: '👍', key: '1' },
  salute: { id: 'salute', label: 'Salute', icon: '🫡', key: '2' },
  wave: { id: 'wave', label: 'Wave', icon: '👋', key: '3' },
};

export const EMOTE_LIST = Object.values(EMOTE_DEFS);

export function getEmoteDef(id) {
  return EMOTE_DEFS[id] || null;
}