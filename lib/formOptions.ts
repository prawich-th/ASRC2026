export const PREFIXES = [
  "Dr.",
  "Prof.",
  "Assoc. Prof.",
  "Asst. Prof.",
  "Mr.",
  "Mrs.",
  "Ms.",
  "Mx.",
] as const;

export const PARTICIPANT_CATEGORIES = [
  "Medical Student",
  "Undergraduate Student",
  "Graduate Student",
  "Resident",
  "Faculty",
  "Researcher",
  "Allied Health Student",
  "Observer",
] as const;

export const MEDICAL_STUDENT_YEARS = ["1", "2", "3", "4", "5", "6"] as const;

export function specialtyLabel(participantCategory: string): string {
  switch (participantCategory) {
    case "Medical Student":
      return "Program of studies";
    case "Undergraduate Student":
      return "Major";
    default:
      return "Specialty";
  }
}

/** The research categories in the ASRC Academic Guidelines. */
export const ABSTRACT_RESEARCH_CATEGORIES = [
  "basic_biomedical",
  "clinical_translational",
  "public_health",
  "medical_education",
  "evidence_synthesis",
  "innovation_technology",
  "other",
] as const;

/** Study types asked for before research categories replaced them. */
export const LEGACY_ABSTRACT_STUDY_TYPES = [
  "experimental",
  "observational",
  "in_silico",
  "meta_analysis",
  "systematic_review",
  "case_report",
  "qualitative",
  "other",
] as const;

export const ABSTRACT_CATEGORIES = ["oral", "poster"] as const;

export const ABSTRACT_STATUSES = [
  "draft",
  "submitted",
  "revision_requested",
  "resubmitted",
  "accepted",
  "rejected",
  "withdrawn",
] as const;

/**
 * Statuses still accepted by the schema for documents written before the
 * withdrawal workflow. `selected` is read as `accepted` everywhere and is
 * rewritten by `migrations:acceptSelectedAbstracts`.
 */
export const LEGACY_ABSTRACT_STATUSES = ["selected"] as const;

export const ABSTRACT_CHANGE_REQUEST_TYPES = ["correction", "withdrawal"] as const;

export const ABSTRACT_CHANGE_REQUEST_STATUSES = [
  "open",
  "applied",
  "revision_requested",
  "approved",
  "declined",
] as const;

export const USER_ROLES = [
  "staff",
  "academic_staff",
  "super_admin",
] as const;

export const ANNOUNCEMENT_TAG_TONES = [
  "primary",
  "secondary",
  "tertiary",
] as const;

export const ANNOUNCEMENT_STATUSES = ["draft", "published"] as const;

export const KEY_DATE_TONES = ["green", "orange", "red"] as const;

export const MIN_PASSWORD_LENGTH = 8;
