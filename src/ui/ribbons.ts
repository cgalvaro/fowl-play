/** Ribbon rosette colours (design §7: small rosettes in different colours). */
const COLORS = ['#2F6FD1', '#D9472B', '#F0912A', '#9B87DD', '#2C9C93', '#EC6AA6', '#C99A2B', '#4FA9E0', '#2E6B47', '#E5483A', '#7A4A27', '#5E9B45', '#1F4E99', '#B5361F'];
export const ribbonColor = (i: number) => COLORS[((i % COLORS.length) + COLORS.length) % COLORS.length];
