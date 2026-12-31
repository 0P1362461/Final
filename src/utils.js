

import { immigrationTypeChoices, visaCaseStatuses } from "./constants";

export function firstNameFor(name = "") {
  return name.trim().split(/\s+/)[0] || "there";
}

export function dateFieldValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getDefaultAcademicTerm() {
  return `Fall ${new Date().getFullYear()}`;
}

export function visaCaseStatusLabel(status) {
  return visaCaseStatuses.find((item) => item.value === status)?.label || "Documents being prepared";
}

export function immigrationTypeLabel(type, other = "") {
  const label = immigrationTypeChoices.find((item) => item.value === type)?.label;
  if (!label) return "Not specified";
  return type === "other" && other ? `${label}: ${other}` : label;
}

export function daysUntilVisaExpiry(expiryDate) {
  const [year, month, day] = expiryDate.split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = dateFieldValue(new Date()).split("-").map(Number);
  return Math.round(
    (Date.UTC(year, month - 1, day) - Date.UTC(todayYear, todayMonth - 1, todayDay))
    / 86400000
  );
}

export function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("The selected picture could not be read."));
    };
    reader.onerror = () => reject(new Error("The selected picture could not be read."));
    reader.readAsDataURL(file);
  });
}
