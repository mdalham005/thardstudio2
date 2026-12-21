import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, PenTool } from 'lucide-react';
import { BlogModule } from '../BlogModule.tsx';
import { AiBlogWriterPanel } from './AiBlogWriterPanel.tsx';
import { AiImagePromptStudio } from './AiImagePromptStudio.tsx';

export type ContentStudioSubTab = 'writer' | 'library' | 'images';

export function AiContentStudioWorkspace({
  initialTab = 'writer',
  initialPageId,
  onClearInitialPage,
}: {
  initialTab?: ContentStudioSubTab;
  initialPageId?: number | null;
  onClearInitialPage?: () => void;
}) {
  const [tab, setTab] = useState<ContentStudioSubTab>(initialPageId ? 'library' : initialTab);
  const [openPostId, setOpenPostId] = useState<number | null>(null);

  useEffect(() => {
    if (initialPageId) {
      setTab('library');
    } else {
      setTab(initialTab);
    }
  }, [initialTab, initialPageId]);

  const handleOpenPostInEditor = (postId: number) => {
    setOpenPostId(postId);
    setTab('library');
  };

  const tabs: Array<{ id: ContentStudioSubTab; label: string; Icon: typeof PenTool }> = [
    { id: 'writer', label: 'AI Blog Writer', Icon: PenTool },
    { id: 'library', label: 'Blog Library & Editor', Icon: FileText },
    { id: 'images', label: 'AI Image Prompt Studio', Icon: ImageIcon },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-extrabold text-neutral-950">AI Content Studio</h1>
        <p className="text-xs text-neutral-500 mt-0.5">
          Approval-gated AI Blog Writer, full visual Blog Library &amp; SEO Editor, and separate AI Image Prompt Studio.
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

      {tab === 'writer' && (
        <AiBlogWriterPanel onOpenPostInEditor={handleOpenPostInEditor} />
      )}
      {tab === 'library' && (
        <BlogModule
          initialPageId={initialPageId}
          onClearInitialPage={onClearInitialPage}
          initialEditingPostId={openPostId}
          onClearInitialEditingPost={() => setOpenPostId(null)}
        />
      )}
      {tab === 'images' && <AiImagePromptStudio />}
    </div>
  );
}
