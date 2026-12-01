import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma";
import { AppError } from "../../utils/appError";
import { notifyAdministrators } from "../notifications/notifications.service";
import { getSessionUser, markNotCacheable } from "./profile.http";
import { userIdSchema } from "./profile.schema";
import { sectionIdSchema } from "./profile.sections.schema";
import { getProfileForViewer } from "./profile.service";
import { workSampleReportSchema } from "./profile.moderation.schema";

const reportSchema = z.object({
  reason: z.enum(["spam", "harassment", "inappropriate_content", "impersonation", "other"]),
  details: z.string().trim().max(1000).optional().transform((value) => value || null),
});

function targetId(req: Request): string {
  const parsed = userIdSchema.safeParse(req.params.userId);
  if (!parsed.success) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  if (parsed.data === req.user?.id) throw new AppError(400, "SELF_ACTION", "You cannot take this action on your own profile.");
  return parsed.data;
}

export async function blockProfileUser(req: Request, res: Response): Promise<void> {
  const viewer = getSessionUser(req);
  const blockedId = targetId(req);
  const exists = await prisma.user.findUnique({ where: { id: blockedId }, select: { id: true } });
  if (!exists) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  await prisma.$transaction(async (tx) => {
    await tx.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId: viewer.id, blockedId } },
      create: { blockerId: viewer.id, blockedId },
      update: {},
    });
    await tx.connection.deleteMany({
      where: {
        OR: [
          { userLowId: viewer.id, userHighId: blockedId },
          { userLowId: blockedId, userHighId: viewer.id },
        ],
      },
    });
  });
  markNotCacheable(res);
  res.status(200).json({ data: { blocked: true } });
}

export async function unblockProfileUser(req: Request, res: Response): Promise<void> {
  const viewer = getSessionUser(req);
  const blockedId = targetId(req);
  await prisma.userBlock.deleteMany({ where: { blockerId: viewer.id, blockedId } });
  markNotCacheable(res);
  res.status(200).json({ data: { blocked: false } });
}

export async function muteProfileUser(req: Request, res: Response): Promise<void> {
  const viewer = getSessionUser(req);
  const mutedId = targetId(req);
  const exists = await prisma.user.findUnique({ where: { id: mutedId }, select: { id: true } });
  if (!exists) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  await prisma.userMute.upsert({
    where: { muterId_mutedId: { muterId: viewer.id, mutedId } },
    create: { muterId: viewer.id, mutedId },
    update: {},
  });
  markNotCacheable(res);
  res.status(200).json({ data: { muted: true } });
}

export async function unmuteProfileUser(req: Request, res: Response): Promise<void> {
  const viewer = getSessionUser(req);
  const mutedId = targetId(req);
  await prisma.userMute.deleteMany({ where: { muterId: viewer.id, mutedId } });
  markNotCacheable(res);
  res.status(200).json({ data: { muted: false } });
}

function safetyListItem(user: { id: string; profile: { displayName: string; avatarUrl: string | null } | null }, createdAt: Date) {
  return {
    userId: user.id,
    displayName: user.profile?.displayName ?? "SkillBridge member",
    avatarUrl: user.profile?.avatarUrl ?? null,
    createdAt: createdAt.toISOString(),
  };
}

export async function listBlockedProfileUsers(req: Request, res: Response): Promise<void> {
  const viewer = getSessionUser(req);
  const rows = await prisma.userBlock.findMany({
    where: { blockerId: viewer.id },
    orderBy: [{ createdAt: "desc" }, { blockedId: "asc" }],
    select: { createdAt: true, blocked: { select: { id: true, profile: { select: { displayName: true, avatarUrl: true } } } } },
  });
  markNotCacheable(res);
  res.status(200).json({ data: { users: rows.map((row) => safetyListItem(row.blocked, row.createdAt)) } });
}

export async function listMutedProfileUsers(req: Request, res: Response): Promise<void> {
  const viewer = getSessionUser(req);
  const rows = await prisma.userMute.findMany({
    where: { muterId: viewer.id },
    orderBy: [{ createdAt: "desc" }, { mutedId: "asc" }],
    select: { createdAt: true, muted: { select: { id: true, profile: { select: { displayName: true, avatarUrl: true } } } } },
  });
  markNotCacheable(res);
  res.status(200).json({ data: { users: rows.map((row) => safetyListItem(row.muted, row.createdAt)) } });
}

export async function reportProfileUser(req: Request, res: Response): Promise<void> {
  const viewer = getSessionUser(req);
  const reportedUserId = targetId(req);
  const input = reportSchema.parse(req.body);
  const exists = await prisma.user.findUnique({ where: { id: reportedUserId }, select: { id: true } });
  if (!exists) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  await prisma.$transaction(async (tx) => {
    const report = await tx.userReport.create({ data: { reporterId: viewer.id, reportedUserId, ...input }, select: { id: true } });
    await notifyAdministrators(tx, { actorId: viewer.id, type: "moderation_report", message: "A member was reported and needs review.", resourceId: report.id });
  });
  markNotCacheable(res);
  res.status(201).json({ data: { reported: true } });
}

export async function reportWorkSample(req: Request, res: Response): Promise<void> {
  const viewer = getSessionUser(req);
  const reportedUserId = targetId(req);
  const parsedWorkId = sectionIdSchema.safeParse(req.params.workId);
  if (!parsedWorkId.success) throw new AppError(404, "WORK_SAMPLE_NOT_FOUND", "Work sample not found.");
  const input = workSampleReportSchema.parse(req.body);

  // Reuse the profile's access rules so blocked, private, and otherwise hidden
  // work samples cannot be used as report-target or existence probes.
  const profile = await getProfileForViewer(reportedUserId, viewer);
  const work = profile.projects.find(({ id }) => id === parsedWorkId.data);
  if (!work) throw new AppError(404, "WORK_SAMPLE_NOT_FOUND", "Work sample not found.");

  const existing = await prisma.userReport.findFirst({
    where: { reporterId: viewer.id, workSampleId: work.id, status: "pending" },
    select: { id: true },
  });
  if (existing) throw new AppError(409, "REPORT_ALREADY_SUBMITTED", "You already reported this work sample. It is awaiting review.");

  const snapshot = `Work sample: ${work.title.slice(0, 120)}. Reporter notes: ${input.details ?? "None provided."}`.slice(0, 1000);
  await prisma.$transaction(async (tx) => {
    const report = await tx.userReport.create({
      data: {
        reporterId: viewer.id,
        reportedUserId,
        workSampleId: work.id,
        targetKind: "work_sample",
        reason: input.reason,
        details: snapshot,
      },
      select: { id: true },
    });
    await notifyAdministrators(tx, {
      actorId: viewer.id,
      type: "moderation_report",
      message: "A work sample was reported and needs review.",
      resourceId: report.id,
    });
  });
  markNotCacheable(res);
  res.status(201).json({ data: { reported: true } });
}
