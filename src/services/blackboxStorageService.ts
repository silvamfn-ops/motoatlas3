import {
  PontoTelemetria,
  ViagemGravada,
  gerarConteudoGPX,
  resumirTelemetria,
} from './telemetryService';
import {
  arquivarFicheiroConfirmadoNoDrive,
  arquivarGpxNoDrive,
} from './googleDriveGpxService';

const DB_NAME = 'MotoAtlasBlackboxV3';
const DB_VERSION = 1;
const STORE_POINTS = 'blackbox_points';
const STORE_SESSIONS = 'blackbox_sessions';

export type SyncStatus = 'RECORDING' | 'PENDING_SYNC' | 'IN_FLIGHT' | 'SYNCED';

export interface SessaoCaixaNegra {
  sessionId: string;
  nomeBase: string;
  inicioMs: number;
  fimMs?: number;
  syncStatus: SyncStatus;
  syncStartedAt?: number | null;
  driveGpxId?: string;
  driveJsonId?: string;
  lastError?: string | null;
}

interface PontoIndexado extends PontoTelemetria {
  pk?: number;
  sessionId: string;
  timestampMs: number;
}

function abrirBD(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains(STORE_POINTS)) {
        const ptsStore = db.createObjectStore(STORE_POINTS, {
          keyPath: 'pk',
          autoIncrement: true,
        });
        ptsStore.createIndex('by_sessionId', 'sessionId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        const sessStore = db.createObjectStore(STORE_SESSIONS, {
          keyPath: 'sessionId',
        });
        sessStore.createIndex('by_syncStatus', 'syncStatus', { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function iniciarSessaoBlackbox(nomeBase: string): Promise<SessaoCaixaNegra> {
  const db = await abrirBD();
  const inicioMs = Date.now();
  const sessao: SessaoCaixaNegra = {
    sessionId: `trip_${inicioMs}_${Math.random().toString(36).substring(2, 6)}`,
    nomeBase: nomeBase.trim() || 'Registo GPS',
    inicioMs,
    syncStatus: 'RECORDING',
    syncStartedAt: null,
    lastError: null,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SESSIONS], 'readwrite');
    tx.objectStore(STORE_SESSIONS).put(sessao);
    tx.oncomplete = () => resolve(sessao);
    tx.onerror = () => reject(tx.error);
  });
}

export async function gravarPontoBlackbox(
  sessionId: string,
  ponto: PontoTelemetria
): Promise<void> {
  const db = await abrirBD();
  const registo: PontoIndexado = {
    ...ponto,
    sessionId,
    timestampMs: Date.parse(ponto.timestampISO) || Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_POINTS], 'readwrite');
    tx.objectStore(STORE_POINTS).add(registo);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function encerrarSessaoBlackbox(sessionId: string): Promise<void> {
  const db = await abrirBD();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SESSIONS], 'readwrite');
    const store = tx.objectStore(STORE_SESSIONS);
    const req = store.get(sessionId);

    req.onsuccess = () => {
      const sessao: SessaoCaixaNegra | undefined = req.result;
      if (sessao) {
        sessao.fimMs = Date.now();
        sessao.syncStatus = 'PENDING_SYNC';
        sessao.syncStartedAt = null;
        store.put(sessao);
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function recuperarSessoesInterrompidas(sessaoAtivaId?: string): Promise<number> {
  const db = await abrirBD();
  const agora = Date.now();

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SESSIONS], 'readwrite');
    const store = tx.objectStore(STORE_SESSIONS);
    const req = store.openCursor();
    let recuperadas = 0;

    req.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
      if (cursor) {
        const s: SessaoCaixaNegra = cursor.value;
        const presaEmVoo =
          s.syncStatus === 'IN_FLIGHT' &&
          (!s.syncStartedAt || agora - s.syncStartedAt > 2 * 60 * 1000);
        const orfaDeCrash =
          s.syncStatus === 'RECORDING' && s.sessionId !== sessaoAtivaId;

        if (presaEmVoo || orfaDeCrash) {
          s.syncStatus = 'PENDING_SYNC';
          s.syncStartedAt = null;
          if (!s.fimMs) s.fimMs = agora;
          cursor.update(s);
          recuperadas++;
        }
        cursor.continue();
      }
    };

    tx.oncomplete = () => resolve(recuperadas);
    tx.onerror = () => reject(tx.error);
  });
}

async function lerPontosDaSessao(db: IDBDatabase, sessionId: string): Promise<PontoTelemetria[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_POINTS], 'readonly');
    const index = tx.objectStore(STORE_POINTS).index('by_sessionId');
    const req = index.getAll(IDBKeyRange.only(sessionId));

    req.onsuccess = () => {
      const rows = (req.result as PontoIndexado[]) || [];
      rows.sort((a, b) => a.timestampMs - b.timestampMs);
      const limpos: PontoTelemetria[] = rows.map(({ pk, sessionId: _s, timestampMs: _t, ...pt }) => pt);
      resolve(limpos);
    };
    req.onerror = () => reject(req.error);
  });
}

async function purgarSessaoConfirmada(db: IDBDatabase, sessionId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_POINTS, STORE_SESSIONS], 'readwrite');
    const ptsIndex = tx.objectStore(STORE_POINTS).index('by_sessionId');
    const ptsReq = ptsIndex.openCursor(IDBKeyRange.only(sessionId));

    ptsReq.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    tx.objectStore(STORE_SESSIONS).delete(sessionId);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function sincronizarCaixaNegraComDrive(
  accessToken: string,
  nomePasta: string,
  sessaoAtivaId?: string
): Promise<{ sincronizadas: number; erros: string[] }> {
  if (!navigator.onLine) {
    return { sincronizadas: 0, erros: ['Sem ligação à internet.'] };
  }

  await recuperarSessoesInterrompidas(sessaoAtivaId);
  const db = await abrirBD();

  const pendentes: SessaoCaixaNegra[] = await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SESSIONS], 'readonly');
    const idx = tx.objectStore(STORE_SESSIONS).index('by_syncStatus');
    const req = idx.getAll(IDBKeyRange.only('PENDING_SYNC'));
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });

  let sincronizadas = 0;
  const erros: string[] = [];

  for (const sessao of pendentes) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_SESSIONS], 'readwrite');
        const store = tx.objectStore(STORE_SESSIONS);
        sessao.syncStatus = 'IN_FLIGHT';
        sessao.syncStartedAt = Date.now();
        sessao.lastError = null;
        store.put(sessao);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      const pontos = await lerPontosDaSessao(db, sessao.sessionId);

      if (pontos.length < 2) {
        await purgarSessaoConfirmada(db, sessao.sessionId);
        continue;
      }

      const viagem: ViagemGravada | null = resumirTelemetria(
        sessao.nomeBase,
        pontos,
        sessao.inicioMs,
        sessao.sessionId
      );

      if (!viagem) {
        await purgarSessaoConfirmada(db, sessao.sessionId);
        continue;
      }

      const slug = viagem.nome
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      const baseFileName = `motoatlas-${slug || sessao.sessionId}`;

      const gpxXml = gerarConteudoGPX(viagem);
      const reciboGpx = await arquivarGpxNoDrive(
        accessToken,
        nomePasta,
        `${baseFileName}.gpx`,
        gpxXml
      );

      const reciboJson = await arquivarFicheiroConfirmadoNoDrive(
        accessToken,
        nomePasta,
        `${baseFileName}.blackbox.json`,
        JSON.stringify(viagem),
        'application/json'
      );

      if (reciboGpx.id && reciboGpx.sizeBytes > 0 && reciboJson.id && reciboJson.sizeBytes > 0) {
        await purgarSessaoConfirmada(db, sessao.sessionId);
        sincronizadas++;
      }
    } catch (err: any) {
      const msg = err?.message || 'Erro desconhecido no sync';
      erros.push(`${sessao.nomeBase}: ${msg}`);

      await new Promise<void>((resolve) => {
        const tx = db.transaction([STORE_SESSIONS], 'readwrite');
        sessao.syncStatus = 'PENDING_SYNC';
        sessao.syncStartedAt = null;
        sessao.lastError = msg;
        tx.objectStore(STORE_SESSIONS).put(sessao);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });

      if (msg.includes('AUTH_EXPIRED')) {
        break;
      }
    }
  }

  return { sincronizadas, erros };
}
