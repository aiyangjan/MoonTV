/* eslint-disable no-console,react-hooks/exhaustive-deps */

'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { getUyghurList, UyghurItem } from '@/lib/uyghur.client';

import DoubanCardSkeleton from '@/components/DoubanCardSkeleton';
import PageLayout from '@/components/PageLayout';
import UyghurSelector from '@/components/UyghurSelector';
import VideoCard from '@/components/VideoCard';

const PAGE_SIZE = 25;

function UyghurPageClient() {
  const [items, setItems] = useState<UyghurItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typeId, setTypeId] = useState('1'); // 默认电影
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadingRef = useRef<HTMLDivElement | null>(null);
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const skeletonData = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  const loadInitialData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getUyghurList({
        typeId,
        page: 1,
        pageSize: PAGE_SIZE,
      });

      if (data.code === 200) {
        setItems(data.list);
        const pagecount = data.pagecount || 1;
        setHasMore(pagecount > 1 && data.list.length === PAGE_SIZE);
      } else {
        setItems([]);
        setHasMore(false);
        setError(data.message || '获取数据失败');
      }
    } catch (err) {
      console.error(err);
      setItems([]);
      setHasMore(false);
      setError(err instanceof Error ? err.message : '获取维语片源失败');
    } finally {
      setLoading(false);
    }
  }, [typeId]);

  useEffect(() => {
    setItems([]);
    setCurrentPage(1);
    setHasMore(true);
    setIsLoadingMore(false);

    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    debounceTimeoutRef.current = setTimeout(() => {
      loadInitialData();
    }, 80);

    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [typeId, loadInitialData]);

  useEffect(() => {
    if (currentPage <= 1) return;

    const fetchMoreData = async () => {
      try {
        setIsLoadingMore(true);
        const data = await getUyghurList({
          typeId,
          page: currentPage,
          pageSize: PAGE_SIZE,
        });

        if (data.code === 200) {
          setItems((prev) => {
            const seen = new Set(prev.map((item) => item.id));
            const merged = [...prev];
            for (const item of data.list) {
              if (!seen.has(item.id)) merged.push(item);
            }
            return merged;
          });
          const pagecount = data.pagecount || currentPage;
          setHasMore(currentPage < pagecount && data.list.length === PAGE_SIZE);
        } else {
          setHasMore(false);
        }
      } catch (err) {
        console.error(err);
        setHasMore(false);
      } finally {
        setIsLoadingMore(false);
      }
    };

    fetchMoreData();
  }, [currentPage, typeId]);

  useEffect(() => {
    if (!hasMore || isLoadingMore || loading || !loadingRef.current) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore) {
          setCurrentPage((prev) => prev + 1);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(loadingRef.current);
    observerRef.current = observer;

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [hasMore, isLoadingMore, loading, items.length]);

  const handleTypeChange = useCallback(
    (value: string) => {
      if (value !== typeId) {
        setLoading(true);
        setTypeId(value);
      }
    },
    [typeId]
  );

  return (
    <PageLayout activePath='/uyghur'>
      <div className='px-4 sm:px-10 py-4 sm:py-8 overflow-visible'>
        <div className='mb-6 sm:mb-8 space-y-4 sm:space-y-6'>
          <div>
            <h1 className='text-2xl sm:text-3xl font-bold text-gray-800 mb-1 sm:mb-2 dark:text-gray-200'>
              维语
            </h1>
            <p className='text-sm sm:text-base text-gray-600 dark:text-gray-400'>
              本地维语影院 · ئېكران زالى
            </p>
          </div>

          <div className='bg-white/60 dark:bg-gray-800/40 rounded-2xl p-4 sm:p-6 border border-gray-200/30 dark:border-gray-700/30 backdrop-blur-sm'>
            <UyghurSelector selection={typeId} onChange={handleTypeChange} />
          </div>
        </div>

        <div className='max-w-[95%] mx-auto mt-8 overflow-visible'>
          {error && !loading && (
            <div className='mb-6 rounded-xl border border-amber-200/60 bg-amber-50/80 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'>
              {error}
            </div>
          )}

          <div className='justify-start grid grid-cols-3 gap-x-2 gap-y-12 px-0 sm:px-2 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] sm:gap-x-8 sm:gap-y-20'>
            {loading
              ? skeletonData.map((index) => <DoubanCardSkeleton key={index} />)
              : items.map((item) => (
                  <div key={item.id} className='w-full'>
                    <VideoCard
                      from='search'
                      id={item.id}
                      source={item.source}
                      source_name={item.source_name}
                      title={item.title}
                      poster={item.poster}
                      rate={item.rate}
                      year={item.year}
                      episodes={item.episodes}
                      type={
                        item.type_name === '电影' || typeId === '1'
                          ? 'movie'
                          : ''
                      }
                    />
                  </div>
                ))}
          </div>

          {hasMore && !loading && (
            <div
              ref={(el) => {
                if (el && el.offsetParent !== null) {
                  loadingRef.current = el;
                }
              }}
              className='flex justify-center mt-12 py-8'
            >
              {isLoadingMore && (
                <div className='flex items-center gap-2'>
                  <div className='animate-spin rounded-full h-6 w-6 border-b-2 border-green-500'></div>
                  <span className='text-gray-600 dark:text-gray-300'>
                    加载中...
                  </span>
                </div>
              )}
            </div>
          )}

          {!hasMore && items.length > 0 && (
            <div className='text-center text-gray-500 py-8'>已加载全部内容</div>
          )}

          {!loading && !error && items.length === 0 && (
            <div className='text-center text-gray-500 py-8'>暂无相关内容</div>
          )}
        </div>
      </div>
    </PageLayout>
  );
}

export default function UyghurPage() {
  return (
    <Suspense>
      <UyghurPageClient />
    </Suspense>
  );
}
