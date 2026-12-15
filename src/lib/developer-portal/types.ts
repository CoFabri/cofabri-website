// src/lib/developer-portal/types.ts

export interface DeveloperPortalApp {
  appId: string;
  appName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  appUrl: string | null;
  description: string | null;
  apiDocsUrl: string | null;
  /** The docs open only for a signed-in person with an active account in the app. */
  signInNeeded: boolean;
}
