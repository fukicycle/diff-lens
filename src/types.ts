export interface CsvRow {
  [key: string]: string;
}

export interface ParsedFile {
  name: string;
  file: File;
  rowCount: number;
  headers: string[];
}

export enum RowStatus {
  IDENTICAL = 'IDENTICAL',
  ADDED = 'ADDED',
  REMOVED = 'REMOVED',
  MODIFIED = 'MODIFIED',
}

export interface CellChange {
  column: string;
  oldValue: string;
  newValue: string;
}

export interface DiffRow {
  id: string; // Generated key based on selected key columns
  status: RowStatus;
  data: CsvRow; // The row data (New data for Added/Modified, Old data for Removed)
  changes?: CellChange[]; // Only for MODIFIED rows
}

export interface ComparisonConfig {
  keyColumns: string[];
  compareColumns: string[];
  fuzzyNumberMatch: boolean;
}

export interface ComparisonStats {
  total: number;
  identical: number;
  added: number;
  removed: number;
  modified: number;
}

export interface ComparisonResultData {
  sessionId: string;
  stats: ComparisonStats;
  config: ComparisonConfig;
  allHeaders: string[];
  file1Name: string;
  file2Name: string;
  createdAt: number;
}

export type ComparisonSessionMeta = ComparisonResultData;

export type AppStep = 'UPLOAD' | 'CONFIG' | 'RESULT';