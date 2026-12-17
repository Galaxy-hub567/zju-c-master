import React, { useRef } from 'react';
import { X, Download, Upload, Trash2 } from 'lucide-react';
import type { UserProgress, UserSettings } from '../types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  progress: UserProgress;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onImportProgress: (p: UserProgress) => void;
  onResetAll: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  progress,
  onUpdateSettings,
  onImportProgress,
  onResetAll,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zju-c-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (parsed && typeof parsed === 'object' && parsed.records) {
          onImportProgress(parsed);
          onClose();
        }
      } catch {
        alert('备份文件格式不正确，请选择有效的 JSON 备份。');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 22, 32, 0.45)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[14px] overflow-hidden"
        style={{
          backgroundColor: 'var(--surface)',
          boxShadow: 'var(--shadow-popover)',
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="阅读与备份设置"
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--rule)' }}
        >
          <h2 className="text-[16px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
            阅读与备份设置
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[6px] cursor-pointer"
            style={{ color: 'var(--ink-secondary)' }}
            aria-label="关闭设置"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-[14px]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium" style={{ color: 'var(--ink)' }}>自动合并重复题</div>
              <div className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                隐藏跨题集完全相同的重复题，答对一处自动同步全部出处
              </div>
            </div>
            <input
              type="checkbox"
              checked={progress.settings.foldDuplicates}
              onChange={(e) => onUpdateSettings({ foldDuplicates: e.target.checked })}
              className="w-4 h-4 cursor-pointer"
              style={{ accentColor: 'var(--action-bg)' }}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium" style={{ color: 'var(--ink)' }}>代码编辑器字号</div>
              <div className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                编程题与程序填空题的代码字号（px）
              </div>
            </div>
            <input
              type="number"
              min={12}
              max={22}
              value={progress.settings.editorFontSize}
              onChange={(e) =>
                onUpdateSettings({ editorFontSize: Math.min(22, Math.max(12, Number(e.target.value) || 15)) })
              }
              className="w-20 px-2.5 py-1.5 rounded-[7px] border font-mono text-center text-[14px]"
              style={{ backgroundColor: 'var(--canvas)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium" style={{ color: 'var(--ink)' }}>答题轻提示音</div>
              <div className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                默认静音，开启后在判题反馈时播放轻柔提示音
              </div>
            </div>
            <input
              type="checkbox"
              checked={progress.settings.soundEnabled}
              onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
              className="w-4 h-4 cursor-pointer"
              style={{ accentColor: 'var(--action-bg)' }}
            />
          </div>

          <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--rule)' }}>
            <div className="text-[13px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              本机进度备份与迁移
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[8px] border text-[13.5px] font-medium cursor-pointer"
                style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>导出 JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[8px] border text-[13.5px] font-medium cursor-pointer"
                style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>导入恢复</span>
              </button>
              <input ref={fileRef} type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
            </div>

            <button
              type="button"
              onClick={() => {
                if (confirm('确定清空本机全部练习记录与草稿吗？建议先导出备份。')) {
                  onResetAll();
                  onClose();
                }
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[8px] border text-[13.5px] font-medium cursor-pointer"
              style={{ borderColor: 'var(--wrong-border)', color: 'var(--wrong-fg)', backgroundColor: 'var(--wrong-bg)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>清空本机记录</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
