import type { UserRole } from '../types';
import { bookinnApi, clearAuthTokens, isBackendMode, saveAuthTokens, type ApiUser } from './api';
import * as SecureStore from 'expo-secure-store';

export type DemoSession = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  hasHostAccess: boolean;
};

export function mapApiUser(user: ApiUser): DemoSession {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    hasHostAccess: user.role === 'host' && user.hostApproved,
  };
}

export async function signInRemote(email: string, password: string): Promise<DemoSession> {
  const response = await bookinnApi.auth.login(email, password);
  await saveAuthTokens(response.accessToken, response.refreshToken);
  return mapApiUser(response.user);
}

export async function registerRemote(data: { name: string; email: string; phone: string; password: string }) {
  return bookinnApi.auth.register(data);
}

export async function verifyEmailRemote(email: string, code: string): Promise<DemoSession> {
  const response = await bookinnApi.auth.verifyEmail(email, code);
  await saveAuthTokens(response.accessToken, response.refreshToken);
  return mapApiUser(response.user);
}


export async function activateApprovedHostRemote(email: string, code: string, newPassword: string): Promise<DemoSession> {
  const response = await bookinnApi.auth.activateHost(email, code, newPassword);
  await saveAuthTokens(response.accessToken, response.refreshToken);
  return mapApiUser(response.user);
}

export async function restoreRemoteSession(): Promise<DemoSession | null> {
  const token = await SecureStore.getItemAsync('bookinn.refresh-token');
  if (!token) return null;
  const response = await bookinnApi.auth.me();
  return mapApiUser(response.user);
}

export async function signOutRemote(): Promise<void> {
  try { await bookinnApi.auth.logout(); } finally { await clearAuthTokens(); }
}

export function backendModeEnabled(): boolean { return isBackendMode(); }

/** Local demo mode only. This never grants real platform permissions. */
export async function signInDemo(email: string, password: string, approvedHostEmails: string[] = []): Promise<DemoSession> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) throw new Error('Enter a valid email address.');
  if (password !== 'password123') throw new Error('Incorrect demo password. Use password123 for the local demo accounts.');
  if (normalizedEmail === 'admin@bookinn.demo') return { id: 'demo-admin-001', name: 'BookInn Admin', email: normalizedEmail, role: 'admin', hasHostAccess: false };
  if (normalizedEmail === 'host@bookinn.demo') return { id: 'demo-host-001', name: 'Vindex Xell', email: normalizedEmail, role: 'host', hasHostAccess: true };
  if (approvedHostEmails.map((value) => value.trim().toLowerCase()).includes(normalizedEmail)) {
    const hostId = `host-${normalizedEmail.replace(/[^a-z0-9]+/g, '-')}`;
    const applicantName = normalizedEmail.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
    return { id: hostId, name: applicantName, email: normalizedEmail, role: 'host', hasHostAccess: true };
  }
  return { id: `demo-guest-${normalizedEmail.replace(/[^a-z0-9]+/g, '-')}`, name: 'Benedict', email: normalizedEmail, role: 'guest', hasHostAccess: false };
}
