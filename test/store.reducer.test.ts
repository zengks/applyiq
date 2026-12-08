import { describe, expect, it } from 'vitest';
import { reducer, INITIAL, type State, type Action } from '@/lib/store';
import type { Application, AIResult, Resume } from '@/lib/types';

const app = (over: Partial<Application> = {}): Application => ({
  id: 'a1', company: 'Stripe', role: 'FE', status: 'saved', match: 80, deadline: null, url: '', notes: '',
  postingStatus: 'unknown', postingCheckedAt: null, postingNote: '', ...over,
});

const resume = (over: Partial<Resume> = {}): Resume => ({
  id: 'r1', name: 'R', updatedAt: '2026-06-01', jobsMatched: 0, atsScore: 70, isDefault: false, text: '', filePath: null, ...over,
});

const aiResult: AIResult = {
  matchScore: 88, role: 'FE', company: 'Linear', matchedKeywords: [], missingKeywords: [],
  aiSuggestion: '', coverLetter: '', interviewQuestions: [], salaryRange: '', industry: '', seniority: '', culture: [],
};


describe('reducer — posting checks', () => {
  const busy: State = { ...INITIAL, applications: [app({ id: 'a1' }), app({ id: 'a2' })] };

  it('POSTING_CHECK_START marks ids in flight without duplicating them', () => {
    const started = reducer(busy, { type: 'POSTING_CHECK_START', ids: ['a1', 'a2'] });
    const again = reducer(started, { type: 'POSTING_CHECK_START', ids: ['a2'] });
    expect(again.checkingPostingIds).toEqual(['a1', 'a2']);
  });

  it('POSTING_CHECK_START clears a previous error', () => {
    const withError: State = { ...busy, postingCheckError: 'boom' };
    expect(reducer(withError, { type: 'POSTING_CHECK_START', ids: ['a1'] }).postingCheckError).toBe('');
  });

  it('POSTING_CHECK_DONE writes the verdict onto the matching apps only', () => {
    const started = reducer(busy, { type: 'POSTING_CHECK_START', ids: ['a1', 'a2'] });
    const done = reducer(started, {
      type: 'POSTING_CHECK_DONE',
      results: [{ id: 'a1', status: 'removed', note: 'gone', checkedAt: '2026-06-22T12:00:00.000Z' }],
    });
    expect(done.applications.find(a => a.id === 'a1')).toMatchObject({
      postingStatus: 'removed', postingNote: 'gone', postingCheckedAt: '2026-06-22T12:00:00.000Z',
    });
    expect(done.applications.find(a => a.id === 'a2')!.postingStatus).toBe('unknown');
    expect(done.checkingPostingIds).toEqual(['a2']); // only the answered id clears
  });

  it('POSTING_CHECK_DONE ignores results for apps that are gone', () => {
    const done = reducer(busy, {
      type: 'POSTING_CHECK_DONE',
      results: [{ id: 'deleted', status: 'expired', note: 'x', checkedAt: '2026-06-22T12:00:00.000Z' }],
    });
    expect(done.applications).toHaveLength(2);
  });

  it('POSTING_CHECK_FAIL clears the ids and surfaces a message', () => {
    const started = reducer(busy, { type: 'POSTING_CHECK_START', ids: ['a1', 'a2'] });
    const failed = reducer(started, { type: 'POSTING_CHECK_FAIL', ids: ['a1'], message: 'offline' });
    expect(failed.checkingPostingIds).toEqual(['a2']);
    expect(failed.postingCheckError).toBe('offline');
    expect(failed.applications.every(a => a.postingStatus === 'unknown')).toBe(true);
  });
});

describe('reducer', () => {
  it('HYDRATE loads payload and clears loading; onboarding = !onboarded', () => {
    const next = reducer(INITIAL, {
      type: 'HYDRATE',
      payload: {
        email: 'alex@example.com', profileName: 'Alex', profileTitle: 'Dev', resumeText: 'cv', darkMode: true,
        billingCycle: 'monthly', onboarded: false, applications: [app()], resumes: [resume()], subscription: null,
      },
    });
    expect(next.loading).toBe(false);
    expect(next.profileName).toBe('Alex');
    expect(next.darkMode).toBe(true);
    expect(next.showOnboarding).toBe(true);
    expect(next.applications).toHaveLength(1);
  });

  it('ADD_APP prepends', () => {
    const start: State = { ...INITIAL, applications: [app({ id: 'old' })] };
    const next = reducer(start, { type: 'ADD_APP', app: app({ id: 'new' }) });
    expect(next.applications.map(a => a.id)).toEqual(['new', 'old']);
  });

  it('UPDATE_APP_STATUS only changes the target and does not mutate input', () => {
    const start: State = { ...INITIAL, applications: [app({ id: 'a1' }), app({ id: 'a2' })] };
    const next = reducer(start, { type: 'UPDATE_APP_STATUS', id: 'a2', status: 'offer' });
    expect(next.applications.find(a => a.id === 'a2')!.status).toBe('offer');
    expect(next.applications.find(a => a.id === 'a1')!.status).toBe('saved');
    expect(start.applications.find(a => a.id === 'a2')!.status).toBe('saved'); // immutability
  });

  it('quick action and deadline edits preserve the posting, notes, and other jobs', () => {
    const original = app({ id: 'a1', description: 'Preserved', notes: 'Keep notes', nextAction: 'Follow up', nextActionDue: '2026-11-05', nextActionDone: false });
    const other = app({ id: 'a2' });
    const start = { ...INITIAL, applications: [original, other] };
    const completed = reducer(start, { type: 'UPDATE_APP_ACTION', id: 'a1', done: true });
    expect(completed.applications[0]).toEqual({ ...original, nextActionDone: true });
    const rescheduled = reducer(completed, { type: 'UPDATE_APP_ACTION', id: 'a1', due: null });
    expect(rescheduled.applications[0]).toEqual({ ...original, nextActionDone: true, nextActionDue: null });
    const deadline = reducer(rescheduled, { type: 'UPDATE_APP_DEADLINE', id: 'a1', deadline: '2026-11-10' });
    expect(deadline.applications[0]).toEqual({ ...original, nextActionDone: true, nextActionDue: null, deadline: '2026-11-10' });
    expect(deadline.applications[1]).toBe(other);
    expect(original.nextActionDone).toBe(false);
  });

  it('DELETE_APP removes and closes drawer', () => {
    const start: State = { ...INITIAL, applications: [app({ id: 'a1' })], showDetailDrawer: true, selectedAppId: 'a1' };
    const next = reducer(start, { type: 'DELETE_APP', id: 'a1' });
    expect(next.applications).toHaveLength(0);
    expect(next.showDetailDrawer).toBe(false);
    expect(next.selectedAppId).toBeNull();
  });

  it('OPEN_DETAIL / CLOSE_DETAIL toggle drawer + selection', () => {
    const opened = reducer(INITIAL, { type: 'OPEN_DETAIL', id: 'a1' });
    expect(opened).toMatchObject({ showDetailDrawer: true, selectedAppId: 'a1' });
    const closed = reducer(opened, { type: 'CLOSE_DETAIL' });
    expect(closed).toMatchObject({ showDetailDrawer: false, selectedAppId: null });
  });

  it('AI flow transitions', () => {
    const started = reducer({ ...INITIAL, aiError: true, aiErrorMsg: 'x' }, { type: 'AI_START' });
    expect(started).toMatchObject({ aiLoading: true, aiError: false, aiErrorMsg: '', analysisShown: false });

    const ok = reducer(started, { type: 'AI_SUCCESS', result: aiResult });
    expect(ok).toMatchObject({ aiLoading: false, analysisShown: true, activeTab: 'keywords' });
    expect(ok.aiResult).toEqual(aiResult);

    const err = reducer(started, { type: 'AI_ERROR', message: 'boom' });
    expect(err).toMatchObject({ aiLoading: false, aiError: true, aiErrorMsg: 'boom', analysisShown: false });

    // Re-running after a result: a failure brings the previous result back.
    const rerunFailed = reducer(reducer(ok, { type: 'AI_START' }), { type: 'AI_ERROR', message: 'rate limited' });
    expect(rerunFailed).toMatchObject({ aiError: true, analysisShown: true });
    expect(rerunFailed.aiResult).toEqual(aiResult);

    const reset = reducer(ok, { type: 'AI_RESET' });
    expect(reset).toMatchObject({ analysisShown: false, aiResult: null, jobDescription: '', jobUrl: '' });
  });

  it('SYNC_APP refreshes an existing workspace without duplicating the board row', () => {
    const existing = app({ id: 'job', company: 'Before' });
    const next = reducer({ ...INITIAL, applications: [existing] }, { type: 'SYNC_APP', app: { ...existing, company: 'After', nextAction: 'Follow up' } });
    expect(next.applications).toHaveLength(1);
    expect(next.applications[0]).toMatchObject({ company: 'After', nextAction: 'Follow up' });
  });

  it('DELETE_RESUME of the active résumé promotes the newest remaining one', () => {
    const active = resume({ id: 'r1', isDefault: true, text: 'old' });
    const start: State = { ...INITIAL, resumeText: 'old', resumes: [active, resume({ id: 'r2', text: 'newer' }), resume({ id: 'r3' })] };
    const next = reducer(start, { type: 'DELETE_RESUME', resume: active });
    expect(next.resumes.map(r => [r.id, r.isDefault])).toEqual([['r2', true], ['r3', false]]);
    expect(next.resumeText).toBe('newer');
  });

  it('DELETE_RESUME keeps the default and profile text otherwise', () => {
    const other = resume({ id: 'r2' });
    const start: State = { ...INITIAL, resumeText: 'cv', resumes: [resume({ id: 'r1', isDefault: true }), other] };
    expect(reducer(start, { type: 'DELETE_RESUME', resume: other }).resumes.map(r => r.id)).toEqual(['r1']);
    const last = resume({ id: 'r1', isDefault: true });
    const alone = reducer({ ...INITIAL, resumeText: 'cv', resumes: [last] }, { type: 'DELETE_RESUME', resume: last });
    expect(alone.resumes).toEqual([]);
    expect(alone.resumeText).toBe('cv');
  });

  it('SET_DEFAULT_RESUME makes exactly one default', () => {
    const start: State = { ...INITIAL, resumes: [resume({ id: 'r1', isDefault: true }), resume({ id: 'r2' })] };
    const next = reducer(start, { type: 'SET_DEFAULT_RESUME', id: 'r2' });
    expect(next.resumes.filter(r => r.isDefault).map(r => r.id)).toEqual(['r2']);
  });

  it('SET_NEW_JOB updates a single field; OPEN_ADD_JOB resets the form', () => {
    const typed = reducer(INITIAL, { type: 'SET_NEW_JOB', field: 'company', value: 'Acme' });
    expect(typed.newJob.company).toBe('Acme');
    const opened = reducer(typed, { type: 'OPEN_ADD_JOB' });
    expect(opened.showAddJobModal).toBe(true);
    expect(opened.newJob.company).toBe('');
  });

  it('simple setters', () => {
    expect(reducer(INITIAL, { type: 'SET_DARK', value: true }).darkMode).toBe(true);
    expect(reducer(INITIAL, { type: 'SET_VIEW', view: 'stats' }).activeView).toBe('stats');
    expect(reducer(INITIAL, { type: 'SET_BILLING', cycle: 'monthly' }).billingCycle).toBe('monthly');
    expect(reducer(INITIAL, { type: 'SET_TAB', tab: 'cover' }).activeTab).toBe('cover');
    expect(reducer(INITIAL, { type: 'CLOSE_ONBOARDING' }).showOnboarding).toBe(false);
    const p = reducer(INITIAL, { type: 'SET_PROFILE', name: 'A', title: 'B', resume: 'C' });
    expect(p).toMatchObject({ profileName: 'A', profileTitle: 'B', resumeText: 'C' });
  });

  it('unknown action returns the same reference', () => {
    expect(reducer(INITIAL, { type: 'NOPE' } as unknown as Action)).toBe(INITIAL);
  });
});
