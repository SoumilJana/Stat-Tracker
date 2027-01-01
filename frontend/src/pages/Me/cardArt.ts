/** Draws the player card on a canvas. The same pixels are shown on screen and shared as the image. */

import { formatRating } from '../../lib/playerRating';
import type { FanTeams } from './teams';

export const CARD_W = 1080;
export const CARD_H = 1440;

export interface CardData extends FanTeams {
  username: string;
  fullName?: string | null;
  position?: string | null;
  rating?: number;
  isManager: boolean;
  goals: number;
  assists: number;
  games: number;
  motm: number;
  bestDefender: number;
  bestGk: number;
}

interface Theme { light: string; base: string; dark: string; bg: string }

export function cardTheme(rating: number | undefined, isManager: boolean): Theme {
  if (isManager) return { light: '#cffafe', base: '#22d3ee', dark: '#0e7490', bg: '#04161c' };
  if ((rating ?? 0) >= 80) return { light: '#fff8d6', base: '#ffc93c', dark: '#a86d08', bg: '#1c1204' };
  if ((rating ?? 0) >= 75) return { light: '#ffffff', base: '#c3c9d1', dark: '#6b727c', bg: '#0e1013' };
  return { light: '#f6cfa8', base: '#c07a46', dark: '#6e3f1f', bg: '#140d09' };
}

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

/** Card outline: rounded shoulders and a pointed base. */
function outline(ctx: CanvasRenderingContext2D, inset: number) {
  const l = inset, r = CARD_W - inset, t = inset, b = CARD_H - inset, c = 64;
  ctx.beginPath();
  ctx.moveTo(l + c, t);
  ctx.lineTo(r - c, t);
  ctx.quadraticCurveTo(r, t, r, t + c);
  ctx.lineTo(r, b - 150);
  ctx.quadraticCurveTo(r, b - 96, r - 60, b - 78);
  ctx.lineTo(CARD_W / 2, b);
  ctx.lineTo(l + 60, b - 78);
  ctx.quadraticCurveTo(l, b - 96, l, b - 150);
  ctx.lineTo(l, t + c);
  ctx.quadraticCurveTo(l, t, l + c, t);
  ctx.closePath();
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, weight: number, colour: string, spacing = 0, maxWidth?: number) {
  ctx.fillStyle = colour;
  ctx.letterSpacing = `${spacing}px`;
  let px = size;
  ctx.font = `${weight} ${px}px ${FONT}`;
  while (maxWidth && px > 24 && ctx.measureText(value).width > maxWidth) {
    px -= 4;
    ctx.font = `${weight} ${px}px ${FONT}`;
  }
  ctx.fillText(value, x, y);
  ctx.letterSpacing = '0px';
}

export type TeamLogos = Partial<Record<'club' | 'country', HTMLImageElement | null>>;

/** A crest or flag fitted into a square; a typed-in team with no artwork gets its initials. */
function badge(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null | undefined, name: string, x: number, y: number, size: number, theme: Theme) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  if (image) {
    const scale = size / Math.max(image.naturalWidth, image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
  } else {
    ctx.beginPath();
    ctx.arc(x, y, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = theme.dark;
    ctx.fill();
    const initials = name.split(/\s+/).map(word => word[0]).join('').slice(0, 3).toUpperCase();
    text(ctx, initials, x, y + 17, 48, 900, '#ffffff');
  }
  ctx.restore();
}

/** Brushed metal: tight light and dark bands so the frame catches the eye like foil. */
function metallic(ctx: CanvasRenderingContext2D, theme: Theme) {
  const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  const bands = [theme.light, theme.base, theme.dark, theme.base, '#ffffff', theme.base, theme.dark, theme.light, theme.base, theme.dark, '#ffffff', theme.base, theme.light];
  bands.forEach((colour, i) => g.addColorStop(i / (bands.length - 1), colour));
  return g;
}

/** Light behind the player and rays across the lower half. */
function foil(ctx: CanvasRenderingContext2D, theme: Theme) {
  const glow = ctx.createRadialGradient(CARD_W / 2, 1270, 40, CARD_W / 2, 1270, 580);
  glow.addColorStop(0, `${theme.base}55`);
  glow.addColorStop(1, `${theme.base}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.save();
  ctx.translate(CARD_W / 2, 1500);
  ctx.fillStyle = `${theme.light}17`;
  for (let i = 0; i < 18; i += 2) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const from = Math.PI + (i * Math.PI) / 18, to = from + Math.PI / 36;
    ctx.lineTo(Math.cos(from) * 900, Math.sin(from) * 900);
    ctx.lineTo(Math.cos(to) * 900, Math.sin(to) * 900);
    ctx.fill();
  }
  ctx.restore();
}

function fade(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([at, colour]) => g.addColorStop(at, colour));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
}

export function drawPlayerCard(ctx: CanvasRenderingContext2D, d: CardData, photo: HTMLImageElement | null, logos: TeamLogos = {}) {
  const theme = cardTheme(d.rating, d.isManager);
  ctx.clearRect(0, 0, CARD_W, CARD_H);

  ctx.save();
  outline(ctx, 12);
  ctx.clip();
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  if (photo) {
    // Cover the top of the card, keeping faces (20% from the top) in view
    const boxH = 1060;
    const scale = Math.max(CARD_W / photo.naturalWidth, boxH / photo.naturalHeight);
    const w = photo.naturalWidth * scale, h = photo.naturalHeight * scale;
    ctx.drawImage(photo, (CARD_W - w) / 2, (boxH - h) * 0.2, w, h);
  } else {
    ctx.textAlign = 'center';
    text(ctx, d.username.slice(0, 2).toUpperCase(), CARD_W / 2, 620, 320, 900, theme.dark);
  }

  fade(ctx, 0, 0, 620, 0, [[0, 'rgba(0,0,0,0.72)'], [1, 'rgba(0,0,0,0)']]);
  fade(ctx, 0, 620, 0, 1070, [[0, `${theme.bg}00`], [1, theme.bg]]);

  foil(ctx, theme);
  // Two glints across the card
  fade(ctx, 0, 0, CARD_W, CARD_H, [[0.22, 'rgba(255,255,255,0)'], [0.32, `${theme.light}22`], [0.4, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0)'], [0.64, `${theme.light}14`], [0.68, 'rgba(255,255,255,0)']]);
  ctx.restore();

  // Bevelled metal frame with a bright inner edge
  ctx.save();
  ctx.shadowColor = theme.base;
  ctx.shadowBlur = 24;
  ctx.strokeStyle = metallic(ctx, theme);
  outline(ctx, 16); ctx.lineWidth = 26; ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = theme.light;
  outline(ctx, 31); ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = metallic(ctx, theme);
  outline(ctx, 46); ctx.lineWidth = 5; ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';

  // Left column: rating, position, club, country
  const colX = 180;
  text(ctx, d.isManager || d.rating === undefined ? '★' : formatRating(d.rating), colX, 250, 170, 900, theme.light);
  text(ctx, d.isManager ? 'MANAGER' : d.position || 'FWD', colX, 315, d.isManager ? 34 : 52, 800, theme.base, 6);
  ctx.fillStyle = theme.base;
  ctx.fillRect(colX - 55, 348, 110, 3);
  let y = 450;
  for (const kind of ['club', 'country'] as const) {
    const name = d[kind];
    if (!name) continue;
    badge(ctx, logos[kind], name, colX, y, 140, theme);
    y += 170;
  }

  // Name block; with no games yet it sits lower, where the numbers would have been
  const played = d.games > 0;
  const nameY = played ? 1060 : 1180;
  text(ctx, d.username.toUpperCase(), CARD_W / 2, nameY, 128, 900, '#ffffff', 2, 900);
  if (d.fullName) text(ctx, d.fullName.toUpperCase(), CARD_W / 2, nameY + 52, 34, 700, theme.base, 8, 860);
  if (!played) {
    text(ctx, 'STATTRACKER', CARD_W / 2, 1358, 20, 800, theme.base, 6);
    return;
  }
  const rule = ctx.createLinearGradient(140, 0, 940, 0);
  rule.addColorStop(0, `${theme.base}00`);
  rule.addColorStop(0.5, theme.base);
  rule.addColorStop(1, `${theme.base}00`);
  ctx.fillStyle = rule;
  ctx.fillRect(140, 1142, 800, 3);

  const stats: [string, string][] = [
    [String(d.goals), 'GOALS'],
    [String(d.assists), 'ASSISTS'],
    [(d.goals / d.games).toFixed(2), 'PER GAME'],
    [String(d.games), 'GAMES'],
  ];
  stats.forEach(([value, label], i) => {
    const x = 180 + i * 240;
    text(ctx, value, x, 1232, 76, 900, '#ffffff');
    text(ctx, label, x, 1274, 24, 700, theme.base, 4);
  });

  const awards = [
    d.motm ? `${d.motm}× MOTM` : '',
    d.bestDefender ? `${d.bestDefender}× BEST DEFENDER` : '',
    d.bestGk ? `${d.bestGk}× BEST KEEPER` : '',
  ].filter(Boolean).join('   ·   ');
  if (awards) text(ctx, awards, CARD_W / 2, 1316, 26, 700, '#d4d4d4', 2, 760);
  text(ctx, 'STATTRACKER', CARD_W / 2, 1358, 20, 800, theme.base, 6);
}
