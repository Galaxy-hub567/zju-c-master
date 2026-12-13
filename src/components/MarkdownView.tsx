import React, { useMemo } from 'react';
import { renderMarkdown } from '../lib/markdown';

interface MarkdownViewProps {
  content: string;
  className?: string;
}

export const MarkdownView: React.FC<MarkdownViewProps> = React.memo(({ content, className = '' }) => {
  const html = useMemo(() => renderMarkdown(content), [content]);
  return (
    <div
      className={`md-prose ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

MarkdownView.displayName = 'MarkdownView';
