import React, { useRef } from 'react';
import { X, Download, Upload, Trash2, Volume2, VolumeX, Zap } from 'lucide-react';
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
    a.download = `zju-c-master-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
      style={{ backgroundColor: 'rgba(10, 14, 20, 0.55)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-elevated)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-base font-bold">学习偏好与进度同步</h2>
          <button onClick={onClose} className="p-1 rounded-lg cursor-pointer" style={{ color: 'var(--ink-muted)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold">每日刷题目标</div>
              <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>用于看板每日进度环统计</div>
            </div>
            <input
              type="number"
              min={5}
              max={200}
              value={progress.settings.dailyGoal}
              onChange={(e) => onUpdateSettings({ dailyGoal: Math.max(5, Number(e.target.value) || 35) })}
              className="w-20 px-2.5 py-1.5 rounded-lg border font-mono text-center text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {progress.settings.soundEnabled ? <Volume2 className="w-4 h-4" style={{ color: 'var(--brand)' }} /> : <VolumeX className="w-4 h-4" style={{ color: 'var(--ink-muted)' }} />}
              <div>
                <div className="font-semibold">轻音效反馈</div>
                <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>答对 / 答错时的柔和提示音</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={progress.settings.soundEnabled}
              onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
              className="w-4 h-4 accent-[var(--brand)] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <div>
                <div className="font-semibold">答对自动切下一题</div>
                <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>适合考前极速二刷客观题</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={progress.settings.autoAdvance}
              onChange={(e) => onUpdateSettings({ autoAdvance: e.target.checked })}
              className="w-4 h-4 accent-[var(--brand)] cursor-pointer"
            />
          </div>

          <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              跨设备进度备份与恢复
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={handleExport}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Download className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                导出备份 JSON
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <Upload className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                导入恢复进度
              </button>
              <input ref={fileRef} type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
            </div>

            <button
              onClick={() => {
                if (confirm('确定清空本地全部刷题记录、错题本与 FSRS 进度吗？建议先导出备份。')) {
                  onResetAll();
                  onClose();
                }
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--err)', color: 'var(--err)', backgroundColor: 'var(--err-soft)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空全部本地刷题记录
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
