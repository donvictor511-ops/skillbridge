import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { FolderOpen, X } from "lucide-react";
import { Badge, Card, ExternalLink } from "../../components/ui";
import { isSafeHttpsUrl } from "../../lib/url";
import type { ProfileProject, WorkSampleType } from "../../types/profile";
import { EmptySectionNote, ProfileSection } from "./ProfileSection";

interface ProjectImageProps {
  src: string | null;
  title: string;
}

// The project picture, or a neutral icon if there is none or it fails to load.
function ProjectImage({ src, title }: ProjectImageProps): ReactElement {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const imageSrc =
    src !== null && isSafeHttpsUrl(src) && src !== failedSrc ? src : null;

  return (
    <div className="flex aspect-video w-full items-center justify-center overflow-hidden bg-accent/15 text-navy">
      {imageSrc !== null ? (
        <img
          src={imageSrc}
          alt={`Preview of ${title}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(imageSrc)}
          className="h-full w-full object-cover"
        />
      ) : (
        <FolderOpen className="h-10 w-10" aria-hidden="true" />
      )}
    </div>
  );
}

interface ProjectsSectionProps {
  projects: ProfileProject[];
  isOwner: boolean;
}

const workTypeLabels: Record<WorkSampleType, string> = {
  project: "Project",
  design: "Design",
  writing: "Writing",
  marketing_campaign: "Marketing campaign",
  product: "Product",
  service: "Service",
  video_media: "Video or media",
  case_study: "Case study",
  achievement: "Achievement",
  other: "Other work",
};

function formatWorkDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export function ProjectsSection({
  projects,
  isOwner,
}: ProjectsSectionProps): ReactElement | null {
  const [selectedProject, setSelectedProject] = useState<ProfileProject | null>(null);

  useEffect(() => {
    if (!selectedProject) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedProject(null);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [selectedProject]);

  if (projects.length === 0 && !isOwner) {
    return null;
  }

  return (
    <>
    <ProfileSection
      title="My Work"
      description={
        projects.length > 0
          ? "Work samples and projects that show what this person can do."
          : undefined
      }
    >
      {projects.length === 0 ? (
        <EmptySectionNote />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {projects.map((project) => (
            <li key={project.id}>
              <Card
                padding="none"
                className="flex h-full flex-col overflow-hidden"
              >
                <ProjectImage src={project.imageUrl} title={project.title} />
                <div className="flex flex-1 flex-col p-4">
                  <div className="mb-2 flex flex-wrap gap-1.5"><Badge tone="accent">{workTypeLabels[project.workType]}</Badge>{project.isFeatured ? <Badge tone="brand">Featured</Badge> : null}</div>
                  <h3 className="break-words text-base font-semibold text-navy">{project.title}</h3>
                  {project.professionalField || project.role || formatWorkDate(project.completedAt) ? <p className="mt-1 text-xs text-muted">{[project.professionalField, project.role, formatWorkDate(project.completedAt)].filter(Boolean).join(" · ")}</p> : null}
                  <p className="mt-1 line-clamp-4 break-words text-sm text-ink">
                    {project.description}
                  </p>

                  {project.skills.length > 0 ? (
                    <ul
                      className="mt-3 flex flex-wrap gap-1.5"
                      aria-label="Skills used"
                    >
                      {project.skills.map((skill) => (
                        <li key={skill.id}>
                          <Badge tone="brand">{skill.name}</Badge>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {project.projectUrl ? (
                    <div className="mt-4 text-sm">
                      <ExternalLink href={project.projectUrl}>
                        Open work link
                      </ExternalLink>
                    </div>
                  ) : null}
                  <button type="button" onClick={() => setSelectedProject(project)} className="mt-4 min-h-10 self-start rounded-lg px-3 text-sm font-semibold text-brand hover:bg-brand/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    View details
                  </button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </ProfileSection>
    {selectedProject ? <div role="dialog" aria-modal="true" aria-labelledby="work-detail-title" onClick={() => setSelectedProject(null)} className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/55 p-4" >
      <article onClick={(event) => event.stopPropagation()} className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="relative">
          <ProjectImage src={selectedProject.imageUrl} title={selectedProject.title} />
          <button type="button" onClick={() => setSelectedProject(null)} aria-label="Close work details" className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-surface/90 text-ink shadow hover:bg-surface"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-brand">{workTypeLabels[selectedProject.workType]} · Self-submitted</p><h2 id="work-detail-title" className="mt-1 break-words text-2xl font-bold text-navy">{selectedProject.title}</h2>{selectedProject.professionalField || selectedProject.role || formatWorkDate(selectedProject.completedAt) ? <p className="mt-2 text-sm text-muted">{[selectedProject.professionalField, selectedProject.role, formatWorkDate(selectedProject.completedAt)].filter(Boolean).join(" · ")}</p> : null}</div>
          <p className="whitespace-pre-line break-words text-sm leading-6 text-ink">{selectedProject.description}</p>
          {selectedProject.outcome ? <div><h3 className="text-sm font-semibold text-navy">Results or outcomes</h3><p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">{selectedProject.outcome}</p></div> : null}
          {selectedProject.skills.length ? <div><h3 className="text-sm font-semibold text-navy">Skills used</h3><ul className="mt-2 flex flex-wrap gap-2">{selectedProject.skills.map((skill) => <li key={skill.id}><Badge tone="brand">{skill.name}</Badge></li>)}</ul></div> : null}
          {selectedProject.projectUrl ? <ExternalLink href={selectedProject.projectUrl}>Open work link</ExternalLink> : null}
          {selectedProject.repositoryUrl ? <ExternalLink href={selectedProject.repositoryUrl}>Open repository or source</ExternalLink> : null}
          <p className="border-t border-line pt-3 text-xs leading-5 text-muted">This sample was added by the profile owner. A link or image does not independently verify ownership or contribution.</p>
        </div>
      </article>
    </div> : null}
    </>
  );
}
