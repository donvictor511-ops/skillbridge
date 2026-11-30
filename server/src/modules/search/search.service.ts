import { prisma } from "../../db/prisma";
import { visiblePostWhere } from "../posts/postVisibility";

export interface GlobalSearchItem {
  id: string;
  type: "person" | "post" | "community" | "job" | "project" | "skill";
  title: string;
  description: string;
  imageUrl: string | null;
  meta: string | null;
  href: string;
}

const SEARCH_PAGE_SIZE = 5;

export async function globalSearch(viewerId: string, query: string, page = 1) {
  const term = query.trim();
  const skip = (page - 1) * SEARCH_PAGE_SIZE;
  const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });
  const [profiles, posts, postComments, communities, jobs, projects, portfolioProjects, skills, discussions, communityComments] = await Promise.all([
    prisma.profile.findMany({
      where: {
        visibility: { in: ["public", "members"] },
        userId: { not: viewerId },
        user: { is: { onboardedAt: { not: null }, blocksMade: { none: { blockedId: viewerId } }, blocksReceived: { none: { blockerId: viewerId } } } },
        OR: [{ displayName: contains(term) }, { headline: contains(term) }, { bio: contains(term) }, { location: contains(term) }, { user: { is: { skills: { some: { skill: { is: { name: contains(term) } } } } } } }],
      },
      orderBy: [{ updatedAt: "desc" }, { displayName: "asc" }, { userId: "asc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { userId: true, displayName: true, headline: true, location: true, avatarUrl: true },
    }),
    prisma.post.findMany({
      where: {
        AND: [
          visiblePostWhere(viewerId),
          {
            moderationStatus: "published",
            repostOfId: null,
            author: { is: { mutesReceived: { none: { muterId: viewerId } } } },
            OR: [{ content: contains(term) }, { author: { is: { profile: { is: { displayName: contains(term) } } } } }],
          },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { id: true, content: true, createdAt: true, author: { select: { profile: { select: { displayName: true } } } } },
    }),
    prisma.postComment.findMany({
      where: {
        moderationStatus: "published", content: contains(term),
        post: {
          is: {
            AND: [{ moderationStatus: "published" }, visiblePostWhere(viewerId)],
          },
        },
        author: { is: { blocksMade: { none: { blockedId: viewerId } }, blocksReceived: { none: { blockerId: viewerId } }, mutesReceived: { none: { muterId: viewerId } } } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { id: true, content: true, postId: true, createdAt: true, author: { select: { profile: { select: { displayName: true } } } } },
    }),
    prisma.community.findMany({
      where: { OR: [{ name: contains(term) }, { description: contains(term) }] },
      orderBy: [{ members: { _count: "desc" } }, { createdAt: "desc" }, { id: "asc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { id: true, name: true, description: true, _count: { select: { members: true } } },
    }),
    prisma.jobListing.findMany({
      where: { status: "open", OR: [{ title: contains(term) }, { description: contains(term) }, { category: contains(term) }] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { id: true, title: true, description: true, category: true, location: true },
    }),
    prisma.projectListing.findMany({
      where: { status: { in: ["open", "in_progress"] }, OR: [{ title: contains(term) }, { description: contains(term) }, { category: contains(term) }, { skills: { hasSome: [term] } }] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { id: true, title: true, description: true, category: true, skills: true },
    }),
    prisma.portfolioProject.findMany({
      where: {
        profile: {
          is: {
            visibility: { in: ["public", "members"] },
            user: {
              is: {
                onboardedAt: { not: null },
                blocksMade: { none: { blockedId: viewerId } },
                blocksReceived: { none: { blockerId: viewerId } },
              },
            },
          },
        },
        OR: [
          { title: contains(term) },
          { description: contains(term) },
          { skills: { some: { skill: { is: { name: contains(term) } } } } },
        ],
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: {
        id: true,
        title: true,
        description: true,
        imageUrl: true,
        profile: { select: { userId: true, displayName: true } },
        skills: { select: { skill: { select: { name: true } } } },
      },
    }),
    prisma.skill.findMany({
      where: {
        name: contains(term),
        users: {
          some: {
            user: {
              is: {
                onboardedAt: { not: null },
                blocksMade: { none: { blockedId: viewerId } },
                blocksReceived: { none: { blockerId: viewerId } },
                profile: { is: { visibility: { in: ["public", "members"] } } },
              },
            },
          },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { id: true, name: true },
    }),
    prisma.communityPost.findMany({
      where: { moderationStatus: "published", author: { is: { blocksMade: { none: { blockedId: viewerId } }, blocksReceived: { none: { blockerId: viewerId } } } }, community: { is: { members: { some: { userId: viewerId } } } }, OR: [{ content: contains(term) }, { community: { is: { name: contains(term) } } }] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { id: true, content: true, communityId: true, createdAt: true, community: { select: { name: true } } },
    }),
    prisma.communityComment.findMany({
      where: {
        moderationStatus: "published", content: contains(term),
        post: { is: { moderationStatus: "published", community: { is: { members: { some: { userId: viewerId } } } } } },
        author: { is: { blocksMade: { none: { blockedId: viewerId } }, blocksReceived: { none: { blockerId: viewerId } } } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: SEARCH_PAGE_SIZE + 1,
      select: { id: true, content: true, post: { select: { communityId: true, community: { select: { name: true } } } }, author: { select: { profile: { select: { displayName: true } } } } },
    }),
  ]);

  const items: GlobalSearchItem[] = [
    ...profiles.slice(0, SEARCH_PAGE_SIZE).map((profile) => ({ id: profile.userId, type: "person" as const, title: profile.displayName, description: profile.headline ?? "SkillBridge member", imageUrl: profile.avatarUrl, meta: profile.location, href: `/profile/${encodeURIComponent(profile.userId)}` })),
    ...posts.slice(0, SEARCH_PAGE_SIZE).map((post) => ({ id: post.id, type: "post" as const, title: post.author.profile?.displayName ?? "SkillBridge member", description: post.content, imageUrl: null, meta: "Post", href: `/posts#post-${encodeURIComponent(post.id)}` })),
    ...postComments.slice(0, SEARCH_PAGE_SIZE).map((comment) => ({ id: comment.id, type: "post" as const, title: comment.author.profile?.displayName ?? "SkillBridge member", description: comment.content, imageUrl: null, meta: "Comment", href: `/posts#post-${encodeURIComponent(comment.postId)}` })),
    ...discussions.slice(0, SEARCH_PAGE_SIZE).map((post) => ({ id: post.id, type: "post" as const, title: post.community.name, description: post.content, imageUrl: null, meta: "Community discussion", href: `/communities?communityId=${encodeURIComponent(post.communityId)}` })),
    ...communityComments.slice(0, SEARCH_PAGE_SIZE).map((comment) => ({ id: comment.id, type: "post" as const, title: comment.author.profile?.displayName ?? comment.post.community.name, description: comment.content, imageUrl: null, meta: `Reply in ${comment.post.community.name}`, href: `/communities?communityId=${encodeURIComponent(comment.post.communityId)}` })),
    ...communities.slice(0, SEARCH_PAGE_SIZE).map((community) => ({ id: community.id, type: "community" as const, title: community.name, description: community.description, imageUrl: null, meta: `${community._count.members} members`, href: `/communities?communityId=${encodeURIComponent(community.id)}` })),
    ...jobs.slice(0, SEARCH_PAGE_SIZE).map((job) => ({ id: job.id, type: "job" as const, title: job.title, description: job.description, imageUrl: null, meta: [job.category, job.location].filter(Boolean).join(" · "), href: `/jobs/${encodeURIComponent(job.id)}` })),
    ...projects.slice(0, SEARCH_PAGE_SIZE).map((project) => ({ id: project.id, type: "project" as const, title: project.title, description: project.description, imageUrl: null, meta: [project.category, project.skills.slice(0, 3).join(", ")].filter(Boolean).join(" · "), href: `/projects/${encodeURIComponent(project.id)}` })),
    ...portfolioProjects.slice(0, SEARCH_PAGE_SIZE).map((project) => ({ id: project.id, type: "project" as const, title: project.title, description: project.description, imageUrl: project.imageUrl, meta: [project.profile.displayName, project.skills.map(({ skill }) => skill.name).slice(0, 3).join(", ")].filter(Boolean).join(" · "), href: `/profile/${encodeURIComponent(project.profile.userId)}#projects` })),
    ...skills.slice(0, SEARCH_PAGE_SIZE).map((skill) => ({ id: skill.id, type: "skill" as const, title: skill.name, description: `Explore professionals who list ${skill.name}.`, imageUrl: null, meta: "Skill", href: `/discover?skill=${encodeURIComponent(skill.name)}&page=1&limit=12` })),
  ];

  return {
    query: term,
    groups: {
      people: items.filter((item) => item.type === "person"),
      posts: items.filter((item) => item.type === "post"),
      communities: items.filter((item) => item.type === "community"),
      jobs: items.filter((item) => item.type === "job"),
      projects: items.filter((item) => item.type === "project"),
      skills: items.filter((item) => item.type === "skill"),
    },
    total: items.length,
    page,
    hasMore: [profiles, posts, postComments, communities, jobs, projects, portfolioProjects, skills, discussions, communityComments].some((rows) => rows.length > SEARCH_PAGE_SIZE),
  };
}
