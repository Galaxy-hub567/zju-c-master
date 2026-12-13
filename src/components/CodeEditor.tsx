import React, { useEffect, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { indentWithTab } from '@codemirror/commands';
import { oneDark } from '@codemirror/theme-one-dark';

interface CodeEditorProps {
  value: string;
  onChange: (val: string) => void;
  theme: 'light' | 'dark';
  fontSize?: number;
  readOnly?: boolean;
  onRunShortcut?: () => void;
  className?: string;
}

const lightTheme = EditorView.theme({
  '&': {
    backgroundColor: '#fafaf7',
    color: '#161b22',
  },
  '.cm-gutters': {
    backgroundColor: '#f1efe8',
    color: '#7b848f',
    borderRight: '1px solid #e5e1d7',
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#e7e4da',
    color: '#161b22',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(14, 107, 107, 0.05)',
  },
  '&.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'rgba(14, 107, 107, 0.18)',
  },
  '.cm-cursor': {
    borderLeftColor: '#0e6b6b',
  },
});

export const CodeEditor: React.FC<CodeEditorProps> = ({
  value,
  onChange,
  theme,
  fontSize = 14,
  readOnly = false,
  onRunShortcut,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompRef = useRef(new Compartment());
  const fontCompRef = useRef(new Compartment());
  const roCompRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);

  onChangeRef.current = onChange;
  onRunRef.current = onRunShortcut;

  useEffect(() => {
    if (!containerRef.current) return;

    const runKeymap = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          onRunRef.current?.();
          return true;
        },
      },
      indentWithTab,
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        cpp(),
        runKeymap,
        themeCompRef.current.of(theme === 'dark' ? oneDark : lightTheme),
        fontCompRef.current.of(
          EditorView.theme({
            '&': { fontSize: `${fontSize}px`, height: '100%' },
          })
        ),
        roCompRef.current.of(EditorState.readOnly.of(readOnly)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external value changes (e.g., switching question or clicking Reset / Load Reference)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (value !== current) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  // Sync theme
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompRef.current.reconfigure(theme === 'dark' ? oneDark : lightTheme),
    });
  }, [theme]);

  // Sync font size
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: fontCompRef.current.reconfigure(
        EditorView.theme({
          '&': { fontSize: `${fontSize}px`, height: '100%' },
        })
      ),
    });
  }, [fontSize]);

  // Sync readOnly
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: roCompRef.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  return <div ref={containerRef} className={`w-full h-full overflow-hidden ${className}`} />;
};
