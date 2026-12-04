import { NextResponse } from 'next/server';

import {
  absKinoCover,
  buildMacCmsFromPublicMovie,
  fetchKinoPublicMovie,
  fetchKinoPublicMovies,
  kinoTypeId,
  resolveKinoPlayUrl,
  tryLocalProvide,
} from '@/lib/kino.server';

export const runtime = 'edge';

/**
 * 苹果 CMS 兼容接口，供 localkino 源搜索/详情使用。
 * 本地有 8790 时透传 provide.php；否则走 kino.orgnal.cn 公开 API。
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ac = searchParams.get('ac') || 'list';

  // 本地 provide 优先（含完整播放地址）
  const localResp = await tryLocalProvide(searchParams, 2500);
  if (localResp) {
    const text = await localResp.text();
    return new NextResponse(text, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=600',
      },
    });
  }

  try {
    if (ac === 'detail' || ac === 'videolist') {
      const ids = (searchParams.get('ids') || '').trim();
      const wd = (searchParams.get('wd') || '').trim();

      // 搜索
      if (wd && !ids) {
        const page = Math.max(
          1,
          parseInt(searchParams.get('pg') || '1', 10) || 1
        );
        const data = await fetchKinoPublicMovies({
          keyword: wd,
          page,
          pageSize: 20,
        });
        return NextResponse.json({
          code: 1,
          msg: '数据列表',
          page: data.page,
          pagecount: data.pagecount,
          limit: 20,
          total: data.total,
          list: data.list.map((item) => ({
            vod_id: Number(item.id),
            vod_name: item.title,
            type_id: kinoTypeId(item.type_name),
            type_name: item.type_name || '其他',
            vod_pic: item.poster,
            vod_year: item.year,
            vod_remarks:
              item.episodes > 1 ? `更新至${item.episodes}集` : '高清',
            vod_score: item.rate,
            vod_play_from: '维语线路',
            vod_play_url: '',
          })),
        });
      }

      // 详情
      if (ids) {
        const id = ids.split(',')[0].trim();
        const movie = await fetchKinoPublicMovie(id);
        if (!movie) {
          return NextResponse.json({
            code: 1,
            msg: '数据列表',
            page: 1,
            pagecount: 0,
            total: 0,
            list: [],
          });
        }

        const sources = movie.sources || [];
        const playUrls: string[] = [];
        // 按集数取每集第一条线路并解析
        const byEp = new Map<number, string>();
        for (const src of sources) {
          const ep = Math.max(1, src.episode || 1);
          if (!byEp.has(ep)) byEp.set(ep, src.url);
        }
        const eps = Array.from(byEp.keys()).sort((a, b) => a - b);
        for (const ep of eps) {
          const raw = byEp.get(ep) || '';
          try {
            const resolved = await resolveKinoPlayUrl(raw, id);
            playUrls.push(resolved || raw);
          } catch {
            if (/^https?:\/\//i.test(raw)) playUrls.push(raw);
          }
        }

        const vod = buildMacCmsFromPublicMovie(movie, playUrls.filter(Boolean));
        return NextResponse.json({
          code: 1,
          msg: '数据列表',
          page: 1,
          pagecount: 1,
          limit: 1,
          total: 1,
          list: [vod],
        });
      }
    }

    // 默认列表
    const page = Math.max(1, parseInt(searchParams.get('pg') || '1', 10) || 1);
    const size = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get('pagesize') || '20', 10) || 20)
    );
    const typeId = searchParams.get('t') || '';
    const data = await fetchKinoPublicMovies({
      typeId: typeId || undefined,
      page,
      pageSize: size,
      keyword: searchParams.get('wd') || undefined,
    });

    return NextResponse.json({
      code: 1,
      msg: '数据列表',
      page: data.page,
      pagecount: data.pagecount,
      limit: size,
      total: data.total,
      list: data.list.map((item) => ({
        vod_id: Number(item.id),
        vod_name: item.title,
        type_id: kinoTypeId(item.type_name),
        type_name: item.type_name || '其他',
        vod_pic: absKinoCover(item.poster),
        vod_year: item.year,
        vod_remarks: item.episodes > 1 ? `更新至${item.episodes}集` : '高清',
        vod_score: item.rate,
        vod_play_from: '维语线路',
        vod_play_url: '',
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '维语源不可用';
    return NextResponse.json(
      { code: 0, msg: message, list: [] },
      { status: 502 }
    );
  }
}
