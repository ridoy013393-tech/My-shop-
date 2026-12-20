import type { BackupPayload, DriveBackupFile } from '../types';

const DRIVE_FOLDER_NAME = 'DokanFlow Backups';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export class DriveAuthError extends Error {
  constructor(message = 'Google Drive session expired. Please reconnect.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function driveFetch(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 || res.status === 403) {
    throw new DriveAuthError('Google Drive permission expired or denied. Please reconnect your account.');
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(body || `Google Drive request failed (${res.status}).`);
  }
  return res;
}

export async function getOrCreateBackupFolder(token: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const searchRes = await driveFetch(
    `${DRIVE_API_BASE}/files?q=${q}&fields=files(id,name)&pageSize=1`,
    token,
  );
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await driveFetch(`${DRIVE_API_BASE}/files?fields=id,name`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function listDriveBackups(token: string): Promise<DriveBackupFile[]> {
  const folderId = await getOrCreateBackupFolder(token);
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files?q=${q}&orderBy=modifiedTime desc&pageSize=30&fields=files(id,name,mimeType,size,modifiedTime,webViewLink)`,
    token,
  );
  const data = (await res.json()) as { files?: DriveBackupFile[] };
  return data.files || [];
}

async function uploadMultipartFile(
  token: string,
  filename: string,
  mimeType: string,
  content: string,
): Promise<DriveBackupFile> {
  const folderId = await getOrCreateBackupFolder(token);
  const boundary = `dokanflow_${Date.now()}`;
  const metadata = JSON.stringify({
    name: filename,
    parents: [folderId],
    mimeType,
  });

  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    `Content-Type: ${mimeType}; charset=UTF-8`,
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );
  return (await res.json()) as DriveBackupFile;
}

export async function uploadJsonBackup(
  token: string,
  filename: string,
  payload: BackupPayload,
): Promise<DriveBackupFile> {
  return uploadMultipartFile(token, filename, 'application/json', JSON.stringify(payload, null, 2));
}

export async function uploadCsvBackup(
  token: string,
  filename: string,
  csvContent: string,
): Promise<DriveBackupFile> {
  return uploadMultipartFile(token, filename, 'text/csv', csvContent);
}

export async function downloadDriveBackup(token: string, fileId: string): Promise<BackupPayload> {
  const res = await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`, token);
  const parsed = (await res.json()) as BackupPayload;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.products)) {
    throw new Error('This file does not appear to be a valid DokanFlow backup JSON.');
  }
  return parsed;
}

export async function deleteDriveFile(token: string, fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, token, {
    method: 'DELETE',
  });
}
