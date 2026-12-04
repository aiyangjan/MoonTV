export interface UyghurItem {
  id: string;
  title: string;
  poster: string;
  rate: string;
  year: string;
  episodes: number;
  type_name: string;
  source: string;
  source_name: string;
}

export interface UyghurResult {
  code: number;
  message: string;
  list: UyghurItem[];
  page?: number;
  pagecount?: number;
  total?: number;
}

export async function getUyghurList(params: {
  typeId?: string;
  page?: number;
  pageSize?: number;
  keyword?: string;
}): Promise<UyghurResult> {
  const search = new URLSearchParams();
  if (params.typeId) search.set('t', params.typeId);
  if (params.page) search.set('pg', String(params.page));
  if (params.pageSize) search.set('pagesize', String(params.pageSize));
  if (params.keyword) search.set('wd', params.keyword);

  const response = await fetch(`/api/uyghur?${search.toString()}`, {
    cache: 'no-store',
  });

  if (!response.ok) {
    let message = '获取维语片源失败';
    try {
      const body = await response.json();
      if (body?.message) message = String(body.message);
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  return (await response.json()) as UyghurResult;
}
