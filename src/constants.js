

export const navItems = [
  { id: "overview", label: "Overview", icon: "home" },
  { id: "visa", label: "Visa tracker", icon: "visa" },
  { id: "documents", label: "Documents", icon: "file" },
  { id: "messages", label: "Messages", icon: "message" },
  { id: "assistant", label: "AI assistant", icon: "spark" },
  { id: "profile", label: "Profile", icon: "profile" },
];

export const visaCaseStatuses = [
  { value: "documents_pending", label: "Documents being prepared" },
  { value: "ready_for_submission", label: "Ready for eCitizen submission" },
  { value: "submitted_to_ecitizen", label: "Submitted to eCitizen" },
  { value: "under_review", label: "Under review" },
  { value: "action_required", label: "Additional documents required" },
  { value: "approved", label: "Approved" },
  { value: "refused", label: "Refused" },
];

export const immigrationTypeChoices = [
  { value: "student_pass", label: "Student Pass" },
  { value: "visitor_pass_extension", label: "Visitor's Pass (Extension)" },
  { value: "special_pass", label: "Special Pass" },
  { value: "work_permit", label: "Work Permit" },
  { value: "dependent_pass", label: "Dependant's Pass" },
  { value: "other", label: "Other" },
];

export const quickQuestions = [
  "What’s my visa status?",
  "When should I arrive?",
  "Message my advisor",
];

export const documentCategories = [
  { value: "Form 30 (institution signed/stamped)", label: "Form 30 (institution signed/stamped)" },
  { value: "Institution cover letter (course and duration)", label: "Institution cover letter (course and duration)" },
  { value: "Sponsor commitment letter", label: "Sponsor commitment letter" },
  { value: "Sponsor passport copy", label: "Sponsor passport copy" },
  { value: "Proof of funds (self-sponsored)", label: "Proof of funds (self-sponsored)" },
  { value: "Parent consent letter (minor)", label: "Parent consent letter (minor)" },
  { value: "Parent passport + birth certificate (minor)", label: "Parent passport + birth certificate (minor)" },
  { value: "Applicant passport bio-data page", label: "Applicant passport bio-data page" },
  { value: "Current immigration status (if in Kenya)", label: "Current immigration status (if in Kenya)" },
  { value: "Two recent passport-size color photos", label: "Two recent passport-size color photos" },
  { value: "Certified academic certificates (new student)", label: "Certified academic certificates (new student)" },
  { value: "Certified progress report/transcripts (renewal)", label: "Certified progress report/transcripts (renewal)" },
  { value: "Previous student pass (renewal)", label: "Previous student pass (renewal)" },
  { value: "Institution registration certificate (new student)", label: "Institution registration certificate (new student)" },
  { value: "English translation of foreign-language documents", label: "English translation of foreign-language documents" },
  { value: "Refugee Affairs clearance (if applicable)", label: "Refugee Affairs clearance (if applicable)" },
  { value: "Parent Kenya residence permit (minor, non-boarder)", label: "Parent Kenya residence permit (minor, non-boarder)" },
  { value: "Police clearance certificate", label: "Police clearance certificate" },
  { value: "Official student pass checklist", label: "Official student pass checklist" },
  { value: "Other immigration form", label: "Other immigration form" },
  { value: "Other supporting document", label: "Other supporting document" },
];

export const studentPassChecklist = [
  "Form 30, completed, signed and stamped by the institution's authorized person",
  "Signed institutional cover letter to the Director of Immigration Services, stating course and duration",
  "Signed sponsor commitment letter",
  "Sponsor's national passport copy",
  "Proof of funds for self-sponsored students",
  "Applicant's valid passport bio-data page",
  "Current immigration status if the applicant is already in Kenya",
  "Two recent passport-size color photos",
  "Certified academic certificates for new tertiary/university applicants",
  "Institution registration certificate for new applications",
  "Certified progress report/transcripts and previous student pass for renewals",
  "English translations for documents in other languages",
  "Police clearance certificate from country of origin, or Kenya Police if resident",
  "Refugee Affairs clearance for refugees",
  "For minors: parent consent, parent's passport, and applicant's birth certificate",
  "For minors who are not boarders: parent's Kenya residence permit",
  "Official student pass checklist copy",
];

export const newVisaProofCategory = "Proof of new visa/pass (student upload)";

export const maxDocumentSize = 8 * 1024 * 1024;

export const maxDocumentCount = 5;
