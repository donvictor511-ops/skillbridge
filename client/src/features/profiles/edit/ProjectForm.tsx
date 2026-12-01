import { useState } from "react";
import type { ChangeEvent, FormEvent, ReactElement } from "react";
import { CircleAlert } from "lucide-react";
import { ChoiceGroup } from "../../../components/forms/ChoiceGroup";
import type { ChoiceOption } from "../../../components/forms/ChoiceGroup";
import { Button, ErrorMessage, Input, Select, Textarea } from "../../../components/ui";
import { getApiErrorInfo } from "../../../lib/apiError";
import { toTopLevelErrors } from "../../../lib/fieldErrors";
import { focusFirstInvalidField } from "../../../lib/forms";
import { isSafeHttpsUrl } from "../../../lib/url";
import { toFieldErrors } from "../../../lib/zodErrors";
import type { ProfileProject, ProfileSkill } from "../../../types/profile";
import type { ProjectInput } from "../../../types/portfolioEdit";
import { uploadWorkPreviewImage } from "../../../services/portfolioEditService";
import { MAX_FEATURED_WORK_SAMPLES, MAX_PROJECT_SKILLS, projectFormSchema, workSampleLinkLabels, workSampleTypeOptions } from "./portfolioSchemas";
import type { ProjectFormValues } from "./portfolioSchemas";
import { useCreateProject, useReplaceProject } from "./portfolioMutations";

const FIELD_ORDER = [
  "title",
  "workType",
  "professionalField",
  "role",
  "completedAt",
  "description",
  "outcome",
  "projectUrl",
  "repositoryUrl",
  "imageUrl",
  "visibility",
  "skillIds",
] as const;

function toFormValues(
  initial: ProfileProject | undefined,
  profileSkills: ProfileSkill[],
): ProjectFormValues {
  if (!initial) {
    return {
      title: "",
      description: "",
      workType: "project",
      professionalField: "",
      role: "",
      completedAt: "",
      outcome: "",
      projectUrl: "",
      repositoryUrl: "",
      imageUrl: "",
      visibility: "members",
      isFeatured: false,
      skillIds: [],
    };
  }

  // Only keep skills that are still on the profile.
  const profileSkillIds = profileSkills.map((skill) => skill.id);

  return {
    title: initial.title,
    description: initial.description,
    workType: initial.workType,
    professionalField: initial.professionalField ?? "",
    role: initial.role ?? "",
    completedAt: initial.completedAt ?? "",
    outcome: initial.outcome ?? "",
    projectUrl: initial.projectUrl ?? "",
    repositoryUrl: initial.repositoryUrl ?? "",
    imageUrl: initial.imageUrl ?? "",
    visibility: initial.visibility,
    isFeatured: initial.isFeatured,
    skillIds: initial.skills
      .map((skill) => skill.id)
      .filter((id) => profileSkillIds.includes(id)),
  };
}

function toInput(values: ProjectFormValues): ProjectInput {
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    workType: values.workType,
    professionalField: values.professionalField.trim() || null,
    role: values.role.trim() || null,
    completedAt: values.completedAt || null,
    outcome: values.outcome.trim() || null,
    projectUrl:
      values.projectUrl.trim() === "" ? null : values.projectUrl.trim(),
    repositoryUrl: values.repositoryUrl.trim() || null,
    imageUrl: values.imageUrl.trim() === "" ? null : values.imageUrl.trim(),
    visibility: values.visibility,
    isFeatured: values.isFeatured,
    skillIds: values.skillIds,
  };
}

interface ImagePreviewProps {
  url: string;
}

// Loads the picture ONLY when this component is shown, which happens only after
// the person presses "Show preview". If the picture cannot be loaded, we say so
// in words, with an icon.
function ImagePreview({ url }: ImagePreviewProps): ReactElement {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (failedUrl === url) {
    return (
      <p className="flex items-start gap-1.5 text-sm text-danger-strong">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          We could not load this image. Check the link, or leave it empty. Your
          work sample will show a neutral icon instead.
        </span>
      </p>
    );
  }

  return (
    <img
      src={url}
      alt="Preview of the work sample image"
      referrerPolicy="no-referrer"
      onError={() => setFailedUrl(url)}
      className="aspect-video w-full rounded-xl border border-line object-cover"
    />
  );
}

interface ProjectFormProps {
  // The skills on your profile: the only skills a project can use.
  profileSkills: ProfileSkill[];
  featuredCount: number;
  // Present when editing an existing project. Missing when adding a new one.
  initial?: ProfileProject;
  onSaved: () => void;
  onCancel: () => void;
}

export function ProjectForm({
  profileSkills,
  featuredCount,
  initial,
  onSaved,
  onCancel,
}: ProjectFormProps): ReactElement {
  const createMutation = useCreateProject();
  const replaceMutation = useReplaceProject();

  const [values, setValues] = useState<ProjectFormValues>(() =>
    toFormValues(initial, profileSkills),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  // The link whose picture the person asked to see.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const isSaving = createMutation.isPending || replaceMutation.isPending;
  const linkLabels = workSampleLinkLabels[values.workType];
  const canFeature = Boolean(initial?.isFeatured) || featuredCount < MAX_FEATURED_WORK_SAMPLES;

  const trimmedImageUrl = values.imageUrl.trim();
  const canPreview = isSafeHttpsUrl(trimmedImageUrl);
  // Show the preview only while the field still holds the link that was previewed.
  const showPreview = previewUrl !== null && previewUrl === trimmedImageUrl;

  const skillOptions: ChoiceOption<string>[] = profileSkills.map((skill) => ({
    value: skill.id,
    label: skill.name,
  }));

  function change(next: Partial<ProjectFormValues>): void {
    setValues((previous) => ({ ...previous, ...next }));
    setErrors((previous) => {
      const remaining = { ...previous };
      for (const key of Object.keys(next)) {
        delete remaining[key];
      }
      return remaining;
    });
  }

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setImageUploadError(null);
    if (!(["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setImageUploadError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageUploadError("Choose an image smaller than 5 MB.");
      return;
    }

    setIsUploadingImage(true);
    try {
      const imageUrl = await uploadWorkPreviewImage(file);
      change({ imageUrl });
      setPreviewUrl(imageUrl);
    } catch (error: unknown) {
      setImageUploadError(getApiErrorInfo(error).message || "We couldn’t upload this image. Please try again.");
    } finally {
      setIsUploadingImage(false);
    }
  }

  function handleError(error: unknown): void {
    const info = getApiErrorInfo(error);
    const topLevel = toTopLevelErrors(info.fieldErrors);

    setErrors(topLevel);
    setFormError(info.message);
    focusFirstInvalidField(topLevel, FIELD_ORDER, "proj");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setFormError(null);

    const result = projectFormSchema.safeParse(values);
    if (!result.success) {
      const fieldErrors = toFieldErrors(result.error);
      setErrors(fieldErrors);
      focusFirstInvalidField(fieldErrors, FIELD_ORDER, "proj");
      return;
    }

    const input = toInput(result.data);
    const callbacks = { onSuccess: () => onSaved(), onError: handleError };

    if (initial) {
      replaceMutation.mutate({ id: initial.id, input }, callbacks);
    } else {
      createMutation.mutate(input, callbacks);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <h3 className="text-base font-semibold text-navy">
        {initial ? "Edit work sample" : "Add a work sample"}
      </h3>
      <p className="text-sm text-muted">Add a project, design, article, campaign, product, service, or other example. Work samples are shown as self-submitted unless independently confirmed.</p>

      {formError ? (
        <ErrorMessage title="Could not save this work sample" message={formError} />
      ) : null}

      <Input
        id="proj-title"
        label="Work title"
        required
        autoFocus
        value={values.title}
        onChange={(event) => change({ title: event.target.value })}
        error={errors.title}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Work type" value={values.workType} onChange={(event) => change({ workType: event.target.value as ProjectFormValues["workType"] })}>
          {workSampleTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
        <Input id="proj-professionalField" label="Professional field (optional)" maxLength={100} placeholder="e.g. Photography, sales, UX design" value={values.professionalField} onChange={(event) => change({ professionalField: event.target.value })} error={errors.professionalField} />
        <Input id="proj-role" label="Your role (optional)" maxLength={120} placeholder="e.g. Lead designer, editor, founder" value={values.role} onChange={(event) => change({ role: event.target.value })} error={errors.role} />
        <Input id="proj-completedAt" label="Completion or publication date (optional)" type="date" value={values.completedAt} onChange={(event) => change({ completedAt: event.target.value })} error={errors.completedAt} />
      </div>

      <Textarea
        id="proj-description"
        label="What did you create or contribute?"
        required
        rows={5}
        hint={`Describe the work, your role, and any outcomes. ${values.description.length} of 2000 characters.`}
        value={values.description}
        onChange={(event) => change({ description: event.target.value })}
        error={errors.description}
      />

      <Textarea id="proj-outcome" label="Results or outcomes (optional)" rows={3} maxLength={1000} hint={`${values.outcome.length}/1000 characters`} value={values.outcome} onChange={(event) => change({ outcome: event.target.value })} error={errors.outcome} />

      <Input
        id="proj-projectUrl"
        label={linkLabels.workLabel}
        type="url"
        inputMode="url"
        autoComplete="off"
        hint={linkLabels.workHint}
        value={values.projectUrl}
        onChange={(event) => change({ projectUrl: event.target.value })}
        error={errors.projectUrl}
      />

      <Input id="proj-repositoryUrl" label={linkLabels.sourceLabel} type="url" inputMode="url" autoComplete="off" hint={linkLabels.sourceHint} value={values.repositoryUrl} onChange={(event) => change({ repositoryUrl: event.target.value })} error={errors.repositoryUrl} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Who can see this work?" value={values.visibility} onChange={(event) => change({ visibility: event.target.value as ProjectFormValues["visibility"] })}>
          <option value="public">Public</option><option value="members">SkillBridge members</option><option value="private">Only me</option>
        </Select>
        <label className="flex min-h-11 items-center gap-2 self-end rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink"><input type="checkbox" checked={values.isFeatured} disabled={!values.isFeatured && !canFeature} onChange={(event) => change({ isFeatured: event.target.checked })} className="h-4 w-4 accent-[var(--color-brand)] disabled:opacity-50" />Pin this work near the top</label>
      </div>
      {!canFeature && !values.isFeatured ? <p className="text-xs text-muted">You can pin up to {MAX_FEATURED_WORK_SAMPLES} work samples. Unpin one to make room.</p> : null}

      <div>
      <Input
          id="proj-imageUrl"
          label="Preview image link (optional)"
          type="url"
          inputMode="url"
          autoComplete="off"
          hint="Paste a public image link, or upload an image below. Use https://"
          value={values.imageUrl}
          onChange={(event) => change({ imageUrl: event.target.value })}
          error={errors.imageUrl}
        />

        <div className="mt-3 rounded-xl border border-line bg-page p-3">
          <label htmlFor="proj-imageUpload" className="block text-sm font-medium text-ink">Upload from your device <span className="font-normal text-muted">(optional)</span></label>
          <input id="proj-imageUpload" type="file" accept="image/jpeg,image/png,image/webp" disabled={isSaving || isUploadingImage} onChange={(event) => void handleImageUpload(event)} className="mt-2 block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-surface file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink hover:file:bg-brand/10 disabled:opacity-50" />
          <p className="mt-2 text-xs leading-5 text-muted">JPEG, PNG, or WebP up to 5 MB. Don’t upload client-confidential material unless you have permission to share it.</p>
          {isUploadingImage ? <p role="status" className="mt-2 text-sm text-brand">Uploading and preparing your preview…</p> : null}
          {imageUploadError ? <p role="alert" className="mt-2 text-sm text-danger-strong">{imageUploadError}</p> : null}
        </div>

        <div className="mt-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!canPreview}
            onClick={() => setPreviewUrl(trimmedImageUrl)}
          >
            Show preview
          </Button>
          <p className="mt-1 text-sm text-muted">
            Uploads show a preview immediately. For a public image link, nothing
            loads until you press this button.
          </p>
        </div>

        {showPreview && previewUrl !== null ? (
          <div className="mt-3 max-w-md">
            <ImagePreview url={previewUrl} />
          </div>
        ) : null}
      </div>

      {profileSkills.length === 0 ? (
        <p className="rounded-xl border border-line bg-page p-3 text-sm text-muted">
          You have no skills on your profile yet. Add skills in the{" "}
          <span className="font-semibold text-ink">Skills</span> section first,
          then come back to link them to this project.
        </p>
      ) : (
        <ChoiceGroup
          id="proj-skillIds"
          legend="Skills used in this project"
          hint={`Choose from your own skills. Up to ${MAX_PROJECT_SKILLS}. These are the skills you used in this work.`}
          options={skillOptions}
          selected={values.skillIds}
          maxSelected={MAX_PROJECT_SKILLS}
          onChange={(next) => change({ skillIds: next })}
          error={errors.skillIds}
        />
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onCancel} disabled={isSaving || isUploadingImage}>
          Cancel
        </Button>
        <Button type="submit" loading={isSaving || isUploadingImage} disabled={isUploadingImage}>
          {isUploadingImage ? "Uploading image…" : isSaving ? "Saving..." : initial ? "Save work sample" : "Add work sample"}
        </Button>
      </div>
    </form>
  );
}
