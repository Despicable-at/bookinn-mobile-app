import type { UserRole } from '../types';

export type DemoSession = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  hasHostAccess: boolean;
};

/**
 * Local-only sign-in helper. In production, replace this with the auth API and
 * read `role` / `hasHostAccess` from trusted server-side account metadata.
 * A normal guest cannot select or grant themselves host/admin permissions.
 */
export async function signInDemo(email: string, password: string, approvedHostEmails: string[] = []): Promise<DemoSession> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Enter a valid email address.');
  }
  if (password !== 'password123') {
    throw new Error('Incorrect demo password. Use password123 for the local demo accounts.');
  }
  if (normalizedEmail === 'admin@bookinn.demo') {
    return { id: 'demo-admin-001', name: 'BookInn Admin', email: normalizedEmail, role: 'admin', hasHostAccess: false };
  }
  if (normalizedEmail === 'host@bookinn.demo') {
    return { id: 'demo-host-001', name: 'Vindex Xell', email: normalizedEmail, role: 'host', hasHostAccess: true };
  }
  if (approvedHostEmails.map((value) => value.trim().toLowerCase()).includes(normalizedEmail)) {
    // Website applications must be approved before this local demo grants host login.
    // In production, the trusted auth API must return this role and account ID.
    const hostId = `host-${normalizedEmail.replace(/[^a-z0-9]+/g, '-')}`;
    const applicantName = normalizedEmail.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
    return { id: hostId, name: applicantName, email: normalizedEmail, role: 'host', hasHostAccess: true };
  }
  return { id: 'demo-guest-001', name: 'Benedict', email: normalizedEmail, role: 'guest', hasHostAccess: false };
}
