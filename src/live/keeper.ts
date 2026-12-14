import { REAL_MONEY } from './config.ts';

// 67's robot (ops/robot) publishes quotes, lists matches and makes results final.
// It runs as a scheduled function on Vercel, which stopped serving the account in
// December 2026. Set this to null when it runs again; the site drops its notes.
// It has never run on mainnet, where quotes are signed by hand, so no pause is announced there.
export const ROBOT_PAUSED_SINCE: string | null = REAL_MONEY ? null : '9 December';
