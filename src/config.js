// Central game configuration & tunable constants.
// Everything a designer might want to tweak lives here.

export const CONFIG = {
  version: '1.0.0',

  // Rendering
  render: {
    shadows: true,
    maxPixelRatio: 2,
    fov: 68,
    fogNear: 40,
    fogFar: 240,
  },

  // Player movement
  player: {
    walkSpeed: 7.5,
    sprintSpeed: 12,
    hiderStealthSpeed: 4.2,   // slow, quiet movement for hiders
    seekerSpeedBoost: 17,     // boosted seeker speed
    acceleration: 55,
    jumpForce: 9.5,
    gravity: 26,
    radius: 0.55,
    height: 1.1,
    turnSmoothing: 12,
  },

  // Camera (third person)
  camera: {
    distance: 7.5,
    height: 3.2,
    minDistance: 3,
    maxDistance: 14,
    sensitivity: 0.0026,
    touchSensitivity: 0.005,
    pitchMin: -0.7,
    pitchMax: 1.15,
    smoothing: 10,
  },

  // Camouflage / blend system
  camo: {
    scanRange: 6,           // how far the environment scan reaches
    blendRadius: 3.5,       // surfaces within this radius affect blend score
    perfectMatchDist: 0.12, // color distance considered a perfect match
    detectionBase: 22,      // base detection distance for a fully visible hider
    detectionMin: 2.2,      // detection distance for a perfectly camouflaged hider
    movePenalty: 1.7,       // multiplier to detectability while moving
    paintMixRate: 0.16,     // how quickly the brush mixes toward a target color
  },

  // Seeker abilities (durations & cooldowns in seconds)
  abilities: {
    scan:    { name: 'Scan',        icon: '◎', cooldown: 9,  duration: 2.5, key: '1' },
    thermal: { name: 'Wärmebild',   icon: '♨', cooldown: 16, duration: 5,   key: '2' },
    mark:    { name: 'Markieren',   icon: '⊗', cooldown: 7,  duration: 6,   key: '3' },
    sprint:  { name: 'Boost',       icon: '»', cooldown: 12, duration: 3,   key: '4' },
    ping:    { name: 'Radar-Ping',  icon: '◈', cooldown: 14, duration: 0.1, key: '5' },
  },

  // Match / round defaults (can be overridden by the custom lobby)
  match: {
    hideTime: 25,        // seconds hiders get before seekers are released
    roundTime: 180,      // total round length
    tagRange: 2.6,       // distance at which a seeker tags a hider
    tagAngle: 0.6,       // cos threshold — seeker must be roughly facing target
  },

  // Bot AI
  bots: {
    reactionBase: 0.55,   // seconds; scaled by difficulty
    wanderSpeed: 5.5,
    hideSearchRadius: 60,
    seekVisionRange: 32,
    seekVisionAngle: 0.35, // cos of half-FOV
  },

  difficulties: {
    easy:   { botSpeed: 0.8, botVision: 0.75, botReaction: 1.6, label: 'Leicht' },
    normal: { botSpeed: 1.0, botVision: 1.0,  botReaction: 1.0, label: 'Normal' },
    hard:   { botSpeed: 1.15, botVision: 1.25, botReaction: 0.6, label: 'Schwer' },
    insane: { botSpeed: 1.3, botVision: 1.5,  botReaction: 0.35, label: 'Wahnsinn' },
  },
};

export const GAME_MODES = {
  classic:   { id: 'classic',   name: 'Classic Hide & Seek', desc: 'Ein Sucher zu Beginn. Wer gefunden wird, wird selbst zum Sucher. Der letzte Verstecker gewinnt.' },
  team:      { id: 'team',      name: 'Team-Modus',          desc: 'Team Verstecker gegen Team Sucher. Gefundene Spieler bleiben in ihrem Team.' },
  infection: { id: 'infection', name: 'Infection',           desc: 'Beginnt mit einem Sucher. Nach und nach wird jeder infiziert, bis niemand mehr übrig ist.' },
};
