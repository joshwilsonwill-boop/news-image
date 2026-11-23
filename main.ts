import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// News image for Monday 23 November 2026. All art is procedural.
// No network, no subprocess, no file access outside the output dir.

const W = 1024;
const H = 1024;

const PAPER = [247, 243, 232];
const INK = [17, 24, 39];
const NAVY = [15, 42, 68];
const GOLD = [232, 184, 75];
const RED = [178, 34, 34];
const TEAL = [13, 110, 110];
const BLUE = [42, 92, 150];
const LIGHT = [255, 255, 255];
const GREY = [90, 100, 110];
const GREEN = [34, 120, 60];
const ORANGE = [220, 110, 20];
const LIME = [181, 230, 29];

const buf = new Uint8Array(W * H * 4);

function px(x: number, y: number): number {
  return (y * W + x) * 4;
}
function setPixel(x: number, y: number, c: number[]): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = px(x, y);
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
  buf[i + 3] = 255;
}
function fillRect(x: number, y: number, w: number, h: number, c: number[]): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
  }
}
function drawLine(x0: number, y0: number, x1: number, y1: number, c: number[], thick = 1): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (let n = 0; n < 4000; n++) {
    for (let t = 0; t < thick; t++) {
      setPixel(x + t, y, c);
      setPixel(x, y + t, c);
    }
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
function fillCircle(cx: number, cy: number, r: number, c: number[]): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) setPixel(x, y, c);
    }
  }
}
function fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number[]): void {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const a = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / d;
      const b = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / d;
      const cc = 1 - a - b;
      if (a >= 0 && b >= 0 && cc >= 0) setPixel(x, y, c);
    }
  }
}

// 5 by 7 bitmap letterforms, defined here from scratch.
const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "00000", "00000", "00000", "01100", "00000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "%": ["10001", "10010", "00100", "01000", "01001", "10001", "00000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
};

function textWidth(text: string, scale: number): number {
  const t = text.toUpperCase();
  return t.length * 6 * scale - scale;
}
function drawText(text: string, x: number, y: number, scale: number, c: number[]): void {
  const t = text.toUpperCase();
  let cx = x;
  for (const ch of t) {
    const g = GLYPHS[ch] || GLYPHS["?"];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "1") {
          fillRect(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}
function wrapText(text: string, scale: number, maxW: number): string[] {
  const words = text.toUpperCase().split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (textWidth(test, scale) <= maxW) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawWrapped(text: string, x: number, y: number, scale: number, maxW: number, c: number[], gap: number): number {
  const lines = wrapText(text, scale, maxW);
  let yy = y;
  for (const line of lines) {
    drawText(line, x, yy, scale, c);
    yy += 7 * scale + gap;
  }
  return yy;
}
function panel(x: number, y: number, w: number, h: number, bg: number[]): void {
  fillRect(x, y, w, h, bg);
  drawLine(x, y, x + w - 1, y, INK, 3);
  drawLine(x, y + h - 1, x + w - 1, y + h - 1, INK, 3);
  drawLine(x, y, x, y + h - 1, INK, 3);
  drawLine(x + w - 1, y, x + w - 1, y + h - 1, INK, 3);
}
function kicker(x: number, y: number, text: string, c: number[]): void {
  fillRect(x, y, textWidth(text, 2) + 16, 26, c);
  drawText(text, x + 8, y + 3, 2, LIGHT);
}

// CRC32 for PNG chunks, computed here from scratch.
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    Buffer.from(buf.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

function draw(): void {
  fillRect(0, 0, W, H, PAPER);

  // Masthead
  fillRect(0, 0, W, 118, NAVY);
  fillRect(0, 112, W, 6, GOLD);
  drawText("THE WORLD IN ONE PAGE", 28, 18, 5, LIGHT);
  drawText("MONDAY 23 NOVEMBER 2026", 28, 70, 3, GOLD);
  drawText("SIX STORIES THAT SHAPED THE DAY", 560, 74, 2, LIGHT);

  // Lead story: COP31
  panel(24, 134, 976, 326, LIGHT);
  kicker(44, 152, "LEAD STORY - CLIMATE", RED);
  drawText("CLIMATE TALKS", 44, 192, 5, INK);
  drawText("END WITH NO DEAL", 44, 232, 5, INK);
  drawWrapped("COP31 in Antalya, Turkey, ends after two days of overtime with no overarching deal. The EU and about 130 countries reject a text with no fossil fuel phase-out.", 44, 286, 2, 560, INK, 4);
  // Globe pictogram on the right
  fillCircle(830, 320, 108, TEAL);
  fillCircle(800, 300, 34, GREEN);
  fillCircle(860, 340, 26, GREEN);
  fillCircle(830, 280, 16, GREEN);
  drawLine(730, 320, 930, 320, LIGHT, 3);
  drawLine(830, 216, 830, 424, LIGHT, 3);
  drawLine(748, 238, 912, 402, RED, 6);
  drawText("NO DEAL", 772, 436, 2, RED);

  // Row 2, panel 1: Dymer strike
  panel(24, 476, 478, 236, LIGHT);
  kicker(40, 492, "UKRAINE", NAVY);
  drawText("STRIKE HITS", 40, 530, 4, INK);
  drawText("KYIV FLATS", 40, 562, 4, INK);
  drawWrapped("A Russian strike hits a block of flats in Dymer, north of Kyiv. At least 10 people are killed.", 40, 606, 2, 300, INK, 3);
  // Building pictogram
  fillRect(380, 540, 100, 130, GREY);
  fillTriangle(380, 540, 430, 500, 480, 540, RED);
  fillRect(400, 560, 16, 16, NAVY);
  fillRect(440, 560, 16, 16, NAVY);
  fillRect(400, 600, 16, 16, NAVY);
  fillRect(440, 600, 16, 16, NAVY);
  fillCircle(430, 508, 14, ORANGE);
  fillCircle(455, 500, 10, GOLD);

  // Row 2, panel 2: Hormuz tankers
  panel(522, 476, 478, 236, LIGHT);
  kicker(538, 492, "MIDDLE EAST", RED);
  drawText("TANKERS ABLAZE", 538, 530, 4, INK);
  drawText("NEAR HORMUZ", 538, 562, 4, INK);
  drawWrapped("Two oil tankers catch fire near the Strait of Hormuz as Iran presses shipping in the strait.", 538, 606, 2, 300, INK, 3);
  // Tanker pictogram
  fillRect(878, 600, 100, 34, NAVY);
  fillRect(890, 570, 34, 30, NAVY);
  fillTriangle(900, 570, 912, 540, 924, 570, ORANGE);
  fillTriangle(920, 570, 934, 544, 946, 570, GOLD);
  drawLine(860, 650, 990, 650, BLUE, 4);
  drawLine(860, 664, 990, 664, BLUE, 4);

  // Row 3, panel 1: AI markets
  panel(24, 728, 312, 196, LIGHT);
  kicker(36, 742, "MARKETS", TEAL);
  drawText("AI SELL-OFF", 36, 780, 3, INK);
  drawText("HITS ASIA", 36, 806, 3, INK);
  drawWrapped("Japan's Nikkei falls 5.06% as AI stocks slide across Asia.", 36, 838, 2, 288, INK, 3);
  fillRect(36, 896, 22, 22, RED);
  fillRect(66, 902, 22, 16, RED);
  fillRect(96, 908, 22, 10, RED);

  // Row 3, panel 2: Indonesia factory fire
  panel(356, 728, 312, 196, LIGHT);
  kicker(368, 742, "INDONESIA", RED);
  drawText("FACTORY FIRE", 368, 780, 3, INK);
  drawText("DOZENS MISSING", 368, 806, 3, INK);
  drawWrapped("A candy factory fire in Serang kills 3, with 34 workers missing.", 368, 838, 2, 288, INK, 3);
  fillRect(368, 904, 90, 14, GREY);
  fillTriangle(380, 904, 392, 890, 404, 904, ORANGE);
  fillTriangle(410, 904, 424, 888, 438, 904, GOLD);

  // Row 3, panel 3: South Korea exam
  panel(688, 728, 312, 196, LIGHT);
  kicker(700, 742, "SOUTH KOREA", NAVY);
  drawText("MINISTER", 700, 780, 3, INK);
  drawText("RESIGNS", 700, 806, 3, INK);
  drawWrapped("The education minister resigns over exam cheating confusion.", 700, 838, 2, 288, INK, 3);
  fillRect(700, 898, 110, 20, LIGHT);
  drawLine(700, 898, 810, 898, INK, 2);
  drawLine(700, 918, 810, 918, INK, 2);
  drawLine(700, 898, 700, 918, INK, 2);
  drawLine(810, 898, 810, 918, INK, 2);
  drawLine(700, 908, 810, 908, GREY, 2);

  // Footer ticker
  fillRect(0, 940, W, 84, NAVY);
  drawText("ALSO TODAY: DEMOCRATS CLINCH A HISTORIC US HOUSE MAJORITY OF AT LEAST 258 SEATS", 24, 956, 2, LIGHT);
  drawText("DELTA FLIGHTS DELAYED FOR THANKSGIVING TRAVEL - RUSSIAN WARSHIP SINKS AT BENGHAZI", 24, 988, 2, GOLD);
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR;
  if (!outDir) {
    throw new Error("MAKEFUN_OUTPUT_DIR is not set");
  }
  draw();
  const png = encodePNG();
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "entry.png"), png);
}

main();
