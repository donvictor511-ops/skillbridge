import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../utils/appError";
import { readSessionToken } from "./auth.cookies";
import { listActiveSessions, revokeActiveSession, revokeOtherActiveSessions } from "./session.service";

function currentSessionContext(req: Request) {
  if (!req.user) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  const token = readSessionToken(req);
  if (!token) throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  return { userId: req.user.id, token };
}

export async function getActiveSessions(req: Request, res: Response): Promise<void> {
  const { userId, token } = currentSessionContext(req);
  res.status(200).json({ data: { sessions: await listActiveSessions(userId, token) } });
}

export async function deleteActiveSession(req: Request, res: Response): Promise<void> {
  const { userId, token } = currentSessionContext(req);
  const sessionId = z.uuid().parse(req.params.sessionId);
  await revokeActiveSession(userId, sessionId, token);
  res.status(204).send();
}

export async function deleteOtherActiveSessions(req: Request, res: Response): Promise<void> {
  const { userId, token } = currentSessionContext(req);
  res.status(200).json({ data: await revokeOtherActiveSessions(userId, token) });
}
