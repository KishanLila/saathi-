export interface GovtGuide {
  id: string;
  name: string;
  official: string;
  checklist: string[];
  fields: string[];
}

export interface GovtApplication {
  id: string;
  service: string;
  reference: string;
  status: string;
  lastCheckedAt?: string;
}

export const GOVT_GUIDES: GovtGuide[] = [
  {
    id: "aadhaar",
    name: "Aadhaar",
    official: "https://uidai.gov.in/",
    checklist: ["Aadhaar number or enrolment slip", "Registered mobile for OTP", "Proof of identity and address if updating"],
    fields: ["Name as on documents", "Date of birth", "Gender", "Address", "Mobile number"],
  },
  {
    id: "pan",
    name: "PAN",
    official: "https://www.incometax.gov.in/",
    checklist: ["Identity proof", "Address proof", "Date of birth proof", "Passport photo if the form asks"],
    fields: ["Full name", "Father's name", "Date of birth", "Address", "AO code if shown"],
  },
  {
    id: "passport",
    name: "Passport",
    official: "https://www.passportindia.gov.in/",
    checklist: ["Proof of present address", "Proof of date of birth", "Non-ECR or ECR category documents if asked"],
    fields: ["Given name and surname", "Place of birth", "Address", "Emergency contact", "ARN after submit"],
  },
  {
    id: "dl",
    name: "Driving licence",
    official: "https://parivahan.gov.in/",
    checklist: ["Learner's licence if applying for a permanent licence", "Age and address proof", "Passport photo and signature"],
    fields: ["Application number", "Date of birth", "RTO", "Vehicle class"],
  },
  {
    id: "voter",
    name: "Voter ID",
    official: "https://voters.eci.gov.in/",
    checklist: ["Age proof", "Address proof", "Passport photo"],
    fields: ["Name", "Relative name", "Address", "Assembly constituency", "EPIC number if already issued"],
  },
  {
    id: "ration",
    name: "Ration card",
    official: "https://nfsa.gov.in/",
    checklist: ["Family member details", "Address proof", "Income or category documents required by your state"],
    fields: ["Head of family", "Member names", "Address", "State portal reference"],
  },
  {
    id: "gst",
    name: "GST basics",
    official: "https://www.gst.gov.in/",
    checklist: ["PAN", "Business address proof", "Bank account proof", "Authorised signatory photo"],
    fields: ["Legal name", "Trade name", "PAN", "Principal place of business", "GSTIN after approval"],
  },
  {
    id: "itr",
    name: "ITR basics",
    official: "https://www.incometax.gov.in/",
    checklist: ["PAN", "Form 16 or income records", "Bank account for refund", "Aadhaar for e-verify"],
    fields: ["PAN", "Assessment year", "Income heads", "Deductions", "Bank account"],
  },
];

const KEY = "lumen.govt.v1";

export function loadApplications(): GovtApplication[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as GovtApplication[];
  } catch {
    return [];
  }
}

export function saveApplications(apps: GovtApplication[]): void {
  localStorage.setItem(KEY, JSON.stringify(apps));
}

export function isOfficialGovHost(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "gov.in" || host.endsWith(".gov.in") || host.endsWith(".nic.in");
  } catch {
    return false;
  }
}
