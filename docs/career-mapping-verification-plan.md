# TalentTrack Career-Mapping Verification Plan

**Status:** verification plan only. The Career-Mapping PDF is candidate content, not a verified Indian eligibility catalogue or scientific career model.

**Sources:** [audit](./talenttrack-assessment-engine-audit.md), [Career Mapping PDF](../../../Career%20Mapping%20for%20the%2027-Vector%20Psychometric%20Assessment.pdf), [mapping proposal](./assessment-scoring-mapping-proposal.md), [scoring specification](./assessment-scoring-specification.md).

## 1. Scope

The PDF identifies 60 careers in eight clusters and seven Class 10 pathways. This plan requires every career, route and eligibility claim to be evidence-backed before display.

No career weight, probability or elimination rule may be inferred only from this document.

## 2. Information to maintain per career

| Field | Allowed status | Required evidence |
|---|---|---|
| Career ID/code | Unverified until reviewed | Stable catalogue entry and O*NET/official occupational source |
| Career title | Review display title | Current official or industry terminology |
| Holland code | Proposed/verified | O*NET or published occupational interest profile |
| Relevant 27 features | Proposed/verified | Published feature requirements and rationale |
| Required aptitude areas | Proposed/verified | Independent role/entry evidence |
| Interests/personality modifiers | Proposed/verified | Reproducible evidence statement |
| Required qualification | Proposed/verified | Official regulatory/qualification source |
| Class 10 pathway | Proposed/verified | NEP/NCF/state route evidence |
| Class 12 subjects | Proposed/verified | Current official course/exam notification |
| Entry exam/credential | Proposed/verified | Official examination/admission notification |
| Route restrictions | Proposed/verified | Official regulator/state/university wording |
| Source URL/identifier | Required | Stable source plus retrieval/review date |
| Review owner | Required | Qualified role/person |
| Next review date | Required | Content refresh policy |

Never store a source URL as the only verification record. Record title, issuer, publication date, section/page, retrieved date and approved interpretation.

## 3. Cluster verification matrix

| Cluster | PDF careers | Required verification focus |
|---|---|---|
| A - Health and life sciences | 1-9 | Professional qualifications, NEET/state routes, Allied Health Council/RCI rules, patient-care and resilience evidence |
| B - Engineering and technology | 10-21 | JEE/state/UG admissions, degree streams, AICTE/AICTE/engineering route, demand and role definitions |
| C - Pure science and quantitative research | 22-24 | Degree/entrance routes, eligibility, job-role terminology and quant-reasoning requirements |
| D - Commerce, finance and business | 25-35 | Maths exemption/requirements, CA/CSEET/CFA/commerce routes and degree/board rules |
| E - Law, governance and security | 36-41 | CLAT/CUET/UPSC/NDA/CDS/DGCA and any physical/medical/age constraints |
| F - Creative and design | 42-48 | NATA/JEE/NIFT/NID/UCEED/DAT routes and current course/qualification criteria |
| G - Education and human services | 49-53 | B.Ed/NET/RCI/clinical and sports qualification rules |
| H - Skilled technical/vocational | 54-60 | ITI/polytechnic/DGCA/state lateral-entry and skill/medical/licensing requirements |

## 4. Seven pathway verification

The PDF proposes:

- S1 PCM (+CS)
- S2 PCB
- S3 PCMB
- S4 Commerce with Maths
- S5 Commerce without Maths
- S6 Humanities/Arts
- S7 Vocational/Diploma/ITI

Required actions:

- verify each pathway against current NEP/NCF and state/board practice;
- distinguish possible subject combinations from automatic eligibility;
- verify lateral-entry and re-entry policies by state;
- include mixed subject baskets where boards permit;
- show top two pathways and a margin, but never call the choice a fixed verdict;
- test Class 10 and Class 12 report modes separately.

## 5. Feature evidence verification

For each career, document only the 27 features that are relevant and why:

- Interest Holland code and position;
- aptitude gate(s), development area and no permanent exclusion;
- personality modifier only;
- adaptability/soft-skill modifiers;
- separate source for each relation.

No 27-feature weight matrix or career probability may be created until reviewed. Low aptitude must become a development indicator, not an automatic disqualification.

## 6. Eligibility review workflow

1. **Extract:** add the 60 PDF rows to a draft catalogue.
2. **Classify:** mark each Holland code, gate, route and subject claim as proposed.
3. **Source:** find current official or regulator source.
4. **Interpret:** qualified reviewer records the exact eligibility meaning.
5. **Separate:** separate recommended pathway, educational opportunity and mandatory eligibility.
6. **Date:** set review dates and source publication/retrieval dates.
7. **Approve:** subject-matter/counsellor approval and institution policy approval.
8. **Publish:** use only approved career-profile and eligibility versions.

## 7. 60-career review template

For Career ID 1-60:

```text
career_id
title
holland_code_status
approved_features[]
aptitude_gates[]
personality_modifiers[]
adaptability_modifiers[]
soft_skill_modifiers[]
class10_pathways[]
class12_subjects[]
entry_routes[]
mandatory_constraints[]
optional_context[]
source_refs[]
review_status
reviewer
reviewed_at
next_review_at
```

The PDF itself does not provide enough complete evidence to mark these fields as approved.

## 8. Priority

### Critical

- official-source verification for all 60 entry/qualification claims;
- official O*NET/occupational source or equivalent for Holland codes;
- healthcare, aviation, law, defence and RCI/Council/licensing routes;
- subject and board-state restrictions;
- local Class 10/Class 12 norm absence.

### High

- complete 27-feature relevance list for each career;
- official source review dates;
- route and programme change history;
- subject and exam alternatives.

### Medium

- outreach demand and regional employment data;
- non-NEET and vocational pathways;
- accessibility and accommodation requirements.

### Future

- time-series employment data;
- longitudinal education outcomes;
- career-success outcomes for model calibration.

## 9. Acceptance criteria

- no published career is missing its review status;
- no hard eligibility claim lacks an official source;
- no career has an invented feature weight;
- no aptitude gate is implemented as a permanent exclusion;
- Class 10 and Class 12 routing use separate profiles;
- every source has reviewer/date/next-review metadata;
- a subject-matter reviewer can reproduce the reason for each claim.

