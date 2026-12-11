import { NextFunction, Request, Response } from 'express';
import { PublicUser } from '../db/userRepository';

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

export function authenticate(
  _req: AuthenticatedRequest,
  res: Response,
  _next: NextFunction
): void {
  res.status(501).json({ error: 'Not implemented' });
}

export function requireAdmin(
  _req: AuthenticatedRequest,
  res: Response,
  _next: NextFunction
): void {
  res.status(501).json({ error: 'Not implemented' });
}
