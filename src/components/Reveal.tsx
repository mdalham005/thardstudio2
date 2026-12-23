import React from 'react';

export function Reveal({
  children,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  y?: number;
}) {
  return <div className={className || undefined}>{children}</div>;
}
