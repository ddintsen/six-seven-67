// 67's robot (ops/robot) publishes quotes, lists matches and makes results final.
// It ran as a scheduled function on Vercel, which stopped serving the project in
// December 2026. This is the date of its last run while it is off; set it to null
// when the robot runs again and the site drops its notes about it.
export const ROBOT_LAST_RUN: string | null = '8 December 2026';
