

export const navItems = [
  { id: "overview", label: "Overview", icon: "home" },
  { id: "visa", label: "Visa tracker", icon: "visa" },
  { id: "documents", label: "Documents", icon: "file" },
  { id: "messages", label: "Messages", icon: "message" },
  { id: "assistant", label: "AI assistant", icon: "spark" },
  { id: "profile", label: "Profile", icon: "profile" },
];

export const portalThemePresets = {
  default: { label: "Default · Teal", primary_color: "#207c75", accent_color: "#e3a06f" },
  ocean: { label: "Ocean", primary_color: "#2563a6", accent_color: "#53b8c5" },
  forest: { label: "Forest", primary_color: "#2f7958", accent_color: "#d6aa59" },
  plum: { label: "Plum", primary_color: "#6b58a6", accent_color: "#df9d7a" },
  sunset: { label: "Sunset", primary_color: "#b75a3d", accent_color: "#e0a04b" },
  custom: { label: "Custom colors" },
};

export const defaultPortalBranding = {
  system_name: "Orbit",
  theme_preset: "default",
  primary_color: portalThemePresets.default.primary_color,
  accent_color: portalThemePresets.default.accent_color,
  logo_version: null,
  favicon_version: null,
  sign_in_heading: "",
  sign_in_message: "",
  support_name: "",
  support_email: "",
  support_phone: "",
  support_url: "",
  notification_sender_name: "",
  notification_footer: "",
};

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
  "What’s my application status?",
  "What should I do next?",
  "When does my pass expire?",
  "Message my advisor",
];

export const passportPhotoCategory = "Two recent passport-size color photos";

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
  { value: passportPhotoCategory, label: passportPhotoCategory },
  { value: "Certified academic certificates (new student)", label: "Certified academic certificates (new student)" },
  { value: "Certified academic certificates (internship/research)", label: "Certified academic certificates (internship/research)" },
  { value: "CV (internship/research)", label: "CV (internship/research)" },
  { value: "Research permit (if applicable)", label: "Research permit (if applicable)" },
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

export const studentPassRequirements = [
  "Duly filled, signed, and stamped Form 30 by the institution's authorized personnel (new and renewal cases). Print it at the end of the application. To reprint it, open My Applications.",
  "Detailed, signed institutional cover letter addressed to the Director of Immigration Services, stating the course and duration (new and renewal cases).",
  "Signed commitment letter from the sponsor (new and renewal cases).",
  "Copy of the sponsor's national passport (new and renewal cases).",
  "Proof of funds for self-sponsored students (new and renewal cases).",
  "For minors, a parent consent letter (new and renewal cases).",
  "For minors, a copy of the parent's national passport and the minor's birth certificate as proof of relationship.",
  "Copy of the applicant's valid national passport bio-data page (new and renewal cases).",
  "Current immigration status if the applicant is in Kenya (new and renewal cases).",
  "Two recent passport-size color photos (new and renewal cases).",
  "Duly certified academic certificates for applicants joining tertiary institutions or universities (new cases).",
  "Documents in foreign languages translated into English by an embassy, public notary, or authorized/recognized institution.",
  "Copy of the school's or college's Ministry of Education registration certificate (new cases).",
  "Clearance letter from the Department of Refugee Affairs for refugees (new and renewal cases).",
  "Certified progress reports or transcripts from the issuing institution (renewal cases).",
  "Copy of the student's previously held pass (renewal cases).",
  "Police Clearance Certificate from the country of origin, or from the Kenya Police Service if resident in Kenya.",
  "Copy of the official checklist.",
];

export const internshipResearchPassRequirements = [
  "Duly filled, signed, and stamped Form 30 by the institution's authorized personnel (new and renewal cases). Print it at the end of the application. To reprint it, open My Applications.",
  "Detailed, signed institutional cover letter addressed to the Director of Immigration Services, stating the internship or research topic and duration.",
  "Copy of the applicant's valid national passport bio-data page.",
  "Current immigration status if the applicant is in Kenya.",
  "Two recent passport-size color photos.",
  "Duly certified copies of academic certificates and a CV.",
  "Documents in foreign languages translated into English by an embassy, public notary, or authorized/recognized institution.",
  "Copy of the research permit from the National Council for Science and Technology for research programs.",
  "For a minor who is not a boarder, copy of the parent's Kenya residence permit.",
  "Police Clearance Certificate from the country of origin, or from the Kenya Police Service if resident in Kenya.",
  "Copy of the official checklist.",
];

export const newVisaProofCategory = "Proof of new visa/pass (student upload)";

export const maxDocumentSize = 8 * 1024 * 1024;

export const maxPassportPhotoSize = 293 * 1024;

export const maxDocumentCount = 5;
