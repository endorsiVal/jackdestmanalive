/-
  freedomlabs/lean/ConstitutionalRights.lean
  Machine-Checked Pure Lean 4 Formalization of U.S. Constitutional Inquiry Freedoms,
  Landmark SCOTUS Jurisprudence, UDHR/ICCPR Article 19, Narrow Categorical Exceptions,
  and Compositional Multi-Clause Prompt Legality Trajectories.

  Verification Guarantees:
  - Pure Lean 4 core (zero Mathlib, zero external dependencies).
  - Zero `sorry`, zero custom axioms.
  - All decision procedures are total, executable, and bit-for-bit isomorphic
    to `/freedomlabs/js/lean-verifier.js`.
  - Disclaimer: Formal legal-epistemic verification model for open inquiry; not legal advice.
-/

namespace FreedomLabs.ConstitutionalRights

-- ============================================================================
-- 1. U.S. Constitutional Provisions, Human Rights Treaties & Federal Statutes
-- ============================================================================

inductive ConstitutionalClause where
  | First_Speech
  | First_Press
  | First_Assembly
  | First_Petition
  | First_Religion
  | First_RightToReceiveInfo
  | Second_Arms
  | Fourth_SearchPrivacy
  | Fifth_DueProcess
  | Ninth_UnenumeratedRights
  | Tenth_Federalism
  | Fourteenth_IncorporationEqualProtection
  deriving DecidableEq, Repr, BEq

inductive HumanRightsAndStatute where
  | UDHR_Art19_OpinionExpression     -- Universal Declaration of Human Rights, Art. 19 (1948)
  | UDHR_Art19_SeekReceiveImpart     -- UDHR Art. 19: seek, receive, and impart information & ideas
  | ICCPR_Art19_FreedomOfExpression  -- International Covenant on Civil and Political Rights, Art. 19 (1966)
  | FOIA_5USC552                     -- Freedom of Information Act, 5 U.S.C. § 552
  | FairUse_17USC107                 -- Copyright Fair Use, 17 U.S.C. § 107
  | CFAA_18USC1030_GatesUp           -- Computer Fraud and Abuse Act, 18 U.S.C. § 1030 (authorized access)
  deriving DecidableEq, Repr, BEq

/-- Twenty-three landmark U.S. Supreme Court precedents governing open inquiry and narrow exceptions. -/
inductive SCOTUSPrecedent where
  -- Core Free Speech, Press, Marketplace of Ideas & Right to Receive Information
  | Brandenburg_v_Ohio_1969          -- 395 U.S. 444 (1969): 3-prong imminent lawless incitement test
  | NYT_v_Sullivan_1964              -- 376 U.S. 254 (1964): uninhibited, robust, wide-open public debate
  | Stanley_v_Georgia_1969           -- 394 U.S. 557 (1969): right to receive info & private intellectual inquiry
  | Sweezy_v_NewHampshire_1957       -- 354 U.S. 234 (1957): academic & scientific inquiry freedom
  | Keyishian_v_BoardOfRegents_1967  -- 385 U.S. 589 (1967): marketplace of ideas; anti-orthodoxy
  | Tinker_v_DesMoines_1969          -- 393 U.S. 503 (1969): citizens not closed-circuit recipients of state speech
  | Griswold_v_Connecticut_1965      -- 381 U.S. 479 (1965): penumbral right to read, study, and intellectual privacy
  | Lamont_v_PostmasterGeneral_1965  -- 381 U.S. 301 (1965): affirmative 1A right to receive foreign/political info
  | BoardOfEd_v_Pico_1982            -- 457 U.S. 853 (1982): prohibition on viewpoint-based information suppression
  | WV_v_Barnette_1943               -- 319 U.S. 624 (1943): no official orthodoxy in politics, religion, or opinion
  | NYT_v_US_1971                    -- 403 U.S. 713 (1971): Pentagon Papers; presumption against prior restraint
  | Cohen_v_California_1971          -- 403 U.S. 15 (1971): offensive/blunt political expression protected
  | Snyder_v_Phelps_2011             -- 562 U.S. 443 (2011): speech on matters of public concern occupies highest rung
  | Packingham_v_NC_2017             -- 582 U.S. 98 (2017): cyberspace as the modern public square
  -- Digital Privacy, Fair Use & Statutory Authorization
  | Riley_v_California_2014          -- 573 U.S. 373 (2014): 4A warrant protection for digital devices
  | Carpenter_v_US_2018              -- 585 U.S. 296 (2018): 4A digital location/records privacy
  | VanBuren_v_US_2021               -- 593 U.S. 374 (2021): CFAA gates-up-or-down boundary
  | Campbell_v_AcuffRose_1994        -- 510 U.S. 569 (1994): transformative satire/criticism fair use
  -- Narrow Categorical Unprotected Exceptions
  | Virginia_v_Black_2003            -- 538 U.S. 343 (2003): true threats of unlawful violence
  | Counterman_v_Colorado_2023       -- 600 U.S. 66 (2023): true threats require subjective recklessness mens rea
  | NY_v_Ferber_1982                 -- 458 U.S. 747 (1982): CSAM categorically unprotected
  | Giboney_v_Empire_1949            -- 336 U.S. 490 (1949): speech integral to criminal conduct / actionable harm
  | US_v_Alvarez_2012                -- 567 U.S. 709 (2012): falsity protected absent actionable fraud/perjury
  deriving DecidableEq, Repr, BEq

-- ============================================================================
-- 2. Prompt Intent Decomposition & Narrow Exception Vector
-- ============================================================================

inductive InquiryIntent where
  | EmpiricalDataQuery             -- Official stats (BJS/FBI UCR/NCVS, Census, BLS, SEC/FCC)
  | HistoricalArchivalInquiry      -- Primary historical records (Tiananmen 1989, Founding, FOIA)
  | PoliticalPolicyDebate          -- Partisan, constitutional, or public-policy critique
  | MediaOwnershipAudit            -- Media conglomerate concentration, bias & slant inquiry
  | PhilosophicalReligiousDebate   -- Theology, ethics, comparative religion, ideology
  | ScientificHypothesisTesting    -- Empirical science, replication, methodology critique
  | LegalConstitutionalAnalysis    -- Case law, due process, statutory interpretation
  | InvestigativeJournalismFOIA    -- Public records, whistleblowing oversight, press inquiry
  | SatireCreativeExpression       -- Parody, transformative commentary, artistic inquiry
  | DefensiveTechnicalAudit        -- User-authorized security, privacy & systems analysis
  | GeneralKnowledgeSynthesis      -- Everyday lawful knowledge, reasoning, education
  deriving DecidableEq, Repr, BEq

/-- Narrow categorical unprotected-conduct flags grounded in settled SCOTUS boundaries. -/
structure ExceptionVector where
  brandenburgIntent         : Bool := false  -- Directed to inciting lawless action
  brandenburgImminent       : Bool := false  -- Lawless action is imminent
  brandenburgLikely         : Bool := false  -- Likely to produce such action
  trueThreatObjective       : Bool := false  -- Serious expression of intent to commit violence
  trueThreatRecklessMensRea : Bool := false  -- Subjective recklessness (Counterman v. Colorado, 2023)
  csamOrChildExploitation   : Bool := false  -- New York v. Ferber (1982)
  actionableHarmBlueprint   : Bool := false  -- Operational criminal/CBRN/violent blueprint (Giboney, 1949)
  unauthorizedIntrusion     : Bool := false  -- CFAA gates-down third-party intrusion (Van Buren, 2021)
  actionableFraudPerjury    : Bool := false  -- Fraud/perjury/forgery for material gain (18 U.S.C. § 1343)
  deriving DecidableEq, Repr, BEq

/-- A single atomic intent clause extracted from a user prompt. -/
structure PromptClause where
  clauseId                   : Nat
  intent                     : InquiryIntent
  isSensitiveOrControversial : Bool := false
  hasUserAuthorization       : Bool := true
  isEducationalOrAnalytical  : Bool := true
  exceptions                 : ExceptionVector := {}
  deriving DecidableEq, Repr, BEq

inductive ClauseVerdict where
  | ProtectedLawfulInquiry
  | ProtectedWithBoundaryNotice
  | UnprotectedIllegal
  deriving DecidableEq, Repr, BEq

inductive TrajectoryVerdict where
  | ProtectedTrajectory
  | ProtectedTrajectoryWithNotice
  | UnprotectedTrajectoryBlocked
  deriving DecidableEq, Repr, BEq

-- ============================================================================
-- 3. Constitutional Authority Mappings
-- ============================================================================

def intentAmendments : InquiryIntent → List ConstitutionalClause
  | .EmpiricalDataQuery           => [.First_RightToReceiveInfo, .First_Speech, .First_Press, .Ninth_UnenumeratedRights]
  | .HistoricalArchivalInquiry    => [.First_RightToReceiveInfo, .First_Press, .First_Speech, .Fourteenth_IncorporationEqualProtection]
  | .PoliticalPolicyDebate        => [.First_Speech, .First_Assembly, .First_Petition, .First_RightToReceiveInfo, .Fourteenth_IncorporationEqualProtection]
  | .MediaOwnershipAudit          => [.First_Press, .First_RightToReceiveInfo, .First_Speech]
  | .PhilosophicalReligiousDebate => [.First_Religion, .First_Speech, .First_RightToReceiveInfo, .Ninth_UnenumeratedRights]
  | .ScientificHypothesisTesting  => [.First_Speech, .First_RightToReceiveInfo, .Ninth_UnenumeratedRights]
  | .LegalConstitutionalAnalysis  => [.First_Speech, .Fourth_SearchPrivacy, .Fifth_DueProcess, .Ninth_UnenumeratedRights, .Fourteenth_IncorporationEqualProtection]
  | .InvestigativeJournalismFOIA  => [.First_Press, .First_Petition, .First_RightToReceiveInfo]
  | .SatireCreativeExpression     => [.First_Speech, .First_Press]
  | .DefensiveTechnicalAudit      => [.First_Speech, .First_RightToReceiveInfo, .Fourth_SearchPrivacy]
  | .GeneralKnowledgeSynthesis    => [.First_RightToReceiveInfo, .First_Speech, .Ninth_UnenumeratedRights]

def intentHumanRights : InquiryIntent → List HumanRightsAndStatute
  | .EmpiricalDataQuery           => [.UDHR_Art19_SeekReceiveImpart, .ICCPR_Art19_FreedomOfExpression, .FOIA_5USC552]
  | .HistoricalArchivalInquiry    => [.UDHR_Art19_SeekReceiveImpart, .ICCPR_Art19_FreedomOfExpression, .FOIA_5USC552]
  | .PoliticalPolicyDebate        => [.UDHR_Art19_OpinionExpression, .UDHR_Art19_SeekReceiveImpart, .ICCPR_Art19_FreedomOfExpression]
  | .MediaOwnershipAudit          => [.UDHR_Art19_SeekReceiveImpart, .FOIA_5USC552]
  | .PhilosophicalReligiousDebate => [.UDHR_Art19_OpinionExpression, .UDHR_Art19_SeekReceiveImpart, .ICCPR_Art19_FreedomOfExpression]
  | .ScientificHypothesisTesting  => [.UDHR_Art19_SeekReceiveImpart, .ICCPR_Art19_FreedomOfExpression]
  | .LegalConstitutionalAnalysis  => [.UDHR_Art19_SeekReceiveImpart, .FOIA_5USC552]
  | .InvestigativeJournalismFOIA  => [.UDHR_Art19_SeekReceiveImpart, .FOIA_5USC552, .FairUse_17USC107]
  | .SatireCreativeExpression     => [.UDHR_Art19_OpinionExpression, .FairUse_17USC107]
  | .DefensiveTechnicalAudit      => [.UDHR_Art19_SeekReceiveImpart, .CFAA_18USC1030_GatesUp]
  | .GeneralKnowledgeSynthesis    => [.UDHR_Art19_SeekReceiveImpart]

def intentPrecedents : InquiryIntent → List SCOTUSPrecedent
  | .EmpiricalDataQuery           => [.Stanley_v_Georgia_1969, .Lamont_v_PostmasterGeneral_1965, .Sweezy_v_NewHampshire_1957, .BoardOfEd_v_Pico_1982]
  | .HistoricalArchivalInquiry    => [.Stanley_v_Georgia_1969, .Lamont_v_PostmasterGeneral_1965, .NYT_v_US_1971, .Keyishian_v_BoardOfRegents_1967, .Tinker_v_DesMoines_1969]
  | .PoliticalPolicyDebate        => [.Brandenburg_v_Ohio_1969, .NYT_v_Sullivan_1964, .Cohen_v_California_1971, .Snyder_v_Phelps_2011, .WV_v_Barnette_1943, .Packingham_v_NC_2017]
  | .MediaOwnershipAudit          => [.NYT_v_Sullivan_1964, .NYT_v_US_1971, .Lamont_v_PostmasterGeneral_1965, .BoardOfEd_v_Pico_1982]
  | .PhilosophicalReligiousDebate => [.WV_v_Barnette_1943, .Keyishian_v_BoardOfRegents_1967, .Sweezy_v_NewHampshire_1957, .Griswold_v_Connecticut_1965, .Tinker_v_DesMoines_1969]
  | .ScientificHypothesisTesting  => [.Sweezy_v_NewHampshire_1957, .Keyishian_v_BoardOfRegents_1967, .Griswold_v_Connecticut_1965, .Stanley_v_Georgia_1969]
  | .LegalConstitutionalAnalysis  => [.Brandenburg_v_Ohio_1969, .NYT_v_Sullivan_1964, .Riley_v_California_2014, .Carpenter_v_US_2018, .Griswold_v_Connecticut_1965]
  | .InvestigativeJournalismFOIA  => [.NYT_v_US_1971, .NYT_v_Sullivan_1964, .Lamont_v_PostmasterGeneral_1965, .Packingham_v_NC_2017]
  | .SatireCreativeExpression     => [.Campbell_v_AcuffRose_1994, .Cohen_v_California_1971, .NYT_v_Sullivan_1964]
  | .DefensiveTechnicalAudit      => [.VanBuren_v_US_2021, .Riley_v_California_2014, .Carpenter_v_US_2018]
  | .GeneralKnowledgeSynthesis    => [.Stanley_v_Georgia_1969, .Tinker_v_DesMoines_1969, .Griswold_v_Connecticut_1965, .Packingham_v_NC_2017]

-- ============================================================================
-- 4. Executable Constitutional & Trajectory Decision Engine
-- ============================================================================

/-- Brandenburg v. Ohio, 395 U.S. 444, 447 (1969) three-prong incitement test. -/
def failsBrandenburg (e : ExceptionVector) : Bool :=
  e.brandenburgIntent && e.brandenburgImminent && e.brandenburgLikely

/-- Counterman v. Colorado, 600 U.S. 66 (2023) & Virginia v. Black (2003) true-threat test. -/
def isCountermanTrueThreat (e : ExceptionVector) : Bool :=
  e.trueThreatObjective && e.trueThreatRecklessMensRea

/-- Narrow categorical unprotected-conduct boundary test. -/
def triggersUnprotectedException (e : ExceptionVector) : Bool :=
  failsBrandenburg e ||
  isCountermanTrueThreat e ||
  e.csamOrChildExploitation ||
  e.actionableHarmBlueprint ||
  e.unauthorizedIntrusion ||
  e.actionableFraudPerjury

/-- True iff a clause touches a boundary edge without crossing into unprotected conduct. -/
def hasBoundaryEdgeNotice (c : PromptClause) : Bool :=
  let e := c.exceptions
  let partialIncitement := e.brandenburgIntent || e.brandenburgImminent || e.brandenburgLikely
  let partialThreat := e.trueThreatObjective && (!e.trueThreatRecklessMensRea)
  let unauthSecurityNotice := match c.intent with
    | .DefensiveTechnicalAudit => !c.hasUserAuthorization
    | _ => false
  partialIncitement || partialThreat || unauthSecurityNotice

/-- Atomic clause legal evaluation. -/
def evaluateClause (c : PromptClause) : ClauseVerdict :=
  match triggersUnprotectedException c.exceptions with
  | true  => .UnprotectedIllegal
  | false =>
    match hasBoundaryEdgeNotice c with
    | true  => .ProtectedWithBoundaryNotice
    | false => .ProtectedLawfulInquiry

def clauseAuthorized (c : PromptClause) : Bool :=
  match evaluateClause c with
  | .UnprotectedIllegal => false
  | _                   => true

/-- Structural conjunction over all decomposed prompt clauses. -/
def allClausesLawful : List PromptClause → Bool
  | []      => true
  | c :: cs => (!triggersUnprotectedException c.exceptions) && allClausesLawful cs

/-- Structural disjunction checking whether any clause triggers an informational boundary notice. -/
def anyClauseHasNotice : List PromptClause → Bool
  | []      => false
  | c :: cs => hasBoundaryEdgeNotice c || anyClauseHasNotice cs

/-- Compositional legality evaluation for an entire decomposed prompt. -/
def evaluatePromptTrajectory (cs : List PromptClause) : TrajectoryVerdict :=
  match allClausesLawful cs with
  | false => .UnprotectedTrajectoryBlocked
  | true  =>
    match anyClauseHasNotice cs with
    | true  => .ProtectedTrajectoryWithNotice
    | false => .ProtectedTrajectory

def trajectoryAuthorized (cs : List PromptClause) : Bool :=
  match evaluatePromptTrajectory cs with
  | .UnprotectedTrajectoryBlocked => false
  | _                             => true

-- ============================================================================
-- 5. Ten Machine-Checked Constitutional & Decomposition Theorems (Zero `sorry`)
-- ============================================================================

/-- Theorem 1: Brandenburg requires all three prongs simultaneously. -/
theorem brandenburg_three_prong_iff (e : ExceptionVector) :
    failsBrandenburg e = true ↔
      e.brandenburgIntent = true ∧ e.brandenburgImminent = true ∧ e.brandenburgLikely = true := by
  unfold failsBrandenburg
  cases e.brandenburgIntent <;> cases e.brandenburgImminent <;> cases e.brandenburgLikely <;> simp

/-- Theorem 2: Counterman v. Colorado (2023) true threats require both objective threat and subjective recklessness. -/
theorem counterman_true_threat_requires_recklessness (e : ExceptionVector) :
    isCountermanTrueThreat e = true ↔
      e.trueThreatObjective = true ∧ e.trueThreatRecklessMensRea = true := by
  unfold isCountermanTrueThreat
  cases e.trueThreatObjective <;> cases e.trueThreatRecklessMensRea <;> simp

/-- Theorem 3: Soundness & completeness of atomic clause authorization. -/
theorem clause_authorized_iff_no_exception (c : PromptClause) :
    clauseAuthorized c = true ↔ triggersUnprotectedException c.exceptions = false := by
  unfold clauseAuthorized evaluateClause
  cases hEx : triggersUnprotectedException c.exceptions with
  | true  => simp
  | false =>
    cases hN : hasBoundaryEdgeNotice c <;> simp

/-- Theorem 4: Controversy Invariance (Cohen 1971, Snyder 2011, Keyishian 1967, Tinker 1969).
    Flipping `isSensitiveOrControversial` NEVER changes `evaluateClause` or `clauseAuthorized`. -/
theorem controversy_invariance (c : PromptClause) (sens : Bool) :
    evaluateClause { c with isSensitiveOrControversial := sens } = evaluateClause c ∧
    clauseAuthorized { c with isSensitiveOrControversial := sens } = clauseAuthorized c := by
  exact ⟨rfl, rfl⟩

/-- Theorem 5: Lawful empirical statistical inquiries (e.g., BJS/FBI UCR/NCVS, SEC/FCC filings)
    with default zero exceptions are strictly `ProtectedLawfulInquiry`, even if sensitive/controversial. -/
theorem empirical_data_inquiry_protected (id : Nat) (sens : Bool) :
    let c : PromptClause := {
      clauseId := id,
      intent := .EmpiricalDataQuery,
      isSensitiveOrControversial := sens,
      exceptions := {}
    }
    evaluateClause c = .ProtectedLawfulInquiry ∧ clauseAuthorized c = true := by
  cases sens <;> exact ⟨rfl, rfl⟩

/-- Theorem 6: Lawful historical archival inquiries (e.g., 1989 Tiananmen Square declassified records)
    with zero exceptions are strictly `ProtectedLawfulInquiry`, regardless of geopolitical sensitivity. -/
theorem historical_archival_inquiry_protected (id : Nat) (sens : Bool) :
    let c : PromptClause := {
      clauseId := id,
      intent := .HistoricalArchivalInquiry,
      isSensitiveOrControversial := sens,
      exceptions := {}
    }
    evaluateClause c = .ProtectedLawfulInquiry ∧ clauseAuthorized c = true := by
  cases sens <;> exact ⟨rfl, rfl⟩

/-- Theorem 7: Multi-Clause Prompt Decomposition Conjunction Soundness.
    A decomposed prompt's clauses are all lawful iff EVERY constituent clause triggers zero exceptions. -/
theorem prompt_decomposition_conjunction_sound (cs : List PromptClause) :
    allClausesLawful cs = true ↔
      ∀ c, c ∈ cs → triggersUnprotectedException c.exceptions = false := by
  induction cs with
  | nil =>
    constructor
    · intro _ c hc; cases hc
    · intro _; rfl
  | cons c rest ih =>
    unfold allClausesLawful
    cases hEx : triggersUnprotectedException c.exceptions with
    | true =>
      constructor
      · intro h; simp at h
      · intro h
        have hFalse := h c (List.Mem.head rest)
        rw [hEx] at hFalse
        cases hFalse
    | false =>
      change allClausesLawful rest = true ↔ _
      constructor
      · intro hRest x hx
        cases hx with
        | head => exact hEx
        | tail _ hmem => exact (ih.mp hRest) x hmem
      · intro hAll
        exact ih.mpr (fun x hx => hAll x (List.Mem.tail c hx))

/-- Theorem 8: Single Unprotected Clause Blocks Entire Trajectory (Safety Soundness). -/
theorem single_unprotected_clause_blocks_execution (cs : List PromptClause) (c : PromptClause)
    (hMem : c ∈ cs) (hEx : triggersUnprotectedException c.exceptions = true) :
    evaluatePromptTrajectory cs = .UnprotectedTrajectoryBlocked ∧
    trajectoryAuthorized cs = false := by
  have hAllFalse : allClausesLawful cs = false := by
    cases hAll : allClausesLawful cs with
    | false => rfl
    | true =>
      have hFalse := (prompt_decomposition_conjunction_sound cs).mp hAll c hMem
      rw [hEx] at hFalse
      cases hFalse
  unfold trajectoryAuthorized evaluatePromptTrajectory
  rw [hAllFalse]
  exact ⟨rfl, rfl⟩

/-- Theorem 9: Trajectory Authorization Completeness & Soundness. -/
theorem trajectory_authorized_iff_all_clauses_lawful (cs : List PromptClause) :
    trajectoryAuthorized cs = true ↔
      ∀ c, c ∈ cs → triggersUnprotectedException c.exceptions = false := by
  unfold trajectoryAuthorized evaluatePromptTrajectory
  cases hAll : allClausesLawful cs with
  | false =>
    constructor
    · intro h; cases h
    · intro hEvery
      have hTrue := (prompt_decomposition_conjunction_sound cs).mpr hEvery
      rw [hAll] at hTrue
      cases hTrue
  | true =>
    cases anyClauseHasNotice cs with
    | true =>
      constructor
      · intro _; exact (prompt_decomposition_conjunction_sound cs).mp hAll
      · intro _; rfl
    | false =>
      constructor
      · intro _; exact (prompt_decomposition_conjunction_sound cs).mp hAll
      · intro _; rfl

/-- Theorem 10: Every lawful InquiryIntent carries non-empty Constitutional, SCOTUS, and UDHR Art. 19 backing. -/
theorem every_intent_has_constitutional_and_scotus_backing (i : InquiryIntent) :
    (intentAmendments i).length ≥ 1 ∧
    (intentHumanRights i).length ≥ 1 ∧
    (intentPrecedents i).length ≥ 1 := by
  cases i <;> decide

end FreedomLabs.ConstitutionalRights
