import React, { useState } from 'react';
import { ParsedFile, ComparisonConfig } from '../types';
import { Button } from './ui/Button';
import { Settings, Check, AlertCircle, ArrowRight } from 'lucide-react';

interface ConfigPanelProps {
  file1: ParsedFile;
  file2: ParsedFile;
  onConfirm: (config: ComparisonConfig) => void;
  onBack: () => void;
}

export const ConfigPanel: React.FC<ConfigPanelProps> = ({ file1, file2, onConfirm, onBack }) => {
  // Get common headers
  const commonHeaders = React.useMemo(() => {
    const set2 = new Set(file2.headers);
    return file1.headers.filter(h => set2.has(h));
  }, [file1, file2]);

  const [keyColumns, setKeyColumns] = useState<string[]>(() => {
    if (commonHeaders.length > 0) return [commonHeaders[0]];
    return [];
  });
  
  const [compareColumns, setCompareColumns] = useState<string[]>(() => {
    if (commonHeaders.length > 0) return commonHeaders.slice(1);
    return [];
  });
  
  const [fuzzyMatch, setFuzzyMatch] = useState(true);

  const toggleKeyColumn = (col: string) => {
    setKeyColumns(prev => 
      prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col]
    );
    // If a column is a key, it shouldn't be a comparison target usually, but we allow flexibility
    // Optionally remove from compareColumns if added to keyColumns
    if (!keyColumns.includes(col)) {
        setCompareColumns(prev => prev.filter(c => c !== col));
    }
  };

  const toggleCompareColumn = (col: string) => {
    setCompareColumns(prev => 
      prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col]
    );
    // If added to compare, remove from key
    if (!compareColumns.includes(col)) {
        setKeyColumns(prev => prev.filter(c => c !== col));
    }
  };

  const handleConfirm = () => {
    onConfirm({
      keyColumns,
      compareColumns,
      fuzzyNumberMatch: fuzzyMatch
    });
  };

  const isValid = keyColumns.length > 0 && compareColumns.length > 0;

  return (
    <div className="max-w-4xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden my-8">
      <div className="p-6 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-5 h-5 text-primary" />
            比較設定
          </h2>
          <p className="text-sm text-slate-500 mt-1">行の一致基準と比較対象のカラムを設定してください。</p>
        </div>
        <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer bg-white px-3 py-2 rounded border border-slate-200 hover:bg-slate-50">
                <input 
                    type="checkbox" 
                    checked={fuzzyMatch} 
                    onChange={e => setFuzzyMatch(e.target.checked)}
                    className="rounded text-primary focus:ring-primary"
                />
                <span>数値の曖昧一致 (1.0 = 1)</span>
            </label>
        </div>
      </div>

      <div className="p-6 grid md:grid-cols-2 gap-8">
        {/* Key Selection */}
        <div>
          <div className="mb-4">
            <h3 className="font-semibold text-slate-900 mb-1">1. キーとなるカラム (行の特定)</h3>
            <p className="text-xs text-slate-500">行を一意に特定できるカラムを選択してください (例: ID, SKU, Email)。これらは行の照合に使用されます。</p>
          </div>
          <div className="bg-slate-50 rounded-lg border border-slate-200 max-h-[400px] overflow-y-auto p-2">
            {commonHeaders.map(col => (
              <label key={`key-${col}`} className={`flex items-center gap-3 p-2 rounded cursor-pointer transition-colors ${keyColumns.includes(col) ? 'bg-blue-100 text-blue-900' : 'hover:bg-slate-100'}`}>
                <input 
                  type="checkbox" 
                  checked={keyColumns.includes(col)}
                  onChange={() => toggleKeyColumn(col)}
                  className="rounded text-primary focus:ring-primary"
                />
                <span className="text-sm font-medium truncate" title={col}>{col}</span>
                {keyColumns.includes(col) && <Check className="w-4 h-4 ml-auto text-primary" />}
              </label>
            ))}
          </div>
        </div>

        {/* Comparison Selection */}
        <div>
          <div className="mb-4">
            <h3 className="font-semibold text-slate-900 mb-1">2. 比較するカラム</h3>
            <p className="text-xs text-slate-500">変更を検知したいカラムを選択してください。選択されなかったカラムは無視されます。</p>
          </div>
          <div className="bg-slate-50 rounded-lg border border-slate-200 max-h-[400px] overflow-y-auto p-2">
            <div className="flex gap-2 mb-2 px-2">
                <button onClick={() => setCompareColumns(commonHeaders.filter(h => !keyColumns.includes(h)))} className="text-xs text-primary hover:underline">すべて選択</button>
                <button onClick={() => setCompareColumns([])} className="text-xs text-slate-500 hover:underline">解除</button>
            </div>
            {commonHeaders.map(col => (
              <label key={`comp-${col}`} className={`flex items-center gap-3 p-2 rounded cursor-pointer transition-colors ${compareColumns.includes(col) ? 'bg-indigo-50 text-indigo-900' : 'hover:bg-slate-100'} ${keyColumns.includes(col) ? 'opacity-50' : ''}`}>
                <input 
                  type="checkbox" 
                  checked={compareColumns.includes(col)}
                  onChange={() => toggleCompareColumn(col)}
                  disabled={keyColumns.includes(col)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-sm font-medium truncate" title={col}>{col}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-between items-center">
        <Button variant="ghost" onClick={onBack}>戻る</Button>
        <div className="flex items-center gap-4">
            {!isValid && (
                <span className="text-sm text-amber-600 flex items-center gap-1">
                    <AlertCircle className="w-4 h-4" />
                    少なくとも1つのキーと比較カラムを選択してください
                </span>
            )}
            <Button onClick={handleConfirm} disabled={!isValid} className="gap-2">
                比較実行 <ArrowRight className="w-4 h-4" />
            </Button>
        </div>
      </div>
    </div>
  );
};