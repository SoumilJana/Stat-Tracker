/** The head-to-head card, "Under the lights": two faces on a floodlit pitch, the record small below. */

import type { HeadToHead } from './headToHead';

export const VS_W = 1080;
export const VS_H = 1920;

export interface VsPlayer {
  username: string;
  games: number;
  goals: number;
  assists: number;
  awards: number;
}

export interface VsSide {
  player: VsPlayer;
  photo: HTMLImageElement | null;
}

const FACE = '"Roboto Condensed", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
const NIGHT = '#04090c';
const AMBER = '#ffb45c';
const ICE = '#a9d4ff';
const WHITE = '#f4f7f8';
const DIM = '#93a2aa';
const HALF = VS_W / 2;
const PHOTO_H = 1320;

/** Condensed type: heavy system lettering, narrowed, and narrowed further if it would overflow. */
function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, weight: number, colour: string, maxWidth = VS_W - 100) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FACE}`;
  ctx.fillStyle = colour;
  ctx.translate(x, y);
  ctx.scale(Math.min(0.86, maxWidth / ctx.measureText(value).width), 1);
  ctx.fillText(value, 0, 0);
  ctx.restore();
}

/** One player, filling their half, lit from their own side of the ground. */
function half(ctx: CanvasRenderingContext2D, side: VsSide, index: 0 | 1) {
  const x = index * HALF;
  const outer = index === 0 ? x : x + HALF;
  const inner = index === 0 ? x + HALF : x;
  const light = index === 0 ? AMBER : ICE;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, 0, HALF, PHOTO_H);
  ctx.clip();
  ctx.fillStyle = '#0b161b';
  ctx.fillRect(x, 0, HALF, PHOTO_H);

  if (side.photo) {
    const scale = Math.max(HALF / side.photo.naturalWidth, PHOTO_H / side.photo.naturalHeight);
    const w = side.photo.naturalWidth * scale, h = side.photo.naturalHeight * scale;
    ctx.drawImage(side.photo, x + (HALF - w) / 2, (PHOTO_H - h) * 0.2, w, h);
    // Drain most of the daylight out, then relight it
    ctx.globalCompositeOperation = 'saturation';
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#808080';
    ctx.fillRect(x, 0, HALF, PHOTO_H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'multiply';
    const grade = ctx.createLinearGradient(outer, 0, inner, PHOTO_H);
    grade.addColorStop(0, light);
    grade.addColorStop(0.5, index === 0 ? '#c9a58a' : '#8fa9c4');
    grade.addColorStop(1, '#27363f');
    ctx.fillStyle = grade;
    ctx.fillRect(x, 0, HALF, PHOTO_H);
  } else {
    // Nobody in frame: a lone pool of light and their initial
    const pool = ctx.createRadialGradient(x + HALF / 2, 560, 10, x + HALF / 2, 560, 520);
    pool.addColorStop(0, `${light}55`);
    pool.addColorStop(1, `${light}00`);
    ctx.fillStyle = pool;
    ctx.fillRect(x, 0, HALF, PHOTO_H);
    text(ctx, side.player.username.slice(0, 1).toUpperCase(), x + HALF / 2, 720, 460, 900, `${light}66`, HALF - 60);
  }

  // Glare spilling from the floodlight in the corner
  ctx.globalCompositeOperation = 'screen';
  const glare = ctx.createRadialGradient(outer, 0, 10, outer, 0, 720);
  glare.addColorStop(0, `${light}dd`);
  glare.addColorStop(0.3, `${light}44`);
  glare.addColorStop(1, `${light}00`);
  ctx.fillStyle = glare;
  ctx.fillRect(x, 0, HALF, PHOTO_H);
  ctx.restore();
}

/** A bank of lamps and its beam reaching down the pitch. */
function floodlight(ctx: CanvasRenderingContext2D, index: 0 | 1) {
  const light = index === 0 ? AMBER : ICE;
  ctx.save();
  if (index === 1) {
    ctx.translate(VS_W, 0);
    ctx.scale(-1, 1);
  }
  ctx.globalCompositeOperation = 'screen';
  const beam = ctx.createLinearGradient(60, 40, 520, 900);
  beam.addColorStop(0, `${light}40`);
  beam.addColorStop(1, `${light}00`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(30, 60);
  ctx.lineTo(190, 30);
  ctx.lineTo(760, 1150);
  ctx.lineTo(160, 1250);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fffaf0';
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.beginPath();
      ctx.arc(48 + col * 38, 52 + row * 36 - col * 6, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawVsCard(ctx: CanvasRenderingContext2D, me: VsSide, rival: VsSide, record: HeadToHead) {
  ctx.clearRect(0, 0, VS_W, VS_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, VS_W, VS_H);
  half(ctx, me, 0);
  half(ctx, rival, 1);
  floodlight(ctx, 0);
  floodlight(ctx, 1);

  // The photos sink into the dark of the pitch
  const fall = ctx.createLinearGradient(0, 780, 0, PHOTO_H);
  fall.addColorStop(0, `${NIGHT}00`);
  fall.addColorStop(0.65, `${NIGHT}cc`);
  fall.addColorStop(1, NIGHT);
  ctx.fillStyle = fall;
  ctx.fillRect(0, 780, VS_W, PHOTO_H - 779);

  // The seam of light between them
  const seam = ctx.createLinearGradient(0, 0, 0, PHOTO_H);
  seam.addColorStop(0, '#ffffff00');
  seam.addColorStop(0.35, '#ffffff');
  seam.addColorStop(1, '#ffffff00');
  ctx.fillStyle = seam;
  ctx.fillRect(HALF - 3, 0, 6, PHOTO_H);

  const a = me.player, b = rival.player;
  text(ctx, a.username.toUpperCase(), HALF / 2, 1270, 132, 900, WHITE, HALF - 60);
  text(ctx, b.username.toUpperCase(), HALF * 1.5, 1270, 132, 900, WHITE, HALF - 60);

  const played = record.wins + record.losses + record.level;
  if (played) {
    text(ctx, String(record.wins), HALF - 190, 1480, 190, 900, record.wins >= record.losses ? AMBER : DIM);
    text(ctx, '–', HALF, 1465, 120, 400, DIM);
    text(ctx, String(record.losses), HALF + 190, 1480, 190, 900, record.losses >= record.wins ? ICE : DIM);
    const level = record.level ? `, ${record.level} level` : '';
    text(ctx, `${played} ${played === 1 ? 'meeting' : 'meetings'}${level}`, HALF, 1540, 38, 500, DIM);
  } else {
    text(ctx, 'Not settled yet', HALF, 1465, 112, 900, WHITE);
    text(ctx, 'Never on opposite sides', HALF, 1540, 38, 500, DIM);
  }

  const rows: [string, number, number][] = [
    ['Goals', a.goals, b.goals],
    ['Assists', a.assists, b.assists],
    ['Awards', a.awards, b.awards],
  ];
  rows.forEach(([label, mine, theirs], i) => {
    const y = 1660 + i * 74;
    ctx.fillStyle = 'rgba(244,247,248,0.12)';
    ctx.fillRect(220, y - 48, VS_W - 440, 2);
    text(ctx, String(mine), 270, y, 46, 800, mine >= theirs ? WHITE : DIM);
    text(ctx, label, HALF, y, 38, 500, DIM);
    text(ctx, String(theirs), VS_W - 270, y, 46, 800, theirs >= mine ? WHITE : DIM);
  });
  text(ctx, 'StatTracker', HALF, 1896, 28, 700, '#5d6b73');
}
