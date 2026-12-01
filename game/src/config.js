// Emberfall Vale — configuration: every tunable number of the game lives here.
// One clear job: constants for the world, the player, the creatures, the day
// cycle, gathering, crafting and the HUD. Nothing here runs game logic.
export const CONFIG = {
  // World
  WORLD_W: 2600,
  WORLD_H: 1900,
  VIEW_W: 1280,
  VIEW_H: 800,
  TILE: 64,

  // Day / night: one full day lasts DAY_LENGTH seconds of real play.
  DAY_LENGTH: 150,
  DAY_START: 0.06, // dawn, just after midnight in the cycle
  NIGHT_START: 0.62, // dusk begins
  NIGHT_END: 0.96, // dawn returns

  // Player
  PLAYER_SPEED: 235,
  PLAYER_RADIUS: 18,
  PLAYER_MAX_HEALTH: 100,
  PLAYER_MAX_HUNGER: 100,
  HUNGER_DRAIN_PER_SEC: 0.55,
  STARVE_DAMAGE_PER_SEC: 2.2,
  EAT_BERRY_HUNGER: 26,
  EAT_BERRY_HEALTH: 4,

  // Gathering: stand close and hold E (or click) until the bar fills.
  GATHER_RANGE: 78,
  GATHER_TIME_TREE: 1.15,
  GATHER_TIME_ROCK: 1.5,
  GATHER_TIME_BUSH: 0.8,
  GATHER_TIME_FIBRE: 0.7,
  TREE_WOOD: 3,
  TREE_HITS: 3,
  ROCK_STONE: 3,
  ROCK_HITS: 4,
  BUSH_BERRIES: 4,
  BUSH_HITS: 2,
  FIBRE_YIELD: 3,
  FIBRE_HITS: 1,

  // Combat
  SPEAR_RANGE: 92,
  SPEAR_ARC: 1.15,
  SPEAR_DAMAGE: 2,
  SPEAR_COOLDOWN: 0.42,
  PUNCH_RANGE: 58,
  PUNCH_DAMAGE: 1,
  PUNCH_COOLDOWN: 0.5,
  WOLF_HEALTH: 4,
  WOLF_SPEED: 168,
  WOLF_BITE_DAMAGE: 9,
  WOLF_BITE_COOLDOWN: 1.1,
  BOAR_HEALTH: 6,
  BOAR_SPEED: 120,
  BOAR_CHARGE_SPEED: 265,
  BOAR_DAMAGE: 7,

  // Night
  WOLVES_PER_NIGHT: 4,
  FIRE_LIGHT_RADIUS: 260,
  PLAYER_LIGHT_RADIUS: 130,
  WOLF_FIRE_KEEPOUT: 210,

  // Crafting recipes: [wood, stone, berries, fibre]
  RECIPES: {
    campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, key: '1', blurb: 'Light that keeps wolves back' },
    spear: { name: 'Wooden Spear', cost: { wood: 3, fibre: 2 }, key: '2', blurb: 'Reach + damage in a fight' },
    wall: { name: 'Palisade Wall', cost: { wood: 4 }, key: '3', blurb: 'A wolf-proof barrier' },
    torch: { name: 'Torch', cost: { wood: 1, fibre: 1 }, key: '4', blurb: 'Carry light into the dark' },
  },

  // Colours of the vale, by time of day.
  PALETTE: {
    grassDay: '#5d9b4a',
    grassNight: '#1d2f22',
    grassDusk: '#4a6b3f',
    dirt: '#8a6b46',
    water: '#3f7fa8',
    waterNight: '#16324a',
  },
};

// Hotbar slots, in order: wood, stone, berries, fibre, spear.
export const HOTBAR = [
  { id: 'wood', label: 'Wood', icon: '🪵', color: '#8a5a2b' },
  { id: 'stone', label: 'Stone', icon: '🪨', color: '#9aa0a6' },
  { id: 'berries', label: 'Berries', icon: '🫐', color: '#c0392b' },
  { id: 'fibre', label: 'Fibre', icon: '🌿', color: '#7cb342' },
  { id: 'spear', label: 'Spear', icon: '🗡', color: '#d8c08a' },
];
