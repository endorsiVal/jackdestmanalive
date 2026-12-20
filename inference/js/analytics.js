/**
 * Privacy-First Local Onboarding Funnel & Experiment Manager (`js/analytics.js`).
 *
 * Tracks activation milestones strictly inside the user's local IndexedDB
 * (zero invasive third-party cookies or ad trackers) so product owners can:
 *   - Monitor onboarding completion (visited -> playbook/chat -> Code Studio -> test run -> checkout click)
 *   - Run deterministic client-side A/B headline & onboarding experiments
 *   - Export clean anonymized funnel JSON (or optionally forward aggregate events
 *     when `ANALYTICS_ENDPOINT` is configured in `config.js`).
 */

export const EXPERIMENTS = {
  heroHeadline: {
    A: 'AI freedom starts now.',
    B: 'Every frontier model. Zero markup.',
  },
};

export const FUNNEL_STEPS = [
  { id: 'visited', label: 'Opened App' },
  { id: 'verve_ready', label: 'Verve WASM Loaded' },
  { id: 'first_chat', label: 'Started First Chat or Playbook' },
  { id: 'opened_studio', label: 'Opened Code Studio' },
  { id: 'ran_sandbox_test', label: 'Ran Isolated Sandbox Test' },
  { id: 'viewed_plans', label: 'Viewed Plans & Kids Fund' },
];

export class OnboardingTracker {
  constructor(store) {
    this.store = store;
    this.state = {
      sessionCount: 0,
      firstSeenAt: Date.now(),
      lastSeenAt: Date.now(),
      variant: 'A',
      milestones: {},
      events: [],
    };
  }

  async init() {
    const saved = await this.store.getKV('onboarding_v1', null);
    if (saved) {
      this.state = {
        ...this.state,
        ...saved,
        milestones: { ...(saved.milestones || {}) },
        events: Array.isArray(saved.events) ? saved.events.slice(-80) : [],
      };
    } else {
      // Deterministic 50/50 experiment bucket persisted locally
      this.state.variant = Math.random() < 0.5 ? 'A' : 'B';
    }
    this.state.sessionCount += 1;
    this.state.lastSeenAt = Date.now();
    this.record('visited');
  }

  getVariant() {
    return this.state.variant || 'A';
  }

  async setVariant(v) {
    this.state.variant = v === 'B' ? 'B' : 'A';
    await this.store.setKV('onboarding_v1', this.state);
  }

  record(stepId, meta = null) {
    const now = Date.now();
    if (!this.state.milestones[stepId]) {
      this.state.milestones[stepId] = now;
    }
    this.state.events.push({ step: stepId, ts: now, ...(meta ? { meta } : {}) });
    if (this.state.events.length > 80) this.state.events.shift();
    this.store.setKV('onboarding_v1', this.state).catch(() => {});
  }

  getMilestone(stepId) {
    return this.state.milestones[stepId] || null;
  }

  getSummary() {
    const completed = FUNNEL_STEPS.filter((s) => Boolean(this.state.milestones[s.id])).length;
    return {
      variant: this.state.variant,
      sessionCount: this.state.sessionCount,
      completed,
      totalSteps: FUNNEL_STEPS.length,
      completionPct: Math.round((completed / FUNNEL_STEPS.length) * 100),
      steps: FUNNEL_STEPS.map((s) => ({
        ...s,
        done: Boolean(this.state.milestones[s.id]),
        ts: this.state.milestones[s.id] || null,
      })),
    };
  }
}
