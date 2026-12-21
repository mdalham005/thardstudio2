import { useEffect, useState } from 'react';
import { Activity, ShieldCheck } from 'lucide-react';
import { SecurityMonitorModule } from './SecurityMonitorModule.tsx';
import { WebsiteHealthModule } from './WebsiteHealthModule.tsx';

export type HealthSecuritySubTab = 'health' | 'security';

export function HealthSecurityWorkspace({
  initialTab = 'health',
}: {
  initialTab?: HealthSecuritySubTab;
}) {
  const [tab, setTab] = useState<HealthSecuritySubTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-extrabold text-neutral-950">
          Website Health &amp; Security
        </h1>
        <p className="text-xs text-neutral-500 mt-0.5">
          Monitor response times, broken links, SSL/security checks, technical issues, and alert history.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('health')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'health'
              ? 'bg-neutral-950 text-white'
              : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Website Health</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('security')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'security'
              ? 'bg-neutral-950 text-white'
              : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Security Monitor</span>
        </button>
      </div>

      {tab === 'health' && <WebsiteHealthModule />}
      {tab === 'security' && <SecurityMonitorModule />}
    </div>
  );
}
