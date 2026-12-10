/**
 * Fonte única de verdade dos dados da marca.
 * Usado no build (tokens {{...}} do HTML, via vite.config.ts) e em runtime (módulos TS).
 */
export const site = {
  name: 'Aqui é Rio Preto',
  handle: 'aquieriopreto',
  url: 'https://www.aquieriopreto.com.br',
  description:
    'Aqui você vai encontrar de tudo: humor, fatos e informações de São José do Rio Preto. 379 mil seguidores acompanhando a cidade todos os dias.',
  instagram: 'https://www.instagram.com/aquieriopreto/',
  /** Abre o Direct do Instagram (usado para sugestões de pauta). */
  direct: 'https://ig.me/m/aquieriopreto',
  whatsapp: {
    /** Somente dígitos, com DDI 55 + DDD 17. */
    number: '5517992378244',
    display: '(17) 99237-8244',
  },
  stats: {
    followers: 379, // mil
    posts: 18, // mil+
    population: 480, // mil — IBGE, Censo 2022 (480.393)
  },
  city: {
    name: 'São José do Rio Preto',
    lat: -20.8113,
    lon: -49.3758,
    tz: 'America/Sao_Paulo',
  },
  credit: {
    name: 'CMK Cogit',
    /** Preencha com o site/Instagram da CMK Cogit para o crédito do rodapé virar link. */
    url: '',
  },
} as const;

export const waLink = (text?: string): string =>
  `https://wa.me/${site.whatsapp.number}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
