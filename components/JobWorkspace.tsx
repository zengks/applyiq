'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Application, AppStatus, JobMaterial, JobWorkspaceData } from '@/lib/types';
import { useStore } from '@/lib/store';
import { AI_DATA_NOTICE } from '@/lib/ai';
import {
  analysisSaveParams,
  checked,
  loadJobWorkspace,
  localDate,
  mergeSavedFields,
  sameFields,
} from '@/lib/jobWorkspace';
import { STATUS_LABELS, postingHeadline } from '@/lib/utils';
import { useWorkspaceDraft } from '@/lib/useWorkspaceDraft';
import { recoverDetails } from '@/lib/workspaceDraft';
import dynamic from 'next/dynamic';
import type { PlannerHandle } from '@/components/JobPlanning';
const JobPlanning = dynamic(() => import('@/components/JobPlanning'), {
  loading: () => <p role="status">Loading interview workspace…</p>,
});

const STATUSES: AppStatus[] = ['saved', 'applied', 'interview', 'offer', 'rejected'];
const dateTime = (value: string) => new Date(value).toLocaleString();
const detailsFor = (app: Application) => ({
  description: app.description ?? '',
  nextAction: app.nextAction ?? '',
  nextActionDue: app.nextActionDue ?? '',
  nextActionDone: app.nextActionDone ?? false,
  appliedAt: app.appliedAt ?? '',
  notes: app.notes,
});
type EditableDetails = ReturnType<typeof detailsFor>;
const emptyResumeDraft = { name: '', text: '' };
function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function JobWorkspace({
  application,
  initialSection = 'overview',
}: {
  application: Application;
  initialSection?: 'overview' | 'planning';
}) {
  const {
    darkMode,
    dispatch,
    workspaceClient,
    saveWorkspace,
    syncStatus,
    retrySave,
    resumes,
    checkPostings,
    checkingPostingIds,
    accountId,
  } = useStore();
  const [tab, setTab] = useState<'overview' | 'materials' | 'planning' | 'history'>(initialSection);
  const [data, setData] = useState<JobWorkspaceData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadedOwner, setLoadedOwner] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [plannerDirty, setPlannerDirty] = useState(false);
  const [plannerBusy, setPlannerBusy] = useState(false);
  const planner = useRef<PlannerHandle>(null);
  const [details, setDetails] = useState(() => detailsFor(application));
  const [savedDetails, setSavedDetails] = useState(() => detailsFor(application));
  const [resumeId, setResumeId] = useState(application.selectedResumeId ?? '');
  const [vaultId, setVaultId] = useState('');
  const [resumeDraft, setResumeDraft] = useState(emptyResumeDraft);
  const { name: resumeName, text: resumeText } = resumeDraft;
  const [analysisId, setAnalysisId] = useState('');
  const [letterId, setLetterId] = useState('');
  const [letterTitle, setLetterTitle] = useState('Cover letter');
  const [letterText, setLetterText] = useState('');
  const [letterSource, setLetterSource] = useState<string | null>(null);
  const [savedLetterText, setSavedLetterText] = useState('');
  const [savedLetterTitle, setSavedLetterTitle] = useState('Cover letter');
  const [submittedOn, setSubmittedOn] = useState(localDate);
  const [submissionLetter, setSubmissionLetter] = useState('');
  const panel = useRef<HTMLElement>(null);
  const detailsForm = useRef<HTMLFormElement>(null);
  const submissionDateField = useRef<HTMLInputElement>(null);
  const queuedResume = useRef<{
    id: string;
    draft: typeof resumeDraft | null;
  } | null>(null);
  const queuedLetter = useRef<{
    id: string;
    text: string;
    title: string;
  } | null>(null);
  const queuedDetails = useRef<{
    fields: Array<keyof EditableDetails>;
    values: EditableDetails;
  } | null>(null);
  const queuedAnalysis = useRef<string | null>(null);
  const detailsBaseline = useRef(savedDetails);
  const dirtyDetails = !sameFields(details, savedDetails);
  const dirtyResume = !!resumeText.trim() || !!resumeName.trim();
  const dirtyLetter = letterText !== savedLetterText || letterTitle !== savedLetterTitle;
  const dirty = dirtyDetails || dirtyResume || dirtyLetter || plannerDirty;
  const disabled = busy || plannerBusy || syncStatus.pending > 0 || !data || !!loadError;
  const resumeVersions = data?.materials.filter((item) => item.kind === 'resume') ?? [];
  const analyses = data?.materials.filter((item) => item.kind === 'analysis') ?? [];
  const letters = data?.materials.filter((item) => item.kind === 'cover_letter') ?? [];
  const selectedResume = resumeVersions.find((item) => item.id === resumeId);
  const selectedAnalysis = analyses.find((item) => item.id === analysisId);
  const draftData = useMemo(
    () => ({
      details,
      baseline: savedDetails,
      resumeName,
      resumeText,
      letterId,
      letterTitle,
      letterText,
      letterSource,
      savedLetterText,
      savedLetterTitle,
    }),
    [
      details,
      savedDetails,
      resumeName,
      resumeText,
      letterId,
      letterTitle,
      letterText,
      letterSource,
      savedLetterText,
      savedLetterTitle,
    ],
  );
  function captureDetails() {
    const form = detailsForm.current;
    if (!form) return details;
    const value = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null)?.value ?? '';
    return {
      description: value('description'),
      nextAction: value('nextAction'),
      nextActionDue: value('nextActionDue'),
      appliedAt: value('appliedAt'),
      notes: value('notes'),
      nextActionDone:
        (form.elements.namedItem('nextActionDone') as HTMLInputElement | null)?.checked ?? false,
    };
  }
  const recovery = useWorkspaceDraft(
    accountId && loadedOwner === accountId ? accountId : null,
    application.id,
    draftData,
    !!data && !loadError,
    () => ({ ...draftData, details: captureDetails() }),
  );

  function restoreDraft() {
    const draft = recovery.candidate?.data;
    if (!draft || !data) return;
    if (dirty && !window.confirm('Replace the current unsaved edits with the recovery draft?'))
      return;
    const restored = recoverDetails(savedDetails, draft);
    setDetails(restored.details);
    setResumeDraft({ name: draft.resumeName, text: draft.resumeText });
    if (
      draft.letterText !== draft.savedLetterText ||
      draft.letterTitle !== draft.savedLetterTitle
    ) {
      const existing = letters.find(
        (item) => item.title === draft.letterTitle && item.body.text === draft.letterText,
      );
      if (existing) {
        setLetterId(existing.id);
        setLetterText(existing.body.text);
        setLetterTitle(existing.title);
        setSavedLetterText(existing.body.text);
        setSavedLetterTitle(existing.title);
        setLetterSource(existing.body.analysisVersionId);
      } else {
        const source = letters.find((item) => item.id === draft.letterId);
        setLetterId(source?.id ?? '');
        setLetterText(draft.letterText);
        setLetterTitle(draft.letterTitle);
        setSavedLetterText(source?.body.text ?? '');
        setSavedLetterTitle(source?.title ?? 'Cover letter');
        setLetterSource(
          analyses.some((item) => item.id === draft.letterSource) ? draft.letterSource : null,
        );
      }
    }
    recovery.dismiss();
    setNotice(
      restored.conflicts
        ? 'Draft restored. Some saved fields changed since this draft was made; review your edits before saving.'
        : 'Draft restored for review. It has not been saved to the database.',
    );
  }

  useEffect(() => {
    detailsBaseline.current = savedDetails;
  }, [savedDetails]);

  useEffect(() => {
    if (syncStatus.pending) return;
    let active = true;
    void loadJobWorkspace(workspaceClient, application.id)
      .then((result) => {
        if (!active) return;
        setData(result);
        setLoadError('');
        setLoadedOwner(result.application.ownerId ?? null);
        const incoming = detailsFor(result.application);
        const previousBaseline = detailsBaseline.current;
        setDetails((current) => mergeSavedFields(current, previousBaseline, incoming));
        detailsBaseline.current = incoming;
        setSavedDetails(incoming);
        let confirmed = false;
        const pendingResume = queuedResume.current;
        if (pendingResume && result.materials.some((item) => item.id === pendingResume.id)) {
          setResumeDraft((draft) => (draft === pendingResume.draft ? emptyResumeDraft : draft));
          setResumeId(pendingResume.id);
          queuedResume.current = null;
          confirmed = true;
        }
        const pendingLetter = queuedLetter.current;
        if (pendingLetter && result.materials.some((item) => item.id === pendingLetter.id)) {
          setSavedLetterText(pendingLetter.text);
          setSavedLetterTitle(pendingLetter.title);
          setLetterId(pendingLetter.id);
          queuedLetter.current = null;
          confirmed = true;
        }
        const pendingDetails = queuedDetails.current;
        if (
          pendingDetails?.fields.every((field) => incoming[field] === pendingDetails.values[field])
        ) {
          queuedDetails.current = null;
          confirmed = true;
        }
        if (
          queuedAnalysis.current &&
          result.materials.some((item) => item.id === queuedAnalysis.current)
        ) {
          setAnalysisId(queuedAnalysis.current);
          queuedAnalysis.current = null;
          confirmed = true;
        }
        if (confirmed)
          setNotice((previous) =>
            previous.includes('queued') ? 'Queued changes were saved successfully.' : previous,
          );
        setResumeId(
          (previous) =>
            previous ||
            result.application.selectedResumeId ||
            result.materials.find((item) => item.kind === 'resume')?.id ||
            '',
        );
        setAnalysisId(
          (previous) =>
            previous || result.materials.find((item) => item.kind === 'analysis')?.id || '',
        );
        void dispatch({ type: 'SYNC_APP', app: result.application });
      })
      .catch((error) => {
        console.error('Workspace load failed:', error);
        if (active)
          setLoadError(
            'Could not load this workspace. Your saved materials have not been replaced.',
          );
      });
    return () => {
      active = false;
    };
  }, [application.id, accountId, workspaceClient, dispatch, syncStatus.pending, refresh]);

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, busy]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('button')?.focus();
    return () => previous?.focus();
  }, []);

  function close() {
    if (busy || plannerBusy) return;
    const planningEdits = planner.current?.isDirty() ?? false;
    const dirtyNow = dirty || planningEdits || !sameFields(captureDetails(), savedDetails);
    if (
      !dirtyNow ||
      window.confirm(
        planningEdits
          ? 'Discard unsaved planning edits? Device recovery covers only job and material fields.'
          : syncStatus.pending
            ? 'Close this workspace? Queued saves will stay pending; edits you have not saved will be discarded.'
            : recovery.enabled
              ? 'Close this workspace and keep your edits as a recovery draft on this device? They still need to be saved to the database.'
              : 'Discard unsaved edits? Saved versions will stay available.',
      )
    ) {
      recovery.flush();
      void dispatch({ type: 'CLOSE_DETAIL' });
    }
  }
  async function save(
    run: Parameters<typeof saveWorkspace>[0],
    success: string,
    onRejected?: () => void,
  ) {
    if (disabled) return false;
    setBusy(true);
    setNotice('');
    try {
      let rejection = '';
      const saved = await saveWorkspace(run, (message) => {
        rejection = message;
        onRejected?.();
        setNotice(message);
      });
      setNotice(
        saved
          ? success
          : rejection || 'This change is queued. Keep the page open and use Retry save above.',
      );
      if (saved) setRefresh((value) => value + 1);
      return saved;
    } finally {
      setBusy(false);
    }
  }
  async function saveDetails() {
    if (!detailsForm.current) return;
    // Read the submitted controls as well as React state. Native date pickers
    // and browser autofill can update a control without an onChange event.
    const values = captureDetails();
    setDetails(values);
    const baseline = detailsBaseline.current;
    const fields = (Object.keys(values) as Array<keyof EditableDetails>).filter(
      (field) => values[field] !== baseline[field],
    );
    if (!fields.length) {
      setNotice('No changes to save.');
      return;
    }
    queuedDetails.current = { fields, values };
    const update = {
      ...(fields.includes('description') && {
        description: values.description,
        captured_at: new Date().toISOString(),
      }),
      ...(fields.includes('appliedAt') && { applied_at: values.appliedAt || null }),
      ...(fields.includes('nextAction') && { next_action: values.nextAction }),
      ...(fields.includes('nextActionDue') && { next_action_due: values.nextActionDue || null }),
      ...(fields.includes('nextActionDone') && { next_action_done: values.nextActionDone }),
      ...(fields.includes('notes') && { notes: values.notes }),
    };
    const saved = await save(
      async (client) => {
        checked(
          await client
            .from('applications')
            .update(update)
            .eq('id', application.id)
            .select('id')
            .single(),
        );
      },
      'Job details and next action saved.',
      () => { queuedDetails.current = null; },
    );
    if (saved) {
      const changes = Object.fromEntries(fields.map((field) => [field, values[field]]));
      setSavedDetails((current) => ({ ...current, ...changes }));
    }
  }
  async function attachResume(source: {
    name: string;
    text: string;
    filePath: string | null;
    sourceResumeId: string | null;
  }) {
    const id = crypto.randomUUID();
    const draft = source.sourceResumeId ? null : resumeDraft;
    queuedResume.current = { id, draft };
    const saved = await save(
      async (client) => {
        checked(
          await client.rpc('save_application_material', {
            record_id: id,
            job_id: application.id,
            material_kind: 'resume',
            material_title: source.name.slice(0, 200),
            material_body: source,
          }),
        );
      },
      'Résumé snapshot saved. Future vault edits will not change this version.',
      () => { queuedResume.current = null; },
    );
    if (saved) {
      setResumeId(id);
      setResumeDraft((current) => (current === draft ? emptyResumeDraft : current));
    }
  }
  async function analyze() {
    const postingText = savedDetails.description;
    if (disabled || dirtyDetails || !selectedResume || (!postingText.trim() && !application.url))
      return;
    setBusy(true);
    setNotice('Analyzing the saved posting and selected résumé…');
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobUrl: application.url,
          jobDescription: postingText,
          resumeText: selectedResume.body.text,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Analysis failed.');
      const params = analysisSaveParams(
        application.id,
        result,
        {
          jobUrl: application.url,
          jobDescription: postingText,
          resumeText: selectedResume.body.text,
          resumeName: selectedResume.body.name,
          sourceResumeId: selectedResume.body.sourceResumeId,
          filePath: selectedResume.body.filePath,
        },
        selectedResume.id,
      );
      queuedAnalysis.current = params.analysis_record;
      let rejection = '';
      const saved = await saveWorkspace(
        async (client) => { checked(await client.rpc('save_application_analysis', params)); },
        (message) => {
          rejection = message;
          queuedAnalysis.current = null;
          setNotice(message);
        },
      );
      setNotice(
        saved
          ? 'Analysis and generated cover letter saved as new versions.'
          : rejection || 'The generated materials are queued. Keep this page open and use Retry save above.',
      );
      if (saved) {
        setAnalysisId(params.analysis_record);
        setRefresh((value) => value + 1);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Analysis failed.');
    } finally {
      setBusy(false);
    }
  }
  function openLetter(item?: JobMaterial & { kind: 'cover_letter' }) {
    if (dirtyLetter && !window.confirm('Discard unsaved cover-letter edits?')) return false;
    const title = item?.title ?? 'Cover letter';
    const text = item?.body.text ?? '';
    setLetterId(item?.id ?? '');
    setLetterTitle(title);
    setSavedLetterTitle(title);
    setLetterText(text);
    setSavedLetterText(text);
    setLetterSource(item?.body.analysisVersionId ?? null);
    return true;
  }
  async function saveLetter() {
    const id = crypto.randomUUID();
    const text = letterText;
    const title = letterTitle.trim() || 'Cover letter';
    queuedLetter.current = { id, text, title };
    const saved = await save(
      async (client) => {
        checked(
          await client.rpc('save_application_material', {
            record_id: id,
            job_id: application.id,
            material_kind: 'cover_letter',
            material_title: title,
            material_body: { text, analysisVersionId: letterSource },
          }),
        );
      },
      'Cover letter saved as a new version. Earlier versions remain unchanged.',
      () => { queuedLetter.current = null; },
    );
    if (saved) {
      setLetterId(id);
      setSavedLetterText(text);
      setLetterTitle(title);
      setSavedLetterTitle(title);
    }
  }
  async function recordSubmission() {
    const date = submissionDateField.current?.value || '';
    if (!resumeId || !date) {
      setNotice('Choose a résumé version and a valid submission date.');
      return;
    }
    setSubmittedOn(date);
    const params = {
      record_id: crypto.randomUUID(),
      job_id: application.id,
      resume_version: resumeId,
      cover_version: submissionLetter || null,
      submission_date: date,
    };
    const saved = await save(async (client) => {
      checked(await client.rpc('record_application_submission', params));
    }, 'Submission recorded with the exact selected materials.');
    if (saved && !application.appliedAt) {
      setDetails((value) => ({ ...value, appliedAt: value.appliedAt || date }));
      setSavedDetails((value) => ({
        ...value,
        appliedAt: value.appliedAt || date,
      }));
    }
  }
  const versionLabel = (item: JobMaterial) => {
    const siblings = data?.materials.filter((version) => version.kind === item.kind) ?? [];
    return `v${siblings.length - siblings.findIndex((version) => version.id === item.id)} · ${item.title} · ${dateTime(item.createdAt)}`;
  };
  const materialLabel = (id: string | null) => {
    const material = data?.materials.find((item) => item.id === id);
    return material ? versionLabel(material) : id ? 'Saved version' : 'None';
  };
  const resumeOptions = resumeVersions.map((item) => (
    <option key={item.id} value={item.id}>
      {versionLabel(item)}
    </option>
  ));
  const letterOptions = letters.map((item) => (
    <option key={item.id} value={item.id}>
      {versionLabel(item)}
    </option>
  ));

  return (
    <>
      <button className="job-workspace-backdrop" aria-label="Close job workspace" onClick={close} />
      <section
        ref={panel}
        className="job-workspace"
        data-theme={darkMode ? 'dark' : 'light'}
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            close();
          }
          if (event.key === 'Tab') {
            const items = Array.from(
              panel.current?.querySelectorAll<HTMLElement>(
                'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], summary',
              ) ?? [],
            ).filter((item) => item.getClientRects().length > 0);
            const first = items[0];
            const last = items[items.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <header className="job-workspace-header">
          <div>
            <span className="jw-eyebrow">Application workspace</span>
            <h2 id="workspace-title">{application.role}</h2>
            <p>{application.company}</p>
          </div>
          <button aria-label="Close workspace" disabled={busy || plannerBusy} onClick={close}>
            ✕
          </button>
        </header>
        <div className="jw-statuses" aria-label="Application status">
          {STATUSES.map((status) => (
            <button
              key={status}
              aria-pressed={application.status === status}
              disabled={disabled}
              onClick={() =>
                void dispatch({
                  type: 'UPDATE_APP_STATUS',
                  id: application.id,
                  status,
                })
              }
            >
              {STATUS_LABELS[status]}
            </button>
          ))}
        </div>
        <nav className="jw-tabs" aria-label="Workspace sections">
          {(['overview', 'materials', 'planning', 'history'] as const).map((value) => (
            <button
              key={value}
              aria-current={tab === value ? 'page' : undefined}
              onClick={() => {
                if (plannerBusy) return;
                if (
                  tab === 'planning' &&
                  value !== 'planning' &&
                  planner.current?.isDirty() &&
                  !window.confirm('Discard unsaved planning edits?')
                )
                  return;
                if (detailsForm.current) setDetails(captureDetails());
                if (value !== 'planning') setPlannerDirty(false);
                setTab(value);
              }}
            >
              {value === 'overview'
                ? 'Job & next action'
                : value === 'materials'
                  ? 'Résumés & materials'
                  : value === 'planning'
                    ? 'Interviews & contacts'
                    : 'Submissions & timeline'}
            </button>
          ))}
        </nav>
        <div className="jw-content">
          {notice && (
            <p className="jw-notice" role="status">
              {notice}
            </p>
          )}
          {dirty && <p className="jw-unsaved">You have unsaved edits.</p>}
          <div className="jw-draft-controls">
            <label>
              <input
                type="checkbox"
                checked={recovery.enabled}
                disabled={!accountId || loadedOwner !== accountId}
                onChange={(event) => recovery.toggle(event.target.checked)}
              />{' '}
              Keep recovery drafts on this device
            </label>
            <p>
              Optional: keeps posting, next-action, notes, résumé, and letter edits in this browser
              for up to seven days and ten workspaces. Separate for each signed-in account. Signing
              out or turning this off clears this account’s device drafts. Skip this on a shared
              device.
            </p>
            {recovery.candidate && (
              <div role="status">
                A recovery draft from{' '}
                {dateTime(new Date(recovery.candidate.updatedAt).toISOString())} is available.{' '}
                <button disabled={!data} onClick={restoreDraft}>
                  Restore draft
                </button>{' '}
                <button onClick={recovery.dismiss}>Discard stored draft</button>
              </div>
            )}
            {recovery.error && <p role="alert">{recovery.error}</p>}
            {recovery.enabled && recovery.lastSaved && !recovery.error && (
              <small>Recovery copy stored on this device. Database saves are separate.</small>
            )}
          </div>
          {loadError && (
            <div role="alert" className="jw-notice">
              {loadError}{' '}
              <button onClick={() => setRefresh((value) => value + 1)}>Retry loading</button>
            </div>
          )}
          {!data && !loadError && <p role="status">Loading saved materials…</p>}
          {syncStatus.error && (
            <div role="alert" className="jw-notice">
              {syncStatus.error}{' '}
              <button disabled={syncStatus.saving} onClick={() => void retrySave()}>
                Retry workspace save
              </button>
            </div>
          )}
          <fieldset disabled={disabled} className="jw-fields">
            {tab === 'planning' && data && (
              <JobPlanning
                ref={planner}
                application={application}
                onDirtyChange={setPlannerDirty}
                onBusyChange={setPlannerBusy}
              />
            )}
            {tab === 'overview' && (
              <form
                ref={detailsForm}
                className="jw-grid"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveDetails();
                }}
              >
                <section className="jw-card">
                  <h3>Saved job posting</h3>
                  {application.url && (
                    <>
                      <a
                        href={/^https?:\/\//i.test(application.url) ? application.url : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open original posting ↗
                      </a>
                      <p className="jw-muted">
                        {postingHeadline(application.postingStatus)}{' '}
                        <button
                          type="button"
                          className="jw-link"
                          disabled={checkingPostingIds.includes(application.id)}
                          onClick={() => void checkPostings([application.id])}
                        >
                          Check link
                        </button>
                      </p>
                    </>
                  )}
                  <p className="jw-muted">
                    Keep the original text so it stays available if the source closes. Each analysis
                    preserves the text it used.
                  </p>
                  <label htmlFor="jw-description">Posting description</label>
                  <textarea
                    id="jw-description"
                    name="description"
                    rows={12}
                    maxLength={60000}
                    value={details.description}
                    onChange={(e) => setDetails({ ...details, description: e.target.value })}
                  />
                  <p className="jw-muted">
                    {application.capturedAt
                      ? `Text captured ${dateTime(application.capturedAt)}`
                      : 'No posting text captured yet.'}
                  </p>
                </section>
                <section className="jw-card">
                  <h3>Next action</h3>
                  <p className="jw-muted">One clear step to keep this application moving.</p>
                  <label htmlFor="jw-next">What will you do next?</label>
                  <input
                    id="jw-next"
                    name="nextAction"
                    maxLength={500}
                    placeholder="e.g. Follow up with the recruiter"
                    value={details.nextAction}
                    onChange={(e) => setDetails({ ...details, nextAction: e.target.value })}
                  />
                  <label htmlFor="jw-due">Due date</label>
                  <input
                    id="jw-due"
                    name="nextActionDue"
                    type="date"
                    value={details.nextActionDue}
                    onChange={(e) => setDetails({ ...details, nextActionDue: e.target.value })}
                  />
                  <label className="jw-checkbox">
                    <input
                      type="checkbox"
                      name="nextActionDone"
                      checked={details.nextActionDone}
                      onChange={(e) =>
                        setDetails({
                          ...details,
                          nextActionDone: e.target.checked,
                        })
                      }
                    />{' '}
                    Action completed
                  </label>
                  <label htmlFor="jw-applied">Application date</label>
                  <input
                    id="jw-applied"
                    name="appliedAt"
                    type="date"
                    value={details.appliedAt}
                    onChange={(e) => setDetails({ ...details, appliedAt: e.target.value })}
                  />
                  <button className="jw-primary" type="submit" disabled={disabled}>
                    Save job details
                  </button>
                  <p className="jw-muted">
                    Dates are calendar dates. Notifications are a future milestone.
                  </p>
                  <h3>Notes</h3>
                  <textarea
                    aria-label="Application notes"
                    name="notes"
                    rows={5}
                    maxLength={60000}
                    value={details.notes}
                    onChange={(e) =>
                      setDetails((value) => ({
                        ...value,
                        notes: e.target.value,
                      }))
                    }
                  />
                  <p className="jw-muted">Notes are saved with Save job details.</p>
                </section>
              </form>
            )}
            {tab === 'materials' && data && (
              <>
                <div className="jw-grid">
                  <section className="jw-card">
                    <h3>Résumé versions</h3>
                    <p className="jw-muted">
                      Snapshots belong to this job. Updating your profile or vault never changes
                      them.
                    </p>
                    <label htmlFor="jw-resume">Saved résumé for this job</label>
                    <select
                      id="jw-resume"
                      value={resumeId}
                      onChange={(e) => setResumeId(e.target.value)}
                    >
                      <option value="">Choose a version</option>
                      {resumeOptions}
                    </select>
                    {selectedResume && (
                      <>
                        <details>
                          <summary>Read selected résumé</summary>
                          <pre>{selectedResume.body.text}</pre>
                        </details>
                        <div className="jw-actions">
                          <button
                            onClick={() =>
                              downloadText(
                                `${selectedResume.body.name}.txt`,
                                selectedResume.body.text,
                              )
                            }
                          >
                            Download text
                          </button>
                          {selectedResume.body.filePath && (
                            <a
                              target="_blank"
                              rel="noopener noreferrer"
                              href={`/api/resume/file?path=${encodeURIComponent(selectedResume.body.filePath)}`}
                            >
                              View source file ↗
                            </a>
                          )}
                          <button
                            disabled={disabled}
                            onClick={() => {
                              if (dirtyResume && !window.confirm('Replace your unsaved résumé draft?'))
                                return;
                              setResumeDraft({
                                name: `${selectedResume.body.name} (edited)`,
                                text: selectedResume.body.text,
                              });
                            }}
                          >
                            Create edited version
                          </button>
                          <button
                            disabled={disabled || resumeId === application.selectedResumeId}
                            onClick={() =>
                              void save(async (client) => {
                                checked(
                                  await client
                                    .from('applications')
                                    .update({ selected_resume_id: resumeId })
                                    .eq('id', application.id)
                                    .select('id')
                                    .single(),
                                );
                              }, 'Résumé selection saved.')
                            }
                          >
                            Use this résumé
                          </button>
                        </div>
                      </>
                    )}
                    <label htmlFor="jw-vault">Attach from your résumé vault</label>
                    <select
                      id="jw-vault"
                      value={vaultId}
                      onChange={(e) => setVaultId(e.target.value)}
                    >
                      <option value="">Choose a vault résumé</option>
                      {resumes.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    <button
                      disabled={disabled || !vaultId}
                      onClick={() => {
                        const source = resumes.find((item) => item.id === vaultId);
                        if (source)
                          void attachResume({
                            name: source.name,
                            text: source.text,
                            filePath: source.filePath,
                            sourceResumeId: source.id,
                          });
                      }}
                    >
                      Save résumé snapshot
                    </button>
                    <details>
                      <summary>Paste or tailor a résumé for this job</summary>
                      <label htmlFor="jw-resume-name">Version name</label>
                      <input
                        id="jw-resume-name"
                        maxLength={200}
                        value={resumeName}
                        onChange={(e) => setResumeDraft({ ...resumeDraft, name: e.target.value })}
                      />
                      <label htmlFor="jw-resume-text">Résumé text</label>
                      <textarea
                        id="jw-resume-text"
                        rows={8}
                        maxLength={60000}
                        value={resumeText}
                        onChange={(e) => setResumeDraft({ ...resumeDraft, text: e.target.value })}
                      />
                      <button
                        disabled={disabled || !resumeName.trim() || !resumeText.trim()}
                        onClick={() =>
                          void attachResume({
                            name: resumeName.trim(),
                            text: resumeText,
                            filePath: null,
                            sourceResumeId: null,
                          })
                        }
                      >
                        Save new résumé version
                      </button>
                    </details>
                  </section>
                  <section className="jw-card">
                    <h3>Saved analyses</h3>
                    <p className="jw-muted">
                      Every analysis keeps its posting text and résumé reference. AI suggestions are
                      advisory.
                    </p>
                    <p className="jw-muted">{AI_DATA_NOTICE}</p>
                    <button
                      className="jw-primary"
                      disabled={
                        disabled ||
                        !selectedResume ||
                        (!savedDetails.description.trim() && !application.url) ||
                        dirtyDetails
                      }
                      onClick={() => void analyze()}
                    >
                      {busy ? 'Working…' : 'Analyze selected résumé'}
                    </button>
                    {dirtyDetails && <p className="jw-muted">Save job details before analyzing.</p>}
                    {!selectedResume && (
                      <p className="jw-muted">Choose or attach a résumé first.</p>
                    )}
                    <label htmlFor="jw-analysis">Analysis version</label>
                    <select
                      id="jw-analysis"
                      value={analysisId}
                      onChange={(e) => setAnalysisId(e.target.value)}
                    >
                      <option value="">Choose an analysis</option>
                      {analyses.map((item) => (
                        <option key={item.id} value={item.id}>
                          {versionLabel(item)}
                        </option>
                      ))}
                    </select>
                    {selectedAnalysis && (
                      <div className="jw-analysis">
                        <p className="jw-score">{selectedAnalysis.body.result.matchScore}% match</p>
                        <p className="jw-muted">
                          Résumé: {materialLabel(selectedAnalysis.body.resumeVersionId)}
                        </p>
                        <p>{selectedAnalysis.body.result.aiSuggestion}</p>
                        <h4>Matched requirements</h4>
                        <p>
                          {selectedAnalysis.body.result.matchedKeywords.join(', ') ||
                            'None recorded'}
                        </p>
                        <h4>Gaps to review</h4>
                        <p>
                          {selectedAnalysis.body.result.missingKeywords.join(', ') ||
                            'None recorded'}
                        </p>
                        <details>
                          <summary>Interview questions & insights</summary>
                          {selectedAnalysis.body.result.interviewQuestions.map((item, i) => (
                            <div key={i}>
                              <strong>{item.q}</strong>
                              <p>{item.hint}</p>
                            </div>
                          ))}
                          <p>
                            {selectedAnalysis.body.result.salaryRange} ·{' '}
                            {selectedAnalysis.body.result.seniority} ·{' '}
                            {selectedAnalysis.body.result.industry}
                          </p>
                        </details>
                        <details>
                          <summary>Posting text used for this analysis</summary>
                          <pre>
                            {selectedAnalysis.body.jobDescription ||
                              'No text snapshot was available. Paste the posting into Job & next action to preserve it.'}
                          </pre>
                        </details>
                      </div>
                    )}
                  </section>
                </div>
                <section className="jw-card">
                  <h3>Cover-letter versions</h3>
                  <p className="jw-muted">
                    Edit a letter, then save a new version. Earlier versions and submission records
                    stay intact.
                  </p>
                  <label htmlFor="jw-letter">Open a saved letter</label>
                  <select
                    id="jw-letter"
                    value={letterId}
                    onChange={(e) => {
                      openLetter(letters.find((item) => item.id === e.target.value));
                    }}
                  >
                    <option value="">Write a new letter</option>
                    {letterOptions}
                  </select>
                  <label htmlFor="jw-letter-title">Version name</label>
                  <input
                    id="jw-letter-title"
                    maxLength={200}
                    value={letterTitle}
                    onChange={(e) => setLetterTitle(e.target.value)}
                  />
                  <label htmlFor="jw-letter-text">Cover letter</label>
                  <textarea
                    id="jw-letter-text"
                    rows={12}
                    maxLength={30000}
                    value={letterText}
                    onChange={(e) => setLetterText(e.target.value)}
                  />
                  <div className="jw-actions">
                    <button
                      className="jw-primary"
                      disabled={disabled || !letterText.trim()}
                      onClick={() => void saveLetter()}
                    >
                      Save as new version
                    </button>
                    <button
                      disabled={!letterText}
                      onClick={() =>
                        downloadText(`${letterTitle || 'Cover letter'}.txt`, letterText)
                      }
                    >
                      Download text
                    </button>
                  </div>
                </section>
              </>
            )}
            {tab === 'history' && data && (
              <div className="jw-grid">
                <section className="jw-card">
                  <h3>Record submitted materials</h3>
                  <p className="jw-muted">
                    Record what you sent yourself. This saves a record; it does not submit an
                    application externally.
                  </p>
                  <label htmlFor="jw-submit-resume">Submitted résumé</label>
                  <select
                    id="jw-submit-resume"
                    value={resumeId}
                    onChange={(e) => setResumeId(e.target.value)}
                  >
                    <option value="">Choose a résumé version</option>
                    {resumeOptions}
                  </select>
                  <label htmlFor="jw-submit-letter">Submitted cover letter</label>
                  <select
                    id="jw-submit-letter"
                    value={submissionLetter}
                    onChange={(e) => setSubmissionLetter(e.target.value)}
                  >
                    <option value="">No cover letter submitted</option>
                    {letterOptions}
                  </select>
                  <label htmlFor="jw-submit-date">Date submitted</label>
                  <input
                    id="jw-submit-date"
                    ref={submissionDateField}
                    type="date"
                    value={submittedOn}
                    onChange={(e) => setSubmittedOn(e.target.value)}
                  />
                  <button
                    className="jw-primary"
                    disabled={disabled || !resumeId || !submittedOn}
                    onClick={() => void recordSubmission()}
                  >
                    Record submission
                  </button>
                  <h3>Submission history</h3>
                  {!data.submissions.length && (
                    <p className="jw-muted">No materials recorded as submitted yet.</p>
                  )}
                  {data.submissions.map((item) => (
                    <article className="jw-history-item" key={item.id}>
                      <strong>{item.submittedOn}</strong>
                      <p>
                        Résumé: {materialLabel(item.resumeVersionId)}
                        <br />
                        Cover letter: {materialLabel(item.coverLetterVersionId)}
                      </p>
                      <button
                        onClick={() => {
                          const letter = letters.find(
                            (letter) => letter.id === item.coverLetterVersionId,
                          );
                          if (!openLetter(letter)) return;
                          setResumeId(item.resumeVersionId);
                          setTab('materials');
                        }}
                      >
                        View submitted materials
                      </button>
                      <p className="jw-muted">Recorded {dateTime(item.createdAt)}</p>
                    </article>
                  ))}
                </section>
                <section className="jw-card">
                  <h3>Status timeline</h3>
                  <p className="jw-muted">
                    Changes are recorded from this release onward. Earlier history has not been
                    reconstructed.
                  </p>
                  {!data.events.length && (
                    <p className="jw-muted">No recorded status changes yet.</p>
                  )}
                  <ol className="jw-timeline">
                    {data.events.map((event) => (
                      <li key={event.id}>
                        <strong>{STATUS_LABELS[event.status]}</strong>
                        <span>{dateTime(event.createdAt)}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            )}
          </fieldset>
        </div>
        <footer className="jw-footer">
          <span>
            {syncStatus.pending
              ? 'Changes waiting to sync'
              : dirty
                ? 'Unsaved edits'
                : 'Saved versions stay with this application'}
          </span>
          <button
            className="jw-danger"
            disabled={disabled}
            onClick={() => {
              if (
                window.confirm(
                  'Delete this application, contacts, interviews, saved materials, and history?',
                )
              )
                void dispatch({ type: 'DELETE_APP', id: application.id });
            }}
          >
            Delete application
          </button>
        </footer>
      </section>
    </>
  );
}
