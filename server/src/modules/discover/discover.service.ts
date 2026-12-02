import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/prisma";
import type { DiscoverQuery } from "./discover.schema";
import { planDiscoveryPageSlots } from "./discover.ranking";
import { getMutualConnectionCounts } from "../connections/mutualConnections";

const visibleWorkWhere: Prisma.PortfolioProjectWhereInput = {
  visibility: { in: ["public", "members"] },
};

function workSearchWhere(search: string): Prisma.PortfolioProjectWhereInput {
  return {
    ...visibleWorkWhere,
    OR: [
      { title: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { professionalField: { contains: search, mode: "insensitive" } },
      { role: { contains: search, mode: "insensitive" } },
      { outcome: { contains: search, mode: "insensitive" } },
      {
        skills: {
          some: {
            skill: { is: { name: { contains: search, mode: "insensitive" } } },
          },
        },
      },
    ],
  };
}

function workSkillWhere(skill: string): Prisma.PortfolioProjectWhereInput {
  return {
    ...visibleWorkWhere,
    skills: {
      some: {
        skill: { is: { name: { contains: skill, mode: "insensitive" } } },
      },
    },
  };
}

function discoverProfileSelect(
  workPreviewWhere: Prisma.PortfolioProjectWhereInput = visibleWorkWhere,
) {
  return {
    userId: true,
    displayName: true,
    headline: true,
    location: true,
    availabilityStatus: true,
    avatarUrl: true,
    user: {
      select: {
        capabilities: true,
        skills: {
          select: {
            skill: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    },
    _count: { select: { projects: { where: visibleWorkWhere } } },
    projects: {
      where: workPreviewWhere,
      orderBy: [{ isFeatured: "desc" }, { featuredOrder: "asc" }, { createdAt: "desc" }],
      take: 1,
      select: { title: true, imageUrl: true, workType: true },
    },
  } satisfies Prisma.ProfileSelect;
}

export async function discoverProfiles(viewerId: string, query: DiscoverQuery) {
  const { search, skill, location, accountType, availabilityStatus, networkStatus, workSamplesAvailable, sortBy, page, limit } = query;

  // Explicitly type all filters so Prisma's QueryMode is preserved.
  const filters: Prisma.ProfileWhereInput[] = [];

  if (location) {
    filters.push({
      location: {
        contains: location,
        mode: "insensitive",
      },
    });
  }

  if (skill) {
    filters.push({
      OR: [
        {
          user: {
            is: {
              skills: {
                some: {
                  skill: {
                    is: { name: { contains: skill, mode: "insensitive" } },
                  },
                },
              },
            },
          },
        },
        { projects: { some: workSkillWhere(skill) } },
      ],
    });
  }

  if (search) {
    const matchingWork = workSearchWhere(search);
    filters.push({
      OR: [
        {
          displayName: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          headline: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          bio: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          user: {
            is: {
              skills: {
                some: {
                  skill: {
                    is: {
                      name: {
                        contains: search,
                        mode: "insensitive",
                      },
                    },
                  },
                },
              },
            },
          },
        },
        { projects: { some: matchingWork } },
      ],
    });
  }

  const networkFilter: Prisma.UserWhereInput = networkStatus === "connected"
    ? { OR: [{ connectionsLow: { some: { userHighId: viewerId, status: "accepted" } } }, { connectionsHigh: { some: { userLowId: viewerId, status: "accepted" } } }] }
    : networkStatus === "pending"
      ? { OR: [{ connectionsLow: { some: { userHighId: viewerId, status: "pending" } } }, { connectionsHigh: { some: { userLowId: viewerId, status: "pending" } } }] }
      : networkStatus === "not_connected"
        ? { connectionsLow: { none: { userHighId: viewerId } }, connectionsHigh: { none: { userLowId: viewerId } } }
        : {};

  const where: Prisma.ProfileWhereInput = {
    userId: { not: viewerId },
    visibility: { in: ["public", "members"] },
    ...(availabilityStatus ? { availabilityStatus } : {}),

    user: {
      is: {
        onboardedAt: { not: null },
        blocksMade: { none: { blockedId: viewerId } },
        blocksReceived: { none: { blockerId: viewerId } },
        ...(accountType ? { capabilities: { has: accountType } } : {}),
        ...networkFilter,
      },
    },

    AND: filters,
    ...(workSamplesAvailable ? { projects: { some: visibleWorkWhere } } : {}),
  };

  const skip = (page - 1) * limit;
  const orderBy: Prisma.ProfileOrderByWithRelationInput[] = sortBy === "recent"
    ? [{ updatedAt: "desc" }, { displayName: "asc" }]
    : [
        { avatarUrl: { sort: "desc", nulls: "last" } },
        { headline: { sort: "desc", nulls: "last" } },
        { bio: { sort: "desc", nulls: "last" } },
        { location: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
        { displayName: "asc" },
      ];

  const { total, profiles } = await prisma.$transaction(async (tx) => {
    const total = await tx.profile.count({ where });
    if (sortBy === "recent") {
      const profiles = await tx.profile.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        select: discoverProfileSelect(),
      });
      return { total, profiles };
    }

    // Rank matching work first and other public work second. Reserve one slot
    // per twelve results for profiles without public work so newer members can
    // still be discovered. Counts and page reads stay in SQL; pagination does
    // not require loading the full discovery population into memory.
    const matchingWork = search
      ? workSearchWhere(search)
      : skill
        ? workSkillWhere(skill)
        : null;
    const visibleWorkProfiles: Prisma.ProfileWhereInput = {
      projects: { some: visibleWorkWhere },
    };
    const lanes: {
      where: Prisma.ProfileWhereInput;
      previewWhere: Prisma.PortfolioProjectWhereInput;
    }[] = matchingWork
      ? [
          {
            where: { AND: [where, { projects: { some: matchingWork } }] },
            previewWhere: matchingWork,
          },
          {
            where: {
              AND: [
                where,
                visibleWorkProfiles,
                { NOT: { projects: { some: matchingWork } } },
              ],
            },
            previewWhere: visibleWorkWhere,
          },
          {
            where: { AND: [where, { NOT: visibleWorkProfiles }] },
            previewWhere: visibleWorkWhere,
          },
        ]
      : [
          { where: { AND: [where, visibleWorkProfiles] }, previewWhere: visibleWorkWhere },
          { where: { AND: [where, { NOT: visibleWorkProfiles }] }, previewWhere: visibleWorkWhere },
        ];

    const laneCounts = await Promise.all(
      lanes.map(({ where: laneWhere }) => tx.profile.count({ where: laneWhere })),
    );
    const rotationLaneIndex = lanes.length - 1;
    const primaryTotal = laneCounts
      .slice(0, rotationLaneIndex)
      .reduce((totalCount, count) => totalCount + count, 0);
    const noWorkTotal = laneCounts[rotationLaneIndex];
    const pagePlan = planDiscoveryPageSlots({ page, limit, total, primaryTotal, noWorkTotal });

    let primaryRemaining = pagePlan.primaryTake;
    let laneSkip = pagePlan.primarySkip;
    const pagePlans: { laneIndex: number; skip: number; take: number }[] = [];
    for (let laneIndex = 0; laneIndex < rotationLaneIndex && primaryRemaining > 0; laneIndex += 1) {
      const available = Math.max(0, laneCounts[laneIndex] - laneSkip);
      const take = Math.min(primaryRemaining, available);
      if (take > 0) pagePlans.push({ laneIndex, skip: laneSkip, take });
      primaryRemaining -= take;
      laneSkip = Math.max(0, laneSkip - laneCounts[laneIndex]);
    }

    const profilePages = await Promise.all(
      pagePlans.map(({ laneIndex, skip: lanePageSkip, take }) => {
        const lane = lanes[laneIndex];
        return tx.profile.findMany({
          where: lane.where,
          orderBy,
          skip: lanePageSkip,
          take,
          select: discoverProfileSelect(lane.previewWhere),
        });
      }),
    );
    const noWorkProfiles = pagePlan.noWorkTake > 0
      ? await tx.profile.findMany({
          where: lanes[rotationLaneIndex].where,
          orderBy: [{ createdAt: "desc" }, { displayName: "asc" }],
          skip: pagePlan.noWorkSkip,
          take: pagePlan.noWorkTake,
          select: discoverProfileSelect(),
        })
      : [];
    const primaryProfiles = profilePages.flat();
    let primaryIndex = 0;
    let noWorkIndex = 0;
    const profiles = pagePlan.slots.map((kind) => {
      if (kind === "noWork") return noWorkProfiles[noWorkIndex++];
      return primaryProfiles[primaryIndex++];
    }).filter((profile) => profile !== undefined);
    return { total, profiles };
  });

  return {
    profiles: profiles.map((profile) => ({
      userId: profile.userId,
      displayName: profile.displayName,
      headline: profile.headline,
      location: profile.location,
      availabilityStatus: profile.availabilityStatus,
      avatarUrl: profile.avatarUrl,
      accountTypes: profile.user.capabilities,
      skills: profile.user.skills.map(({ skill }) => skill),
      workSampleCount: profile._count.projects,
      featuredWork: profile.projects[0] ?? null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function recommendProfiles(viewerId: string) {
  const viewer = await prisma.profile.findUnique({
    where: { userId: viewerId },
    select: {
      availabilityStatus: true,
      location: true,
      interests: true,
      goals: true,
      user: {
        select: {
          skills: { select: { skill: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  if (!viewer) return { recommendations: [] };

  const profiles = await prisma.profile.findMany({
    where: {
      userId: { not: viewerId }, visibility: { in: ["public", "members"] },
      user: { is: {
        onboardedAt: { not: null },
        blocksMade: { none: { blockedId: viewerId } },
        blocksReceived: { none: { blockerId: viewerId } },
        connectionsLow: { none: { userHighId: viewerId } },
        connectionsHigh: { none: { userLowId: viewerId } },
      } },
    },
      orderBy: [{ updatedAt: "desc" }, { displayName: "asc" }], take: 120,
    select: {
      userId: true, displayName: true, headline: true, location: true, availabilityStatus: true, avatarUrl: true,
      interests: true, goals: true,
      user: { select: { capabilities: true, skills: { select: { skill: { select: { id: true, name: true } } } } } },
      _count: { select: { projects: { where: { visibility: { in: ["public", "members"] } } } } },
      projects: { where: { visibility: { in: ["public", "members"] } }, orderBy: [{ isFeatured: "desc" }, { featuredOrder: "asc" }, { createdAt: "desc" }], take: 1, select: { title: true, imageUrl: true, workType: true } },
    },
  });
  const mutualCounts = await getMutualConnectionCounts(viewerId, profiles.map((profile) => profile.userId));
  const viewerSkillIds = new Set(viewer.user.skills.map(({ skill }) => skill.id));
  const viewerSkillNames = new Map(viewer.user.skills.map(({ skill }) => [skill.id, skill.name]));
  const viewerTopics = new Set([...viewer.interests, ...viewer.goals].map((item) => item.toLocaleLowerCase().trim()).filter(Boolean));
  const normalizedLocation = viewer.location?.toLocaleLowerCase().trim();

  const recommendations = profiles.map((profile) => {
    const sharedSkills = profile.user.skills.map(({ skill }) => skill).filter((skill) => viewerSkillIds.has(skill.id)).map((skill) => viewerSkillNames.get(skill.id) ?? skill.name);
    const sharedTopics = [...profile.interests, ...profile.goals].filter((item) => viewerTopics.has(item.toLocaleLowerCase().trim()));
    const mutualConnectionCount = mutualCounts.get(profile.userId) ?? 0;
    const sameLocation = Boolean(normalizedLocation && profile.location?.toLocaleLowerCase().trim() === normalizedLocation);
    const workSampleCount = profile._count.projects;
    const score = sharedSkills.length * 8 + sharedTopics.length * 5 + mutualConnectionCount * 2 + (sameLocation ? 3 : 0) + Math.min(workSampleCount, 5) * 5;
    const reasons = [
      ...(sharedSkills.length ? [`Shares ${sharedSkills.slice(0, 3).join(", ")}`] : []),
      ...(sharedTopics.length ? ["Similar interests"] : []),
      ...(mutualConnectionCount ? [`${mutualConnectionCount} mutual connection${mutualConnectionCount === 1 ? "" : "s"}`] : []),
      ...(sameLocation ? ["In your area"] : []),
      ...(workSampleCount ? [`${workSampleCount} work sample${workSampleCount === 1 ? "" : "s"}`] : []),
    ];
    return {
      userId: profile.userId, displayName: profile.displayName, headline: profile.headline,
      location: profile.location, availabilityStatus: profile.availabilityStatus, avatarUrl: profile.avatarUrl, accountTypes: profile.user.capabilities,
      skills: profile.user.skills.map(({ skill }) => skill), sharedSkills, mutualConnectionCount, reasons, score,
      workSampleCount,
      featuredWork: profile.projects[0] ?? null,
    };
  }).sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));

  return { recommendations: recommendations.slice(0, 12).map(({ score: _score, ...profile }) => profile) };
}
