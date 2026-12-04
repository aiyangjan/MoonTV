import { NextResponse } from 'next/server';

import { getCacheTime } from '@/lib/config';

export const runtime = 'edge';

const LOCALKINO_API =
  process.env.LOCALKINO_API || 'http://127.0.0.1:8790/provide.php';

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

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const typeId = searchParams.get('t') || '';
  const page = Math.max(1, parseInt(searchParams.get('pg') || '1', 10) || 1);
  const pageSize = Math.min(
    50,
    Math.max(1, parseInt(searchParams.get('pagesize') || '25', 10) || 25)
  );
  const keyword = (searchParams.get('wd') || '').trim();

  const upstream = new URL(LOCALKINO_API);
  upstream.searchParams.set('ac', 'list');
  upstream.searchParams.set('pg', String(page));
  upstream.searchParams.set('pagesize', String(pageSize));
  if (typeId && typeId !== '0') {
    upstream.searchParams.set('t', typeId);
  }
  if (keyword) {
    upstream.searchParams.set('wd', keyword);
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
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

    if (!response.ok) {
      return NextResponse.json(
        { code: response.status, message: '本地维语源请求失败', list: [] },
        { status: 502 }
      );
    }

    const data = (await response.json()) as ProvideListResponse;
    if (!data || data.code === 0 || !Array.isArray(data.list)) {
      return NextResponse.json({
        code: 200,
        message: data?.msg || '暂无数据',
        list: [],
        page: 1,
        pagecount: 0,
        total: 0,
      });
    }

    const list = data.list.map((item) => ({
      id: String(item.vod_id),
      title: item.vod_name,
      poster: item.vod_pic || '',
      rate: item.vod_score || '',
      year: item.vod_year || '',
      episodes: parseEpisodes(item.vod_remarks),
      type_name: item.type_name || '',
      source: 'localkino',
      source_name: '本地维语影院',
    }));

    const cacheTime = await getCacheTime();
    return NextResponse.json(
      {
        code: 200,
        message: '获取成功',
        list,
        page: data.page || page,
        pagecount: data.pagecount || 1,
        total: data.total || list.length,
      },
      {
        headers: {
          'Cache-Control': `public, max-age=${cacheTime}, s-maxage=${cacheTime}`,
          'CDN-Cache-Control': `public, s-maxage=${cacheTime}`,
          'Vercel-CDN-Cache-Control': `public, s-maxage=${cacheTime}`,
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error && error.name === 'AbortError'
        ? '本地维语源超时，请确认 8790 服务已启动'
        : '本地维语源不可用，请确认 8790 服务已启动';
    return NextResponse.json({ code: 503, message, list: [] }, { status: 503 });
  }
}
