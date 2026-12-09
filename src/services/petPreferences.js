export const PET_TYPES = {
  cat: { label: 'Shorthair Cat', name: 'Byte', speed: 46, cadence: 620 },
  fox: { label: 'Red Fox', name: 'Ember', speed: 65, cadence: 490 },
  dog: { label: 'Shiba Inu', name: 'Mochi', speed: 57, cadence: 530 },
  duck: { label: 'Mallard Duck', name: 'Puddle', speed: 33, cadence: 680 },
  bot: { label: 'Desktop Bot', name: 'Pixel', speed: 40, cadence: 520 },
  rabbit: { label: 'Lop Rabbit', name: 'Clover', speed: 52, cadence: 770 },
  penguin: { label: 'Little Penguin', name: 'Pebble', speed: 30, cadence: 710 },
  turtle: { label: 'Box Turtle', name: 'Basil', speed: 24, cadence: 820 },
  corgi: { label: 'Pembroke Corgi', name: 'Biscuit', speed: 49, cadence: 520 },
};

export const MAX_PETS = 6;
export const ORIGINAL_PET_ID = 'original';

export function getPetPreferences(config) {
  const saved = config || {};
  const roster = Array.isArray(saved.pets)
    ? saved.pets
    : [{ id: ORIGINAL_PET_ID, type: saved.petType, name: saved.name }];
  const seenIds = new Set();
  const pets = [];

  for (const pet of roster) {
    if (pets.length === MAX_PETS) break;
    if (typeof pet?.id !== 'string' || !pet.id || seenIds.has(pet.id)) continue;
    const type = Object.hasOwn(PET_TYPES, pet.type) ? pet.type : 'cat';
    pets.push({
      id: pet.id,
      type,
      name: typeof pet.name === 'string' ? pet.name : PET_TYPES[type].name,
      visible: pet.visible !== false,
    });
    seenIds.add(pet.id);
  }

  return {
    enabled: saved.enabled !== false,
    movement: ['wander', 'quiet', 'still'].includes(saved.movement) ? saved.movement : 'wander',
    typingReactions: saved.typingReactions !== false,
    runReactions: saved.runReactions !== false,
    pets,
  };
}

export function getPetName(pet) {
  return pet.name.trim() || PET_TYPES[pet.type].name;
}

export function petPositionKey(id) {
  return id === ORIGINAL_PET_ID ? 'fullcode_pet_pos_v1' : `fullcode_pet_pos_${id}`;
}

export function createPetId() {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
