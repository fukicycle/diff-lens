import Papa from 'papaparse';
import { CsvRow, ParsedFile, ComparisonConfig, DiffRow, RowStatus, CellChange, ComparisonStats } from '../types';

export const parseCsv = (file: File): Promise<ParsedFile> => {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
      complete: (results) => {
        if (results.errors.length > 0) {
          console.warn("CSV Parsing warnings:", results.errors);
        }
        // Filter out rows that are completely empty or just whitespace
        const data = (results.data as CsvRow[]).filter(row => 
          Object.values(row).some(val => val && val.trim() !== '')
        );
        resolve({
          name: file.name,
          data: data,
          headers: results.meta.fields || [],
        });
      },
      error: (error) => {
        reject(error);
      },
    });
  });
};

const generateRowKey = (row: CsvRow, keyColumns: string[]): string => {
  return keyColumns.map((col) => (row[col] || '').trim()).join('::');
};

const areValuesEqual = (val1: string | undefined, val2: string | undefined, fuzzyNumberMatch: boolean): boolean => {
  const v1 = (val1 || '').trim();
  const v2 = (val2 || '').trim();
  
  if (v1 === v2) return true;
  
  if (fuzzyNumberMatch) {
    // Prevent empty strings from being treated as 0
    if (v1 === '' || v2 === '') return false;

    const num1 = Number(v1);
    const num2 = Number(v2);
    
    // Check if both are valid numbers and equal
    if (!isNaN(num1) && !isNaN(num2)) {
      return num1 === num2;
    }
  }
  
  return false;
};

export const compareCsvData = async (
  file1: ParsedFile, // Base / Old
  file2: ParsedFile, // Target / New
  config: ComparisonConfig,
  onProgress: (progress: number, message: string) => void
): Promise<{ diffs: DiffRow[]; stats: ComparisonStats }> => {
  const { keyColumns, compareColumns, fuzzyNumberMatch } = config;
  
  const diffs: DiffRow[] = [];
  
  // Use a Map of Queues to handle duplicate keys (FIFO matching)
  // Key -> Array of rows
  const file1Map = new Map<string, CsvRow[]>();
  
  const totalOperations = file1.data.length + file2.data.length;
  const CHUNK_SIZE = 2000; // Yield every 2000 rows to keep UI responsive

  // Indexing File 1
  for (let i = 0; i < file1.data.length; i++) {
    const row = file1.data[i];
    const key = generateRowKey(row, keyColumns);
    if (!file1Map.has(key)) {
      file1Map.set(key, []);
    }
    file1Map.get(key)!.push(row);

    if (i % CHUNK_SIZE === 0) {
      const progress = Math.round((i / totalOperations) * 100);
      onProgress(Math.min(99, progress), `元ファイルをインデックス中 (${i}/${file1.data.length})...`);
      await new Promise(r => setTimeout(r, 0));
    }
  }

  // Reverse arrays to use pop() (O(1)) instead of shift() (O(N))
  file1Map.forEach((rows) => rows.reverse());

  // Iterate file 2 (Check for Added and Modified)
  for (let i = 0; i < file2.data.length; i++) {
    const row2 = file2.data[i];
    const key = generateRowKey(row2, keyColumns);
    const rows1 = file1Map.get(key);
    
    // Generate a unique ID for the diff row
    const uniqueId = `${key}_${i}_${Math.random().toString(36).substr(2, 5)}`;

    if (!rows1 || rows1.length === 0) {
      // Added
      diffs.push({
        id: uniqueId,
        status: RowStatus.ADDED,
        data: row2,
      });
    } else {
      // Match with the next available row from file 1 (FIFO)
      const row1 = rows1.pop()!; 

      // Check for modifications
      const changes: CellChange[] = [];
      
      compareColumns.forEach((col) => {
        const val1 = row1[col];
        const val2 = row2[col];
        
        if (!areValuesEqual(val1, val2, fuzzyNumberMatch)) {
          changes.push({
            column: col,
            oldValue: val1 || '',
            newValue: val2 || '',
          });
        }
      });

      if (changes.length > 0) {
        diffs.push({
          id: uniqueId,
          status: RowStatus.MODIFIED,
          data: row2,
          changes,
        });
      } else {
        diffs.push({
          id: uniqueId,
          status: RowStatus.IDENTICAL,
          data: row2,
        });
      }
    }

    if (i % CHUNK_SIZE === 0) {
      const currentOp = file1.data.length + i;
      const progress = Math.round((currentOp / totalOperations) * 100);
      onProgress(Math.min(99, progress), `行を比較中 (${i}/${file2.data.length})...`);
      await new Promise(r => setTimeout(r, 0));
    }
  }

  // Check for Removed (Keys in File 1 that were not matched/consumed)
  onProgress(99, '削除された行を確認中...');
  await new Promise(r => setTimeout(r, 0));

  let removedCheckCount = 0;
  for (const [key, rows] of file1Map) {
    rows.forEach((row1, index) => {
      diffs.push({
        id: `${key}_removed_${index}_${Math.random().toString(36).substr(2, 5)}`,
        status: RowStatus.REMOVED,
        data: row1,
      });
    });
    
    removedCheckCount++;
    if (removedCheckCount % CHUNK_SIZE === 0) {
      await new Promise(r => setTimeout(r, 0));
    }
  }

  // Calculate Stats
  const stats: ComparisonStats = {
    total: diffs.length,
    identical: diffs.filter(d => d.status === RowStatus.IDENTICAL).length,
    added: diffs.filter(d => d.status === RowStatus.ADDED).length,
    removed: diffs.filter(d => d.status === RowStatus.REMOVED).length,
    modified: diffs.filter(d => d.status === RowStatus.MODIFIED).length,
  };

  onProgress(100, '完了！');
  return { diffs, stats };
};

export const exportDiffToCsv = (diffs: DiffRow[], allHeaders: string[]) => {
  // Flatten the data for export
  const exportData = diffs.map(diff => {
    const row: any = {
      _STATUS: diff.status,
    };
    
    allHeaders.forEach(header => {
      if (diff.status === RowStatus.MODIFIED) {
        const change = diff.changes?.find(c => c.column === header);
        if (change) {
          row[header] = `${change.oldValue} -> ${change.newValue}`;
        } else {
          row[header] = diff.data[header];
        }
      } else {
        row[header] = diff.data[header];
      }
    });
    return row;
  });

  const csv = Papa.unparse(exportData);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', 'comparison_result.csv');
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};