/**
 * 维语影院（kino.orgnal.cn）服务端适配
 * - 列表：走线上公开 API（Cloudflare 也能用）
 * - 详情/播放：优先本地 provide.php；若配置了 KINO_AUTH_TOKEN 则用线上会员会话取线路
 */

export const KINO_COVER_CDN = 'https://kino.orgnal.cn';

export const KINO_PUBLIC_API =
  process.env.KINO_PUBLIC_API || 'https://kino.orgnal.cn/api/';

export const LOCALKINO_API =
  process.env.LOCALKINO_API || 'https://kino.aike.ink/moontv-cms/provide.php';

/** 影幕前台会员 Bearer（可选，配置后 Cloudflare 上也能取到播放线路） */
export const KINO_AUTH_TOKEN = process.env.KINO_AUTH_TOKEN || '';

const TYPE_ID_TO_NAME: Record<string, string> = {
  '1': 'كىنو',
  '2': '剧集',
  '3': '动漫',
  '4': '综艺',
  '5': '纪录片',
  '6': '音乐',
};

const TYPE_NAME_TO_ID: Record<string, number> = {
  كىنو: 1,
  电影: 1,
  剧集: 2,
  تىياتىر: 2,
  动漫: 3,
  كارتون: 3,
  综艺: 4,
  纪录片: 5,
  ھۆججەتلىك: 5,
  音乐: 6,
  مۇزىكا: 6,
};

export function kinoTypeName(typeId?: string): string {
  if (!typeId || typeId === '0') return '';
  return TYPE_ID_TO_NAME[typeId] || '';
}

export function kinoTypeId(typeName?: string): number {
  if (!typeName) return 9;
  return TYPE_NAME_TO_ID[typeName] || 9;
}

export function absKinoCover(cover?: string): string {
  const c = (cover || '').trim();
  if (!c) return '';
  if (/^https?:\/\//i.test(c)) return c;
  return `${KINO_COVER_CDN}${c.startsWith('/') ? c : `/${c}`}`;
}

interface PublicMoviesData {
  list?: Array<{
    id: number;
    name: string;
    score?: number;
    year?: number;
    type?: string;
    eps?: number;
    cover?: string;
  }>;
  total?: number;
  page?: number;
  pages?: number;
}

interface PublicMovieData {
  id: number;
  name: string;
  score?: number;
  year?: number;
  type?: string;
  eps?: number;
  cover?: string;
  intro?: string;
  cast?: string;
  locked?: boolean;
  sources?: Array<{
    id: number;
    episode: number;
    line_name: string;
    url: string;
    format?: string;
  }>;
}

async function kinoFetch(action: string, params: Record<string, string>) {
  const url = new URL(KINO_PUBLIC_API);
  url.searchParams.set('action', action);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') url.searchParams.set(k, v);
  });

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  };
  if (KINO_AUTH_TOKEN) {
    headers.Authorization = `Bearer ${KINO_AUTH_TOKEN}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url.toString(), {
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`kino ${action} HTTP ${response.status}`);
    }
    return (await response.json()) as {
      code: number;
      msg?: string;
      data?: unknown;
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchKinoPublicMovies(opts: {
  typeId?: string;
  page?: number;
  pageSize?: number;
  keyword?: string;
}): Promise<{
  list: Array<{
    id: string;
    title: string;
    poster: string;
    rate: string;
    year: string;
    episodes: number;
    type_name: string;
  }>;
  page: number;
  pagecount: number;
  total: number;
}> {
  const page = Math.max(1, opts.page || 1);
  const size = Math.min(50, Math.max(1, opts.pageSize || 25));
  const typeName = kinoTypeName(opts.typeId);

  const data = await kinoFetch('public.movies', {
    page: String(page),
    size: String(size),
    ...(typeName ? { type: typeName } : {}),
    ...(opts.keyword ? { q: opts.keyword } : {}),
  });

  const payload = (data.data || {}) as PublicMoviesData;
  const list = (payload.list || []).map((item) => ({
    id: String(item.id),
    title: item.name,
    poster: absKinoCover(item.cover),
    rate: item.score != null ? String(item.score) : '',
    year: item.year != null ? String(item.year) : '',
    episodes: Math.max(1, item.eps || 1),
    type_name: item.type || '',
  }));

  return {
    list,
    page: payload.page || page,
    pagecount: payload.pages || 1,
    total: payload.total || list.length,
  };
}

export async function fetchKinoPublicMovie(
  id: string
): Promise<PublicMovieData | null> {
  const data = await kinoFetch('public.movie', { id: String(id) });
  if (!data || data.code !== 0 || !data.data) return null;
  return data.data as PublicMovieData;
}

/** 解析线路为可播地址（令牌线路需 KINO_AUTH_TOKEN） */
export async function resolveKinoPlayUrl(
  rawUrl: string,
  movieId: string
): Promise<string> {
  const url = (rawUrl || '').trim();
  if (!url) return '';
  // 已是 http(s) 直链
  if (/^https?:\/\//i.test(url)) return url;

  // 令牌线路 site://token → 线上 play.resolve
  const resolved = await kinoFetch('play.resolve', {
    url,
    movie_id: String(movieId),
  });
  const payload = (resolved.data || {}) as { url?: string };
  return (payload.url || '').trim();
}

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === '127.0.0.1' ||
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname === '0.0.0.0'
  );
}

/** 生产环境（Cloudflare Pages）不要去打本机 8790 */
export function shouldTryLocalProvide(): boolean {
  try {
    const host = new URL(LOCALKINO_API).hostname;
    if (!isLoopbackHost(host)) return true;
    // 显式配置了公网 LOCALKINO_API 才会在生产打；loopback 仅开发机
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

/** 尝试本地 provide.php（超时快速失败，避免拖垮 Cloudflare） */
export async function tryLocalProvide(
  searchParams: URLSearchParams,
  timeoutMs = 2500
): Promise<Response | null> {
  if (!shouldTryLocalProvide()) return null;

  try {
    const upstream = new URL(LOCALKINO_API);
    searchParams.forEach((value, key) => {
      upstream.searchParams.set(key, value);
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(upstream.toString(), {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      },
      cache: 'no-store',
    });
    clearTimeout(timeoutId);
    if (!response.ok) return null;
    return response;
  } catch {
    return null;
  }
}

export function buildMacCmsFromPublicMovie(
  movie: PublicMovieData,
  playUrls: string[]
): Record<string, unknown> {
  const tid = kinoTypeId(movie.type);
  const eps = Math.max(1, movie.eps || playUrls.length || 1);
  const bits =
    playUrls.length > 0
      ? playUrls.map((u, i) => `第${i + 1}集$${u}`).join('#')
      : Array.from({ length: eps }, (_, i) => `第${i + 1}集$`).join('#');

  return {
    vod_id: movie.id,
    vod_name: movie.name,
    type_id: tid,
    type_name: movie.type || '其他',
    vod_pic: absKinoCover(movie.cover),
    vod_year: movie.year != null ? String(movie.year) : '',
    vod_remarks: eps > 1 ? `更新至${eps}集` : '高清',
    vod_actor: movie.cast || '',
    vod_content: movie.intro || '',
    vod_score: movie.score != null ? String(movie.score) : '0',
    vod_play_from: '维语线路',
    vod_play_url: bits,
    vod_total: String(eps),
  };
}

/** 线上影幕播放页（无 m3u8 时的兜底跳转） */
export function kinoWebPlayUrl(id: string, episode = 1): string {
  return `${KINO_COVER_CDN}/#/play/${id}/${Math.max(1, episode)}`;
}
