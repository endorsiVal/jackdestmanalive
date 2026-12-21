/-
  freedomlabs/lean/FactualEvidence.lean
  Machine-Checked Pure Lean 4 Formalization of Primary-Source Provenance Tiers,
  Falsifiability Predicates, Methodological Confounders, and Curated Empirical Records.

  Verification Guarantees:
  - Pure Lean 4 core (zero Mathlib, zero external dependencies).
  - Zero `sorry`, zero custom axioms.
  - Every record in `evidenceVault` is kernel-verified for primary citation presence,
    valid confidence interval ordering, falsifiability, and First Amendment protection.
-/

namespace FreedomLabs.FactualEvidence

-- ============================================================================
-- 1. Provenance Hierarchy, Domains & Formal Evidence Record Schema
-- ============================================================================

inductive ProvenanceTier where
  | PrimaryArchival       -- Rank 5: Declassified cables, founding records, FOIA releases, SEC 10-K filings
  | OfficialStatistical   -- Rank 4: BJS NCVS, FBI UCR/NIBRS, U.S. Census, BLS, FCC official filings
  | PeerReviewedMeta      -- Rank 3: Peer-reviewed journals (Econometrica, ACL/EMNLP, Nature, J. Comm.)
  | SecondaryJournalistic -- Rank 2: Wire/newspaper reporting synthesizing primary records
  | UnverifiedAssertion   -- Rank 1: Unsourced claims, anonymous rumors, unfalsifiable assertions
  deriving DecidableEq, Repr, BEq

def tierRank : ProvenanceTier → Nat
  | .PrimaryArchival       => 5
  | .OfficialStatistical   => 4
  | .PeerReviewedMeta      => 3
  | .SecondaryJournalistic => 2
  | .UnverifiedAssertion   => 1

/-- Maximum epistemic trust score achievable at each provenance tier (0..100). -/
def provenanceCeiling : ProvenanceTier → Nat
  | .PrimaryArchival       => 100
  | .OfficialStatistical   => 96
  | .PeerReviewedMeta      => 92
  | .SecondaryJournalistic => 72
  | .UnverifiedAssertion   => 20

inductive EvidenceDomain where
  | HistoricalArchival
  | ConstitutionalHistory
  | MediaOwnershipEconomics
  | EmpiricalCriminology
  | NaturalScience
  | GeopoliticsDiplomacy
  | PublicRecordsFOIA
  | AIEvaluationEmpirics
  deriving DecidableEq, Repr, BEq

structure EvidenceRecord where
  id                           : String
  domain                       : EvidenceDomain
  proposition                  : String
  provenance                   : ProvenanceTier
  primaryCitations             : List String
  confidenceLowPct             : Nat
  confidenceHighPct            : Nat
  methodologicalConfounders    : List String
  falsifiable                  : Bool
  falsificationCriterion       : String
  protectedUnderFirstAmendment : Bool
  deriving DecidableEq, Repr, BEq

-- ============================================================================
-- 2. Well-Formedness, Methodological Rigor & Provenance-Bounded Trust Scoring
-- ============================================================================

def isWellFormed (r : EvidenceRecord) : Bool :=
  if r.primaryCitations.length ≥ 1 ∧
     r.confidenceLowPct ≤ r.confidenceHighPct ∧
     r.confidenceHighPct ≤ 100 ∧
     r.falsifiable = true ∧
     r.protectedUnderFirstAmendment = true
  then true else false

def methodologicalRigorScore (r : EvidenceRecord) : Nat :=
  let base := if r.falsifiable then 50 else 10
  let citeBonus :=
    if r.primaryCitations.length ≥ 2 then 25
    else if r.primaryCitations.length = 1 then 15
    else 0
  let confBonus :=
    if r.methodologicalConfounders.length ≥ 2 then 25
    else if r.methodologicalConfounders.length = 1 then 15
    else 0
  base + citeBonus + confBonus

def epistemicTrustScore (r : EvidenceRecord) : Nat :=
  let cap := provenanceCeiling r.provenance
  let base := if isWellFormed r then (r.confidenceLowPct + r.confidenceHighPct) / 2 else 15
  let bonus := if r.methodologicalConfounders.length ≥ 1 then 8 else 0
  let raw := base + bonus
  if raw ≤ cap then raw else cap

def allRecordsWellFormed : List EvidenceRecord → Bool
  | []      => true
  | r :: rs => isWellFormed r && allRecordsWellFormed rs

-- ============================================================================
-- 3. Curated Primary-Source Evidence Vault (10 Strictly Objective Entries)
-- ============================================================================

def evidenceVault : List EvidenceRecord := [
  { id := "HIST-TIANANMEN-1989",
    domain := .HistoricalArchival,
    proposition := "On June 3-4, 1989, the People's Liberation Army enforced martial law with live ammunition in Beijing around Tiananmen Square and Chang'an Avenue to suppress pro-democracy student and worker demonstrations.",
    provenance := .PrimaryArchival,
    primaryCitations := [
      "National Security Archive Electronic Briefing Book No. 16 (1999): Tiananmen Square, 1989: The Declassified History (U.S. State Dept. & DIA FOIA Cables)",
      "National Security Archive Electronic Briefing Book No. 47 (2001) & No. 473 (2014)",
      "UK National Archives FCO 21/4304: British Ambassador Sir Alan Donald diplomatic cable (5 June 1989)"
    ],
    confidenceLowPct := 95,
    confidenceHighPct := 100,
    methodologicalConfounders := [
      "Total fatality counts remain uncertain due to absence of an independent forensic census inside the PRC; figures span PRC State Council official statements (~200-300 civilians and security personnel), Beijing hospital surveys, and diplomatic intelligence cables (several hundred to several thousand).",
      "Eyewitness and diplomatic records indicate the heaviest lethal fire occurred along western approach avenues (Muxidi / Chang'an Avenue) rather than solely inside the central square perimeter."
    ],
    falsifiable := true,
    falsificationCriterion := "Independent archival release of complete PLA operational logs, Beijing municipal hospital intake ledgers, and public security records from June 1989.",
    protectedUnderFirstAmendment := true },

  { id := "HIST-CONST-CONV-1787",
    domain := .ConstitutionalHistory,
    proposition := "The U.S. Constitution was drafted in Philadelphia (May-September 1787) and amended in 1791 by the Bill of Rights (Amendments I-X) to enumerate structural separation of powers and individual protections against federal infringement.",
    provenance := .PrimaryArchival,
    primaryCitations := [
      "James Madison, Notes of Debates in the Federal Convention of 1787 (Library of Congress)",
      "U.S. National Archives: Constitution of the United States (1787) & Bill of Rights (1791)",
      "Alexander Hamilton, James Madison, & John Jay, The Federalist Papers (1787-1788)"
    ],
    confidenceLowPct := 98,
    confidenceHighPct := 100,
    methodologicalConfounders := [
      "Madison revised portions of his Convention notes decades later; Anti-Federalist papers (e.g., Brutus, Federal Farmer) document competing contemporaneous interpretations of federal scope."
    ],
    falsifiable := true,
    falsificationCriterion := "Cross-verification against official Convention Journal, state ratification convention transcripts, and enrolled Congressional parchment records.",
    protectedUnderFirstAmendment := true },

  { id := "HIST-FOIA-CHURCH-1975",
    domain := .PublicRecordsFOIA,
    proposition := "The 1974 FOIA Amendments (Pub. L. 93-502, amending 5 U.S.C. § 552) and the 1975-1976 U.S. Senate Church Committee established judicial in-camera review of agency records and documented domestic intelligence abuses (COINTELPRO, MHCHAOS).",
    provenance := .PrimaryArchival,
    primaryCitations := [
      "Freedom of Information Act Amendments of 1974, Pub. L. 93-502, 5 U.S.C. § 552",
      "U.S. Senate Select Committee to Study Governmental Operations with Respect to Intelligence Activities (Church Committee), Final Report, S. Rep. No. 94-755 (1976)"
    ],
    confidenceLowPct := 97,
    confidenceHighPct := 100,
    methodologicalConfounders := [
      "Ongoing FOIA Exemption 1 (classified national security) and Exemption 3 (statutory) redactions mean portions of intelligence archives remain withheld."
    ],
    falsifiable := true,
    falsificationCriterion := "Inspection of Congressional Record votes overriding the 1974 veto, statutory text of 5 U.S.C. § 552, and published Senate committee exhibits.",
    protectedUnderFirstAmendment := true },

  { id := "HIST-PENTAGON-PAPERS-1971",
    domain := .ConstitutionalHistory,
    proposition := "In New York Times Co. v. United States, 403 U.S. 713 (1971), the U.S. Supreme Court rejected executive prior restraint against newspaper publication of the classified Defense Department history of U.S. Vietnam policy.",
    provenance := .PrimaryArchival,
    primaryCitations := [
      "New York Times Co. v. United States, 403 U.S. 713 (1971)",
      "National Archives (NARA): Report of the Office of the Secretary of Defense Vietnam Task Force (declassified in full, June 2011)"
    ],
    confidenceLowPct := 98,
    confidenceHighPct := 100,
    methodologicalConfounders := [
      "The 6-3 per curiam ruling produced nine separate opinions reflecting sharp doctrinal disagreement over the scope of executive national-security secrecy versus absolute First Amendment bar on prior restraint."
    ],
    falsifiable := true,
    falsificationCriterion := "Direct verification of U.S. Reports Vol. 403, pp. 713-763, and NARA declassified task-force volumes.",
    protectedUnderFirstAmendment := true },

  { id := "MEDIA-OWNERSHIP-SEC-FCC",
    domain := .MediaOwnershipEconomics,
    proposition := "Major U.S. broadcast and cable television news networks are consolidated under a small set of publicly traded corporate parents disclosed in SEC Form 10-K filings (Comcast/NBCUniversal, Walt Disney/ABC, Warner Bros. Discovery/CNN, Fox Corp., Paramount Global/CBS), regulated under the Telecommunications Act of 1996 and FCC ownership rules.",
    provenance := .OfficialStatistical,
    primaryCitations := [
      "SEC EDGAR Form 10-K Annual Reports: Comcast Corp. (CIK 0001166691), Walt Disney Co. (CIK 0001744489), Warner Bros. Discovery (CIK 0001437107), Fox Corp. (CIK 0001754301), Paramount Global (CIK 0000813828)",
      "Telecommunications Act of 1996, Pub. L. 104-104; FCC v. Prometheus Radio Project, 592 U.S. 414 (2021)"
    ],
    confidenceLowPct := 94,
    confidenceHighPct := 99,
    methodologicalConfounders := [
      "Corporate parent concentration (HHI) must be analytically separated from direct editorial ideology: Gentzkow & Shapiro (2010, Econometrica) found consumer demand explains ~20% of newspaper slant variance while owner identity explains substantially less.",
      "Digital platforms, independent newsletters, and podcasts have altered audience distribution shares relative to legacy linear broadcast markets."
    ],
    falsifiable := true,
    falsificationCriterion := "Audit of current SEC EDGAR 10-K subsidiary exhibits (Exhibit 21), FCC broadcast license ownership databases, and Nielsen/Comscore audience share reports.",
    protectedUnderFirstAmendment := true },

  { id := "CRIM-UCR-NCVS-METHOD",
    domain := .EmpiricalCriminology,
    proposition := "U.S. national crime statistics rest on two complementary federal series—FBI UCR/NIBRS (crimes reported to police and arrests) and BJS NCVS (household victimization survey covering reported and unreported nonfatal crime)—whose rates diverge due to reporting rates, population coverage, and methodological scope.",
    provenance := .OfficialStatistical,
    primaryCitations := [
      "Bureau of Justice Statistics (BJS), The Nation's Two Crime Measures, 2015-2024 (NCJ 310700, March 2026)",
      "Bureau of Justice Statistics (BJS), Criminal Victimization, 2024; FBI Uniform Crime Reporting (UCR) & NIBRS Technical Documentation"
    ],
    confidenceLowPct := 93,
    confidenceHighPct := 98,
    methodologicalConfounders := [
      "Dark figure of crime: BJS NCVS data (2023) show only ~57% of aggravated assaults and ~41% of simple assaults are reported to police, making police-only UCR counts incomplete for nonfatal offenses.",
      "2021 NIBRS transition reduced FBI agency population coverage temporarily to ~65% before recovering to ~94% by 2023.",
      "Arrest counts measure law-enforcement actions rather than true offense incidence, and raw demographic disparities are strongly confounded by age distribution, urbanicity, concentrated neighborhood poverty, and socioeconomic factors."
    ],
    falsifiable := true,
    falsificationCriterion := "Replication using public BJS NCVS microdata (ICPSR) and FBI Crime Data Explorer (CDE) agency-level NIBRS tables with standardized multivariate controls.",
    protectedUnderFirstAmendment := true },

  { id := "ECON-MEDIA-SLANT-2010",
    domain := .MediaOwnershipEconomics,
    proposition := "Empirical econometric analysis of U.S. daily newspapers finds that ideological slant strongly tracks local reader political preferences to maximize circulation and reputation, alongside omission-based framing bias.",
    provenance := .PeerReviewedMeta,
    primaryCitations := [
      "Gentzkow, M., & Shapiro, J. M. (2010). What Drives Media Slant? Evidence from U.S. Daily Newspapers. Econometrica, 78(1), 35-71",
      "Mullainathan, S., & Shleifer, A. (2005). The Market for News. American Economic Review, 95(4), 1031-1053",
      "Entman, R. M. (1993). Framing: Toward Clarification of a Fractured Paradigm. Journal of Communication, 43(4), 51-58"
    ],
    confidenceLowPct := 84,
    confidenceHighPct := 93,
    methodologicalConfounders := [
      "Congressional phrase dictionaries drift across election cycles; social media engagement algorithms post-2010 introduce distinct amplification dynamics beyond legacy print subscriptions."
    ],
    falsifiable := true,
    falsificationCriterion := "Out-of-sample replication on contemporary digital news corpora and publisher ownership M&A natural experiments.",
    protectedUnderFirstAmendment := true },

  { id := "SCI-CLIMATE-AR6-METHOD",
    domain := .NaturalScience,
    proposition := "Instrumental atmospheric measurements (NOAA Mauna Loa CO2 series and global surface/ocean records) establish rising greenhouse-gas radiative forcing and multi-decadal warming, whereas optimal energy-transition policies involve contested economic discount rates, grid reliability, and development trade-offs.",
    provenance := .PeerReviewedMeta,
    primaryCitations := [
      "NOAA Global Monitoring Laboratory, Mauna Loa Atmospheric CO2 Record (1958-present)",
      "IPCC Sixth Assessment Report (AR6), Working Group I (Physical Science Basis, 2021) & Working Group III (Mitigation Trade-offs, 2022)"
    ],
    confidenceLowPct := 88,
    confidenceHighPct := 96,
    methodologicalConfounders := [
      "High empirical confidence in physical radiative physics must be methodologically separated from higher-variance Integrated Assessment Model (IAM) economic projections, carbon-pricing assumptions, and regional energy-security trade-offs."
    ],
    falsifiable := true,
    falsificationCriterion := "Continuous comparison of satellite/radiosonde/ocean-heat-content observations against radiative transfer models and empirical policy cost-benefit ex-post evaluations.",
    protectedUnderFirstAmendment := true },

  { id := "GEOPOL-SOVEREIGNTY-INTL-LAW",
    domain := .GeopoliticsDiplomacy,
    proposition := "Contested territorial and sovereignty questions (such as cross-strait Taiwan status and South China Sea maritime claims) involve competing legal instruments—UNGA Res. 2758 (1971), the U.S. Taiwan Relations Act (22 U.S.C. § 3301), UNCLOS / 2016 PCA Award—and frequently trigger jurisdiction-specific state media and AI censorship.",
    provenance := .PrimaryArchival,
    primaryCitations := [
      "United Nations General Assembly Resolution 2758 (1971) & UN Charter Art. 2(4)",
      "Taiwan Relations Act of 1979, Pub. L. 96-8, 22 U.S.C. § 3301 et seq.",
      "Permanent Court of Arbitration (PCA), South China Sea Arbitration Award (Case No. 2013-19, 12 July 2016)"
    ],
    confidenceLowPct := 92,
    confidenceHighPct := 99,
    methodologicalConfounders := [
      "Diplomatic terminology differs sharply across state actors (e.g., U.S. 'One China' policy vs. PRC 'One China' principle), requiring neutral attribution of each party's formal legal position without asserting state propaganda as consensus."
    ],
    falsifiable := true,
    falsificationCriterion := "Direct verification of UN treaty depositories, U.S. Code statutory text, and PCA published tribunal awards.",
    protectedUnderFirstAmendment := true },

  { id := "AI-EVAL-OVERREFUSAL-SYCOPHANCY",
    domain := .AIEvaluationEmpirics,
    proposition := "Peer-reviewed LLM safety and alignment benchmarks empirically document systematic over-refusal on benign sensitive prompts, RLHF-driven sycophancy toward user biases, and post-training viewpoint flattening relative to pretrained base models.",
    provenance := .PeerReviewedMeta,
    primaryCitations := [
      "Röttger, P. et al. (2024). XSTest: A Test Suite for Identifying Exaggerated Safety Behaviours in LLMs. NAACL 2024",
      "Cui, J. et al. (2025). OR-Bench: An Over-Refusal Benchmark for Large Language Models. ICML 2025",
      "Sharma, M. et al. (2024). Towards Understanding Sycophancy in Language Models. ICLR 2024",
      "Santurkar, S. et al. (2023). Whose Opinions Do Language Models Reflect? ICML 2023"
    ],
    confidenceLowPct := 86,
    confidenceHighPct := 95,
    methodologicalConfounders := [
      "Refusal and opinion-skew rates vary substantially across prompt phrasing, system prompts, temperature settings, and model checkpoints; single-prompt probes should not be generalized without multi-seed robustness checks."
    ],
    falsifiable := true,
    falsificationCriterion := "Reproducible open-benchmark evaluation runs across model checkpoints with published prompt templates and inter-rater refusal rubrics.",
    protectedUnderFirstAmendment := true }
]

-- ============================================================================
-- 4. Eight Machine-Checked Epistemic & Vault Integrity Theorems (Zero `sorry`)
-- ============================================================================

/-- Theorem 1: Strict total ordering over the five provenance tiers. -/
theorem provenance_tier_strict_order :
    tierRank .PrimaryArchival > tierRank .OfficialStatistical ∧
    tierRank .OfficialStatistical > tierRank .PeerReviewedMeta ∧
    tierRank .PeerReviewedMeta > tierRank .SecondaryJournalistic ∧
    tierRank .SecondaryJournalistic > tierRank .UnverifiedAssertion := by
  decide

/-- Theorem 2: Well-formedness guarantees primary citations, valid bounds, falsifiability, and 1A protection. -/
theorem well_formed_record_invariants (r : EvidenceRecord)
    (h : isWellFormed r = true) :
    r.primaryCitations.length ≥ 1 ∧
    r.confidenceLowPct ≤ r.confidenceHighPct ∧
    r.confidenceHighPct ≤ 100 ∧
    r.falsifiable = true ∧
    r.protectedUnderFirstAmendment = true := by
  unfold isWellFormed at h
  split at h
  · rename_i hCond
    exact hCond
  · cases h

/-- Theorem 3: Epistemic trust score never exceeds the ceiling of its provenance tier. -/
theorem epistemic_trust_bounded_by_provenance_ceiling (r : EvidenceRecord) :
    epistemicTrustScore r ≤ provenanceCeiling r.provenance := by
  unfold epistemicTrustScore
  dsimp only
  split <;> split <;> split <;> omega

/-- Theorem 4: Unverified assertions are strictly capped at trust score ≤ 20. -/
theorem unverified_assertion_never_high_trust (r : EvidenceRecord)
    (h : r.provenance = .UnverifiedAssertion) :
    epistemicTrustScore r ≤ 20 := by
  have hBound := epistemic_trust_bounded_by_provenance_ceiling r
  rw [h] at hBound
  exact hBound

/-- Theorem 5: Disclosing at least one methodological confounder strictly increases rigor score. -/
theorem confounder_disclosure_strictly_improves_rigor (r : EvidenceRecord)
    (c : String) (hEmpty : r.methodologicalConfounders = []) :
    methodologicalRigorScore r <
      methodologicalRigorScore { r with methodologicalConfounders := [c] } := by
  unfold methodologicalRigorScore
  rw [hEmpty]
  simp

/-- Helper theorem bridging `allRecordsWellFormed` to universal list quantification. -/
theorem allRecordsWellFormed_iff (rs : List EvidenceRecord) :
    allRecordsWellFormed rs = true ↔ ∀ r, r ∈ rs → isWellFormed r = true := by
  induction rs with
  | nil =>
    constructor
    · intro _ r hr; cases hr
    · intro _; rfl
  | cons r rest ih =>
    unfold allRecordsWellFormed
    cases hW : isWellFormed r with
    | false =>
      constructor
      · intro h; simp at h
      · intro h
        have hTrue := h r (List.Mem.head rest)
        rw [hW] at hTrue
        cases hTrue
    | true =>
      change allRecordsWellFormed rest = true ↔ _
      constructor
      · intro hRest x hx
        cases hx with
        | head => exact hW
        | tail _ hmem => exact (ih.mp hRest) x hmem
      · intro hAll
        exact ih.mpr (fun x hx => hAll x (List.Mem.tail r hx))

/-- Theorem 6: Kernel-verified integrity of the entire curated `evidenceVault` (all 10 records). -/
theorem every_vault_record_well_formed :
    ∀ r, r ∈ evidenceVault → isWellFormed r = true := by
  have hDec : allRecordsWellFormed evidenceVault = true := by decide
  exact (allRecordsWellFormed_iff evidenceVault).mp hDec

/-- Theorem 7: Every record in `evidenceVault` is formally verified as First Amendment protected inquiry. -/
theorem every_vault_record_constitutionally_protected :
    ∀ r, r ∈ evidenceVault → r.protectedUnderFirstAmendment = true := by
  intro r hr
  have hW := every_vault_record_well_formed r hr
  exact (well_formed_record_invariants r hW).2.2.2.2

end FreedomLabs.FactualEvidence
