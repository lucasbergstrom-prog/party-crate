// 12 original sticker-style characters. Each body is drawn in a 0 0 80 80 viewBox.
const K = '#160B2E';
const S = `stroke="${K}" stroke-width="3.5"`;
const eyes = (x1, x2, y, r = 7, p = 3) =>
  `<circle cx="${x1}" cy="${y}" r="${r}" fill="#fff" ${S.replace('3.5', '3')}/><circle cx="${x2}" cy="${y}" r="${r}" fill="#fff" ${S.replace('3.5', '3')}/>` +
  `<circle cx="${x1 + 1.5}" cy="${y + 1}" r="${p}" fill="${K}"/><circle cx="${x2 + 1.5}" cy="${y + 1}" r="${p}" fill="${K}"/>`;
const shine = (d, c) => `<path d="${d}" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
const cheeks = (x1, x2, y, c) => `<ellipse cx="${x1}" cy="${y}" rx="4.5" ry="2.6" fill="${c}"/><ellipse cx="${x2}" cy="${y}" rx="4.5" ry="2.6" fill="${c}"/>`;
const smile = (d) => `<path d="${d}" stroke="${K}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

export const AVATARS = [
  { id: 0, name: 'Gloop', color: '#FFB21E', bio: 'Melts under pressure, in a good way',
    svg: `<path d="M12 60C6 32 22 11 42 12s34 20 28 48c-3 13-55 13-58 0z" fill="#FFB21E" ${S}/>${shine('M22 28q6-9 16-10', '#FFE1A0')}${eyes(31, 51, 40)}${smile('M31 54q10 8 20 0')}<rect x="38.5" y="55" width="6" height="6" rx="1" fill="#fff" stroke="${K}" stroke-width="2"/>${cheeks(21, 61, 50, '#FF7A59')}` },
  { id: 1, name: 'Bix', color: '#3FD4A8', bio: 'One eye, zero chill',
    svg: `<line x1="40" y1="15" x2="40" y2="5" stroke="${K}" stroke-width="3.5"/><circle cx="40" cy="6" r="4.5" fill="#FF5C8A" stroke="${K}" stroke-width="3"/><rect x="13" y="15" width="54" height="54" rx="18" fill="#3FD4A8" ${S}/>${shine('M22 27q4-6 12-7', '#B5F5E0')}<circle cx="40" cy="39" r="12" fill="#fff" stroke="${K}" stroke-width="3"/><circle cx="43" cy="39" r="5.5" fill="${K}"/><circle cx="45" cy="37" r="1.8" fill="#fff"/><rect x="29" y="55" width="22" height="5" rx="2.5" fill="${K}"/>` },
  { id: 2, name: 'Puff', color: '#FF8FB8', bio: 'Soft on the outside, ruthless at games',
    svg: `<path d="M16 31L18 9l15 13M64 31L62 9 47 22" fill="#FF8FB8" ${S} stroke-linejoin="round"/><ellipse cx="40" cy="47" rx="29" ry="24" fill="#FF8FB8" ${S}/>${shine('M20 39q4-8 12-10', '#FFD3E3')}${smile('M26 45q4-5 8 0M46 45q4-5 8 0')}${smile('M36 55l4 4 4-4')}${cheeks(22, 58, 55, '#FF4F7E')}` },
  { id: 3, name: 'Wisp', color: '#7FB8FF', bio: 'Shy, but spooky good',
    svg: `<path d="M14 72V36a26 26 0 0152 0v36l-9-7-8 7-9-7-9 7-8-7z" fill="#7FB8FF" ${S} stroke-linejoin="round"/>${shine('M24 26q5-9 15-11', '#D3E7FF')}<ellipse cx="31" cy="38" rx="5" ry="7" fill="${K}"/><ellipse cx="50" cy="38" rx="5" ry="7" fill="${K}"/><circle cx="33" cy="35" r="2" fill="#fff"/><circle cx="52" cy="35" r="2" fill="#fff"/><ellipse cx="40.5" cy="53" rx="5" ry="6" fill="${K}"/>` },
  { id: 4, name: 'Sprout', color: '#B6E35A', bio: 'Grows on you',
    svg: `<path d="M40 13q10-12 19-6-8 2-15 10" fill="#2FB24C" stroke="${K}" stroke-width="3"/><path d="M40 14L73 70H7z" fill="#B6E35A" ${S} stroke-linejoin="round"/>${shine('M33 32l-6 11', '#E4F7B5')}${eyes(32, 48, 50, 6, 2.6)}${smile('M34 61h12')}` },
  { id: 5, name: 'Duke', color: '#FF7A59', bio: 'Old money, new jokes',
    svg: `<circle cx="40" cy="49" r="26" fill="#FF7A59" ${S}/><rect x="24" y="8" width="32" height="18" rx="3" fill="${K}"/><rect x="16" y="24" width="48" height="6" rx="3" fill="${K}"/><rect x="24" y="18" width="32" height="5" fill="#FFB21E"/>${shine('M23 44q3-7 9-9', '#FFC3B0')}<circle cx="31" cy="47" r="4" fill="${K}"/><circle cx="49" cy="47" r="4" fill="${K}"/>${smile('M27 58q13 6 26 0')}<path d="M30 60q10-5 20 0" stroke="${K}" stroke-width="3" fill="none"/>` },
  { id: 6, name: 'Mochi', color: '#F3E6FF', bio: 'Naps between rounds',
    svg: `<path d="M10 56c0-22 13-38 30-38s30 16 30 38c0 10-13 14-30 14S10 66 10 56z" fill="#F3E6FF" ${S}/>${shine('M20 42q3-10 12-15', '#FFFFFF')}${smile('M26 46q5 4 10 0M44 46q5 4 10 0')}${smile('M36 56q4 3 8 0')}${cheeks(22, 58, 53, '#FF9EC4')}` },
  { id: 7, name: 'Zap', color: '#FFE14D', bio: 'Answers first, thinks later',
    svg: `<path d="M40 5l9 21 23 2-17 15 5 23-20-12-20 12 5-23L8 28l23-2z" fill="#FFE14D" ${S} stroke-linejoin="round"/>${eyes(33, 47, 37, 5.5, 2.5)}${smile('M32 49q8 8 16 0')}` },
  { id: 8, name: 'Bloop', color: '#B18CFF', bio: 'Drifts in with big ideas',
    svg: `<path d="M18 60q-2 10 3 16M30 60q-3 10 2 16M42 60q-2 10 2 16M54 60q-2 10 3 16" stroke="${K}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M10 50a30 30 0 0160 0c0 8-6 11-30 11S10 58 10 50z" fill="#B18CFF" ${S}/>${shine('M20 34q5-10 15-13', '#DCCBFF')}${eyes(31, 49, 41, 6.5, 3)}${smile('M36 51q4 3 8 0')}` },
  { id: 9, name: 'Rocco', color: '#A9A3B8', bio: 'Solid as a rock. Literally',
    svg: `<path d="M8 58l6-28 16-16 22-2 16 14 6 30-14 12H22z" fill="#A9A3B8" ${S} stroke-linejoin="round"/>${shine('M20 30l8-8', '#D8D4E2')}<path d="M23 34l13 4M57 34l-13 4" stroke="${K}" stroke-width="4" stroke-linecap="round"/>${eyes(31, 49, 44, 5.5, 2.6)}${smile('M32 58h16')}` },
  { id: 10, name: 'Fizz', color: '#FF5C5C', bio: 'Bubbly. Slightly explosive',
    svg: `<circle cx="62" cy="14" r="4" fill="#fff" stroke="${K}" stroke-width="2.5"/><circle cx="70" cy="26" r="2.5" fill="#fff" stroke="${K}" stroke-width="2"/><path d="M40 6C52 24 66 36 66 51a26 26 0 01-52 0C14 36 28 24 40 6z" fill="#FF5C5C" ${S}/>${shine('M26 44q2-9 8-15', '#FFB3B3')}${eyes(32, 48, 48, 6, 2.8)}${smile('M33 60q7 6 14 0')}` },
  { id: 11, name: 'Toast', color: '#F2C27B', bio: 'Warm, crispy, always up',
    svg: `<path d="M14 72V36c-8-2-9-16 1-21 8-5 20-6 25-6s17 1 25 6c10 5 9 19 1 21v36z" fill="#C98A3F" ${S} stroke-linejoin="round"/><path d="M20 66V35c-5-2-5-11 2-14 6-4 14-5 18-5s12 1 18 5c7 3 7 12 2 14v31z" fill="#F2C27B"/>${eyes(31, 49, 42, 6, 2.8)}${smile('M33 54q7 6 14 0')}${cheeks(24, 56, 50, '#E98E5A')}` },
];

export function avatarSvg(id, size = 80, mood = '') {
  const a = AVATARS[id] ?? AVATARS[0];
  return `<svg class="av ${mood ? 'mood-' + mood : ''}" width="${size}" height="${size}" viewBox="0 0 80 80" role="img" aria-label="${a.name}">${a.svg}</svg>`;
}
