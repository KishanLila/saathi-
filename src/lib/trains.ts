export interface Journey {
  id: string;
  pnr: string;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  from: string;
  to: string;
  status: string;
  lastCheckedAt?: string;
  alertedConfirm?: boolean;
  alertedDepart?: boolean;
  active: boolean;
}

const KEY = "lumen.journeys.v1";

export function loadJourneys(): Journey[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as Journey[];
  } catch {
    return [];
  }
}

export function saveJourneys(journeys: Journey[]): void {
  localStorage.setItem(KEY, JSON.stringify(journeys));
}

export function validPnr(pnr: string): boolean {
  return /^\d{10}$/.test(pnr.trim());
}

export function journeyPassed(journeyDate: string, now = new Date()): boolean {
  if (!journeyDate) return false;
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return journeyDate < today;
}

export function isConfirmed(status: string): boolean {
  return /\bCNF\b|confirmed|chart prepared/i.test(status) && !/not confirmed|wait/i.test(status);
}

export function pnrEnquiryUrl(): string {
  return "https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html";
}

export function trainStatusUrl(trainNumber: string): string {
  return `https://enquiry.indianrail.gov.in/mntes/q?opt=TrainRunning&subOpt=ShowRunC&trainNo=${encodeURIComponent(trainNumber)}`;
}
