import {
  Activity,
  Bell,
  Calendar,
  Compass,
  Download,
  ExternalLink,
  Flame,
  Github,
  Globe,
  Laptop,
  Layers,
  Lightbulb,
  Moon,
  NotebookPen,
  Palette,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';

export function DynamicIcon({
  name,
  className = 'w-5 h-5',
}: {
  name?: string | null;
  className?: string;
}) {
  switch ((name || '').toLowerCase()) {
    case 'flame':
      return <Flame className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'notebook':
      return <NotebookPen className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'lightbulb':
      return <Lightbulb className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'rocket':
      return <Rocket className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'activity':
      return <Activity className={className} />;
    case 'bell':
      return <Bell className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'zap':
      return <Zap className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function ThardLogoMark({
  logoUrl,
  brandName,
  size = 'md',
  tone = 'dark',
}: {
  logoUrl?: string | null;
  brandName: string;
  size?: 'sm' | 'md';
  tone?: 'dark' | 'light';
}) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`${brandName} logo`}
        referrerPolicy="no-referrer"
        className={`${
          size === 'sm' ? 'h-8 max-w-[140px]' : 'h-9 sm:h-10 max-w-[180px]'
        } w-auto object-contain shrink-0`}
      />
    );
  }
  return (
    <span
      className={`${size === 'sm' ? 'w-7 h-7' : 'w-8 h-8'} ${
        tone === 'light' ? 'text-white' : 'text-neutral-950'
      } inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="4 5 16 15" className="w-full h-full" fill="none">
        <path
          d="M5 7.5C5 6.67 5.67 6 6.5 6H17.5C18.33 6 19 6.67 19 7.5C19 8.33 18.33 9 17.5 9H13.5V17.5C13.5 18.33 12.83 19 12 19C11.17 19 10.5 18.33 10.5 17.5V9H6.5C5.67 9 5 8.33 5 7.5Z"
          fill="currentColor"
        />
        <circle cx="17" cy="16" r="2.2" fill="url(#thardGrad)" />
        <defs>
          <linearGradient id="thardGrad" x1="14.8" y1="13.8" x2="19.2" y2="18.2" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8b5cf6" />
            <stop offset="1" stopColor="#f58a4f" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
}

export function AppleIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

export function PlayStoreIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M3.609 1.814L13.792 12 3.61 22.186a1.75 1.75 0 0 1-.61-1.335V3.149c0-.517.224-.995.609-1.335zm11.24 11.24l2.755 2.755-11.01 6.322 8.255-9.077zm3.896-1.984l2.224 1.278c.64.368.64 1.286 0 1.654l-2.224 1.278-2.99-2.99 2.99-1.22zM6.594 1.869l11.01 6.322-2.755 2.755L6.594 1.869z" />
    </svg>
  );
}

export function SoftonicIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#0077FF" />
      <path
        d="M15.8 8.3c-.9-.65-2.15-1-3.55-1-2.55 0-4.25 1.25-4.25 3.1 0 1.95 1.7 2.75 3.9 3.25 1.65.38 2.35.72 2.35 1.48 0 .78-.82 1.28-2.08 1.28-1.28 0-2.4-.42-3.32-1.08l-1.25 2.02c1.12.82 2.65 1.32 4.45 1.32 2.88 0 4.65-1.35 4.65-3.32 0-1.9-1.45-2.78-3.85-3.3-1.75-.38-2.42-.68-2.42-1.42 0-.65.68-1.1 1.75-1.1 1.05 0 2.02.32 2.82.82l1.1-2.05z"
        fill="#FFFFFF"
      />
      <path
        d="M16.9 6.6l-1.1 1.7c.72.42 1.25 1.05 1.42 1.78.42-.58.68-1.28.68-2.08 0-.52-.38-1.05-1-1.4z"
        fill="#5CE1FF"
      />
    </svg>
  );
}

export function ApkPureIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#24CD7D" />
      <path
        d="M12 5.2L6.2 17.8h3.1l1.25-2.85h2.9l1.25 2.85h3.1L12 5.2zm0 5.15l1.02 2.45h-2.04L12 10.35z"
        fill="#FFFFFF"
      />
      <path d="M12 13.75l-1.55 1.7h3.1L12 13.75z" fill="#A7F3D0" />
    </svg>
  );
}

export function AptoideIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#FF6B00" />
      <path
        d="M12 5.4v6.7m0 0l-2.6-2.55M12 12.1l2.6-2.55"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.8 13.6c1.05 2.65 3.05 4.2 5.2 4.2s4.15-1.55 5.2-4.2"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function UptodownIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 2.2L4.2 7.2 12 12.2l7.8-5L12 2.2z" fill="#FF4B3E" />
      <path d="M4.2 11.4L12 16.4l7.8-5v4.1L12 20.5l-7.8-5v-4.1z" fill="#00A6E3" />
      <path d="M12 16.4l7.8-5v4.1L12 20.5v-4.1z" fill="#0082B3" />
    </svg>
  );
}

export function DownloadButtonIcon({
  name,
  className = 'w-3.5 h-3.5',
}: {
  name?: string | null;
  className?: string;
}) {
  switch ((name || '').toLowerCase()) {
    case 'apple':
      return <AppleIcon className={className} />;
    case 'playstore':
      return <PlayStoreIcon className={className} />;
    case 'softonic':
      return <SoftonicIcon className={className} />;
    case 'apkpure':
      return <ApkPureIcon className={className} />;
    case 'aptoide':
      return <AptoideIcon className={className} />;
    case 'uptodown':
      return <UptodownIcon className={className} />;
    case 'globe':
    case 'web':
      return <Globe className={className} />;
    case 'laptop':
    case 'desktop':
      return <Laptop className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    case 'github':
      return <Github className={className} />;
    case 'external':
      return <ExternalLink className={className} />;
    case 'download':
    default:
      return <Download className={className} />;
  }
}
