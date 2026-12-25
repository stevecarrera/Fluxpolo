// Offline queue management using IndexedDB
import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { sortByQueuedAt } from '@/lib/offlineMerge';

/** Queue ids are UUID strings; items queued by older versions keep numeric ids. */
export type PendingId = string | number;

interface OfflineQueueDB extends DBSchema {
  'pending-stats': {
    key: PendingId;
    value: {
      id: PendingId;
      gameId: string;
      periodId: string | null;
      playerId: string;
      statType: string;
      gameClockSeconds: number | null;
      value: any;
      timestamp: number;
    };
  };
  'pending-timeouts': {
    key: PendingId;
    value: {
      id: PendingId;
      gameId: string;
      periodId: string;
      teamType: 'team' | 'opponent';
      timeoutType: 'full' | 'thirty_second';
      gameClockSeconds: number;
      timestamp: number;
    };
  };
  'cached-players': {
    key: string;
    value: {
      id: string;
      team_id: string;
      jersey_number: string;
      first_name: string | null;
      last_name: string | null;
      is_goalie: boolean;
      active: boolean;
      timestamp: number;
    };
  };
  'cached-game': {
    key: string;
    value: {
      id: string;
      team_id: string;
      opponent: string;
      date: string;
      location: string | null;
      game_type: string;
      status: string;
      timestamp: number;
    };
  };
  'cached-team': {
    key: string;
    value: {
      userId: string;
      id: string;
      name: string;
      season: string;
      level: string;
      isOwner: boolean;
      timestamp: number;
    };
  };
  'offline-locked-game': {
    key: string; // 'locked'
    value: {
      key: string; // 'locked'
      gameId: string;
      teamId: string;
      gameName: string;
      timestamp: number;
    };
  };
  'cached-periods': {
    key: string; // gameId
    value: {
      gameId: string;
      periods: Array<{
        id: string;
        game_id: string;
        period_number: number;
        created_at: string;
      }>;
      timestamp: number;
    };
  };
  'cached-stat-events': {
    key: string; // gameId
    value: {
      gameId: string;
      events: Array<any>;
      timestamp: number;
    };
  };
  'cached-timeouts': {
    key: string; // gameId
    value: {
      gameId: string;
      timeouts: Array<any>;
      timestamp: number;
    };
  };
  'pending-periods': {
    key: string; // temp period id
    value: {
      id: string;
      gameId: string;
      periodNumber: number;
      timestamp: number;
    };
  };
}

export type PendingStat = OfflineQueueDB['pending-stats']['value'];
export type PendingTimeout = OfflineQueueDB['pending-timeouts']['value'];
export type PendingPeriod = OfflineQueueDB['pending-periods']['value'];

let fallbackIdCounter = 0;

/**
 * Collision-free id for offline queue items. Uses crypto.randomUUID(), with
 * fallbacks for browsers or contexts where it is unavailable.
 */
export function generateOfflineId(): string {
  const c: Crypto | undefined = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  if (c && typeof c.getRandomValues === 'function') {
    const bytes = c.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
    return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`;
  }
  fallbackIdCounter += 1;
  const rand = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  return `${Date.now().toString(36)}-${fallbackIdCounter.toString(36)}-${rand()}-${rand()}`;
}

/**
 * Queue ids travel through the UI as strings. Legacy items were stored under
 * numeric keys, so only pure-digit strings are converted back to numbers;
 * UUID ids are left untouched.
 */
export function normalizePendingId(id: PendingId): PendingId {
  if (typeof id === 'string' && /^\d+$/.test(id)) return Number(id);
  return id;
}

let db: IDBPDatabase<OfflineQueueDB> | null = null;

export async function initOfflineDB() {
  if (db) return db;
  
  db = await openDB<OfflineQueueDB>('waterpolo-stats', 7, {
    upgrade(db, oldVersion) {
      if (!db.objectStoreNames.contains('pending-stats')) {
        db.createObjectStore('pending-stats', { keyPath: 'id', autoIncrement: true });
      }
      if (oldVersion < 2 && !db.objectStoreNames.contains('pending-timeouts')) {
        db.createObjectStore('pending-timeouts', { keyPath: 'id', autoIncrement: true });
      }
      if (oldVersion < 3) {
        if (!db.objectStoreNames.contains('cached-players')) {
          db.createObjectStore('cached-players', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cached-game')) {
          db.createObjectStore('cached-game', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cached-team')) {
          db.createObjectStore('cached-team', { keyPath: 'userId' });
        }
      }
      if (oldVersion < 4) {
        // Recreate cached-team with userId as keyPath instead of id
        if (db.objectStoreNames.contains('cached-team')) {
          db.deleteObjectStore('cached-team');
        }
        db.createObjectStore('cached-team', { keyPath: 'userId' });
      }
      if (oldVersion < 5) {
        if (!db.objectStoreNames.contains('offline-locked-game')) {
          db.createObjectStore('offline-locked-game', { keyPath: 'key' });
        }
      }
      if (oldVersion < 6) {
        if (!db.objectStoreNames.contains('cached-periods')) {
          db.createObjectStore('cached-periods', { keyPath: 'gameId' });
        }
      }
      // v7 only adds stores; every existing store and queued item is kept.
      if (oldVersion < 7) {
        if (!db.objectStoreNames.contains('cached-stat-events')) {
          db.createObjectStore('cached-stat-events', { keyPath: 'gameId' });
        }
        if (!db.objectStoreNames.contains('cached-timeouts')) {
          db.createObjectStore('cached-timeouts', { keyPath: 'gameId' });
        }
        if (!db.objectStoreNames.contains('pending-periods')) {
          db.createObjectStore('pending-periods', { keyPath: 'id' });
        }
      }
    },
    blocking() {
      // A newer version of the app wants to upgrade: let it.
      db?.close();
      db = null;
    },
    terminated() {
      db = null;
    },
  });
  
  return db;
}

export async function queueStatEvent(event: Omit<OfflineQueueDB['pending-stats']['value'], 'id' | 'timestamp'>) {
  const database = await initOfflineDB();
  // Generate a stable id/timestamp used as an idempotency key so sync can
  // dedup precisely against already-inserted rows without dropping legitimate
  // back-to-back events that happen to share the same game clock second.
  const id = generateOfflineId();
  const offlineUid = `off_${id}`;
  const valueWithUid =
    event.value && typeof event.value === 'object'
      ? { ...event.value, __offline_uid: offlineUid }
      : { __offline_uid: offlineUid };
  await database.add('pending-stats', {
    ...event,
    value: valueWithUid,
    id,
    timestamp: Date.now(),
  });
  return id;
}

export async function getPendingStats() {
  const database = await initOfflineDB();
  // Recording order, not key order: ids are random UUIDs
  return sortByQueuedAt(await database.getAll('pending-stats'));
}

export async function clearPendingStat(id: PendingId) {
  const database = await initOfflineDB();
  await database.delete('pending-stats', normalizePendingId(id));
}

export async function clearAllPendingStats() {
  const database = await initOfflineDB();
  const tx = database.transaction('pending-stats', 'readwrite');
  await tx.store.clear();
  await tx.done;
}

// Timeout queue functions
export async function queueTimeoutEvent(event: Omit<OfflineQueueDB['pending-timeouts']['value'], 'id' | 'timestamp'>) {
  const database = await initOfflineDB();
  const id = generateOfflineId();
  await database.add('pending-timeouts', {
    ...event,
    id,
    timestamp: Date.now(),
  });
  return id;
}

export async function getPendingTimeouts() {
  const database = await initOfflineDB();
  return sortByQueuedAt(await database.getAll('pending-timeouts'));
}

export async function clearPendingTimeout(id: PendingId) {
  const database = await initOfflineDB();
  await database.delete('pending-timeouts', normalizePendingId(id));
}

export async function clearAllPendingTimeouts() {
  const database = await initOfflineDB();
  const tx = database.transaction('pending-timeouts', 'readwrite');
  await tx.store.clear();
  await tx.done;
}

// Player cache functions
export async function cachePlayers(players: OfflineQueueDB['cached-players']['value'][]) {
  const database = await initOfflineDB();
  const tx = database.transaction('cached-players', 'readwrite');
  const timestamp = Date.now();
  
  for (const player of players) {
    await tx.store.put({ ...player, timestamp });
  }
  
  await tx.done;
}

// Flag cached players of a team that are no longer in the active roster, so a
// player deactivated after being cached is not offered for offline scoring.
export async function markCachedPlayersInactive(teamId: string, activePlayerIds: string[]) {
  const database = await initOfflineDB();
  const active = new Set(activePlayerIds);
  const tx = database.transaction('cached-players', 'readwrite');
  const cached = await tx.store.getAll();

  for (const player of cached) {
    if (player.team_id === teamId && !active.has(player.id) && player.active !== false) {
      await tx.store.put({ ...player, active: false });
    }
  }

  await tx.done;
}

export async function getCachedPlayers(teamId?: string) {
  const database = await initOfflineDB();
  const allPlayers = await database.getAll('cached-players');
  
  // If teamId provided, filter by it; otherwise return all players
  return teamId ? allPlayers.filter(p => p.team_id === teamId) : allPlayers;
}

// Game cache functions
export async function cacheGame(game: OfflineQueueDB['cached-game']['value']) {
  const database = await initOfflineDB();
  await database.put('cached-game', {
    ...game,
    timestamp: Date.now(),
  });
}

export async function getCachedGame(gameId: string) {
  const database = await initOfflineDB();
  return database.get('cached-game', gameId);
}

// Team cache functions
export async function cacheTeam(teamData: { userId: string; id: string; name: string; season: string; level: string; isOwner: boolean }) {
  const database = await initOfflineDB();
  await database.put('cached-team', {
    ...teamData,
    timestamp: Date.now(),
  });
}

export async function getCachedTeam(userId: string) {
  const database = await initOfflineDB();
  return database.get('cached-team', userId);
}

export async function clearTeamCache(userId: string) {
  const database = await initOfflineDB();
  await database.delete('cached-team', userId);
}

export async function clearAllCache(userId: string) {
  const database = await initOfflineDB();
  const tx = database.transaction(['cached-team', 'cached-players', 'cached-game', 'offline-locked-game', 'cached-periods', 'cached-stat-events', 'cached-timeouts'], 'readwrite');
  
  // Clear team cache
  await tx.objectStore('cached-team').delete(userId);
  
  // Clear all other caches
  await tx.objectStore('cached-players').clear();
  await tx.objectStore('cached-game').clear();
  await tx.objectStore('offline-locked-game').clear();
  await tx.objectStore('cached-periods').clear();
  await tx.objectStore('cached-stat-events').clear();
  await tx.objectStore('cached-timeouts').clear();
  
  await tx.done;
}

// Locked offline game functions
export async function setLockedOfflineGame(gameId: string, teamId: string, gameName: string) {
  const database = await initOfflineDB();
  await database.put('offline-locked-game', {
    key: 'locked',
    gameId,
    teamId,
    gameName,
    timestamp: Date.now(),
  });
}

export async function getLockedOfflineGame() {
  const database = await initOfflineDB();
  return database.get('offline-locked-game', 'locked');
}

export async function clearLockedOfflineGame() {
  const database = await initOfflineDB();
  await database.delete('offline-locked-game', 'locked');
}

// Period cache functions
export async function cachePeriods(gameId: string, periods: Array<any>) {
  const database = await initOfflineDB();
  await database.put('cached-periods', {
    gameId,
    periods,
    timestamp: Date.now(),
  });
}

export async function getCachedPeriods(gameId: string) {
  const database = await initOfflineDB();
  const cached = await database.get('cached-periods', gameId);
  return cached?.periods || [];
}

// Synced stat event cache (per game) so scores, log and stats stay complete offline
export async function cacheStatEvents(gameId: string, events: Array<any>) {
  const database = await initOfflineDB();
  await database.put('cached-stat-events', { gameId, events, timestamp: Date.now() });
}

export async function getCachedStatEvents(gameId: string): Promise<any[]> {
  const database = await initOfflineDB();
  const cached = await database.get('cached-stat-events', gameId);
  return cached?.events || [];
}

// Synced timeout cache (per game)
export async function cacheTimeouts(gameId: string, timeouts: Array<any>) {
  const database = await initOfflineDB();
  await database.put('cached-timeouts', { gameId, timeouts, timestamp: Date.now() });
}

export async function getCachedTimeouts(gameId: string): Promise<any[]> {
  const database = await initOfflineDB();
  const cached = await database.get('cached-timeouts', gameId);
  return cached?.timeouts || [];
}

// Periods started offline, waiting to be created on the server
export async function queuePendingPeriod(period: Omit<PendingPeriod, 'timestamp'> & { timestamp?: number }) {
  const database = await initOfflineDB();
  await database.put('pending-periods', { ...period, timestamp: period.timestamp ?? Date.now() });
}

export async function getPendingPeriods(): Promise<PendingPeriod[]> {
  const database = await initOfflineDB();
  return database.getAll('pending-periods');
}

export async function clearPendingPeriod(id: string) {
  const database = await initOfflineDB();
  await database.delete('pending-periods', id);
}

export async function clearAllPendingPeriods() {
  const database = await initOfflineDB();
  const tx = database.transaction('pending-periods', 'readwrite');
  await tx.store.clear();
  await tx.done;
}

/**
 * Point every queued stat and timeout recorded against a temporary offline
 * period at the real period id. Returns how many queued items were updated.
 */
export async function remapPendingPeriodId(tempId: string, realId: string) {
  const database = await initOfflineDB();
  const tx = database.transaction(['pending-stats', 'pending-timeouts'], 'readwrite');
  let updated = 0;

  const statStore = tx.objectStore('pending-stats');
  for (const stat of await statStore.getAll()) {
    if (stat.periodId === tempId) {
      await statStore.put({ ...stat, periodId: realId });
      updated++;
    }
  }

  const timeoutStore = tx.objectStore('pending-timeouts');
  for (const timeout of await timeoutStore.getAll()) {
    if (timeout.periodId === tempId) {
      await timeoutStore.put({ ...timeout, periodId: realId });
      updated++;
    }
  }

  await tx.done;
  return updated;
}

// Temp period ids that were already resolved, kept so an item queued against a
// temp id just after its period synced can still be pointed at the real one.
const RESOLVED_PERIODS_KEY = 'resolvedOfflinePeriods';

export function getResolvedOfflinePeriods(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(RESOLVED_PERIODS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function rememberResolvedOfflinePeriod(tempId: string, realId: string) {
  try {
    const entries = Object.entries({ ...getResolvedOfflinePeriods(), [tempId]: realId }).slice(-50);
    localStorage.setItem(RESOLVED_PERIODS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Storage unavailable: the period itself is still resolved.
  }
}
