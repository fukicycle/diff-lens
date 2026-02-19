import React from 'react';
import { Upload, FileSpreadsheet, X,ScanSearch } from 'lucide-react';
import { ParsedFile } from '../types';
import { parseCsv } from '../utils/csvProcessor';
import { Button } from './ui/Button';

interface FileUploadProps {
  onFilesParsed: (file1: ParsedFile, file2: ParsedFile) => void;
}

export const FileUpload: React.FC<FileUploadProps> = ({ onFilesParsed }) => {
  const [file1, setFile1] = React.useState<ParsedFile | null>(null);
  const [file2, setFile2] = React.useState<ParsedFile | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, slot: 1 | 2) => {
    if (e.target.files && e.target.files[0]) {
      setLoading(true);
      setError(null);
      try {
        const parsed = await parseCsv(e.target.files[0]);
        if (slot === 1) setFile1(parsed);
        else setFile2(parsed);
      } catch (err) {
        setError("CSVファイルの解析に失敗しました。フォーマットを確認してください。");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleCompare = () => {
    if (file1 && file2) {
      // Basic validation: Check if headers match roughly
      const headers1 = new Set(file1.headers);
      const headers2 = new Set(file2.headers);
      
      // Check intersection size to see if they are somewhat compatible
      const intersection = new Set([...headers1].filter(x => headers2.has(x)));
      
      if (intersection.size === 0) {
        setError("ファイルのヘッダーが完全に異なります。比較可能なファイルか確認してください。");
        return;
      }

      onFilesParsed(file1, file2);
    }
  };

  const FileCard = ({ file, slot, onClear }: { file: ParsedFile | null, slot: 1 | 2, onClear: () => void }) => (
    <div className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-all ${file ? 'border-success bg-green-50' : 'border-slate-300 hover:border-primary hover:bg-blue-50'}`}>
      {file ? (
        <div className="relative w-full">
          <button onClick={onClear} className="absolute -top-4 -right-4 p-1 bg-white rounded-full shadow hover:bg-slate-100">
            <X className="w-4 h-4 text-slate-500" />
          </button>
          <FileSpreadsheet className="w-12 h-12 text-success mb-3 mx-auto" />
          <h3 className="font-semibold text-slate-900 truncate max-w-[200px] mx-auto">{file.name}</h3>
          <p className="text-sm text-slate-500">{file.data.length} 行</p>
          <p className="text-xs text-slate-400 mt-1">{file.headers.length} カラム</p>
        </div>
      ) : (
        <label className="cursor-pointer w-full h-full flex flex-col items-center justify-center">
          <Upload className="w-12 h-12 text-slate-400 mb-3" />
          <span className="font-medium text-slate-700">
            {slot === 1 ? "比較元ファイル (A) を選択" : "比較先ファイル (B) を選択"}
          </span>
          <span className="text-sm text-slate-500 mt-1">クリックしてCSVを選択</span>
          <input 
            type="file" 
            accept=".csv" 
            className="hidden" 
            onChange={(e) => handleFileChange(e, slot)} 
          />
        </label>
      )}
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto py-8">
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 text-primary rounded-2xl mb-4">
            <ScanSearch className="w-8 h-8" />
        </div>
        <h1 className="text-4xl font-extrabold text-slate-900 mb-3 tracking-tight">DiffLens</h1>
        <p className="text-lg text-slate-600 max-w-2xl mx-auto">
          2つのCSVファイルをアップロードして、行ごと・カラムごとの差異を瞬時に可視化。<br/>
          データの変更点をスマートに発見します。
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6 mb-8">
        <FileCard file={file1} slot={1} onClear={() => setFile1(null)} />
        <FileCard file={file2} slot={2} onClear={() => setFile2(null)} />
      </div>

      {error && (
        <div className="bg-red-50 text-red-600 p-4 rounded-lg mb-6 text-center text-sm flex items-center justify-center gap-2">
          <X className="w-4 h-4" />
          {error}
        </div>
      )}

      <div className="flex justify-center">
        <Button 
          size="lg" 
          disabled={!file1 || !file2 || loading}
          onClick={handleCompare}
          className="w-full md:w-auto min-w-[240px] h-12 text-base shadow-lg shadow-blue-200"
        >
          {loading ? "処理中..." : "次へ: 比較設定"}
        </Button>
      </div>
    </div>
  );
};