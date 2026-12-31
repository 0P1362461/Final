export const API_URL = import.meta.env.VITE_API_URL || "";

async function apiRequest(path, options = {}) {
  const headers = { ...options.headers };
  if (typeof FormData === "undefined" || !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "same-origin",
    headers,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || `Database request failed (${response.status})`);
  }

  return response.status === 204 ? null : response.json();
}

export const getMessages = () => apiRequest("/api/messages");

export const getMessageThread = async (recipientEmail) => {
  const result = await apiRequest(`/api/messages?recipient=${encodeURIComponent(recipientEmail)}`);
  const hasValidContact = result?.contact
    && typeof result.contact.name === "string"
    && (recipientEmail === "case" || typeof result.contact.email === "string");
  if (!hasValidContact || !Array.isArray(result.messages)) {
    throw new Error(
      "The messaging service is out of date. Restart or redeploy the updated backend, then refresh the page.",
    );
  }
  return result;
};

export const getMessageAttachmentDownloadUrl = (attachmentId) =>
  `${API_URL}/api/messages/attachments/${attachmentId}/download`;

export const sendMessage = (recipientEmail, body, attachment) => {
  const formData = new FormData();
  formData.append("recipient_email", recipientEmail);
  formData.append("body", body);
  if (attachment) formData.append("attachment", attachment);
  return apiRequest("/api/messages", {
    method: "POST",
    body: formData,
  });
};

export const getAdminUsers = async () => {
  const result = await apiRequest("/api/admin/users");
  return result.users;
};

export const createAdminUser = async ({ name, email, password, university }) => {
  const result = await apiRequest("/api/admin/users", {
    method: "POST",
    body: JSON.stringify({ name, email, password, university }),
  });
  return result.user;
};

export const setAdminUserAccess = (userId, accessStatus) =>
  apiRequest(`/api/admin/users/${userId}/access`, {
    method: "PUT",
    body: JSON.stringify({ access_status: accessStatus }),
  });

export const updateAdminUniversityName = (universityName) =>
  apiRequest("/api/admin/settings/university-name", {
    method: "PUT",
    body: JSON.stringify({ university_name: universityName }),
  });

export const updateAdminPortalBranding = (branding) =>
  apiRequest("/api/admin/settings/portal-branding", {
    method: "PUT",
    body: JSON.stringify(branding),
  });

const readImageAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== "string") {
      reject(new Error("Unable to read the selected image."));
      return;
    }
    resolve(reader.result);
  };
  reader.onerror = () => reject(reader.error || new Error("Unable to read the selected image."));
  reader.readAsDataURL(file);
});

export const uploadAdminBrandingAsset = async (assetKey, file) =>
  apiRequest("/api/admin/settings/portal-branding/assets", {
    method: "PUT",
    body: JSON.stringify({ asset_key: assetKey, file_data_url: await readImageAsDataUrl(file) }),
  });

export const removeAdminBrandingAsset = (assetKey) =>
  apiRequest("/api/admin/settings/portal-branding/assets", {
    method: "PUT",
    body: JSON.stringify({ asset_key: assetKey, remove: true }),
  });

export const getBrandingAssetUrl = (assetKey, version) =>
  version
    ? `${API_URL}/api/branding/assets/${encodeURIComponent(assetKey)}?v=${encodeURIComponent(version)}`
    : null;

export const getVisaCase = async () => {
  const result = await apiRequest("/api/visa-case");
  return result.case;
};

export const getStudentPayment = async () => {
  const result = await apiRequest("/api/student/payment");
  return result.payment;
};

export const getStudentPaymentInstructionsDownloadUrl = () =>
  `${API_URL}/api/student/payment-instructions/download`;

export const uploadStudentPaymentReceipt = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest("/api/student/payment-receipt", {
    method: "POST",
    body: formData,
  });
};

export const getStudentVisaProfile = () =>
  apiRequest("/api/student/visa-profile");

export const saveStudentVisaProfile = (profile) =>
  apiRequest("/api/student/visa-profile", {
    method: "PUT",
    body: JSON.stringify(profile),
  });

export const getStudentVisaNotifications = async () => {
  const result = await apiRequest("/api/student/visa-notifications");
  return result.notifications;
};

export const markStudentVisaNotificationRead = (notificationId) =>
  apiRequest(`/api/student/visa-notifications/${notificationId}/read`, {
    method: "PUT",
  });

export const getAssistantReminders = () =>
  apiRequest("/api/student/assistant-reminders");

export const saveAssistantReminderPreferences = (preferences) =>
  apiRequest("/api/student/assistant-reminder-preferences", {
    method: "PUT",
    body: JSON.stringify(preferences),
  });

export const createAccount = ({ name, email, password, university, accountType }) =>
  apiRequest("/api/signup", {
    method: "POST",
    body: JSON.stringify({ name, email, password, university, account_type: accountType }),
  });

export const getSession = async () => {
  const result = await apiRequest("/api/session");
  if (!result.branding) {
    throw new Error(
      "The portal branding service is out of date. Restart or redeploy the updated backend, then refresh the page.",
    );
  }
  return result;
};

export const getProfileAvatarUrl = (version) =>
  `${API_URL}/api/profile/avatar${version ? `?v=${encodeURIComponent(version)}` : ""}`;

export const updateProfile = (profile) =>
  apiRequest("/api/profile", {
    method: "PUT",
    body: JSON.stringify(profile),
  });

export const changePassword = (passwords) =>
  apiRequest("/api/profile/password", {
    method: "PUT",
    body: JSON.stringify(passwords),
  });

export const signIn = async ({ email, password }) => {
  const result = await apiRequest("/api/signin", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return result.user;
};

export const signOut = () =>
  apiRequest("/api/signout", { method: "POST" });

export const getDocuments = () => apiRequest("/api/documents");

export const getDocumentReview = async () => {
  const result = await apiRequest("/api/documents/review");
  return result.review;
};

export const uploadDocuments = (category, files, photoRequirementsConfirmed = false) => {
  const formData = new FormData();
  formData.append("category", category);
  files.forEach((file) => formData.append("files", file));
  formData.append("photo_requirements_confirmed", String(photoRequirementsConfirmed));
  return apiRequest("/api/documents", {
    method: "POST",
    body: formData,
  });
};

export const deleteDocument = (documentId) =>
  apiRequest(`/api/documents/${documentId}`, { method: "DELETE" });

export const getDocumentDownloadUrl = (documentId) =>
  `${API_URL}/api/documents/${documentId}/download`;

export const getAdminDocumentDownloadUrl = (documentId) =>
  `${API_URL}/api/admin/documents/${documentId}/download`;

export const reviewDocumentSet = (userId, status, feedback) =>
  apiRequest(`/api/admin/document-reviews/${userId}`, {
    method: "PUT",
    body: JSON.stringify({ status, feedback }),
  });

export const getAdminCases = async () => {
  const result = await apiRequest("/api/admin/cases");
  return result.cases;
};

export const getAdminDocumentSubmissionReport = (dateFrom, dateTo) => {
  const query = new URLSearchParams({ from: dateFrom, to: dateTo });
  return apiRequest(`/api/admin/reports/document-submissions?${query}`);
};

export const updateAdminCase = (userId, details) =>
  apiRequest(`/api/admin/cases/${userId}`, {
    method: "PUT",
    body: JSON.stringify(details),
  });

export const uploadAdminPaymentInstructions = (userId, guidance, file) => {
  const formData = new FormData();
  formData.append("guidance", guidance);
  formData.append("file", file);
  return apiRequest(`/api/admin/cases/${userId}/payment-instructions`, {
    method: "PUT",
    body: formData,
  });
};

export const getAdminPaymentReceiptDownloadUrl = (userId) =>
  `${API_URL}/api/admin/cases/${userId}/payment-receipt/download`;

export const getAdminCaseMessages = async (userId) => {
  const result = await apiRequest(`/api/admin/cases/${userId}/messages`);
  return result.messages;
};
