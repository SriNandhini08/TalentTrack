# Phase 4 — Proposed Career Profile Design

**Status: proposal only; no data model or runtime change made.**

## Design goals

- Preserve all 60 career identities and the 27 current assessment feature IDs.
- Represent missing data explicitly; missing does not mean irrelevant.
- Separate source transcription, occupational evidence, review decisions, and entry-route facts.
- Distinguish primary/supporting factors without pretending this label is a numeric weight.
- Permit targets only when supported by evidence on a compatible scale.
- Keep provenance auditable and versioned.

## Conceptual model

```ts
interface CareerProfileVersion {
  careerId: string;
  sourceNumber: number;
  name: string;
  category: string;
  cluster: string;
  profileVersion: string;
  reviewStatus: 'draft' | 'provisional' | 'reviewed' | 'approved';
  sourceEdition: string | null;
  dimensions: CareerDimensionMapping[];
  entryRoutes: CareerEntryRoute[];
  reviewedAt: string | null;
  reviewer: ReviewerReference | null;
  nextReviewAt: string | null;
}

interface CareerDimensionMapping {
  featureId: AssessmentFeature;
  role: 'primary' | 'supporting';
  mappingStatus:
    | 'source_supported_not_validated'
    | 'externally_supported'
    | 'provisional'
    | 'missing'
    | 'conflicting'
    | 'unsupported';
  rationale: string | null;
  evidenceReferences: EvidenceReference[];
  target: {
    value: number;
    scale: string;
    evidenceReferenceId: string;
    targetType: 'descriptive' | 'minimum' | 'development';
  } | null;
}

interface CareerEntryRoute {
  routeId: string;
  description: string;
  routeType: 'education' | 'exam' | 'licence' | 'experience' | 'alternative';
  verificationStatus: 'unverified' | 'verified' | 'conflicting' | 'expired';
  sourceReferences: EvidenceReference[];
  jurisdiction: string | null;
  validFrom: string | null;
  reviewDueAt: string | null;
}

interface EvidenceReference {
  id: string;
  title: string;
  issuer: string;
  publicationDate: string | null;
  urlOrDocumentId: string;
  pageOrSection: string;
  retrievedAt: string;
  geographicScope: string;
  supports: string;
  doesNotSupport: string;
}

interface ReviewerReference {
  reviewerId: string;
  roleOrQualification: string;
  reviewedAt: string;
}
```

In stored records, `dimensions` should include only reviewed, relevant mappings. Absence of a mapping record must be interpreted as **unknown/not mapped**, not as evidence the dimension is irrelevant. An explicit `missing` or `unsupported` status is useful for audit artifacts but should not become an active score contribution.

## Coexistence and migration

1. Keep the current `CareerProfile` and API output intact during a review-only period.
2. Store the proposed structure as a parallel, versioned catalogue only after approval; import current rows as `source_supported_not_validated` for transcription from the user-selected edition, and `conflicting` where source variants disagree or module classification remains unresolved.
3. Keep the current 27 assessment feature IDs as stable identifiers. Do not edit assessment questions, answer collection, scoring, or Admin Dashboard.
4. Add an adapter from an approved profile version to the existing matcher only after data review and an explicitly approved matching policy.
5. Preserve source route text separately from verified eligibility rules; never turn a route suggestion into a hard filter without authoritative evidence.
6. Publish mapping coverage/evidence metadata separately from any match score.

No target value, primary/supporting classification, or mapping confidence score is populated by this proposal.
