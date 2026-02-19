import React, { useEffect, useState } from 'react';
import { DiffRow, RowStatus, ComparisonStats, ComparisonConfig } from '../types';
import { Button } from './ui/Button';
import { countDiffRows, exportSessionToCsv, queryDiffRows } from '../utils/diffStore';
import { Download, Filter, ArrowLeft, CheckCircle2, PlusCircle, MinusCircle, AlertTriangle } from 'lucide-react';
import { clsx } from 'clsx';

interface ComparisonResultProps {
  sessionId: string;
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

const EXPORT_OPTIONS: Array<{ value: RowStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: '全件' },
  { value: RowStatus.IDENTICAL, label: '一致のみ' },
  { value: RowStatus.ADDED, label: '追加のみ' },
  { value: RowStatus.REMOVED, label: '削除のみ' },
  { value: RowStatus.MODIFIED, label: '変更のみ' },
];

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

export const ComparisonResult: React.FC<ComparisonResultProps> = ({ sessionId, stats, config, allHeaders, onReset }) => {
  const [filter, setFilter] = useState<RowStatus | 'ALL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [rows, setRows] = useState<DiffRow[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(500);
  const [hasMore, setHasMore] = useState(false);
  const [totalMatched, setTotalMatched] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportFilter, setExportFilter] = useState<RowStatus | 'ALL'>('ALL');

  const totalPages = Math.max(1, Math.ceil(totalMatched / pageSize));

  const loadRows = async (page: number, size: number) => {
    setIsLoading(true);
    try {
      const offset = (page - 1) * size;
      const result = await queryDiffRows({
        sessionId,
        filter,
        searchTerm,
        offset,
        limit: size,
      });

      setRows(result.rows);
      setHasMore(result.hasMore);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadRows(currentPage, pageSize);
  }, [sessionId, filter, searchTerm, currentPage, pageSize]);

  useEffect(() => {
    const loadCount = async () => {
      const count = await countDiffRows({
        sessionId,
        filter,
        searchTerm,
      });
      setTotalMatched(count);
      const maxPage = Math.max(1, Math.ceil(count / pageSize));
      if (currentPage > maxPage) {
        setCurrentPage(maxPage);
      }
    };

    void loadCount();
  }, [sessionId, filter, searchTerm, pageSize, currentPage]);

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
            <p className="text-slate-500 text-sm">全 {stats.total} 行（条件一致 {totalMatched} 行）</p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onReset} className="gap-2">
              <ArrowLeft className="w-4 h-4" /> 新しい比較
            </Button>
            <select
              value={exportFilter}
              onChange={(e) => setExportFilter(e.target.value as RowStatus | 'ALL')}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
            >
              {EXPORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <Button
              onClick={async () => {
                setIsExporting(true);
                try {
                  await exportSessionToCsv(sessionId, allHeaders, config, exportFilter);
                } finally {
                  setIsExporting(false);
                }
              }}
              className="gap-2"
              disabled={isExporting}
            >
              <Download className="w-4 h-4" /> {isExporting ? 'エクスポート中...' : 'CSVエクスポート'}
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
            onClick={() => {
              setFilter('ALL');
              setCurrentPage(1);
            }} 
          />
          <StatCard 
            label="一致" 
            value={stats.identical} 
            color="slate" 
            icon={CheckCircle2} 
            active={filter === RowStatus.IDENTICAL} 
            onClick={() => {
              setFilter(RowStatus.IDENTICAL);
              setCurrentPage(1);
            }} 
          />
          <StatCard 
            label="追加" 
            value={stats.added} 
            color="green" 
            icon={PlusCircle} 
            active={filter === RowStatus.ADDED} 
            onClick={() => {
              setFilter(RowStatus.ADDED);
              setCurrentPage(1);
            }} 
          />
          <StatCard 
            label="削除" 
            value={stats.removed} 
            color="red" 
            icon={MinusCircle} 
            active={filter === RowStatus.REMOVED} 
            onClick={() => {
              setFilter(RowStatus.REMOVED);
              setCurrentPage(1);
            }} 
          />
          <StatCard 
            label="変更" 
            value={stats.modified} 
            color="yellow" 
            icon={AlertTriangle} 
            active={filter === RowStatus.MODIFIED} 
            onClick={() => {
              setFilter(RowStatus.MODIFIED);
              setCurrentPage(1);
            }} 
          />
        </div>

        <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <input
            type="text"
            placeholder="結果を検索..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full md:w-1/3 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
          />

          <div className="flex items-center gap-2 text-sm text-slate-600">
            <span>表示件数</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
            >
              <option value={100}>100件</option>
              <option value={500}>500件</option>
              <option value={1000}>1000件</option>
            </select>
          </div>
        </div>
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
              {rows.length > 0 ? (
                rows.map((diff) => (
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
                    {isLoading ? '読み込み中...' : '条件に一致する行はありません。'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="sticky bottom-0 bg-white/95 border-t border-slate-200 p-3 flex items-center justify-between">
            <span className="text-sm text-slate-600">ページ {currentPage} / {totalPages}</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => setCurrentPage(1)}
                disabled={isLoading || currentPage === 1}
              >
                最初
              </Button>
              <Button
                variant="outline"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={isLoading || currentPage === 1}
              >
                前へ
              </Button>
              <Button
                variant="outline"
                onClick={() => setCurrentPage((prev) => prev + 1)}
                disabled={isLoading || !hasMore || currentPage >= totalPages}
              >
                次へ
              </Button>
              <Button
                variant="outline"
                onClick={() => setCurrentPage(totalPages)}
                disabled={isLoading || currentPage >= totalPages}
              >
                最後
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};