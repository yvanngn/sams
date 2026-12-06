import type { GameState } from '@sams/shared';

const TOKEN_KEY = 'sams.token';
const PSEUDO_KEY = 'sams.pseudo';

function store() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const session = {
  get token() {
    return store()?.getItem(TOKEN_KEY) ?? null;
  },
  get pseudo() {
    return store()?.getItem(PSEUDO_KEY) ?? '';
  },
  set(token: string, pseudo: string) {
    store()?.setItem(TOKEN_KEY, token);
    store()?.setItem(PSEUDO_KEY, pseudo);
  },
  clear() {
    store()?.removeItem(TOKEN_KEY);
  },
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: unknown) {
    super(message);
  }
}

const BASE = new URL('.', document.baseURI).pathname.replace(/\/$/, '');

async function req<T>(method: string, path: string, body?: unknown, keepalive = false): Promise<T> {
  const url = BASE + path;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (session.token) headers.authorization = `Bearer ${session.token}`;
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, keepalive });
  } catch {
    throw new ApiError(0, 'Connexion au serveur impossible');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== '/api/auth/login') session.clear();
    throw new ApiError(res.status, (data as { error?: string }).error ?? `Erreur ${res.status}`, data);
  }
  return data as T;
}

export interface SaveInfo { id: number; lotId: string; familyName: string; money: number; day: number; members: number; updatedAt: string; shared?: boolean; likes?: number }
export interface PublicSave { id: number; lotId: string; familyName: string; day: number; members: number; likes: number; pseudo: string; updatedAt: string; liked?: boolean }
export interface WeekInfo { week: number; ends: number; challenges: { id: string; icon: string; label: string; winners: number; mine: boolean }[]; top: { pseudo: string; n: number }[] }

export const api = {
  register: (pseudo: string, pin: string) => req<{ token: string; pseudo: string }>('POST', '/api/auth/register', { pseudo, pin }),
  login: (pseudo: string, pin: string) => req<{ token: string; pseudo: string }>('POST', '/api/auth/login', { pseudo, pin }),
  logout: () => req('POST', '/api/auth/logout', {}),
  me: () => req<{ pseudo: string }>('GET', '/api/me'),
  saves: () => req<SaveInfo[]>('GET', '/api/saves'),
  createSave: (state: GameState) => req<{ id: number; revision: number }>('POST', '/api/saves', { state }),
  loadSave: (id: number) => req<{ id: number; revision: number; state: GameState }>('GET', `/api/saves/${id}`),
  putSave: (id: number, state: GameState, revision?: number, keepalive = false) => req<{ revision: number }>('PUT', `/api/saves/${id}`, { state, revision }, keepalive),
  deleteSave: (id: number) => req('DELETE', `/api/saves/${id}`),
  share: (id: number, shared: boolean) => req<{ shared: boolean }>('PUT', `/api/saves/${id}/share`, { shared }),
  gallery: (sort: 'recent' | 'likes' = 'recent') => req<PublicSave[]>('GET', `/api/gallery?sort=${sort}`),
  player: (pseudo: string) => req<{ pseudo: string; saves: PublicSave[] }>('GET', `/api/players/${encodeURIComponent(pseudo)}`),
  visit: (id: number) => req<PublicSave & { state: GameState }>('GET', `/api/gallery/${id}`),
  like: (id: number) => req<{ likes: number; liked: boolean }>('POST', `/api/gallery/${id}/like`, {}),
  challenges: () => req<WeekInfo>('GET', '/api/challenges'),
  relocate: (id: number, lotId: string) => req<{ id: number; revision: number; state: GameState }>('POST', `/api/saves/${id}/relocate`, { lotId }),
};
