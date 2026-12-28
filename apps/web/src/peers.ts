// Each pair shares the conversation's original accent color.
export const peers = [
  ["star", "orange"],
  ["bear", "sky"],
  ["ghost", "violet"],
  ["cat", "green"],
  ["flower", "pink"],
  ["cloud", "turquoise"],
  ["squircle", "blue"],
  ["mushroom", "coral"],
  ["drop", "sky"],
  ["bell", "violet"],
  ["hexagon", "apple"],
  ["heart", "cherry"],
  ["pebble", "turquoise"],
  ["gem", "blue"],
].map(([shape, color]) => ({
  shape,
  color,
  "render-style": "plush",
  theme: "light",
  mood: "idle",
  interactions: "false",
  shadow: "false",
}));

export function peerIndex(id: string) {
  const accent = (parseInt(id[0], 16) || 0) % 7;
  return accent + ((parseInt(id[1], 16) || 0) % 2) * 7;
}

export const peerImage = (index: number) => `/peers/${index}.webp`;
