import { CellChange, ComparisonConfig, ComparisonSessionMeta, DiffRow, RowStatus } from '../types';

const DB_NAME = 'csv-diff-master';
const DB_VERSION = 2;
const STORE_NAME = 'diffRows';
const SESSION_STORE_NAME = 'sessions';

interface StoredDiffRow {
  id?: number;
  sessionId: string;
  status: RowStatus;
  data: Record<string, string>;
  changes?: CellChange[];
  searchable: string;
}

interface StoredSessionMeta extends ComparisonSessionMeta {
  updatedAt: number;
}

interface QueryDiffRowsParams {
  sessionId: string;
  filter: RowStatus | 'ALL';
  searchTerm: string;
  offset: number;
  limit: number;
}

interface DiffFilterParams {
  sessionId: string;
  filter: RowStatus | 'ALL';
  searchTerm?: string;
}

const normalizeSearchable = (row: Omit<StoredDiffRow, 'searchable' | 'id' | 'sessionId'>): string => {
  const base = Object.values(row.data).join(' ');
  const changeText = (row.changes || [])
    .map((change) => `${change.column} ${change.oldValue} ${change.newValue}`)
    .join(' ');
  return `${row.status} ${base} ${changeText}`.toLowerCase();
};

const getDb = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        store.createIndex('sessionId', 'sessionId', { unique: false });
        store.createIndex('sessionId_status', ['sessionId', 'status'], { unique: false });
      }

      if (!db.objectStoreNames.contains(SESSION_STORE_NAME)) {
        const sessionStore = db.createObjectStore(SESSION_STORE_NAME, { keyPath: 'sessionId' });
        sessionStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
};

export const createComparisonSession = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
};

export const clearSessionRows = async (sessionId: string): Promise<void> => {
  const db = await getDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('sessionId');
    const range = IDBKeyRange.only(sessionId);

    index.openCursor(range).onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (!cursor) {
        return;
      }
      store.delete(cursor.primaryKey as IDBValidKey);
      cursor.continue();
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to clear IndexedDB session rows.'));
    tx.onabort = () => reject(tx.error || new Error('Failed to clear IndexedDB session rows.'));
  });

  db.close();
};

export const appendDiffRows = async (sessionId: string, rows: DiffRow[]): Promise<void> => {
  if (!rows.length) {
    return;
  }

  const db = await getDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    rows.forEach((row) => {
      const stored: StoredDiffRow = {
        sessionId,
        status: row.status,
        data: row.data,
        changes: row.changes,
        searchable: normalizeSearchable({
          status: row.status,
          data: row.data,
          changes: row.changes,
        }),
      };
      store.add(stored);
    });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to append diff rows to IndexedDB.'));
    tx.onabort = () => reject(tx.error || new Error('Failed to append diff rows to IndexedDB.'));
  });

  db.close();
};

export const saveSessionMeta = async (meta: ComparisonSessionMeta): Promise<void> => {
  const db = await getDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SESSION_STORE_NAME, 'readwrite');
    const store = tx.objectStore(SESSION_STORE_NAME);
    const payload: StoredSessionMeta = {
      ...meta,
      updatedAt: Date.now(),
    };
    store.put(payload);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save session metadata.'));
    tx.onabort = () => reject(tx.error || new Error('Failed to save session metadata.'));
  });

  db.close();
};

export const listSessionMetas = async (limit = 30): Promise<ComparisonSessionMeta[]> => {
  const db = await getDb();

  const sessions = await new Promise<ComparisonSessionMeta[]>((resolve, reject) => {
    const tx = db.transaction(SESSION_STORE_NAME, 'readonly');
    const store = tx.objectStore(SESSION_STORE_NAME);
    const index = store.index('updatedAt');
    const request = index.openCursor(null, 'prev');
    const rows: ComparisonSessionMeta[] = [];

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor || rows.length >= limit) {
        resolve(rows);
        return;
      }

      const value = cursor.value as StoredSessionMeta;
      rows.push({
        sessionId: value.sessionId,
        stats: value.stats,
        config: value.config,
        allHeaders: value.allHeaders,
        file1Name: value.file1Name,
        file2Name: value.file2Name,
        createdAt: value.createdAt,
      });
      cursor.continue();
    };

    request.onerror = () => reject(request.error || new Error('Failed to list session metadata.'));
  });

  db.close();
  return sessions;
};

export const getSessionMeta = async (sessionId: string): Promise<ComparisonSessionMeta | null> => {
  const db = await getDb();

  const result = await new Promise<ComparisonSessionMeta | null>((resolve, reject) => {
    const tx = db.transaction(SESSION_STORE_NAME, 'readonly');
    const store = tx.objectStore(SESSION_STORE_NAME);
    const request = store.get(sessionId);

    request.onsuccess = () => {
      const value = request.result as StoredSessionMeta | undefined;
      if (!value) {
        resolve(null);
        return;
      }
      resolve({
        sessionId: value.sessionId,
        stats: value.stats,
        config: value.config,
        allHeaders: value.allHeaders,
        file1Name: value.file1Name,
        file2Name: value.file2Name,
        createdAt: value.createdAt,
      });
    };

    request.onerror = () => reject(request.error || new Error('Failed to load session metadata.'));
  });

  db.close();
  return result;
};

export const deleteSession = async (sessionId: string): Promise<void> => {
  const db = await getDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, SESSION_STORE_NAME], 'readwrite');
    const rowStore = tx.objectStore(STORE_NAME);
    const rowIndex = rowStore.index('sessionId');
    const range = IDBKeyRange.only(sessionId);

    rowIndex.openCursor(range).onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (!cursor) {
        return;
      }
      rowStore.delete(cursor.primaryKey as IDBValidKey);
      cursor.continue();
    };

    const sessionStore = tx.objectStore(SESSION_STORE_NAME);
    sessionStore.delete(sessionId);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete session.'));
    tx.onabort = () => reject(tx.error || new Error('Failed to delete session.'));
  });

  db.close();
};

export const queryDiffRows = async ({
  sessionId,
  filter,
  searchTerm,
  offset,
  limit,
}: QueryDiffRowsParams): Promise<{ rows: DiffRow[]; hasMore: boolean }> => {
  const db = await getDb();
  const normalizedSearch = searchTerm.trim().toLowerCase();

  const result = await new Promise<{ rows: DiffRow[]; hasMore: boolean }>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);

    const source = filter === 'ALL' ? store.index('sessionId') : store.index('sessionId_status');
    const range = filter === 'ALL'
      ? IDBKeyRange.only(sessionId)
      : IDBKeyRange.only([sessionId, filter]);

    const request = source.openCursor(range);
    const rows: DiffRow[] = [];
    let matched = 0;

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve({ rows, hasMore: false });
        return;
      }

      const value = cursor.value as StoredDiffRow;
      const searchMatched = normalizedSearch === '' || value.searchable.includes(normalizedSearch);

      if (searchMatched) {
        if (matched >= offset && rows.length < limit + 1) {
          rows.push({
            id: String(value.id || ''),
            status: value.status,
            data: value.data,
            changes: value.changes,
          });
        }
        matched++;
      }

      if (rows.length >= limit + 1) {
        const sliced = rows.slice(0, limit);
        resolve({ rows: sliced, hasMore: true });
        return;
      }

      cursor.continue();
    };

    request.onerror = () => reject(request.error || new Error('Failed to query IndexedDB diff rows.'));
  });

  db.close();
  return result;
};

export const countDiffRows = async ({
  sessionId,
  filter,
  searchTerm = '',
}: DiffFilterParams): Promise<number> => {
  const db = await getDb();
  const normalizedSearch = searchTerm.trim().toLowerCase();

  const count = await new Promise<number>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const source = filter === 'ALL' ? store.index('sessionId') : store.index('sessionId_status');
    const range = filter === 'ALL'
      ? IDBKeyRange.only(sessionId)
      : IDBKeyRange.only([sessionId, filter]);

    const request = source.openCursor(range);
    let matched = 0;

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(matched);
        return;
      }

      const value = cursor.value as StoredDiffRow;
      const searchMatched = normalizedSearch === '' || value.searchable.includes(normalizedSearch);
      if (searchMatched) {
        matched++;
      }

      cursor.continue();
    };

    request.onerror = () => reject(request.error || new Error('Failed to count IndexedDB diff rows.'));
  });

  db.close();
  return count;
};

const escapeCsvValue = (value: string): string => {
  if (value.includes('"') || value.includes(',') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
};

export const exportSessionToCsv = async (
  sessionId: string,
  allHeaders: string[],
  _config: ComparisonConfig,
  filter: RowStatus | 'ALL' = 'ALL',
): Promise<void> => {
  const pageSize = 5000;
  let offset = 0;
  let hasMore = true;
  const csvParts: string[] = [];

  csvParts.push(['_STATUS', ...allHeaders].map(escapeCsvValue).join(',') + '\n');

  while (hasMore) {
    const { rows, hasMore: nextHasMore } = await queryDiffRows({
      sessionId,
      filter,
      searchTerm: '',
      offset,
      limit: pageSize,
    });

    for (const row of rows) {
      const changeMap = new Map((row.changes || []).map((change) => [change.column, change]));
      const values = [
        row.status,
        ...allHeaders.map((header) => {
          if (row.status === RowStatus.MODIFIED) {
            const change = changeMap.get(header);
            if (change) {
              return `${change.oldValue} -> ${change.newValue}`;
            }
          }
          return row.data[header] || '';
        }),
      ];
      csvParts.push(values.map((value) => escapeCsvValue(String(value))).join(',') + '\n');
    }

    offset += rows.length;
    hasMore = nextHasMore;
  }

  const blob = new Blob(csvParts, { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', 'comparison_result.csv');
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
