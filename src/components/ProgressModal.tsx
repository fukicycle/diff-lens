import React from 'react';
import { Loader2 } from 'lucide-react';

interface ProgressModalProps {
  isOpen: boolean;
  progress: number;
  message: string;
}

export const ProgressModal: React.FC<ProgressModalProps> = ({ isOpen, progress, message }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-[100]">
      <div className="bg-white rounded-xl shadow-2xl p-8 max-w-md w-full mx-4 border border-slate-100">
        <div className="flex flex-col items-center text-center">
          <div className="w-12 h-12 bg-blue-50 text-primary rounded-full flex items-center justify-center mb-4">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
          
          <h3 className="text-xl font-bold text-slate-900 mb-2">処理中...</h3>
          <p className="text-slate-500 text-sm mb-6">大規模なファイルの場合、時間がかかることがあります。</p>
          
          <div className="w-full bg-slate-100 rounded-full h-3 mb-3 overflow-hidden">
            <div 
              className="bg-primary h-full transition-all duration-300 ease-out rounded-full relative"
              style={{ width: `${progress}%` }}
            >
                <div className="absolute inset-0 bg-white/20 animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/30 to-transparent -skew-x-12"></div>
            </div>
          </div>
          
          <div className="flex justify-between items-center w-full text-xs font-medium">
            <span className="text-slate-600 truncate max-w-[70%]">{message}</span>
            <span className="text-primary">{progress}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};