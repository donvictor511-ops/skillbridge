import { prisma } from "../../db/prisma";
import { AppError } from "../../utils/appError";
import type { AuthUser } from "../auth/auth.types";
import { MAX_FEATURED_PROJECTS, MAX_PROJECTS } from "./profile.options";
import type { BusinessInput, ProjectInput } from "./profile.portfolio.schema";
import { getOwnProfileId } from "./profile.sections.service";
import { getOwnerProfile } from "./profile.service";
import type { OwnerProfile } from "./profile.types";

export function projectNotFound(): AppError {
  return new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
}

type PortfolioTransaction = Pick<typeof prisma, "portfolioProject">;

async function compactFeaturedOrder(tx: PortfolioTransaction, profileId: string): Promise<void> {
  const featured = await tx.portfolioProject.findMany({
    where: { profileId, isFeatured: true },
    orderBy: [{ featuredOrder: "asc" }, { createdAt: "desc" }, { id: "asc" }],
    select: { id: true },
  });
  for (const [featuredOrder, project] of featured.entries()) {
    await tx.portfolioProject.update({ where: { id: project.id }, data: { featuredOrder } });
  }
}

// Every skill chosen for a project must be on the user's OWN skills list.
// This keeps the "proof" honest: a project can only demonstrate skills the
// person actually lists.
async function assertSkillsAreOwn(
  userId: string,
  skillIds: string[],
): Promise<void> {
  if (skillIds.length === 0) {
    return;
  }

  const owned = await prisma.userSkill.findMany({
    where: { userId, skillId: { in: skillIds } },
    select: { skillId: true },
  });

  if (owned.length !== skillIds.length) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      [
        {
          field: "skillIds",
          message: "Choose skills from your own skills list.",
        },
      ],
    );
  }
}

// ------------------------------------------------------------------ projects

export async function addProject(
  userId: string,
  input: ProjectInput,
): Promise<OwnerProfile> {
  const profileId = await getOwnProfileId(userId);

  const count = await prisma.portfolioProject.count({ where: { profileId } });
  if (count >= MAX_PROJECTS) {
    throw new AppError(
      409,
      "LIMIT_REACHED",
      `You can add up to ${MAX_PROJECTS} projects.`,
    );
  }

  await assertSkillsAreOwn(userId, input.skillIds);

  // One database call creates the project AND its skill links together.
  await prisma.$transaction(async (tx) => {
    const featuredOrder = input.isFeatured
      ? await tx.portfolioProject.count({ where: { profileId, isFeatured: true } })
      : 0;
    if (input.isFeatured && featuredOrder >= MAX_FEATURED_PROJECTS) {
      throw new AppError(409, "FEATURED_LIMIT_REACHED", `Pin up to ${MAX_FEATURED_PROJECTS} work samples to your profile.`);
    }
    await tx.portfolioProject.create({
      data: {
        profileId,
        title: input.title,
        description: input.description,
        workType: input.workType,
        professionalField: input.professionalField,
        role: input.role,
        completedAt: input.completedAt,
        outcome: input.outcome,
        projectUrl: input.projectUrl,
        repositoryUrl: input.repositoryUrl,
        imageUrl: input.imageUrl,
        visibility: input.visibility,
        isFeatured: input.isFeatured,
        featuredOrder,
        skills: { create: input.skillIds.map((skillId) => ({ skillId })) },
      },
    });
  });

  return getOwnerProfile(userId);
}

export async function replaceProject(
  userId: string,
  projectId: string,
  input: ProjectInput,
): Promise<OwnerProfile> {
  const profileId = await getOwnProfileId(userId);

  // One transaction: ownership, validation and updates are atomic.
  await prisma.$transaction(async (tx) => {
    // FIRST: Check whether this project belongs to this user.
    const existingProject = await tx.portfolioProject.findFirst({
      where: { id: projectId, profileId },
      select: { id: true, isFeatured: true, featuredOrder: true },
    });

    if (!existingProject) {
      throw projectNotFound();
    }

    let featuredOrder = existingProject.featuredOrder;
    if (input.isFeatured && !existingProject.isFeatured) {
      featuredOrder = await tx.portfolioProject.count({ where: { profileId, isFeatured: true } });
      if (featuredOrder >= MAX_FEATURED_PROJECTS) {
        throw new AppError(409, "FEATURED_LIMIT_REACHED", `Pin up to ${MAX_FEATURED_PROJECTS} work samples to your profile.`);
      }
    }

    // SECOND: Validate skills only after ownership is confirmed.
    await assertSkillsAreOwn(userId, input.skillIds);

    // THIRD: Update the project.
    const result = await tx.portfolioProject.updateMany({
      where: { id: projectId, profileId },
      data: {
        title: input.title,
        description: input.description,
        workType: input.workType,
        professionalField: input.professionalField,
        role: input.role,
        completedAt: input.completedAt,
        outcome: input.outcome,
        projectUrl: input.projectUrl,
        repositoryUrl: input.repositoryUrl,
        imageUrl: input.imageUrl,
        visibility: input.visibility,
        isFeatured: input.isFeatured,
        featuredOrder: input.isFeatured ? featuredOrder : 0,
      },
    });

    if (result.count === 0) {
      throw projectNotFound();
    }

    if (existingProject.isFeatured && !input.isFeatured) {
      await compactFeaturedOrder(tx, profileId);
    }

    // FOURTH: Replace the project's skill links.
    await tx.portfolioProjectSkill.deleteMany({
      where: { projectId },
    });

    await tx.portfolioProjectSkill.createMany({
      data: input.skillIds.map((skillId) => ({
        projectId,
        skillId,
      })),
    });
  });

  return getOwnerProfile(userId);
}

export async function reorderFeaturedProjects(userId: string, projectIds: string[]): Promise<OwnerProfile> {
  const profileId = await getOwnProfileId(userId);
  await prisma.$transaction(async (tx) => {
    const currentFeatured = await tx.portfolioProject.findMany({
      where: { profileId, isFeatured: true },
      select: { id: true },
    });
    const currentIds = new Set(currentFeatured.map(({ id }) => id));
    if (projectIds.length !== currentIds.size || projectIds.some((id) => !currentIds.has(id))) {
      throw new AppError(400, "INVALID_FEATURED_ORDER", "Choose every pinned work sample before rearranging them.");
    }
    for (const [featuredOrder, id] of projectIds.entries()) {
      await tx.portfolioProject.updateMany({
        where: { id, profileId, isFeatured: true },
        data: { featuredOrder },
      });
    }
  });
  return getOwnerProfile(userId);
}

export async function removeProject(
  userId: string,
  projectId: string,
): Promise<OwnerProfile> {
  const profileId = await getOwnProfileId(userId);

  await prisma.$transaction(async (tx) => {
    const project = await tx.portfolioProject.findFirst({
      where: { id: projectId, profileId },
      select: { isFeatured: true },
    });
    if (!project) throw projectNotFound();

    // The skill links are deleted automatically (cascade).
    const result = await tx.portfolioProject.deleteMany({ where: { id: projectId, profileId } });
    if (result.count === 0) throw projectNotFound();
    if (project.isFeatured) await compactFeaturedOrder(tx, profileId);
  });

  return getOwnerProfile(userId);
}

// ------------------------------------------------------------------- company

export async function saveBusiness(
  user: AuthUser,
  input: BusinessInput,
): Promise<OwnerProfile> {
  // Authorization by account type. "user" comes from the SESSION, so a client
  // cannot claim a capability by sending a field.
  if (!user.capabilities.includes("client")) {
    throw new AppError(
      403,
      "NOT_A_BUSINESS_ACCOUNT",
      "Only client or business accounts can add company details.",
    );
  }

  await getOwnProfileId(user.id);

  // "Upsert": update the row if it exists, otherwise create it.
  await prisma.businessProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...input },
    update: input,
  });

  return getOwnerProfile(user.id);
}

export async function removeBusiness(userId: string): Promise<OwnerProfile> {
  await getOwnProfileId(userId);

  // Deleting your OWN data is always allowed.
  await prisma.businessProfile.deleteMany({ where: { userId } });

  return getOwnerProfile(userId);
}
