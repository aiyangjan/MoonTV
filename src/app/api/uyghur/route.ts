import { NextResponse } from 'next/server';

import { getCacheTime } from '@/lib/config';
import { fetchKinoPublicMovies, tryLocalProvide } from '@/lib/kino.server';

export const runtime = 'edge';

interface ProvideListItem {
  vod_id: number;
  vod_name: string;
  vod_pic: string;
  vod_year?: string;
  vod_score?: string;
  vod_remarks?: string;
  type_id?: number;
  type_name?: string;
}

interface ProvideListResponse {
  code: number;
  msg?: string;
  page?: number;
  pagecount?: number;
  total?: number;
  list?: ProvideListItem[];
}

function parseEpisodes(remarks?: string): number {
  if (!remarks) return 1;
  const match = remarks.match(/(\d+)\s*集/);
  if (match) return Math.max(1, parseInt(match[1], 10));
  return 1;
}

function mapLocalList(data: ProvideListResponse) {
  const list = (data.list || []).map((item) => ({
    id: String(item.vod_id),
    title: item.vod_name,
    poster: item.vod_pic || '',
    rate: item.vod_score || '',
    year: item.vod_year || '',
    episodes: parseEpisodes(item.vod_remarks),
    type_name: item.type_name || '',
    source: 'localkino',
    source_name: '维语影院',
  }));

  return {
    code: 200,
    message: '获取成功',
    list,
    page: data.page || 1,
    pagecount: data.pagecount || 1,
    total: data.total || list.length,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const typeId = searchParams.get('t') || '';
  const page = Math.max(1, parseInt(searchParams.get('pg') || '1', 10) || 1);
  const pageSize = Math.min(
    50,
    Math.max(1, parseInt(searchParams.get('pagesize') || '25', 10) || 25)
  );
  const keyword = (searchParams.get('wd') || '').trim();

  const cacheTime = await getCacheTime();
  const cacheHeaders = {
    'Cache-Control': `public, max-age=${cacheTime}, s-maxage=${cacheTime}`,
    'CDN-Cache-Control': `public, s-maxage=${cacheTime}`,
    'Vercel-CDN-Cache-Control': `public, s-maxage=${cacheTime}`,
  };

  // 1) 优先本地 provide（开发机 / Tunnel）
  const localParams = new URLSearchParams({
    ac: 'list',
    pg: String(page),
    pagesize: String(pageSize),
  });
  if (typeId && typeId !== '0') localParams.set('t', typeId);
  if (keyword) localParams.set('wd', keyword);

  const localResp = await tryLocalProvide(localParams, 2200);
  if (localResp) {
    try {
      const data = (await localResp.json()) as ProvideListResponse;
      if (data && Array.isArray(data.list)) {
        return NextResponse.json(mapLocalList(data), { headers: cacheHeaders });
      }
    } catch {
      // fall through to public API
    }
  }

  // 2) 回退线上 kino.orgnal.cn 公开列表（Cloudflare 可用）
  try {
    const publicData = await fetchKinoPublicMovies({
      typeId,
      page,
      pageSize,
      keyword,
    });

    return NextResponse.json(
      {
        code: 200,
        message: '获取成功',
        list: publicData.list.map((item) => ({
          ...item,
          source: 'localkino',
          source_name: '维语影院',
        })),
        page: publicData.page,
        pagecount: publicData.pagecount,
        total: publicData.total,
      },
      { headers: cacheHeaders }
    );
  } catch (error) {
    const message =
      error instanceof Error && error.name === 'AbortError'
        ? '维语源超时，请稍后重试'
        : '维语源暂时不可用，请稍后重试';
    return NextResponse.json({ code: 503, message, list: [] }, { status: 503 });
  }
}
