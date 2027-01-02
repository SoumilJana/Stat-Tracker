/** "Full time": the card winners put on their story. Hot colour, confetti, loud type, faces. */

import type { Award } from './fullTime';

export const FT_W = 1080;
export const FT_H = 1920;

export interface Face {
  name: string;
  photo: HTMLImageElement | null;
}

export type FullTimeArt = { when: string; result: number[] } & (
  | { kind: 'WINNERS'; teamName: string; squad: Face[] }
  | { kind: Award; goals: number; assists: number; player: Face }
);

const FACE = '"Roboto Condensed", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
const SUN = '#ffe600';
const INK = '#16022e';
const WHITE = '#ffffff';
/** Top-left to bottom-right */
const WIN_COLOURS = ['#ff1654', '#d4007a', '#6a00e0'] as const;
const AWARD_COLOURS = ['#0a4dff', '#5b16e8', '#d4007a'] as const;
const CONFETTI = [SUN, '#00e5ff', WHITE, '#3dff8b'] as const;

const TITLES: Record<Award, [string, string]> = {
  MOTM: ['MAN OF', 'THE MATCH'],
  BEST_DEFENDER: ['BEST', 'DEFENDER'],
  BEST_GK: ['BEST', 'KEEPER'],
};

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, colour: string, maxWidth = FT_W - 100, weight = 900) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FACE}`;
  ctx.fillStyle = colour;
  ctx.translate(x, y);
  ctx.scale(Math.min(0.86, maxWidth / ctx.measureText(value).width), 1);
  ctx.fillText(value, 0, 0);
  ctx.restore();
}

/** The same scatter every time, so a shared image matches the one on screen. */
function scatter(seed: number) {
  const n = Math.sin(seed * 91.7) * 43758.5453;
  return n - Math.floor(n);
}

function background(ctx: CanvasRenderingContext2D, colours: readonly [string, string, string]) {
  const wash = ctx.createLinearGradient(0, 0, FT_W, FT_H);
  colours.forEach((colour, i) => wash.addColorStop(i / 2, colour));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, FT_W, FT_H);
}

/** Confetti down the edges and top, clear of the names. */
function confetti(ctx: CanvasRenderingContext2D) {
  for (let i = 0; i < 150; i++) {
    const edge = i % 3;
    const x = edge === 2 ? scatter(i) * FT_W : edge === 0 ? scatter(i) * 70 : FT_W - scatter(i) * 70;
    const y = edge === 2 ? scatter(i + 0.4) * 90 : scatter(i + 0.4) * 1730;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(scatter(i + 0.8) * Math.PI);
    ctx.fillStyle = CONFETTI[i % CONFETTI.length];
    ctx.fillRect(-13, -6, 26, 12);
    ctx.restore();
  }
}

/** A photo filling its frame, or the initial when there is none. */
function portrait(ctx: CanvasRenderingContext2D, face: Face, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  if (face.photo) {
    const scale = Math.max(w / face.photo.naturalWidth, h / face.photo.naturalHeight);
    const pw = face.photo.naturalWidth * scale, ph = face.photo.naturalHeight * scale;
    ctx.drawImage(face.photo, x + (w - pw) / 2, y + (h - ph) * 0.2, pw, ph);
  } else {
    text(ctx, face.name.slice(0, 1).toUpperCase(), x + w / 2, y + h * 0.68, h * 0.55, SUN, w - 20);
  }
  ctx.restore();
}

/** The winning side in rows of up to three, each row centred. */
function squadGrid(ctx: CanvasRenderingContext2D, squad: Face[]) {
  const perRow = squad.length <= 4 ? 2 : 3;
  const rows = Math.ceil(squad.length / perRow);
  const gap = 24, top = 720, space = 990;
  const w = (FT_W - 120 - gap * (perRow - 1)) / perRow;
  const h = Math.min(w * 1.25, space / rows - 100);
  const first = top + (space - rows * (h + 100)) / 2;
  squad.forEach((face, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, squad.length - row * perRow);
    const x = (FT_W - (inRow * w + (inRow - 1) * gap)) / 2 + (i % perRow) * (w + gap);
    const y = first + row * (h + 100);
    ctx.fillStyle = SUN;
    ctx.fillRect(x - 8, y - 8, w + 16, h + 16);
    portrait(ctx, face, x, y, w, h);
    text(ctx, face.name.toUpperCase(), x + w / 2, y + h + 66, 52, WHITE, w);
  });
}

export function drawFullTime(ctx: CanvasRenderingContext2D, art: FullTimeArt) {
  ctx.clearRect(0, 0, FT_W, FT_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  background(ctx, art.kind === 'WINNERS' ? WIN_COLOURS : AWARD_COLOURS);

  if (art.kind === 'WINNERS') {
    text(ctx, 'WINNERS', FT_W / 2, 360, 320, SUN, FT_W - 150);
    text(ctx, art.result.join(' – '), FT_W / 2, 600, 240, WHITE, FT_W - 150);
    text(ctx, `${art.teamName} takes the day`, FT_W / 2, 672, 44, WHITE, FT_W - 100, 700);
    squadGrid(ctx, art.squad);
  } else {
    ctx.fillStyle = SUN;
    ctx.fillRect(108, 88, FT_W - 216, 832);
    portrait(ctx, art.player, 120, 100, FT_W - 240, 808);
    const [first, second] = TITLES[art.kind];
    text(ctx, first, FT_W / 2, 1085, 170, SUN, FT_W - 150);
    text(ctx, second, FT_W / 2, 1235, 170, SUN, FT_W - 150);
    text(ctx, art.player.name.toUpperCase(), FT_W / 2, 1345, 90, WHITE);
    text(ctx, art.result.join(' – '), FT_W / 2, 1575, 220, WHITE, FT_W - 150);
    const goals = `${art.goals} ${art.goals === 1 ? 'goal' : 'goals'}`;
    const assists = `${art.assists} ${art.assists === 1 ? 'assist' : 'assists'}`;
    text(ctx, `${goals}, ${assists}`, FT_W / 2, 1680, 54, WHITE, FT_W - 100, 700);
  }

  confetti(ctx);

  ctx.fillStyle = INK;
  ctx.fillRect(0, 1760, FT_W, FT_H - 1760);
  text(ctx, art.when, FT_W / 2, 1832, 44, WHITE, FT_W - 100, 700);
  text(ctx, 'StatTracker', FT_W / 2, 1888, 30, SUN);
}
