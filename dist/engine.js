export const clean = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('fr')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
export const uid = () => crypto.randomUUID();
const invisible = /[\u200e\u200f\ufeff\u202a-\u202e\u2066-\u2069]/g;
const stamp =
  /^\[?(\d{1,4})[.\/-](\d{1,2})[.\/-](\d{2,4})(?:,?\s+(?:à\s+)?|,)(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?(.*)$/i;
const media =
  /^(?:[<\[]?(?:m[eé]dia (?:omis|non inclus)|(?:image|vid[eé]o|audio|sticker|document|gif|media) omitted|m[eé]dias? omis|ce message a [eé]t[eé] supprim[eé]|this message was deleted)[>\]]?|.*\((?:fichier joint|file attached)\))\s*$/i;
export function parseChat(raw, order = 'dmy') {
  const lines = String(raw).replace(invisible, '').replace(/\r\n?/g, '\n').split('\n');
  const timed = lines.some((line) => stamp.test(line.trim()));
  const output = [];
  let active = null;
  for (const line of lines) {
    const hit = timed && line.trim().match(stamp);
    if (timed && !hit) {
      if (active && line.trim()) active.text += '\n' + line.trim();
      continue;
    }
    let tail = line.trim(),
      date = '';
    if (hit) {
      let [, a, b, c, h, min, period, body] = hit;
      let year, month, day;
      if (a.length === 4) [year, month, day] = [a, b, c];
      else [year, month, day] = [c, order === 'mdy' ? a : b, order === 'mdy' ? b : a];
      if (year.length === 2) year = '20' + year;
      let hour = Number(h);
      if (period) hour = (hour % 12) + (/p/i.test(period) ? 12 : 0);
      const dt = new Date(Date.UTC(+year, +month - 1, +day));
      if (dt.getUTCMonth() !== +month - 1 || dt.getUTCDate() !== +day || hour > 23 || +min > 59)
        throw new Error('Date illisible. Vérifiez l’ordre du jour et du mois.');
      date =
        year +
        '-' +
        month.padStart(2, '0') +
        '-' +
        day.padStart(2, '0') +
        ' ' +
        String(hour).padStart(2, '0') +
        ':' +
        min;
      tail = body;
    }
    const pair = tail.match(/^([^:\n]{1,100}):\s+(.+)$/);
    if (!pair) {
      if (!timed && active && tail) active.text += '\n' + tail;
      else active = null;
      continue;
    }
    const [, person, text] = pair;
    if (
      media.test(text) ||
      /\.(?:jpg|jpeg|webp|mp4|opus)\s*\((?:fichier joint|file attached)\)/i.test(text)
    ) {
      active = null;
      continue;
    }
    active = { person: person.trim(), date, text: text.trim() };
    output.push(active);
  }
  return output;
}
