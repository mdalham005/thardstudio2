import { useEffect, useState } from 'react';
import { BarChart3, History, KeyRound, ListChecks, Sliders } from 'lucide-react';
import { AiActivityLogsModule } from './AiActivityLogsModule.tsx';
import { AiProvidersModule } from './AiProvidersModule.tsx';
import { AiSettingsModule } from './AiSettingsModule.tsx';
import { AiTaskManagerPanel } from './AiTaskManagerPanel.tsx';
import { AiUsageModule } from './AiUsageModule.tsx';

export type SystemApiSubTab = 'providers' | 'tasks' | 'usage' | 'logs' | 'settings';

export function AiSystemApiWorkspace({
  initialTab = 'providers',
}: {
  initialTab?: SystemApiSubTab;
}) {
  const [tab, setTab] = useState<SystemApiSubTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const tabs: Array<{ id: SystemApiSubTab; label: string; Icon: typeof KeyRound }> = [
    { id: 'providers', label: 'Providers & API Keys', Icon: KeyRound },
    { id: 'tasks', label: 'Task Manager & Recovery', Icon: ListChecks },
    { id: 'usage', label: 'Usage & Costs', Icon: BarChart3 },
    { id: 'logs', label: 'Activity Logs', Icon: History },
    { id: 'settings', label: 'Routing & Settings', Icon: Sliders },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-extrabold text-neutral-950">AI System &amp; API</h1>
        <p className="text-xs text-neutral-500 mt-0.5">
          Encrypted multi-provider API key vault, persistent task recovery, token/cost tracking, activity audit logs, and intelligent routing.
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

      {tab === 'providers' && <AiProvidersModule />}
      {tab === 'tasks' && <AiTaskManagerPanel />}
      {tab === 'usage' && <AiUsageModule />}
      {tab === 'logs' && <AiActivityLogsModule />}
      {tab === 'settings' && <AiSettingsModule />}
    </div>
  );
}
