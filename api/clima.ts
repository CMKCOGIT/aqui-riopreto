/**
 * GET /api/clima — temperatura atual de São José do Rio Preto.
 *
 * Fonte: Open-Meteo (https://open-meteo.com), gratuita e sem chave para uso não comercial.
 * Se um dia o volume crescer ou o uso for comercial, contrate o plano da Open-Meteo e
 * coloque a chave em OPEN_METEO_API_KEY na Vercel: o código já usa o endpoint pago.
 * A resposta fica 15 min no cache da Vercel, então a API é chamada no máximo ~100x/dia.
 */
const LAT = -20.8113;
const LON = -49.3758;

export async function GET(): Promise<Response> {
  const key = process.env.OPEN_METEO_API_KEY?.trim();
  const url = new URL(key ? 'https://customer-api.open-meteo.com/v1/forecast' : 'https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(LAT),
    longitude: String(LON),
    current: 'temperature_2m,weather_code,is_day',
    timezone: 'America/Sao_Paulo',
    ...(key ? { apikey: key } : {}),
  }).toString();

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`open-meteo ${res.status}`);
    const data = (await res.json()) as { current?: { temperature_2m: number; weather_code: number; is_day: number; time: string } };
    if (!data.current || typeof data.current.temperature_2m !== 'number') throw new Error('resposta inválida');
    const { temperature_2m, weather_code, is_day, time } = data.current;
    return Response.json(
      { current: { temperature_2m, weather_code, is_day, time }, source: 'open-meteo' },
      { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=1800' } },
    );
  } catch (err) {
    return Response.json({ error: 'clima indisponível' }, { status: 502, headers: { 'Cache-Control': 'public, s-maxage=60' } });
  }
}
