// Emberfall Vale — crafting and the inventory.
// One clear job: the recipes, whether the player can afford one, and what
// crafting places into the world (a campfire, a wall) or the pack (a spear,
// a torch). The hotbar order lives in config.js.
import { CONFIG } from './config.js';
import { addCampfire, addWall } from './world.js';

export function canAfford(player, recipeKey) {
  const recipe = CONFIG.RECIPES[recipeKey];
  if (!recipe) return false;
  for (const [item, n] of Object.entries(recipe.cost)) {
    if ((player.inv[item] ?? 0) < n) return false;
  }
  return true;
}

export function craftCostLabel(recipeKey) {
  const recipe = CONFIG.RECIPES[recipeKey];
  return Object.entries(recipe.cost)
    .map(([item, n]) => `${n} ${item}`)
    .join(' + ');
}

// Craft a recipe. `place` is where a structure goes (in front of the player).
// Returns { ok, message, built } — built is 'campfire' | 'wall' | 'spear' | 'torch'.
export function craft(player, world, recipeKey) {
  const recipe = CONFIG.RECIPES[recipeKey];
  if (!recipe) return { ok: false, message: 'No such recipe.' };
  if (recipeKey === 'spear' && player.hasSpear) return { ok: false, message: 'You already carry a spear.' };
  if (recipeKey === 'torch' && player.hasTorch) return { ok: false, message: 'You already carry a torch.' };
  if (!canAfford(player, recipeKey)) return { ok: false, message: `Need ${craftCostLabel(recipeKey)}.` };

  for (const [item, n] of Object.entries(recipe.cost)) player.inv[item] -= n;
  player.crafted += 1;

  const px = player.x + Math.cos(player.facing) * 64;
  const py = player.y + Math.sin(player.facing) * 64;
  if (recipeKey === 'campfire') {
    addCampfire(world, px, py);
    return { ok: true, message: 'Campfire built — its light holds the wolves back.', built: 'campfire' };
  }
  if (recipeKey === 'wall') {
    addWall(world, px, py, player.facing + Math.PI / 2);
    return { ok: true, message: 'Palisade wall raised.', built: 'wall' };
  }
  if (recipeKey === 'spear') {
    player.hasSpear = true;
    return { ok: true, message: 'Wooden spear crafted — click or Space to strike.', built: 'spear' };
  }
  player.hasTorch = true;
  return { ok: true, message: 'Torch lit — carry light into the dark.', built: 'torch' };
}

// Total items in the pack, for the HUD and the score.
export function packCount(player) {
  return Object.values(player.inv).reduce((a, b) => a + b, 0);
}
