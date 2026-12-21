import { useEffect, useState } from 'react';
import { Lightbulb, Search, Sparkles, TrendingUp } from 'lucide-react';
import { AiBlogIdeasModule } from './AiBlogIdeasModule.tsx';
import { AiPostOptimizerPanel } from './AiPostOptimizerPanel.tsx';
import { AiRecommendationsModule } from './AiRecommendationsModule.tsx';
import { AiSeoCenterModule } from './AiSeoCenterModule.tsx';

export type SeoGrowthSubTab = 'audit' | 'optimize' | 'ideas' | 'recommendations';

export function AiSeoGrowthWorkspace({
  initialTab = 'audit',
  onOpenPostsManager,
}: {
  initialTab?: SeoGrowthSubTab;
  onOpenPostsManager?: () => void;
}) {
  const [tab, setTab] = useState<SeoGrowthSubTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const tabs: Array<{ id: SeoGrowthSubTab; label: string; Icon: typeof Search }> = [
    { id: 'audit', label: 'Website SEO Audit', Icon: Search },
    { id: 'optimize', label: 'Optimize Existing Post', Icon: Sparkles },
    { id: 'ideas', label: 'Trending Blog Ideas', Icon: Lightbulb },
    { id: 'recommendations', label: 'AI Recommendations', Icon: TrendingUp },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-extrabold text-neutral-950">AI SEO &amp; Growth</h1>
        <p className="text-xs text-neutral-500 mt-0.5">
          Website SEO audits, side-by-side post optimization diffs, trending blog ideas, content gap discovery, and growth recommendations.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              tab === id
                ? 'bg-neutral-950 text-white'
                : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'audit' && <AiSeoCenterModule />}
      {tab === 'optimize' && <AiPostOptimizerPanel />}
      {tab === 'ideas' && <AiBlogIdeasModule onOpenPostsManager={onOpenPostsManager} />}
      {tab === 'recommendations' && <AiRecommendationsModule />}
    </div>
  );
}
