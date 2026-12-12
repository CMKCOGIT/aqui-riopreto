const TZ = 'America/Sao_Paulo';
const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const hm = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d);

/** "agora", "há 12 min", "há 3 h", "ontem às 14:30", "12 de dez.", "12 de dez. de 2025". */
export function relativeTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const diff = (now.getTime() - d.getTime()) / 60000;
  if (diff < 1) return 'agora';
  if (diff < 60) return `há ${Math.floor(diff)} min`;
  if (diff < 6 * 60) return `há ${Math.floor(diff / 60)} h`;
  if (dayKey(d) === dayKey(now)) return `hoje às ${hm(d)}`;
  const y = new Date(now.getTime() - 86400000);
  if (dayKey(d) === dayKey(y)) return `ontem às ${hm(d)}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(d);
}

/** "12 de dezembro de 2026, às 14:30" */
export const fullDate = (iso: string) => {
  const d = new Date(iso);
  return `${new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' }).format(d)}, às ${hm(d)}`;
};

export const readingLabel = (min: number) => `${Math.max(1, min)} min de leitura`;

export const articleUrl = (slug: string) => `/acontece/${slug}/`;
