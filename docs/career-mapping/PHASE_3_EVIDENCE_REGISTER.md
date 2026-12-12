# Phase 3 — External Occupational Evidence Register

**Status: PARTIALLY COMPLETED.** Public source access was available for a limited evidence scan. This register does not claim that every occupation or mapping was externally verified. No external evidence was converted into numerical targets or weights.

## Evidence sources reviewed

| Ref | Source | Issuer / version | Accessed | What it supports | What it does not support |
|---|---|---|---|---|---|
| E1 | [O*NET Database](https://www.onetcenter.org/database.html) | O*NET Resource Center; database release 31.0 page | 2026-12-01 | O*NET publishes occupation-level work, worker, skills/abilities, interest, education/training, and task information; the page describes quarterly updates and a database release. | Indian occupation equivalence, validity of TalentTrack's 27-feature mappings, individual target scores, recommendation weights, or current Indian qualification eligibility. |
| E2 | [O*NET Content Model](https://www.onetcenter.org/content.html) | O*NET Resource Center | 2026-12-01 | Structured categories distinguish worker characteristics (interests, abilities, work styles), worker requirements (skills, knowledge, education), work activities/context, and occupation-specific tasks. This supports an evidence taxonomy, not an assessment crosswalk. | A direct one-to-one mapping between any O*NET descriptor and TalentTrack's student self-report vectors; numerical targets or gates. |
| E3 | [Software Developers, O*NET-SOC 15-1252.00](https://www.onetonline.org/link/summary/15-1252.00) | O*NET OnLine; page marked updated 2026 | 2026-12-01 | The description/tasks include software design, analysis, testing, information processing, problem solving, communicating, and updating technical knowledge. These are occupational activity/skill descriptions relevant for a human reviewer to examine against the software-developer profile (#10). | Verification of Holland code I-R-C, aptitude gates Logical/Problem-solving, any 27-vector score target, or the prescribed relative importance of those dimensions. The U.S. occupational record is not an Indian eligibility rule. |
| E4 | [Medical Exam / NEET information](https://nta.ac.in/medicalexam) | National Testing Agency, Government of India | 2026-12-01 | The page says the NMC Act provides for NEET for undergraduate medical admissions and specifically mentions MBBS admissions including AIIMS/JIPMER. This is route context for MBBS (#1), subject to current official notifications. | Any RIASEC, aptitude, personality, adaptability, or soft-skill association; admission conditions beyond the page's summary; all health occupations. |
| E5 | [National Career Service](https://www.ncs.gov.in/) | Ministry of Labour and Employment, Government of India | 2026-12-01 | Official national job/career-service context and a route to job and career services. | The specific 60 mappings, occupational feature targets, or current qualification/licensing details for each profile. |
| E6 | [NCVET](https://ncvet.gov.in/) | National Council for Vocational Education and Training, Government of India | 2026-12-01 | Official vocational education and training body context; the site lists NSQF-related materials and a report on qualifications mapped to NCO codes. | Individual TalentTrack career mappings or mapping levels without reviewing relevant occupational/qualification documents. |

## External evidence actually applied to profiles

| Career | Dimension | Source | Status / interpretation |
|---|---|---|---|
| #10 Software Developer | Work activities/skills context | E3, occupation description, tasks, and work activities | **PROVISIONAL corroborating context only.** Supports that analysis, problem-solving, communication, and keeping knowledge current appear in the work description. It does not validate the current code, the selected aptitude gates, their rank, or numerical scoring. |
| #1 Doctor (MBBS) | Entry-route context only | E4, Medical Exam page | **PARTIAL ROUTE CONTEXT.** Supports the general NEET/MBBS route statement; verify the current year's official bulletin. It does not support the psychometric mappings. |

No career-specific external source was reviewed to completion for the remaining 58 profiles. No external source in this register establishes a numeric target for any profile.

## Coverage and gaps

- Profiles in catalogue: **60**.
- Profiles with an externally reviewed occupation-specific record: **1** (#10, limited example).
- Profiles with an externally checked entry-route summary: **1** (#1, limited NEET/MBBS context).
- Feature mappings externally verified for TalentTrack: **0**.
- Career-specific numerical targets established: **0**.
- Current evidence for Holland codes: **0** independent profile verifications.
- Mapping weights/gates justified by external source: **0**.

Coverage counts are evidence-register coverage, not a judgment that sources do not exist. O*NET is a useful candidate occupational reference, but it describes the U.S. labor market. Match each TalentTrack title to the most appropriate occupation record before interpreting it; broad or composite job titles may map to multiple occupations. Indian qualification and licensing claims require current Indian regulator, professional-body, examination, or course sources.

The NTA, NCS and NCVET pages establish only the limited statements above. One attempted NEET bulletin URL returned HTTP 403; one NMC page URL returned 404; the DGCA portal landing page exposed a beta-assistant disclaimer, not a specific licensing rule. These failed or unsuitable lookups were not treated as evidence.

## Required follow-up evidence register fields

For each career × dimension mapping, add a record only after review: occupation title and code; feature ID; source title/issuer/version; URL/document ID; exact task/descriptor and section; publication/update and access dates; geographic scope; what the source supports and excludes; reviewer and interpretation; evidence status; optional target only if a validated, commensurate scale exists. Keep occupational descriptions distinct from numerical prediction coefficients.
