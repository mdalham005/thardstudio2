import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HorizontalScrollStripProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  fadeColor?: string;
  /** Shows a subtle scroll strip inside a pill container (for category tabs) */
  pill?: boolean;
  /** Centers items when they fit without overflowing */
  centerWhenFits?: boolean;
  ariaLabel?: string;
}

export function HorizontalScrollStrip({
  children,
  className = '',
  innerClassName = '',
  fadeColor = '#ffffff',
  pill = false,
  centerWhenFits = false,
  ariaLabel,
}: HorizontalScrollStripProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const resetMovedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      if (resetMovedTimerRef.current !== null) {
        window.clearTimeout(resetMovedTimerRef.current);
        resetMovedTimerRef.current = null;
      }
    };
  }, []);

  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 2);
    setCanRight(maxScroll - el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollState();

    const handleScroll = () => updateScrollState();
    el.addEventListener('scroll', handleScroll, { passive: true });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollState) : null;
    if (ro) {
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }

    const handleWindowResize = () => updateScrollState();
    window.addEventListener('resize', handleWindowResize, { passive: true });

    // Non-passive wheel listener so vertical mouse wheel scrolls horizontally smoothly
    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 2) return;
      // Only hijack vertical wheel if horizontal isn't already dominant
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        const atStart = el.scrollLeft <= 0 && e.deltaY < 0;
        const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 1 && e.deltaY > 0;
        if (!atStart && !atEnd) {
          e.preventDefault();
          el.scrollLeft += e.deltaY;
        }
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });

    const timer = setTimeout(updateScrollState, 150);

    return () => {
      clearTimeout(timer);
      el.removeEventListener('scroll', handleScroll);
      el.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleWindowResize);
      ro?.disconnect();
    };
  }, [updateScrollState, children]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;

    dragState.current = {
      active: true,
      startX: e.pageX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!dragState.current.active || !scrollRef.current) return;
      const dx = moveEvent.pageX - dragState.current.startX;
      if (Math.abs(dx) > 5) {
        dragState.current.moved = true;
        setIsDragging(true);
      }
      if (dragState.current.moved) {
        moveEvent.preventDefault();
        scrollRef.current.scrollLeft = dragState.current.startScrollLeft - dx;
      }
    };

    dragCleanupRef.current?.();
    const cleanupDrag = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      if (dragCleanupRef.current === cleanupDrag) {
        dragCleanupRef.current = null;
      }
    };

    const handleMouseUp = () => {
      dragState.current.active = false;
      setIsDragging(false);
      cleanupDrag();
      // Reset moved on next tick so click-capture can swallow the accidental click
      if (resetMovedTimerRef.current !== null) {
        window.clearTimeout(resetMovedTimerRef.current);
      }
      resetMovedTimerRef.current = window.setTimeout(() => {
        dragState.current.moved = false;
        resetMovedTimerRef.current = null;
      }, 0);
    };

    dragCleanupRef.current = cleanupDrag;
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragState.current.moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const amount = Math.max(180, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: direction * amount, behavior: 'smooth' });
  };

  const wrapperClass = pill
    ? `relative w-fit max-w-full bg-white/90 border border-neutral-200/80 rounded-xl ${className}`
    : `relative w-full ${className}`;

  const scrollerClass = [
    'overflow-x-auto no-scrollbar touch-pan-x select-none',
    pill ? 'rounded-xl p-1.5' : '',
    canLeft || canRight ? 'cursor-grab' : '',
    isDragging ? 'cursor-grabbing' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const contentClass = [
    'flex flex-nowrap items-center',
    centerWhenFits ? 'w-max min-w-full justify-center' : 'w-max',
    innerClassName,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={wrapperClass} aria-label={ariaLabel}>
      {canLeft && (
        <div
          className={`pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-1 ${
            pill ? 'rounded-l-xl pr-5' : 'pr-6'
          }`}
          style={{
            background: `linear-gradient(to right, ${fadeColor} 45%, transparent)`,
          }}
        >
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            aria-label="Scroll left"
            className="pointer-events-auto w-7 h-7 rounded-full bg-white border border-neutral-200/90 text-neutral-700 hover:text-neutral-950 hover:border-neutral-300 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      <div
        ref={scrollRef}
        onMouseDown={handleMouseDown}
        onClickCapture={handleClickCapture}
        className={scrollerClass}
      >
        <div className={contentClass}>{children}</div>
      </div>

      {canRight && (
        <div
          className={`pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center pr-1 ${
            pill ? 'rounded-r-xl pl-5' : 'pl-6'
          }`}
          style={{
            background: `linear-gradient(to left, ${fadeColor} 45%, transparent)`,
          }}
        >
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            aria-label="Scroll right"
            className="pointer-events-auto w-7 h-7 rounded-full bg-white border border-neutral-200/90 text-neutral-700 hover:text-neutral-950 hover:border-neutral-300 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
