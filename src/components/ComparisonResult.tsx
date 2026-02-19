import React, { useState, useMemo } from 'react';
import { DiffRow, RowStatus, ComparisonStats, ComparisonConfig } from '../types';
import { Button } from './ui/Button';
import { exportDiffToCsv } from '../utils/csvProcessor';
import { Download, Filter, ArrowLeft, CheckCircle2, PlusCircle, MinusCircle, AlertTriangle } from 'lucide-react';
import { clsx } from 'clsx';

interface ComparisonResultProps {
  diffs: DiffRow[];
  stats: ComparisonStats;
  config: ComparisonConfig;
  allHeaders: string[];
  onReset: () => void;
}

const STATUS_LABELS = {
  [RowStatus.IDENTICAL]: '一致',
  [RowStatus.ADDED]: '追加',
  [RowStatus.REMOVED]: '削除',
  [RowStatus.MODIFIED]: '変更',
};

interface StatCardProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  value: number;
  color: string;
  icon: React.ElementType;
  active: boolean;
}

const StatCard = ({ label, value, color, icon: Icon, active, onClick, ...props }: StatCardProps) => (
  <button 
    onClick={onClick}
    className={clsx(
      "flex flex-col items-center p-3 rounded-xl border transition-all w-full",
      active ? `bg-${color}-50 border-${color}-500 ring-1 ring-${color}-500` : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50"
    )}
    {...props}
  >
    <div className={`text-${color}-600 mb-1`}>
      <Icon className="w-5 h-5" />
    </div>
    <span className="text-xl font-bold text-slate-900">{value}</span>
    <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">{label}</span>
  </button>
);

export const ComparisonResult: React.FC<ComparisonResultProps> = ({ diffs, stats, config, allHeaders, onReset }) => {
  const [filter, setFilter] = useState<RowStatus | 'ALL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredDiffs = useMemo(() => {
    return diffs.filter(diff => {
      const matchesFilter = filter === 'ALL' || diff.status === filter;
      const matchesSearch = searchTerm === '' || 
        Object.values(diff.data).some(val => 
          String(val).toLowerCase().includes(searchTerm.toLowerCase())
        );
      return matchesFilter && matchesSearch;
    });
  }, [diffs, filter, searchTerm]);

  const getRowStyle = (status: RowStatus) => {
    switch (status) {
      case RowStatus.ADDED: return "bg-green-50 hover:bg-green-100";
      case RowStatus.REMOVED: return "bg-red-50 hover:bg-red-100";
      case RowStatus.MODIFIED: return "bg-yellow-50 hover:bg-yellow-100";
      default: return "bg-white hover:bg-slate-50";
    }
  };

  const renderCell = (diff: DiffRow, header: string) => {
    const value = diff.data[header];
    
    // If it's a key column, bold it
    if (config.keyColumns.includes(header)) {
      return <span className="font-bold text-slate-700">{value}</span>;
    }

    // If modified, check if this specific cell changed
    if (diff.status === RowStatus.MODIFIED) {
      const change = diff.changes?.find(c => c.column === header);
      if (change) {
        return (
          <div className="flex flex-col text-xs">
            <span className="line-through text-red-400 bg-red-50 px-1 rounded w-fit mb-1">{change.oldValue || '(空)'}</span>
            <span className="text-green-700 bg-green-100 px-1 rounded w-fit font-medium">{change.newValue || '(空)'}</span>
          </div>
        );
      }
    }

    return <span className="text-slate-600">{value}</span>;
  };

  return (
    <div className="h-full flex flex-col w-full">
      {/* Header / Stats - Fixed at top of component */}
      <div className="flex-none mb-4 space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">比較結果</h2>
            <p className="text-slate-500 text-sm">全 {stats.total} 行（表示中 {stats.displayed} 行）</p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onReset} className="gap-2">
              <ArrowLeft className="w-4 h-4" /> 新しい比較
            </Button>
            <Button onClick={() => exportDiffToCsv(diffs, allHeaders)} className="gap-2">
              <Download className="w-4 h-4" /> CSVエクスポート
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <StatCard 
            label="合計" 
            value={stats.total} 
            color="slate" 
            icon={Filter} 
            active={filter === 'ALL'} 
            onClick={() => setFilter('ALL')} 
          />
          <StatCard 
            label="一致" 
            value={stats.identical} 
            color="slate" 
            icon={CheckCircle2} 
            active={filter === RowStatus.IDENTICAL} 
            onClick={() => setFilter(RowStatus.IDENTICAL)} 
          />
          <StatCard 
            label="追加" 
            value={stats.added} 
            color="green" 
            icon={PlusCircle} 
            active={filter === RowStatus.ADDED} 
            onClick={() => setFilter(RowStatus.ADDED)} 
          />
          <StatCard 
            label="削除" 
            value={stats.removed} 
            color="red" 
            icon={MinusCircle} 
            active={filter === RowStatus.REMOVED} 
            onClick={() => setFilter(RowStatus.REMOVED)} 
          />
          <StatCard 
            label="変更" 
            value={stats.modified} 
            color="yellow" 
            icon={AlertTriangle} 
            active={filter === RowStatus.MODIFIED} 
            onClick={() => setFilter(RowStatus.MODIFIED)} 
          />
        </div>

        <div>
          <input
            type="text"
            placeholder="結果を検索..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full md:w-1/3 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
          />
        </div>

        {(stats.identicalRowsOmitted || stats.resultTruncated) && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {stats.identicalRowsOmitted && (
              <p>巨大CSV対応のため、一致行（IDENTICAL）はメモリ節約のため保持せず件数のみ集計しています。</p>
            )}
            {stats.resultTruncated && (
              <p>表示件数が上限に達したため、一部の差分行は表示を省略しています（統計値は全件集計済み）。</p>
            )}
          </div>
        )}
      </div>

      {/* Table - Scrollable Area */}
      <div className="flex-1 overflow-hidden border border-slate-200 rounded-xl bg-white shadow-sm flex flex-col relative">
        <div className="absolute inset-0 overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="p-3 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200 w-24 bg-slate-50">ステータス</th>
                {allHeaders.map(h => (
                  <th key={h} className={clsx(
                    "p-3 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200 min-w-[150px]",
                    config.keyColumns.includes(h) ? "bg-blue-50 text-blue-700 border-blue-100" : "bg-slate-50"
                  )}>
                    <div className="flex items-center gap-1">
                      {h}
                      {config.keyColumns.includes(h) && <span className="text-[10px] bg-blue-200 text-blue-800 px-1 rounded">キー</span>}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDiffs.length > 0 ? (
                filteredDiffs.map((diff) => (
                  <tr key={diff.id} className={getRowStyle(diff.status)}>
                    <td className="p-3 whitespace-nowrap">
                      <span className={clsx(
                        "inline-flex items-center px-2 py-1 rounded-full text-xs font-medium",
                        diff.status === RowStatus.ADDED && "bg-green-100 text-green-800",
                        diff.status === RowStatus.REMOVED && "bg-red-100 text-red-800",
                        diff.status === RowStatus.MODIFIED && "bg-yellow-100 text-yellow-800",
                        diff.status === RowStatus.IDENTICAL && "bg-slate-100 text-slate-600",
                      )}>
                        {STATUS_LABELS[diff.status]}
                      </span>
                    </td>
                    {allHeaders.map(header => (
                      <td key={`${diff.id}-${header}`} className="p-3 text-sm border-l border-slate-100/50">
                        {renderCell(diff, header)}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={allHeaders.length + 1} className="p-12 text-center text-slate-500">
                    条件に一致する行はありません。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};