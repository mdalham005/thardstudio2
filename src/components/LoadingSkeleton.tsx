import React from 'react';

export function ShimmerBar({
  className = '',
  warm = false,
}: {
  className?: string;
  warm?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`${warm ? 'skeleton-warm' : 'skeleton'} ${className}`}
    />
  );
}

export function BlogCardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4"
      aria-busy="true"
      aria-label="Loading articles"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="skeleton-card rounded-[20px] overflow-hidden flex flex-col"
        >
          <ShimmerBar className="aspect-[16/10] w-full rounded-none border-0 border-b border-slate-200" />
          <div className="p-4 space-y-3 flex-1 flex flex-col">
            <ShimmerBar className="h-4 w-20 rounded-md" />
            <div className="space-y-2">
              <ShimmerBar className="h-4 w-full rounded-md" />
              <ShimmerBar className="h-4 w-4/5 rounded-md" />
            </div>
            <div className="space-y-1.5 pt-1">
              <ShimmerBar className="h-3 w-full rounded-md" />
              <ShimmerBar className="h-3 w-2/3 rounded-md" />
            </div>
            <div className="pt-3 mt-auto border-t border-slate-200 flex items-center justify-between gap-2">
              <ShimmerBar className="h-3 w-20 rounded-md" />
              <ShimmerBar className="h-3 w-12 rounded-md" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PublicPageSkeleton({
  variant = 'listing',
}: {
  variant?: 'home' | 'listing' | 'detail' | 'article' | 'legal' | 'about';
}) {
  return (
    <div
      className="min-h-screen bg-[#f4f6f9] w-full flex flex-col"
      aria-busy="true"
      aria-label="Loading page"
    >
      {/* Top Navbar Sketch */}
      <div className="w-full bg-white border-b border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShimmerBar className="w-9 h-9 rounded-xl shrink-0" />
            <ShimmerBar className="h-4 w-28 rounded-md" />
          </div>
          <div className="hidden md:flex items-center gap-5">
            <ShimmerBar className="h-3.5 w-14 rounded-md" />
            <ShimmerBar className="h-3.5 w-12 rounded-md" />
            <ShimmerBar className="h-3.5 w-16 rounded-md" />
            <ShimmerBar className="h-3.5 w-14 rounded-md" />
          </div>
          <ShimmerBar className="h-9 w-24 rounded-xl shrink-0" />
        </div>
      </div>

      {/* Main Content Sketch */}
      <div className="flex-1 w-full">
        {variant === 'home' && (
          <>
            <div className="w-full bg-[#fff3ec] border-b border-orange-200/70 py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
              <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
                <div className="space-y-5">
                  <ShimmerBar warm className="h-6 w-44 rounded-full" />
                  <div className="space-y-3">
                    <ShimmerBar className="h-10 sm:h-12 w-11/12 rounded-xl" />
                    <ShimmerBar className="h-10 sm:h-12 w-3/4 rounded-xl" />
                  </div>
                  <div className="space-y-2 pt-1">
                    <ShimmerBar className="h-4 w-full max-w-lg rounded-md" />
                    <ShimmerBar className="h-4 w-5/6 max-w-md rounded-md" />
                  </div>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <ShimmerBar className="h-11 w-36 rounded-xl" />
                    <ShimmerBar className="h-11 w-32 rounded-xl" />
                  </div>
                </div>
                <div className="skeleton-card rounded-[28px] p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <ShimmerBar className="h-4 w-28 rounded-md" />
                    <ShimmerBar className="h-6 w-16 rounded-full" />
                  </div>
                  <ShimmerBar warm className="h-52 sm:h-60 w-full rounded-2xl" />
                  <div className="grid grid-cols-3 gap-3">
                    <ShimmerBar className="h-12 rounded-xl" />
                    <ShimmerBar className="h-12 rounded-xl" />
                    <ShimmerBar className="h-12 rounded-xl" />
                  </div>
                </div>
              </div>
            </div>
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
              <div className="flex items-center justify-between gap-4">
                <ShimmerBar className="h-7 w-44 rounded-lg" />
                <ShimmerBar className="h-8 w-28 rounded-xl" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton-card rounded-[22px] p-5 space-y-4">
                    <div className="flex items-center gap-3.5">
                      <ShimmerBar className="w-14 h-14 rounded-2xl shrink-0" />
                      <div className="flex-1 space-y-2">
                        <ShimmerBar className="h-4 w-3/4 rounded-md" />
                        <ShimmerBar className="h-3 w-1/2 rounded-md" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <ShimmerBar className="h-3 w-full rounded-md" />
                      <ShimmerBar className="h-3 w-5/6 rounded-md" />
                    </div>
                    <ShimmerBar className="h-9 w-28 rounded-xl" />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {variant === 'listing' && (
          <>
            <div className="w-full bg-[#fff3ec] border-b border-orange-200/70 py-9 sm:py-11 px-4 sm:px-6 lg:px-8">
              <div className="max-w-[1400px] mx-auto space-y-4">
                <ShimmerBar warm className="h-4 w-28 rounded-md" />
                <ShimmerBar className="h-9 sm:h-11 w-64 sm:w-80 rounded-xl" />
                <ShimmerBar className="h-4 w-full max-w-xl rounded-md" />
                <div className="flex flex-wrap gap-3 pt-2">
                  <ShimmerBar className="h-10 w-64 rounded-xl" />
                  <ShimmerBar className="h-10 w-24 rounded-xl" />
                  <ShimmerBar className="h-10 w-28 rounded-xl" />
                </div>
              </div>
            </div>
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-9">
              <BlogCardGridSkeleton count={4} />
            </div>
          </>
        )}

        {variant === 'about' && (
          <>
            <div className="w-full bg-[#fff3ec] border-b border-orange-200/70 py-10 px-4 sm:px-6 lg:px-8">
              <div className="max-w-[1400px] mx-auto space-y-4">
                <ShimmerBar warm className="h-4 w-24 rounded-md" />
                <ShimmerBar className="h-10 w-72 rounded-xl" />
                <ShimmerBar className="h-4 w-full max-w-2xl rounded-md" />
              </div>
            </div>
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 skeleton-card rounded-2xl p-6 space-y-3">
                  <ShimmerBar warm className="h-56 w-full rounded-xl" />
                  <ShimmerBar className="h-4 w-3/4 rounded-md" />
                </div>
                <div className="lg:col-span-6 skeleton-card rounded-2xl p-6 space-y-4">
                  <ShimmerBar className="h-7 w-48 rounded-lg" />
                  <ShimmerBar className="h-4 w-full rounded-md" />
                  <ShimmerBar className="h-4 w-11/12 rounded-md" />
                  <ShimmerBar className="h-4 w-4/5 rounded-md" />
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <ShimmerBar className="h-20 rounded-xl" />
                    <ShimmerBar className="h-20 rounded-xl" />
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {variant === 'detail' && (
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-9 space-y-6">
            <div className="skeleton-card rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5">
              <ShimmerBar className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] shrink-0" />
              <div className="flex-1 space-y-3">
                <ShimmerBar warm className="h-4 w-24 rounded-md" />
                <ShimmerBar className="h-8 w-64 sm:w-80 rounded-xl" />
                <ShimmerBar className="h-4 w-full max-w-xl rounded-md" />
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 skeleton-card rounded-2xl p-6 space-y-4">
                <ShimmerBar className="h-6 w-44 rounded-lg" />
                <ShimmerBar className="h-4 w-full rounded-md" />
                <ShimmerBar className="h-4 w-11/12 rounded-md" />
                <ShimmerBar className="h-4 w-4/5 rounded-md" />
                <ShimmerBar className="h-44 w-full rounded-xl mt-2" />
              </div>
              <div className="lg:col-span-4 skeleton-card rounded-2xl p-6 space-y-3">
                <ShimmerBar className="h-5 w-36 rounded-lg" />
                <ShimmerBar className="h-12 w-full rounded-xl" />
                <ShimmerBar className="h-12 w-full rounded-xl" />
                <ShimmerBar className="h-12 w-full rounded-xl" />
              </div>
            </div>
          </div>
        )}

        {(variant === 'article' || variant === 'legal') && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
            <div className="skeleton-card rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="space-y-3">
                <ShimmerBar warm className="h-4 w-28 rounded-md" />
                <ShimmerBar className="h-9 w-11/12 rounded-xl" />
                <ShimmerBar className="h-9 w-2/3 rounded-xl" />
                <div className="flex items-center gap-3 pt-1">
                  <ShimmerBar className="h-3.5 w-24 rounded-md" />
                  <ShimmerBar className="h-3.5 w-20 rounded-md" />
                </div>
              </div>
              {variant === 'article' && (
                <ShimmerBar className="aspect-[16/9] w-full rounded-2xl" />
              )}
              <div className="space-y-3 pt-2">
                <ShimmerBar className="h-4 w-full rounded-md" />
                <ShimmerBar className="h-4 w-11/12 rounded-md" />
                <ShimmerBar className="h-4 w-full rounded-md" />
                <ShimmerBar className="h-4 w-5/6 rounded-md" />
                <ShimmerBar className="h-4 w-3/4 rounded-md" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminModuleSkeleton({
  variant = 'dashboard',
}: {
  variant?: 'dashboard' | 'grid' | 'list' | 'form' | 'cards';
}) {
  return (
    <div
      className="space-y-5"
      aria-busy="true"
      aria-label="Loading section"
    >
      {/* Top Toolbar Sketch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <ShimmerBar className="h-7 w-48 rounded-lg" />
          <ShimmerBar className="h-3.5 w-72 max-w-full rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <ShimmerBar className="h-9 w-24 rounded-xl" />
          <ShimmerBar className="h-9 w-32 rounded-xl" />
        </div>
      </div>

      {variant === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <ShimmerBar className="h-3.5 w-24 rounded-md" />
                  <ShimmerBar className="w-8 h-8 rounded-lg" />
                </div>
                <ShimmerBar className="h-7 w-20 rounded-lg" />
                <ShimmerBar className="h-3 w-28 rounded-md" />
              </div>
            ))}
          </div>
          <div className="skeleton-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <ShimmerBar className="h-5 w-40 rounded-md" />
              <ShimmerBar className="h-8 w-28 rounded-lg" />
            </div>
            <ShimmerBar className="h-52 w-full rounded-xl" />
          </div>
        </>
      )}

      {variant === 'grid' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton-card rounded-2xl overflow-hidden">
              <ShimmerBar className="aspect-[4/3] w-full rounded-none border-0 border-b border-slate-200" />
              <div className="p-3 space-y-2">
                <ShimmerBar className="h-3.5 w-3/4 rounded-md" />
                <ShimmerBar className="h-3 w-1/2 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === 'list' && (
        <div className="skeleton-card rounded-2xl divide-y divide-slate-200 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 flex-1 min-w-0">
                <ShimmerBar className="w-10 h-10 rounded-xl shrink-0" />
                <div className="flex-1 space-y-2 min-w-0">
                  <ShimmerBar className="h-4 w-48 max-w-full rounded-md" />
                  <ShimmerBar className="h-3 w-72 max-w-full rounded-md" />
                </div>
              </div>
              <ShimmerBar className="h-7 w-20 rounded-lg shrink-0" />
            </div>
          ))}
        </div>
      )}

      {variant === 'form' && (
        <div className="skeleton-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <ShimmerBar className="h-3.5 w-28 rounded-md" />
                <ShimmerBar className="h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <ShimmerBar className="h-3.5 w-36 rounded-md" />
            <ShimmerBar className="h-28 w-full rounded-xl" />
          </div>
          <div className="flex justify-end">
            <ShimmerBar className="h-10 w-32 rounded-xl" />
          </div>
        </div>
      )}

      {variant === 'cards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-3">
                <ShimmerBar className="w-10 h-10 rounded-xl shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <ShimmerBar className="h-4 w-2/3 rounded-md" />
                  <ShimmerBar className="h-3 w-1/3 rounded-md" />
                </div>
              </div>
              <ShimmerBar className="h-3 w-full rounded-md" />
              <ShimmerBar className="h-3 w-4/5 rounded-md" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
