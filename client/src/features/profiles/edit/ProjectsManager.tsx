import { useState } from "react";
import type { ReactElement } from "react";
import { ArrowDown, ArrowUp, Check, Plus } from "lucide-react";
import { Badge, Button, ExternalLink } from "../../../components/ui";
import { getApiErrorInfo } from "../../../lib/apiError";
import type { ProfileProject, ProfileSkill } from "../../../types/profile";
import { ProfileSection } from "../ProfileSection";
import { ConfirmDelete } from "./ConfirmDelete";
import { MAX_FEATURED_WORK_SAMPLES, MAX_PROJECTS } from "./portfolioSchemas";
import { useDeleteProject, useReorderFeaturedProjects } from "./portfolioMutations";
import { ProjectForm } from "./ProjectForm";

// Which form is open: none, the "add" form, or the "edit" form of one project.
type EditorState =
  | { kind: "closed" }
  | { kind: "add" }
  | { kind: "edit"; id: string };

interface ProjectsManagerProps {
  projects: ProfileProject[];
  // The skills on your profile (the choices inside the project form).
  skills: ProfileSkill[];
}

export function ProjectsManager({
  projects,
  skills,
}: ProjectsManagerProps): ReactElement {
  const deleteMutation = useDeleteProject();
  const reorderMutation = useReorderFeaturedProjects();

  const [editor, setEditor] = useState<EditorState>({ kind: "closed" });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [reorderError, setReorderError] = useState<string | null>(null);

  const isEditorOpen = editor.kind !== "closed";
  const atLimit = projects.length >= MAX_PROJECTS;
  const featuredProjects = projects.filter((project) => project.isFeatured);

  function handleSaved(message: string): void {
    setEditor({ kind: "closed" });
    setStatus(message);
  }

  function handleConfirmDelete(id: string): void {
    setDeleteError(null);
    deleteMutation.mutate(id, {
      onSuccess: () => {
        setDeletingId(null);
        setStatus("Project deleted.");
      },
      onError: (error: unknown) => {
        setDeleteError(getApiErrorInfo(error).message);
      },
    });
  }

  function moveFeaturedProject(projectId: string, direction: -1 | 1): void {
    const from = featuredProjects.findIndex((project) => project.id === projectId);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= featuredProjects.length || reorderMutation.isPending) return;
    const orderedIds = featuredProjects.map((project) => project.id);
    [orderedIds[from], orderedIds[to]] = [orderedIds[to], orderedIds[from]];
    setReorderError(null);
    reorderMutation.mutate(orderedIds, {
      onSuccess: () => setStatus("Pinned work order saved."),
      onError: (error: unknown) => setReorderError(getApiErrorInfo(error).message),
    });
  }

  return (
    <ProfileSection
      title="My Work"
      description={`${projects.length} of ${MAX_PROJECTS} work samples. Pin up to ${MAX_FEATURED_WORK_SAMPLES} and set their order on your profile.`}
    >
      {status ? (
        <p
          role="status"
          className="mb-4 flex items-center gap-1.5 text-sm text-success-strong"
        >
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          {status}
        </p>
      ) : null}
      {reorderError ? <p role="alert" className="mb-4 text-sm text-danger-strong">{reorderError}</p> : null}

      {projects.length === 0 && editor.kind !== "add" ? (
        <p className="text-sm text-muted">Nothing added yet.</p>
      ) : null}

      <ul className="space-y-4">
        {projects.map((project) => {
          const isEditing = editor.kind === "edit" && editor.id === project.id;
          const featuredIndex = project.isFeatured ? featuredProjects.findIndex((item) => item.id === project.id) : -1;

          return (
            <li key={project.id} className="rounded-xl border border-line p-4">
              {isEditing ? (
                <ProjectForm
                  profileSkills={skills}
                  featuredCount={featuredProjects.length}
                  initial={project}
                  onSaved={() => handleSaved("Work sample saved.")}
                  onCancel={() => setEditor({ kind: "closed" })}
                />
              ) : (
                <>
                  <h3 className="break-words text-base font-semibold text-navy">
                    {project.title}
                  </h3>
                  <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm text-ink">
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
                    <div className="mt-3 text-sm">
                      <ExternalLink href={project.projectUrl}>
                        View project
                      </ExternalLink>
                    </div>
                  ) : null}

                  {deletingId === project.id ? (
                    <ConfirmDelete
                      question={`Delete "${project.title}"?`}
                      isDeleting={deleteMutation.isPending}
                      error={deleteError}
                      onConfirm={() => handleConfirmDelete(project.id)}
                      onCancel={() => setDeletingId(null)}
                    />
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {project.isFeatured && featuredProjects.length > 1 ? <>
                        <Button variant="secondary" size="sm" disabled={isEditorOpen || reorderMutation.isPending || featuredIndex === 0} aria-label={`Move ${project.title} up among pinned work`} onClick={() => moveFeaturedProject(project.id, -1)}><ArrowUp className="h-4 w-4" aria-hidden="true" />Move up</Button>
                        <Button variant="secondary" size="sm" disabled={isEditorOpen || reorderMutation.isPending || featuredIndex === featuredProjects.length - 1} aria-label={`Move ${project.title} down among pinned work`} onClick={() => moveFeaturedProject(project.id, 1)}><ArrowDown className="h-4 w-4" aria-hidden="true" />Move down</Button>
                      </> : null}
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isEditorOpen}
                        aria-label={`Edit ${project.title}`}
                        onClick={() => {
                          setStatus(null);
                          setEditor({ kind: "edit", id: project.id });
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isEditorOpen}
                        aria-label={`Delete ${project.title}`}
                        onClick={() => {
                          setStatus(null);
                          setDeleteError(null);
                          setDeletingId(project.id);
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}

        {editor.kind === "add" ? (
          <li className="rounded-xl border border-brand p-4">
            <ProjectForm
              profileSkills={skills}
              featuredCount={featuredProjects.length}
              onSaved={() => handleSaved("Work sample added.")}
              onCancel={() => setEditor({ kind: "closed" })}
            />
          </li>
        ) : null}
      </ul>

      <div className="mt-4">
        <Button
          variant="secondary"
          disabled={isEditorOpen || atLimit}
          onClick={() => {
            setStatus(null);
            setEditor({ kind: "add" });
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
            Add a work sample
        </Button>
        {atLimit ? (
          <p className="mt-2 text-sm text-muted">
            You have reached the limit of {MAX_PROJECTS} work samples.
          </p>
        ) : null}
      </div>
    </ProfileSection>
  );
}
