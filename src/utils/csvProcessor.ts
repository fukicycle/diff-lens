import Papa from 'papaparse';
import { CsvRow, ParsedFile, ComparisonConfig, DiffRow, RowStatus, CellChange, ComparisonStats } from '../types';
import { appendDiffRows, createComparisonSession } from './diffStore';

export const parseCsv = (file: File): Promise<ParsedFile> => {
  return new Promise((resolve, reject) => {
    let rowCount = 0;
    let headers: string[] = [];

    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
      step: (results) => {
        const row = results.data as CsvRow;
        if (!headers.length) {
          headers = results.meta.fields || [];
        }

        const hasAnyValue = Object.values(row).some((val) => (val || '').trim() !== '');
        if (hasAnyValue) {
          rowCount++;
        }
      },
      complete: (results) => {
        if (results.errors.length > 0) {
          console.warn("CSV Parsing warnings:", results.errors);
        }
        resolve({
          name: file.name,
          file,
          rowCount,
          headers: headers.length > 0 ? headers : (results.meta.fields || []),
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

const normalize = (value: string | undefined): string => (value || '').trim();

const parseCsvByStep = (
  file: File,
  onRow: (row: CsvRow, rowIndex: number) => void | Promise<void>,
): Promise<void> => {
  return new Promise((resolve, reject) => {
    let rowIndex = 0;
    let processed = 0;
    const UI_YIELD_EVERY = 2000;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
      step: (results, parser) => {
        const row = results.data as CsvRow;
        const hasAnyValue = Object.values(row).some((val) => (val || '').trim() !== '');
        if (!hasAnyValue) {
          return;
        }

        const currentIndex = rowIndex++;
        const afterRow = () => {
          processed++;
          if (processed % UI_YIELD_EVERY === 0) {
            parser.pause();
            setTimeout(() => parser.resume(), 0);
          }
        };

        try {
          const maybePromise = onRow(row, currentIndex);
          if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
            parser.pause();
            (maybePromise as Promise<void>)
              .then(() => {
                afterRow();
                parser.resume();
              })
              .catch((error) => {
                parser.abort();
                reject(error);
              });
            return;
          }

          afterRow();
        } catch (error) {
          parser.abort();
          reject(error);
        }
      },
      complete: () => resolve(),
      error: (error) => reject(error),
    });
  });
};

export const compareCsvData = async (
  file1: ParsedFile, // Base / Old
  file2: ParsedFile, // Target / New
  config: ComparisonConfig,
  onProgress: (progress: number, message: string) => void
): Promise<{ sessionId: string; stats: ComparisonStats }> => {
  const { keyColumns, compareColumns, fuzzyNumberMatch } = config;
  const sessionId = createComparisonSession();

  const FLUSH_SIZE = 1000;
  let pendingRows: DiffRow[] = [];
  let flushChain: Promise<void> = Promise.resolve();
  const flushPendingRows = async () => {
    if (!pendingRows.length) {
      return;
    }
    const rowsToFlush = pendingRows;
    pendingRows = [];

    flushChain = flushChain.then(() => appendDiffRows(sessionId, rowsToFlush));
    await flushChain;
  };

  const file1Map = new Map<string, string[][]>();
  const totalOperations = Math.max(1, file1.rowCount + file2.rowCount);
  let processedOps = 0;
  const pushDiff = (diff: DiffRow) => {
    pendingRows.push(diff);
  };

  const buildDisplayRow = (
    key: string,
    compareValues: string[]
  ): CsvRow => {
    const row: CsvRow = {};
    const keyValues = key.split('::');
    keyColumns.forEach((col, index) => {
      row[col] = keyValues[index] || '';
    });
    compareColumns.forEach((col, index) => {
      row[col] = compareValues[index] || '';
    });
    return row;
  };

  onProgress(0, '元ファイルを逐次インデックス中...');
  await parseCsvByStep(file1.file, (row, rowIndex) => {
    const key = generateRowKey(row, keyColumns);
    const compareValues = compareColumns.map((col) => normalize(row[col]));
    const bucket = file1Map.get(key);
    if (bucket) {
      bucket.push(compareValues);
    } else {
      file1Map.set(key, [compareValues]);
    }

    processedOps++;
    if (rowIndex % 2000 === 0) {
      const progress = Math.round((processedOps / totalOperations) * 100);
      onProgress(Math.min(45, progress), `元ファイルをインデックス中 (${processedOps}/${file1.rowCount})...`);
    }
  });

  let identicalCount = 0;
  let addedCount = 0;
  let modifiedCount = 0;

  onProgress(46, '比較先ファイルを逐次比較中...');
  await parseCsvByStep(file2.file, (row2, rowIndex) => {
    const key = generateRowKey(row2, keyColumns);
    const bucket = file1Map.get(key);
    const row2CompareValues = compareColumns.map((col) => normalize(row2[col]));
    const uniqueId = `${key}_${rowIndex}_${Math.random().toString(36).slice(2, 7)}`;

    if (!bucket || bucket.length === 0) {
      addedCount++;
      pushDiff({
        id: uniqueId,
        status: RowStatus.ADDED,
        data: row2,
      });
    } else {
      let exactMatchIndex = -1;
      for (let index = 0; index < bucket.length; index++) {
        const candidate = bucket[index];
        const isExact = compareColumns.every((_, colIndex) =>
          areValuesEqual(candidate[colIndex], row2CompareValues[colIndex], fuzzyNumberMatch)
        );
        if (isExact) {
          exactMatchIndex = index;
          break;
        }
      }

      if (exactMatchIndex >= 0) {
        bucket.splice(exactMatchIndex, 1);
        identicalCount++;
        pushDiff({
          id: uniqueId,
          status: RowStatus.IDENTICAL,
          data: row2,
        });
      } else {
        const oldValues = bucket.pop() || [];
        const changes: CellChange[] = compareColumns
          .map((column, colIndex) => ({
            column,
            oldValue: oldValues[colIndex] || '',
            newValue: row2CompareValues[colIndex] || '',
          }))
          .filter((change) => !areValuesEqual(change.oldValue, change.newValue, fuzzyNumberMatch));

        modifiedCount++;
        pushDiff({
          id: uniqueId,
          status: RowStatus.MODIFIED,
          data: row2,
          changes,
        });
      }

      if (bucket.length === 0) {
        file1Map.delete(key);
      }
    }

    processedOps++;
    if (pendingRows.length >= FLUSH_SIZE) {
      return flushPendingRows();
    }
    if (rowIndex % 2000 === 0) {
      const progress = Math.round((processedOps / totalOperations) * 100);
      onProgress(Math.min(90, progress), `比較中 (${Math.min(rowIndex + 1, file2.rowCount)}/${file2.rowCount})...`);
    }
  });

  onProgress(91, '削除行を集計中...');
  let removedCount = 0;
  let removedLoopCounter = 0;
  for (const [key, rows] of file1Map) {
    for (let i = 0; i < rows.length; i++) {
      removedCount++;
      pushDiff({
        id: `${key}_removed_${i}_${Math.random().toString(36).slice(2, 7)}`,
        status: RowStatus.REMOVED,
        data: buildDisplayRow(key, rows[i]),
      });

      if (pendingRows.length >= FLUSH_SIZE) {
        await flushPendingRows();
      }
    }

    removedLoopCounter++;
    if (removedLoopCounter % 1000 === 0) {
      onProgress(95, '削除行を集計中...');
    }
  }

  const total = identicalCount + addedCount + modifiedCount + removedCount;

  const stats: ComparisonStats = {
    total,
    identical: identicalCount,
    added: addedCount,
    removed: removedCount,
    modified: modifiedCount,
  };

  await flushPendingRows();
  await flushChain;

  onProgress(100, '完了！');
  return { sessionId, stats };
};