// Busca na Google Places API (New) — Text Search — e normaliza o resultado.
// Docs: https://developers.google.com/maps/documentation/places/web-service/text-search

const ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';

// Só pedimos os campos que o site usa. Telefone, site e nota entram na faixa
// de preço "Enterprise" do Text Search; cada página de 20 resultados = 1 requisição.
const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.rating',
  'places.userRatingCount',
  'places.googleMapsUri',
  'places.businessStatus',
  'nextPageToken',
].join(',');

export class PlacesError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function searchPlaces({ apiKey, query, pageToken }) {
  const body = { textQuery: query, languageCode: 'pt-BR', regionCode: 'BR', pageSize: 20 };
  if (pageToken) body.pageToken = pageToken;

  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw new PlacesError(`Não foi possível falar com o Google: ${err.message}`, 502);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new PlacesError(data?.error?.message || `Google respondeu HTTP ${res.status}`, res.status);
  }

  const results = (data.places || [])
    .filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY')
    .map(normalizePlace);

  return { results, nextPageToken: data.nextPageToken || null };
}

export function normalizePlace(p) {
  const phone = p.nationalPhoneNumber || p.internationalPhoneNumber || null;
  const wa = toWhatsappNumber(p.internationalPhoneNumber || p.nationalPhoneNumber);
  return {
    id: p.id,
    nome: p.displayName?.text || 'Sem nome',
    endereco: p.formattedAddress || '',
    telefone: phone,
    whatsapp: wa.number,
    celular: wa.mobile,
    site: p.websiteUri || null,
    siteTipo: classifySite(p.websiteUri),
    nota: typeof p.rating === 'number' ? p.rating : null,
    avaliacoes: p.userRatingCount || 0,
    mapsUrl: p.googleMapsUri || null,
  };
}

// Sites que não são "site próprio": rede social, página de links, delivery etc.
// Muita empresa coloca o Instagram no campo de site do Google — para quem vende
// site, essas também são clientes em potencial.
const SOCIAL_HOSTS = [
  'instagram.com', 'facebook.com', 'fb.com', 'fb.me', 'm.facebook.com',
  'wa.me', 'whatsapp.com', 'api.whatsapp.com', 'linktr.ee', 'linktree.com',
  'bio.link', 'beacons.ai', 'tiktok.com', 'youtube.com', 'twitter.com', 'x.com',
  'linkedin.com', 'ifood.com.br', 'business.site', 'g.page', 'goo.gl',
  'maps.google.com', 'sites.google.com', 'wix.to', 'taplink.cc', 'linkme.bio',
];

export function classifySite(url) {
  if (!url) return 'nenhum';
  let host;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'nenhum';
  }
  const isSocial = SOCIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  return isSocial ? 'rede' : 'proprio';
}

// Converte telefone brasileiro para o formato do wa.me (só dígitos, com 55).
// Celular no Brasil: DDD + 9 dígitos começando com 9. Fixo pode ter WhatsApp
// Business, então não descartamos — só marcamos.
export function toWhatsappNumber(raw) {
  if (!raw) return { number: null, mobile: false };
  let d = String(raw).replace(/\D/g, '');
  // 0800/0300/0500/0900 são números de central, não têm WhatsApp.
  if (/^0[3589]00/.test(d)) return { number: null, mobile: false };
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (!d.startsWith('55') || (d.length !== 12 && d.length !== 13)) {
    return { number: d.length >= 10 ? d : null, mobile: false };
  }
  const local = d.slice(4);
  const mobile = local.length === 9 && local.startsWith('9');
  return { number: d, mobile };
}
