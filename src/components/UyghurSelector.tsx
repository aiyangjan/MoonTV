'use client';

import React, { useEffect, useRef, useState } from 'react';

interface SelectorOption {
  label: string;
  value: string;
}

interface UyghurSelectorProps {
  selection: string;
  onChange: (value: string) => void;
}

const TYPE_OPTIONS: SelectorOption[] = [
  { label: '全部', value: '0' },
  { label: '电影', value: '1' },
  { label: '剧集', value: '2' },
  { label: '动漫', value: '3' },
  { label: '综艺', value: '4' },
  { label: '纪录片', value: '5' },
  { label: '音乐', value: '6' },
];

const UyghurSelector: React.FC<UyghurSelectorProps> = ({
  selection,
  onChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
  }>({ left: 0, width: 0 });

  const activeIndex = Math.max(
    0,
    TYPE_OPTIONS.findIndex((opt) => opt.value === selection)
  );

  useEffect(() => {
    const button = buttonRefs.current[activeIndex];
    const container = containerRef.current;
    if (!button || !container) return;

    const buttonRect = button.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    if (buttonRect.width > 0) {
      setIndicatorStyle({
        left: buttonRect.left - containerRect.left,
        width: buttonRect.width,
      });
    }
  }, [activeIndex, selection]);

  return (
    <div className='relative'>
      <div
        ref={containerRef}
        className='relative flex flex-wrap gap-2 sm:gap-3'
      >
        <div
          className='absolute top-0 bottom-0 rounded-full bg-green-500/15 dark:bg-green-400/15 transition-all duration-300 ease-out pointer-events-none'
          style={{
            left: indicatorStyle.left,
            width: indicatorStyle.width,
          }}
        />
        {TYPE_OPTIONS.map((option, index) => {
          const active = option.value === selection;
          return (
            <button
              key={option.value}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              type='button'
              onClick={() => onChange(option.value)}
              className={`relative z-10 px-3 sm:px-4 py-1.5 sm:py-2 text-sm rounded-full transition-colors duration-200 ${
                active
                  ? 'text-green-700 dark:text-green-300 font-medium'
                  : 'text-gray-600 hover:text-green-600 dark:text-gray-300 dark:hover:text-green-400'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default UyghurSelector;
