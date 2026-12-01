import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "@tanstack/react-query";
import { Flag, X } from "lucide-react";
import { getApiErrorInfo } from "../../lib/apiError";
import { reportWorkSample } from "../../services/profileService";

const reportReasons = [
  ["stolen_work", "I believe this work was copied or stolen"],
  ["misleading_claim", "The contribution or results seem misleading"],
  ["confidential_content", "This appears to expose confidential information"],
  ["other", "Another concern"],
] as const;

interface WorkSampleReportButtonProps {
  userId: string;
  workId: string;
  title: string;
}

export function WorkSampleReportButton({ userId, workId, title }: WorkSampleReportButtonProps): ReactElement {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const mutation = useMutation({ mutationFn: (input: { reason: (typeof reportReasons)[number][0]; details?: string }) => reportWorkSample(userId, workId, input) });

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const details = String(form.get("details") ?? "").trim();
    setError("");
    mutation.mutate({
      reason: String(form.get("reason") ?? "other") as (typeof reportReasons)[number][0],
      ...(details ? { details } : {}),
    }, {
      onError: (cause) => setError(getApiErrorInfo(cause).message || "We couldn’t submit this report. Please try again."),
    });
  }

  function close(): void {
    setOpen(false);
    setError("");
    mutation.reset();
  }

  return <>
    <button type="button" onClick={() => { setError(""); setOpen(true); }} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-page hover:text-ink" aria-label={`Report work sample: ${title}`}>
      <Flag className="h-4 w-4" aria-hidden="true" />Report work
    </button>
    {open ? createPortal(
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4" onClick={close}>
        <section role="dialog" aria-modal="true" aria-labelledby="report-work-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <div><h2 id="report-work-title" className="text-lg font-semibold text-navy">Report this work sample</h2><p className="mt-1 line-clamp-2 text-sm text-muted">{title}</p></div>
            <button type="button" onClick={close} aria-label="Close report dialog" className="rounded-full p-1 text-muted hover:bg-page"><X className="h-5 w-5" aria-hidden="true" /></button>
          </div>
          {mutation.isSuccess ? <div className="mt-5 space-y-4"><p role="status" className="rounded-lg bg-success/10 p-3 text-sm text-success">Thanks. Your report was sent to the moderation team for review.</p><button type="button" onClick={close} className="w-full rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90">Done</button></div> :
            <form onSubmit={submit} className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-ink">Reason<select name="reason" defaultValue="stolen_work" className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2.5">{reportReasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="block text-sm font-medium text-ink">Details <span className="font-normal text-muted">(optional)</span><textarea name="details" rows={4} maxLength={800} className="mt-1.5 w-full resize-y rounded-lg border border-line bg-surface px-3 py-2.5 font-normal" placeholder="Share context that could help the review." /></label>
              {error ? <p role="alert" className="text-sm text-danger-strong">{error}</p> : null}
              <div className="flex justify-end gap-2"><button type="button" onClick={close} className="rounded-lg px-4 py-2 text-sm font-medium text-muted hover:bg-page">Cancel</button><button type="submit" disabled={mutation.isPending} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-50">{mutation.isPending ? "Submitting…" : "Submit report"}</button></div>
            </form>}
        </section>
      </div>, document.body) : null}
  </>;
}
