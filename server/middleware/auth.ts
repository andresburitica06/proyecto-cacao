/**
 * Middlewares de autenticación JWT, autorización por rol/finca y factory de routers async.
 */
import express from 'express';
import type { NextFunction, Request, Response, Router } from 'express';
import jwt from 'jsonwebtoken';
import type { RowDataPacket } from 'mysql2/promise';
import { jwtSecret, pool } from '../config';

/** Extensión de Request de Express que incluye la identidad del usuario autenticado. */
export type AuthRequest = Request & { user?: { id: number; rol: string } };

/** Firma un token JWT con el identificador y rol del usuario (vigencia de 8 horas). */
export const sign = (id: number, rol: string) =>
  jwt.sign({ id, rol }, jwtSecret, { algorithm: 'HS256', expiresIn: '8h' });

/** Verifica el encabezado `Authorization: Bearer <token>` y adjunta `req.user`. */
export const auth = (req: AuthRequest, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return res.status(401).json({ message: 'Sesión requerida.' });
  try {
    req.user = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as { id: number; rol: string };
    next();
  } catch {
    return res.status(401).json({ message: 'Sesión inválida.' });
  }
};

/** Restringe el acceso exclusivamente al rol `admin`. */
export const admin = (req: AuthRequest, res: Response, next: NextFunction) =>
  req.user?.rol === 'admin' ? next() : res.status(403).json({ message: 'Acceso exclusivo de administrador.' });

/** Comprueba si el usuario autenticado tiene acceso a una finca determinada. */
export const canAccessFinca = async (req: AuthRequest, fincaId: number) => {
  if (req.user?.rol === 'admin') return true;
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT 1 FROM usuario_finca WHERE id_usuario=? AND id_finca=? LIMIT 1',
    [req.user!.id, fincaId]
  );
  return rows.length > 0;
};

const wrapAsync = <T>(handler: T): T =>
  typeof handler === 'function' && handler.length < 4
    ? (((req: Request, res: Response, next: NextFunction) =>
        Promise.resolve((handler as express.RequestHandler)(req, res, next)).catch(next)) as unknown as T)
    : handler;

/** Crea un Router de Express envolviendo automáticamente handlers async hacia `next(err)`. */
export const createAsyncRouter = (): Router => {
  const router = express.Router();
  for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
    const original = router[method].bind(router) as (...args: unknown[]) => unknown;
    (router as unknown as Record<string, (...args: unknown[]) => unknown>)[method] = (...args: unknown[]) =>
      args.length > 1 ? original(args[0], ...args.slice(1).map(wrapAsync)) : original(...args);
  }
  return router;
};
