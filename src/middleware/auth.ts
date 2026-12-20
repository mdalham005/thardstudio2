import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db, isDbConfigured } from '../db/index.ts';
import { mockStore } from '../db/mockStore.ts';
import { users } from '../db/schema.ts';
import { verifySessionToken } from '../lib/security.ts';

export interface AuthenticatedUser {
  id: number;
  email: string;
  name: string;
  role: 'admin' | 'editor';
  avatarUrl: string | null;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
    return;
  }

  try {
    if (!isDbConfigured) {
      const mockUser = mockStore.users.find((u) => u.id === session.userId);
      if (!mockUser) {
        res.status(401).json({ error: 'Unauthorized: User account no longer exists' });
        return;
      }
      req.authUser = {
        id: mockUser.id,
        email: mockUser.email,
        name: mockUser.name,
        role: mockUser.role === 'admin' ? 'admin' : 'editor',
        avatarUrl: mockUser.avatarUrl ?? null,
      };
      next();
      return;
    }

    const [dbUser] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);

    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized: User account no longer exists' });
      return;
    }

    req.authUser = {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role === 'admin' ? 'admin' : 'editor',
      avatarUrl: dbUser.avatarUrl ?? null,
    };
    next();
  } catch (error) {
    console.error('Session lookup failed:', error);
    res.status(500).json({ error: 'Authentication verification failed' });
  }
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({
      error: 'Forbidden: Only administrators can modify studio settings and team access.',
    });
    return;
  }
  next();
}
