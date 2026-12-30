/**
 * The Flexoki palette by Steph Ango (MIT License).
 * https://stephango.com/flexoki
 */
export const steps = [50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 850, 900, 950];

const palette = {
  base: "#f2f0e5 #e6e4d9 #dad8ce #cecdc3 #b7b5ac #9f9d96 #878580 #6f6e69 #575653 #403e3c #343331 #282726 #1c1b1a".split(" "),
  red: "#ffe1d5 #ffcabb #fdb2a2 #f89a8a #e8705f #d14d41 #c03e35 #af3029 #942822 #6c201c #551b18 #3e1715 #261312".split(" "),
  orange: "#ffe7ce #fed3af #fcc192 #f9ae77 #ec8b49 #da702c #cb6120 #bc5215 #9d4310 #71320d #59290d #40200d #27180e".split(" "),
  yellow: "#faeec6 #f6e2a0 #f1d67e #eccb60 #dfb431 #d0a215 #be9207 #ad8301 #8e6b01 #664d01 #503d02 #3a2d04 #241e08".split(" "),
  green: "#edeecf #dde2b2 #cdd597 #bec97e #a0af54 #879a39 #768d21 #66800b #536907 #3d4c07 #313d07 #252d09 #1a1e0c".split(" "),
  cyan: "#ddf1e4 #bfe8d9 #a2dece #87d3c3 #5abdac #3aa99f #2f968d #24837b #1c6c66 #164f4a #143f3c #122f2c #101f1d".split(" "),
  blue: "#e1eceb #c6dde8 #abcfe2 #92bfdb #66a0c8 #4385be #3171b2 #205ea6 #1a4f8c #163b66 #133051 #12253b #101a24".split(" "),
  purple: "#f0eaec #e2d9e9 #d3cae6 #c4b9e0 #a699d0 #8b7ec8 #735eb5 #5e409d #4f3685 #3c2a62 #31234e #261c39 #1a1623".split(" "),
  magenta: "#fee4e5 #fccfda #f9b9cf #f4a4c2 #e47da8 #ce5d97 #b74583 #a02f6f #87285e #641f46 #4f1b39 #39172b #24131d".split(" "),
};

export const hues = Object.keys(palette);
export const flexoki = (hue, step) => palette[hue][steps.indexOf(step)];
