/**
 * Colours for text on white paper, from the Flexoki palette by Steph Ango (MIT License).
 * https://stephango.com/flexoki
 *
 * Two shades of each hue, normal and deep. Every one has a contrast of at least 4.5 on white;
 * yellow 600 falls short, so its normal shade is 700.
 */
const palette = {
  base: { 600: "#6f6e69", 700: "#575653" },
  red: { 600: "#af3029", 800: "#6c201c" },
  orange: { 600: "#bc5215", 800: "#71320d" },
  yellow: { 700: "#8e6b01", 800: "#664d01" },
  green: { 600: "#66800b", 800: "#3d4c07" },
  cyan: { 600: "#24837b", 800: "#164f4a" },
  blue: { 600: "#205ea6", 800: "#163b66" },
  purple: { 600: "#5e409d", 800: "#3c2a62" },
  magenta: { 600: "#a02f6f", 800: "#641f46" },
};

export const hues = Object.keys(palette);
export const flexoki = (hue, step) => palette[hue][step];
/** The normal shade of every hue, then the deep one: the two rows of the colour window. */
export const inkRows = [0, 1].map(row => hues.map(hue => ({ hue, step: Object.keys(palette[hue])[row] })));
