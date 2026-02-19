import React from 'react';
import { ComparisonSessionMeta } from '../types';
import { Button } from './ui/Button';
import { History, FolderOpen, Trash2 } from 'lucide-react';

interface SessionHistoryProps {
  sessions: ComparisonSessionMeta[];
  loading: boolean;
  onOpen: (session: ComparisonSessionMeta) => void;
  onDelete: (sessionId: string) => void;
}

const formatDate = (timestamp: number): string => {
  return new Date(timestamp).toLocaleString('ja-JP');
};

export const SessionHistory: React.FC<SessionHistoryProps> = ({ sessions, loading, onOpen, onDelete }) => {
  return (
    <div className="max-w-4xl mx-auto mt-8 bg-white border border-slate-200 rounded-xl shadow-sm">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
        <History className="w-4 h-4 text-slate-600" />
        <h3 className="font-semibold text-slate-800">比較履歴</h3>
      </div>

      <div className="p-4">
        {loading ? (
          <p className="text-sm text-slate-500">履歴を読み込み中...</p>
        ) : sessions.length === 0 ? (
          <p className="text-sm text-slate-500">保存済みの比較履歴はありません。</p>
        ) : (
          <div className="space-y-3 max-h-64 overflow-auto pr-1">
            {sessions.map((session) => (
              <div key={session.sessionId} className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-800 truncate">
                      {session.file1Name} → {session.file2Name}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">{formatDate(session.createdAt)}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      合計 {session.stats.total} / 一致 {session.stats.identical} / 変更 {session.stats.modified} / 追加 {session.stats.added} / 削除 {session.stats.removed}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" className="gap-1" onClick={() => onOpen(session)}>
                      <FolderOpen className="w-4 h-4" /> 開く
                    </Button>
                    <Button variant="outline" className="gap-1" onClick={() => onDelete(session.sessionId)}>
                      <Trash2 className="w-4 h-4" /> 削除
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
