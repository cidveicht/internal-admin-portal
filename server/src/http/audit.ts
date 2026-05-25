import { NextFunction, Request, Response } from 'express';
import { query } from '../db/pool';
import { log } from '../logger';
import { redact, targetFromPath } from './auditUtils';

/**
 * Records mutating requests after the handler runs. We attach to `res.on('finish')`
 * so we capture the actual HTTP status -- there's no point logging "user updated"
 * if the request 400'd.
 *
 * Audit writes are best-effort. A failure here will not block the original request:
 * we had a Sunday in March 2024 where the audit table's tablespace filled and the
 * resulting cascading 500s were a worse outcome than missing log rows.
 */
export function auditMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }

  res.on('finish', () => {
    if (res.statusCode >= 400) return; // we only audit successful mutations

    const { type, id } = targetFromPath(req.path, req.params as Record<string, string>);
    const payload = redact(req.body);
    const action = `http.${req.method.toLowerCase()}.${type ?? 'unknown'}`;

    query(
      `INSERT INTO audit_log (actor_id, actor_role, action, target_type, target_id, payload, ip)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [
        req.user?.id ?? null,
        req.user?.role ?? null,
        action,
        type,
        id,
        JSON.stringify(payload ?? {}),
        req.ip ?? null,
      ],
    ).catch(err => {
      log.warn('audit insert failed', { err: (err as Error).message, action });
    });
  });

  next();
}
