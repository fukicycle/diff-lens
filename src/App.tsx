import React, { useEffect, useState } from 'react';
import { FileUpload } from './components/FileUpload';
import { ConfigPanel } from './components/ConfigPanel';
import { ComparisonResult } from './components/ComparisonResult';
import { ProgressModal } from './components/ProgressModal';
import { ParsedFile, ComparisonConfig, ComparisonResultData, ComparisonSessionMeta, AppStep } from './types';
import { compareCsvData } from './utils/csvProcessor';
import { deleteSession, listSessionMetas, saveSessionMeta } from './utils/diffStore';
import { ScanSearch } from 'lucide-react';
import { SessionHistory } from './components/SessionHistory';

const App: React.FC = () => {
  const [step, setStep] = useState<AppStep>('UPLOAD');
  const [file1, setFile1] = useState<ParsedFile | null>(null);
  const [file2, setFile2] = useState<ParsedFile | null>(null);
  const [results, setResults] = useState<ComparisonResultData | null>(null);
  const [sessions, setSessions] = useState<ComparisonSessionMeta[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  
  // Progress State
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState('');

  const loadSessionHistory = async () => {
    setIsHistoryLoading(true);
    try {
      const history = await listSessionMetas(50);
      setSessions(history);
    } catch (error) {
      console.error('Failed to load session history:', error);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  useEffect(() => {
    void loadSessionHistory();
  }, []);

  const handleFilesParsed = (f1: ParsedFile, f2: ParsedFile) => {
    setFile1(f1);
    setFile2(f2);
    setStep('CONFIG');
  };

  const handleConfigConfirmed = async (cfg: ComparisonConfig) => {
    if (!file1 || !file2) return;
    
    setIsProcessing(true);
    setProgress(0);
    setProgressMessage('準備中...');
    
    try {
      // Use setTimeout to allow the UI to render the modal before starting the heavy task
      // although compareCsvData is async, the initial call is sync until first await.
      await new Promise(r => setTimeout(r, 100));

      const result = await compareCsvData(file1, file2, cfg, (prog, msg) => {
        setProgress(prog);
        setProgressMessage(msg);
      });

      const sessionMeta: ComparisonResultData = {
        sessionId: result.sessionId,
        stats: result.stats,
        config: cfg,
        allHeaders: file1.headers,
        file1Name: file1.name,
        file2Name: file2.name,
        createdAt: Date.now(),
      };

      await saveSessionMeta(sessionMeta);
      
      setResults(sessionMeta);
      await loadSessionHistory();
      setStep('RESULT');
    } catch (error) {
      console.error("Comparison failed:", error);
      alert("比較中にエラーが発生しました。");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setStep('UPLOAD');
    setFile1(null);
    setFile2(null);
    setResults(null);
  };

  const handleOpenSession = (session: ComparisonSessionMeta) => {
    setResults(session);
    setStep('RESULT');
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await deleteSession(sessionId);
      if (results?.sessionId === sessionId) {
        handleReset();
      }
      await loadSessionHistory();
    } catch (error) {
      console.error('Failed to delete session:', error);
      alert('履歴の削除に失敗しました。');
    }
  };

  return (
    <div className="h-screen flex flex-col bg-slate-50 text-slate-900 font-sans overflow-hidden">
      <ProgressModal 
        isOpen={isProcessing} 
        progress={progress} 
        message={progressMessage} 
      />

      <header className="flex-none bg-white border-b border-slate-200 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={handleReset}>
            <div className="w-10 h-10 bg-gradient-to-br from-primary to-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-200">
              <ScanSearch className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-xl tracking-tight text-slate-900 leading-none">DiffLens</h1>
              <p className="text-[10px] text-slate-500 font-medium tracking-wider uppercase">CSV Comparison Tool</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm font-medium text-slate-500 hidden md:flex">
            <span className={`transition-colors ${step === 'UPLOAD' ? 'text-primary font-bold' : ''}`}>1. アップロード</span>
            <span className="text-slate-300">/</span>
            <span className={`transition-colors ${step === 'CONFIG' ? 'text-primary font-bold' : ''}`}>2. 設定</span>
            <span className="text-slate-300">/</span>
            <span className={`transition-colors ${step === 'RESULT' ? 'text-primary font-bold' : ''}`}>3. 結果</span>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-hidden relative flex flex-col w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {step === 'UPLOAD' && (
          <div className="flex-1 overflow-y-auto">
            <FileUpload onFilesParsed={handleFilesParsed} />
            <SessionHistory
              sessions={sessions}
              loading={isHistoryLoading}
              onOpen={handleOpenSession}
              onDelete={(sessionId) => void handleDeleteSession(sessionId)}
            />
          </div>
        )}

        {step === 'CONFIG' && file1 && file2 && (
          <div className="flex-1 overflow-y-auto">
            <ConfigPanel 
              file1={file1} 
              file2={file2} 
              onConfirm={handleConfigConfirmed}
              onBack={() => setStep('UPLOAD')}
            />
          </div>
        )}

        {step === 'RESULT' && results && (
          <ComparisonResult 
            sessionId={results.sessionId}
            stats={results.stats} 
            config={results.config}
            allHeaders={results.allHeaders}
            onReset={handleReset}
          />
        )}
      </main>
    </div>
  );
};

export default App;