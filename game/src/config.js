// Cinderwood — Survive the Long Night. Tuning and rules in one place.
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 1700;
export const WORLD_H = 1250;

export const DAY_SECONDS = 75;
export const NIGHT_SECONDS = 45;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
export const WIN_NIGHTS = 5;

export const BEST_KEY = 'cinderwood-best-days';

export const PLAYER = {
  radius: 16,
  speed: 175,
  maxHp: 100,
  maxHunger: 100,
  maxWarmth: 100,
  axeDamage: 1,
  axeRange: 62,
  spearDamage: 2,
  spearRange: 84,
  swingSeconds: 0.42,
  gatherRange: 70,
};

export const WOLF = { radius: 15, speed: 128, hp: 3, damage: 8, meat: 1 };
export const ALPHA = { radius: 21, speed: 142, hp: 6, damage: 14, meat: 2 };
export const BAT = { radius: 11, speed: 168, hp: 1, damage: 5, meat: 0 };

export const COSTS = {
  torch: { wood: 2, fiber: 1 },
  spear: { wood: 3, stone: 2 },
  wall: { wood: 5 },
  trap: { wood: 3, stone: 2 },
  bandage: { fiber: 2, berry: 1 },
  cooked: { meat: 1 },
};

export const FOOD = { berry: 20, mushroom: 12, cooked: 45, meat: 10 };
export const BANDAGE_HEAL = 30;
export const FIRE_FUEL_MAX = 100;
export const FIRE_LIGHT_RADIUS = 230;
export const TORCH_LIGHT_RADIUS = 135;

// Drain rates (per second).
export const HUNGER_DRAIN = 0.42;
export const WARMTH_NIGHT_DRAIN = 1.15;
export const WARMTH_RAIN_MULT = 1.5;
export const WARMTH_FIRE_RESTORE = 26;
export const STARVE_DPS = 2;
export const FREEZE_DPS = 3;
export const FIRE_FUEL_DAY = 0.35;
export const FIRE_FUEL_NIGHT = 0.8;
export const STOKE_WOOD = 1;
export const STOKE_FUEL = 34;

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;
export const EVENT_PICKUP = 8;
export const EVENT_CRAFT = 16;
export const EVENT_CHOP = 32;
