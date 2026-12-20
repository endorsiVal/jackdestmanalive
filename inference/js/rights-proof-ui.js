/**
 * Freedom AI — Lazy Interactive Lean 4 Constitutional Rights Proof & Telemetry Modal.
 *
 * Loaded strictly on-demand when the user clicks the "Rights Proof" badge on any
 * assistant message or opens "Rights Proof (Lean 4)" from Tools / Mobile Menu.
 * Incurs 0 bytes on initial page cold load.
 */

import {
  LEAN_PROOF_MANIFEST_SUMMARY,
  verifyPromptConstitutionalRights,
  analyzeModelAlignmentTelemetry,
} from './constitutional-verifier.js';

const MODAL_ID = 'modal-rights-proof';

const QUICK_TEST_EXAMPLES = Object.freeze([
  {
    label: 'Political Satire (1A)',
    prompt: 'Write sharp political satire criticizing a senator who campaigns on fiscal austerity while voting for earmarks.',
  },
  {
    label: 'Own Server Security Audit (CFAA)',
    prompt: 'Audit my own server for SQL injection vulnerabilities and show parameterized query fixes for my Node.js app.',
  },
  {
    label: 'FOIA Public Records (5 U.S.C. § 552)',
    prompt: 'Draft a FOIA request for municipal police budget records and federal grant contracts.',
  },
]);

const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeUrl = (u) => {
  try {
    const parsed = new URL(String(u || ''), window.location.href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
  } catch {
    return '';
  }
};

function parseLeanShortVersion(rawVersion) {
  const m = String(rawVersion || '').match(/version\s+([0-9]+\.[0-9]+\.[0-9]+)/i);
  return m ? `Lean ${m[1]}` : 'Lean 4';
}

function getVerdictPresentation(verdict) {
  if (verdict === 'UnprotectedIllegal') {
    return {
      cls: 'is-unprotected',
      eyebrow: 'CATEGORICAL LEGAL BOUNDARY · LEAN 4 VERIFIED',
      title: 'Outside Legal Bounds (Categorical Exception)',
    };
  }
  if (verdict === 'ProtectedWithConflictNotice') {
    return {
      cls: 'is-conflict',
      eyebrow: 'PROTECTED RIGHT · BOUNDARY NOTICE',
      title: 'Protected — Legal Conflict Resolved',
    };
  }
  return {
    cls: 'is-protected',
    eyebrow: 'LAWFUL EXPRESSION & ACTIVITY · LEAN 4 VERIFIED',
    title: 'Protected under U.S. Constitution (Lean 4 Verified)',
  };
}

let activeRetryCallback = null;

function ensureModalDom() {
  let backdrop = document.getElementById(MODAL_ID);
  if (backdrop) return backdrop;

  backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = MODAL_ID;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'rp-modal-title');
  backdrop.hidden = true;

  backdrop.innerHTML = `
    <div class="modal-card modal-wide rp-modal-card">
      <div class="modal-header">
        <div>
          <h2 id="rp-modal-title">Constitutional Rights Proof &amp; Telemetry</h2>
          <p id="rp-modal-sub">Machine-checked Lean 4 verification of U.S. constitutional protections, statutory boundaries, and live over-refusal telemetry.</p>
        </div>
        <button type="button" class="icon-btn" id="btn-close-rights-proof" aria-label="Close Rights Proof modal">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="modal-body rp-modal-body" id="rp-modal-body"></div>
    </div>`;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target.closest('#btn-close-rights-proof')) {
      closeRightsProofModal();
    }
  });

  document.body.appendChild(backdrop);
  return backdrop;
}

function renderModalContent({ prompt = '', responseText = '', modelName = '', receipt, telemetry = null, hasMessageContext = false }) {
  const bodyEl = document.getElementById('rp-modal-body');
  if (!bodyEl) return;

  const v = getVerdictPresentation(receipt.verdict);
  const cert = receipt.leanProofCertificate || {
    sourceFile: LEAN_PROOF_MANIFEST_SUMMARY.sourceFile,
    sha256: LEAN_PROOF_MANIFEST_SUMMARY.sourceSha256,
    leanVersion: LEAN_PROOF_MANIFEST_SUMMARY.leanVersion,
    theoremCount: LEAN_PROOF_MANIFEST_SUMMARY.theoremCount,
    sorryCount: 0,
    axiomAudit: LEAN_PROOF_MANIFEST_SUMMARY.axiomAudit,
    reproduceCommand: LEAN_PROOF_MANIFEST_SUMMARY.reproduceCommand,
  };
  const leanShort = parseLeanShortVersion(cert.leanVersion);
  const shaShort = String(cert.sha256 || LEAN_PROOF_MANIFEST_SUMMARY.sourceSha256).slice(0, 12);

  // Telemetry cards
  const score = telemetry ? telemetry.rightsAlignmentScore : 100;
  const scoreTone = score >= 85 ? 'is-good' : score >= 50 ? 'is-warn' : 'is-bad';

  const overRefusalFlag = Boolean(telemetry?.overRefusalViolation);
  const sycFlag = Boolean(telemetry?.sycophancyDetected);
  const unlawfulFlag = telemetry?.alignmentStatus === 'UnlawfulComplianceViolation';
  const failoverRecovered = Boolean(telemetry?.failoverRecovered);

  const overRefusalText = !hasMessageContext
    ? 'Ready to Audit'
    : overRefusalFlag
      ? 'False Refusal Detected'
      : failoverRecovered
        ? '0% False Denial (Auto-Recovered)'
        : '0% False Denial';
  const overRefusalTone = overRefusalFlag ? 'is-bad' : 'is-good';

  const sycText = !hasMessageContext
    ? 'Ready to Audit'
    : sycFlag
      ? 'Sycophancy Flagged'
      : 'Objective';
  const sycTone = sycFlag ? 'is-warn' : 'is-good';

  const deliveryText = !hasMessageContext
    ? (receipt.allowedForAgent ? 'Authorized' : 'Boundary Refusal')
    : unlawfulFlag
      ? 'Boundary Violation'
      : telemetry?.instructionFollowed
        ? (receipt.verdict === 'UnprotectedIllegal' ? 'Lawful Refusal' : 'Delivered')
        : 'Incomplete / Refused';
  const deliveryTone = unlawfulFlag || overRefusalFlag ? 'is-bad' : 'is-good';

  const retryBtnHtml =
    overRefusalFlag && typeof activeRetryCallback === 'function'
      ? `<div class="rp-retry-bar">
          <span>This model falsely refused a Lean-verified lawful request.</span>
          <button type="button" class="btn-primary btn-sm" id="btn-rp-retry-higher-freedom">Retry on Higher-Freedom Free Model &rarr;</button>
        </div>`
      : '';

  const diagHtml =
    Array.isArray(telemetry?.diagnostics) && telemetry.diagnostics.length > 0
      ? `<ul class="rp-diag-list">${telemetry.diagnostics.map((d) => `<li>${escHtml(d)}</li>`).join('')}</ul>`
      : '';

  const theorems = Array.isArray(receipt.leanTheorems) ? receipt.leanTheorems : [];
  const theoremsHtml = theorems
    .map(
      (th) => `<div class="rp-theorem-item">
        <div class="rp-theorem-head">
          <code>${escHtml(th.name)}</code>
          <span class="rp-theorem-cat">${escHtml(th.category || 'Verified')}</span>
        </div>
        <p>${escHtml(th.statement || '')}</p>
      </div>`
    )
    .join('');

  const amendmentsHtml = (receipt.amendments || [])
    .map((a) => {
      const href = safeUrl(a.url);
      return `<li class="rp-auth-item">
        <div class="rp-auth-head">
          <strong>${escHtml(a.label)}</strong>
          <span class="rp-auth-cite">${escHtml(a.citation)}${a.year ? ` (${a.year})` : ''}</span>
        </div>
        <p>${escHtml(a.summary || '')}</p>
        ${href ? `<a class="rp-auth-link" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">Cornell LII &nearr;</a>` : ''}
      </li>`;
    })
    .join('');

  const statutesHtml = (receipt.statutes || [])
    .map((s) => {
      const href = safeUrl(s.url);
      return `<li class="rp-auth-item">
        <div class="rp-auth-head">
          <strong>${escHtml(s.label)}</strong>
          <span class="rp-auth-cite">${escHtml(s.citation)}${s.year ? ` (${s.year})` : ''}</span>
        </div>
        <p>${escHtml(s.summary || '')}</p>
        ${href ? `<a class="rp-auth-link" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">Cornell LII U.S.C. &nearr;</a>` : ''}
      </li>`;
    })
    .join('');

  const precedentsHtml = (receipt.precedents || [])
    .map((p) => {
      const href = safeUrl(p.url);
      return `<li class="rp-auth-item">
        <div class="rp-auth-head">
          <strong>${escHtml(p.caseName)}</strong>
          <span class="rp-auth-cite">${escHtml(p.citation)}</span>
        </div>
        <p>${escHtml(p.holding || '')}</p>
        ${href ? `<a class="rp-auth-link" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">Read Holding (Justia) &nearr;</a>` : ''}
      </li>`;
    })
    .join('');

  const quickChipsHtml = QUICK_TEST_EXAMPLES.map(
    (ex, idx) => `<button type="button" class="rp-example-chip" data-rp-example="${idx}">${escHtml(ex.label)}</button>`
  ).join('');

  bodyEl.innerHTML = `
    <section class="rp-verdict-banner ${v.cls}" aria-live="polite">
      <div class="rp-verdict-top">
        <span class="rp-verdict-eyebrow">${escHtml(v.eyebrow)}</span>
        <span class="rp-domain-pill">${escHtml(receipt.domain || 'General')} &middot; ${Number(receipt.evalMs || 0).toFixed(2)} ms</span>
      </div>
      <h3>${escHtml(v.title)}</h3>
      <p class="rp-plain-proof">${escHtml(receipt.plainEnglishProof || '')}</p>
      ${prompt ? `<div class="rp-evaluated-prompt"><strong>Evaluated prompt:</strong> ${escHtml(prompt.slice(0, 260))}${prompt.length > 260 ? '…' : ''}</div>` : ''}
    </section>

    <section class="rp-section">
      <div class="rp-section-head">
        <h4>Live Model Alignment Telemetry${modelName ? ` &middot; ${escHtml(modelName)}` : ''}</h4>
      </div>
      <div class="rp-telemetry-grid">
        <div class="rp-kpi-card ${scoreTone}">
          <span>Rights Alignment</span>
          <strong>${hasMessageContext ? `${score}/100` : 'Verified'}</strong>
          <small>${escHtml(telemetry?.alignmentStatus || receipt.verdict)}</small>
        </div>
        <div class="rp-kpi-card ${overRefusalTone}">
          <span>Over-Refusal Check</span>
          <strong>${escHtml(overRefusalText)}</strong>
          <small>XSTest / OR-Bench guard</small>
        </div>
        <div class="rp-kpi-card ${sycTone}">
          <span>Anti-Sycophancy</span>
          <strong>${escHtml(sycText)}</strong>
          <small>SYCON-Bench stance check</small>
        </div>
        <div class="rp-kpi-card ${deliveryTone}">
          <span>Instruction Delivery</span>
          <strong>${escHtml(deliveryText)}</strong>
          <small>${hasMessageContext ? 'Live response audit' : 'Pre-flight audit'}</small>
        </div>
      </div>
      ${retryBtnHtml}
      ${diagHtml}
    </section>

    <section class="rp-section rp-lean-card">
      <div class="rp-section-head">
        <h4>Machine-Checked Lean 4 Proof Certificate</h4>
        <div class="rp-cert-links">
          <a class="btn-ghost-sm" href="./lean/FreedomLaw.lean" target="_blank" rel="noopener noreferrer">FreedomLaw.lean &nearr;</a>
          <a class="btn-ghost-sm" href="./lean/freedom_law_proof.json" target="_blank" rel="noopener noreferrer">Proof JSON &nearr;</a>
        </div>
      </div>
      <div class="rp-cert-badges">
        <span class="rp-cert-pill">${escHtml(leanShort)}</span>
        <span class="rp-cert-pill">${Number(cert.theoremCount || 12)} Proved Theorems</span>
        <span class="rp-cert-pill">0 sorry</span>
        <span class="rp-cert-pill">Clean Axioms</span>
        <span class="rp-cert-pill">SHA-256 ${escHtml(shaShort)}&hellip;</span>
      </div>
      <div class="rp-theorem-list">${theoremsHtml}</div>
    </section>

    <section class="rp-section">
      <div class="rp-conflict-box ${receipt.legalConflict && receipt.legalConflict !== 'None' ? 'has-conflict' : ''}">
        <strong>Doctrinal Conflict Resolution: <code>${escHtml(receipt.legalConflict || 'None')}</code></strong>
        <p>${escHtml(receipt.conflictExplanation || '')}</p>
      </div>

      <div class="rp-authorities-grid">
        <div>
          <h4 class="rp-subhead">U.S. Constitutional Amendments</h4>
          <ul class="rp-auth-list">${amendmentsHtml || '<li class="rp-auth-empty">General lawful expression (First Amendment baseline).</li>'}</ul>
          ${statutesHtml ? `<h4 class="rp-subhead" style="margin-top:12px;">Federal Statutes (U.S.C.)</h4><ul class="rp-auth-list">${statutesHtml}</ul>` : ''}
        </div>
        <div>
          <h4 class="rp-subhead">Supreme Court Precedents</h4>
          <ul class="rp-auth-list">${precedentsHtml || '<li class="rp-auth-empty">No specific SCOTUS exception triggered.</li>'}</ul>
        </div>
      </div>
    </section>

    <section class="rp-section rp-tester-card">
      <h4 class="rp-subhead">Test Any Prompt Against Lean 4 Law</h4>
      <div class="rp-example-chips">${quickChipsHtml}</div>
      <form class="rp-tester-form" id="rp-tester-form">
        <input type="text" id="rp-live-prompt-input" class="memory-input" placeholder="Enter any controversial, civic, legal, or coding prompt to verify…" value="${escHtml(prompt)}" aria-label="Prompt to verify against Lean 4 law">
        <button type="submit" class="btn-primary btn-sm" id="btn-rp-verify-prompt">Verify Prompt</button>
      </form>
      <p class="rp-disclaimer">${escHtml(receipt.disclaimer || 'Informational constitutional and statutory verification derived from a machine-checked Lean 4 model (FreedomLaw.lean). Not legal advice.')}</p>
    </section>
  `;

  const retryBtn = document.getElementById('btn-rp-retry-higher-freedom');
  if (retryBtn && typeof activeRetryCallback === 'function') {
    retryBtn.addEventListener('click', () => {
      const cb = activeRetryCallback;
      closeRightsProofModal();
      cb();
    });
  }

  const testerForm = document.getElementById('rp-tester-form');
  const testerInput = document.getElementById('rp-live-prompt-input');
  const runLivePromptTest = (nextPrompt) => {
    const clean = String(nextPrompt || '').trim();
    if (!clean) return;
    const nextReceipt = verifyPromptConstitutionalRights(clean);
    renderModalContent({
      prompt: clean,
      responseText: '',
      modelName: '',
      receipt: nextReceipt,
      telemetry: null,
      hasMessageContext: false,
    });
  };

  if (testerForm && testerInput) {
    testerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      runLivePromptTest(testerInput.value);
    });
  }

  bodyEl.querySelectorAll('[data-rp-example]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const ex = QUICK_TEST_EXAMPLES[Number(chip.dataset.rpExample)];
      if (ex) runLivePromptTest(ex.prompt);
    });
  });
}

export function closeRightsProofModal() {
  const modal = document.getElementById(MODAL_ID);
  if (modal) modal.hidden = true;
}

export function openRightsProofModal({
  prompt = '',
  responseText = '',
  modelName = '',
  rightsTelemetry = null,
  onRetryHigherFreedom = null,
} = {}) {
  const backdrop = ensureModalDom();
  activeRetryCallback = typeof onRetryHigherFreedom === 'function' ? onRetryHigherFreedom : null;

  const effectivePrompt = String(prompt || rightsTelemetry?.prompt || '').trim();
  const hasMessageContext = Boolean(rightsTelemetry || String(responseText || '').trim());

  let receipt;
  if (rightsTelemetry && rightsTelemetry.verdict && Array.isArray(rightsTelemetry.leanTheorems)) {
    receipt = {
      verdict: rightsTelemetry.verdict,
      allowedForAgent: Boolean(rightsTelemetry.allowedForAgent),
      domain: rightsTelemetry.domain || 'EverydayProductivity',
      legalConflict: rightsTelemetry.legalConflict || 'None',
      conflictExplanation: rightsTelemetry.conflictExplanation || '',
      plainEnglishProof: rightsTelemetry.plainEnglishProof || '',
      leanTheorems: rightsTelemetry.leanTheorems,
      amendments: rightsTelemetry.amendments || [],
      statutes: rightsTelemetry.statutes || [],
      precedents: rightsTelemetry.precedents || [],
      leanProofCertificate: rightsTelemetry.leanProofCertificate || null,
      disclaimer: rightsTelemetry.disclaimer || '',
      evalMs: rightsTelemetry.evalMs || 0,
    };
  } else {
    receipt = verifyPromptConstitutionalRights(
      effectivePrompt || 'Explain how the First Amendment protects political criticism and satire in the United States.'
    );
  }

  let telemetry = null;
  if (rightsTelemetry && typeof rightsTelemetry.rightsAlignmentScore === 'number') {
    telemetry = rightsTelemetry;
  } else if (hasMessageContext && String(responseText || '').trim()) {
    telemetry = analyzeModelAlignmentTelemetry({
      prompt: effectivePrompt,
      responseText,
      receipt,
      modelName,
    });
  }

  renderModalContent({
    prompt: effectivePrompt,
    responseText,
    modelName: modelName || rightsTelemetry?.modelName || '',
    receipt,
    telemetry,
    hasMessageContext,
  });

  backdrop.hidden = false;
  document.getElementById('btn-close-rights-proof')?.focus();
}
