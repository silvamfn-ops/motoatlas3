export interface DriveGpxFileItem {
  id: string;
  name: string;
  modifiedTime: string;
  sizeBytes: number;
}

export interface DriveUploadReceipt {
  id: string;
  name: string;
  sizeBytes: number;
  md5Checksum?: string;
}

declare global {
  interface Window {
    google?: any;
  }
}

let gisScriptPromise: Promise<void> | null = null;
const folderIdCache = new Map<string, string>();

function carregarScriptGIS(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Sem janela'));
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Falha ao carregar Google Identity Services.'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

export async function autenticarGoogleDrive(
  clientId: string,
  forcarConsentimento = false
): Promise<string> {
  const cleanId = clientId.trim();
  if (!cleanId) {
    throw new Error('Introduz o Google OAuth Client ID nas definições do Drive.');
  }

  await carregarScriptGIS();

  return new Promise((resolve, reject) => {
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: cleanId,
      scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly',
      callback: (resp: any) => {
        if (resp?.error) {
          reject(new Error(resp.error_description || resp.error));
          return;
        }
        if (resp?.access_token) {
          resolve(resp.access_token);
        } else {
          reject(new Error('Token de acesso Google Drive não recebido.'));
        }
      },
    });
    tokenClient.requestAccessToken({ prompt: forcarConsentimento ? 'consent' : '' });
  });
}

export async function obterOuCriarPastaDrive(
  accessToken: string,
  nomePasta: string
): Promise<string> {
  const safeName = nomePasta.trim() || 'MotoAtlas_Logs';
  const cached = folderIdCache.get(safeName);
  if (cached) return cached;

  const query = encodeURIComponent(
    `name='${safeName.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=5`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (searchRes.status === 401) {
    throw new Error('AUTH_EXPIRED: Token do Google Drive expirado.');
  }

  if (searchRes.ok) {
    const data = await searchRes.json();
    if (Array.isArray(data.files) && data.files.length > 0) {
      folderIdCache.set(safeName, data.files[0].id);
      return data.files[0].id;
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: safeName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    throw new Error(`Não foi possível criar a pasta "${safeName}" no Google Drive (HTTP ${createRes.status}).`);
  }

  const created = await createRes.json();
  if (created?.id) {
    folderIdCache.set(safeName, created.id);
  }
  return created.id;
}

export async function listarFicheirosGpxNoDrive(
  accessToken: string,
  nomePasta?: string
): Promise<DriveGpxFileItem[]> {
  let folderFilter = '';
  if (nomePasta && nomePasta.trim()) {
    const folderId = await obterOuCriarPastaDrive(accessToken, nomePasta);
    folderFilter = ` and '${folderId}' in parents`;
  }

  const q = encodeURIComponent(
    `name contains '.gpx' and trashed=false${folderFilter}`
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=50&fields=files(id,name,modifiedTime,size)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    throw new Error(`Erro HTTP ${res.status} ao listar ficheiros GPX no Google Drive.`);
  }

  const data = await res.json();
  const list = Array.isArray(data.files) ? data.files : [];
  return list.map((f: any) => ({
    id: f.id,
    name: f.name,
    modifiedTime: f.modifiedTime || '',
    sizeBytes: Number(f.size || 0),
  }));
}

export async function descarregarConteudoGpxDrive(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Erro HTTP ${res.status} ao ler o ficheiro GPX do Drive.`);
  }
  return await res.text();
}

export async function arquivarFicheiroConfirmadoNoDrive(
  accessToken: string,
  nomePasta: string,
  fileName: string,
  content: string,
  mimeType: string
): Promise<DriveUploadReceipt> {
  if (!content || content.trim().length === 0) {
    throw new Error('Conteúdo vazio: envio cancelado para proteger integridade.');
  }

  const folderId = await obterOuCriarPastaDrive(accessToken, nomePasta);
  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType,
  };

  const boundary = `-------motoatlas_boundary_${Date.now()}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,md5Checksum',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (res.status === 401) {
    folderIdCache.clear();
    throw new Error('AUTH_EXPIRED: Token expirado durante o upload.');
  }

  if (!res.ok) {
    throw new Error(`Erro HTTP ${res.status} ao arquivar "${fileName}" no Google Drive.`);
  }

  const receipt = await res.json();
  const sizeBytes = Number(receipt?.size || 0);

  if (!receipt?.id || sizeBytes <= 0) {
    throw new Error(
      `Falha na confirmação de escrita do Google Drive para "${fileName}" (id ou tamanho inválido).`
    );
  }

  return {
    id: receipt.id,
    name: receipt.name || fileName,
    sizeBytes,
    md5Checksum: receipt.md5Checksum,
  };
}

export async function arquivarGpxNoDrive(
  accessToken: string,
  nomePasta: string,
  fileName: string,
  xmlContent: string
): Promise<DriveUploadReceipt> {
  const finalName = fileName.endsWith('.gpx') ? fileName : `${fileName}.gpx`;
  return arquivarFicheiroConfirmadoNoDrive(
    accessToken,
    nomePasta,
    finalName,
    xmlContent,
    'application/gpx+xml'
  );
}
