import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
  signOut,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";
import { CurriculumDossier, CurriculumStep, UploadedDocumentItem } from "../types";

// Scopes required for Drive folder management & Google Docs creation
export const GOOGLE_WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/documents",
];

// Initialize Firebase App safely
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
GOOGLE_WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
// Enable select_account prompt to ensure smooth account selection
provider.setCustomParameters({
  prompt: "select_account",
});

// Cache the access token and optional GIS profile strictly in memory (never localStorage)
let cachedAccessToken: string | null = null;
let tokenExpiresAt: number = 0;
let isSigningIn = false;

export interface GoogleConnectedUser {
  uid?: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

let gisUser: GoogleConnectedUser | null = null;
let inFlightSignInPromise: Promise<{
  user: GoogleConnectedUser;
  accessToken: string;
} | null> | null = null;

type ConnectionListener = (
  connected: boolean,
  user: GoogleConnectedUser | null
) => void;
const connectionListeners = new Set<ConnectionListener>();

export const getConnectedUser = (): GoogleConnectedUser | null => {
  if (gisUser) return gisUser;
  if (auth.currentUser) {
    return {
      uid: auth.currentUser.uid,
      displayName: auth.currentUser.displayName,
      email: auth.currentUser.email,
      photoURL: auth.currentUser.photoURL,
    };
  }
  return null;
};

const isTokenActive = (): boolean => {
  if (!cachedAccessToken) return false;
  if (tokenExpiresAt > 0 && Date.now() >= tokenExpiresAt) return false;
  return true;
};

export const isGoogleConnected = (): boolean => {
  return Boolean(isTokenActive() && (auth.currentUser || gisUser));
};

const notifyConnectionListeners = () => {
  const connected = isGoogleConnected();
  const user = getConnectedUser();
  connectionListeners.forEach((cb) => {
    try {
      cb(connected, user);
    } catch {
      // ignore subscriber errors
    }
  });
};

export const invalidateGoogleSession = () => {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
  gisUser = null;
  notifyConnectionListeners();
};

export const isGoogleSessionError = (err: any): boolean => {
  const code = String(err?.code || "").toLowerCase();
  const msg = String(err?.message || "").toLowerCase();
  return (
    code === "auth/session-expired" ||
    msg.includes("401") ||
    msg.includes("unauthenticated") ||
    msg.includes("invalid credentials") ||
    msg.includes("sessie is verlopen") ||
    msg.includes("niet ingelogd") ||
    msg.includes("koppel eerst uw google") ||
    msg.includes("onvoldoende google drive-machtigingen")
  );
};

export const subscribeGoogleConnection = (listener: ConnectionListener) => {
  connectionListeners.add(listener);
  const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
    if (!firebaseUser && !gisUser) {
      cachedAccessToken = null;
      tokenExpiresAt = 0;
    }
    listener(isGoogleConnected(), getConnectedUser());
  });
  return () => {
    connectionListeners.delete(listener);
    unsubAuth();
  };
};

export const isEmbeddedInIframe = (): boolean => {
  try {
    return typeof window !== "undefined" && window.self !== window.top;
  } catch {
    return true;
  }
};

export interface GoogleDriveFolder {
  id: string;
  name: string;
  webViewLink?: string;
  rootFolderId?: string;
  rootFolderUrl?: string;
  sharedViaLink?: boolean;
  shareRole?: "reader" | "writer";
  shareWarning?: string;
  ownerEmail?: string;
}

export const buildDriveFolderUrl = (folderId: string): string =>
  `https://drive.google.com/drive/folders/${folderId}`;

export const extractDriveFolderId = (input: string): string | null => {
  const trimmed = (input || "").trim();
  if (!trimmed) return null;

  const foldersMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (foldersMatch?.[1]) return foldersMatch[1];

  try {
    const parsed = new URL(trimmed);
    const idParam = parsed.searchParams.get("id");
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) {
      return idParam;
    }
  } catch {
    // Not a full URL; fall through to bare ID check
  }

  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
};

export interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export interface StepDocRecord {
  stepKey: string;
  title: string;
  docId: string;
  webViewLink: string;
  generatedAt: string;
}

// Auth State Listener
export const initAuth = (
  onAuthSuccess?: (user: GoogleConnectedUser, token: string) => void,
  onAuthFailure?: () => void
) => {
  return subscribeGoogleConnection((connected, user) => {
    if (connected && user && cachedAccessToken) {
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const formatGoogleAuthError = (error: any): string => {
  const code = String(error?.code || error?.type || "").toLowerCase();
  const rawMsg = String(error?.message || "");
  const lowerMsg = rawMsg.toLowerCase();

  if (
    code.includes("popup-closed-by-user") ||
    code.includes("popup_closed") ||
    lowerMsg.includes("popup-closed-by-user")
  ) {
    if (isEmbeddedInIframe()) {
      return "Het Google-inlogvenster is gesloten voordat de aanmelding is ontvangen. Klik nogmaals en sta pop-ups en cookies van derden toe (accounts.google.com / firebaseapp.com), of gebruik de alternatieve Google-login.";
    }
    return "Het Google-inlogvenster is gesloten voordat de aanmelding was afgerond. Klik nogmaals op Inloggen en kies uw Google-account.";
  }

  if (
    code.includes("popup-blocked") ||
    code.includes("popup_failed_to_open") ||
    lowerMsg.includes("popup-blocked")
  ) {
    return "Uw browser heeft het Google-inlogvenster geblokkeerd. Sta pop-ups toe voor deze pagina en probeer het opnieuw.";
  }

  if (code.includes("cancelled-popup-request") || lowerMsg.includes("cancelled-popup-request")) {
    return "Er stond nog een Google-inlogvenster open. Sluit eerdere pop-ups of klik nogmaals op Inloggen.";
  }

  if (
    code.includes("unauthorized-domain") ||
    code.includes("origin_mismatch") ||
    lowerMsg.includes("unauthorized-domain")
  ) {
    return "Dit domein is niet geautoriseerd voor deze aanmeldmethode. Gebruik de primaire aanmeldknop of neem contact op met de beheerder.";
  }

  if (code.includes("network-request-failed") || lowerMsg.includes("network-request-failed")) {
    return "Netwerkfout bij verbinden met Google. Controleer uw internetverbinding en probeer het opnieuw.";
  }

  if (code.includes("operation-not-allowed") || lowerMsg.includes("operation-not-allowed")) {
    return "Google-aanmelding is niet geactiveerd in de authenticatie-instellingen.";
  }

  if (rawMsg && !rawMsg.startsWith("Firebase: Error")) {
    return rawMsg;
  }

  return "Inloggen met Google is niet voltooid. Probeer het opnieuw.";
};

const loadGisScript = (): Promise<boolean> => {
  if (typeof window === "undefined") return Promise.resolve(false);
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="accounts.google.com/gsi/client"]'
    );
    if (existing) {
      let checks = 0;
      const timer = window.setInterval(() => {
        checks++;
        if ((window as any).google?.accounts?.oauth2) {
          window.clearInterval(timer);
          resolve(true);
        } else if (checks > 25) {
          window.clearInterval(timer);
          resolve(false);
        }
      }, 120);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean((window as any).google?.accounts?.oauth2));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
};

export const googleSignInViaGis = async (): Promise<{
  user: GoogleConnectedUser;
  accessToken: string;
} | null> => {
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) {
    throw new Error("Geen OAuth Client ID beschikbaar voor directe Google-aanmelding.");
  }

  const ready = await loadGisScript();
  const oauth2 = (window as any).google?.accounts?.oauth2;
  if (!ready || !oauth2?.initTokenClient) {
    throw new Error(
      "Google aanmeldservice kon niet worden geladen. Controleer of accounts.google.com bereikbaar is."
    );
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: [
          ...GOOGLE_WORKSPACE_SCOPES,
          "https://www.googleapis.com/auth/userinfo.email",
          "https://www.googleapis.com/auth/userinfo.profile",
        ].join(" "),
        prompt: "select_account",
        callback: async (tokenResponse: any) => {
          if (settled) return;
          settled = true;
          if (!tokenResponse || tokenResponse.error || !tokenResponse.access_token) {
            const err = new Error(
              tokenResponse?.error_description ||
                tokenResponse?.error ||
                "Geen toegangstoken ontvangen van Google."
            );
            (err as any).code = tokenResponse?.error || "gis_error";
            reject(err);
            return;
          }

          const accessToken = tokenResponse.access_token as string;
          let profile: GoogleConnectedUser = {
            displayName: "Google-gebruiker",
            email: null,
            photoURL: null,
          };

          try {
            const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            if (userRes.ok) {
              const info = await userRes.json();
              profile = {
                uid: info.sub,
                displayName: info.name || info.email || "Google-gebruiker",
                email: info.email || null,
                photoURL: info.picture || null,
              };
            }
          } catch {
            // Optional profile fetch; accessToken still works for Drive & Docs APIs
          }

          cachedAccessToken = accessToken;
          const expiresInSec = Number(tokenResponse?.expires_in || 3500);
          tokenExpiresAt = Date.now() + Math.max(60, expiresInSec - 120) * 1000;
          gisUser = profile;

          // Clear any leftover Firebase user belonging to a different Google account
          if (
            auth.currentUser &&
            (!profile.email ||
              auth.currentUser.email?.toLowerCase() !== profile.email.toLowerCase())
          ) {
            await signOut(auth).catch(() => {});
          }

          notifyConnectionListeners();
          resolve({ user: profile, accessToken });
        },
        error_callback: (err: any) => {
          if (settled) return;
          settled = true;
          const wrapped = new Error(err?.message || "Inlogvenster kon niet worden voltooid.");
          (wrapped as any).code = err?.type || "popup_closed";
          reject(wrapped);
        },
      });

      tokenClient.requestAccessToken({ prompt: "select_account" });
    } catch (err: any) {
      if (!settled) {
        settled = true;
        reject(err);
      }
    }
  });
};

const POPUP_EXPECTED_CODES = new Set([
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
  "auth/popup-blocked",
]);

// Sign in with Google (single-flight guarded, iframe-safe)
export const googleSignIn = async (options?: {
  silentOnCancel?: boolean;
}): Promise<{
  user: GoogleConnectedUser;
  accessToken: string;
} | null> => {
  if (inFlightSignInPromise) {
    return inFlightSignInPromise;
  }

  const startedAt = Date.now();

  inFlightSignInPromise = (async () => {
    try {
      isSigningIn = true;
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error(
          "Geen toegangstoken ontvangen van Google. Controleer of de Google Drive-machtigingen zijn aangevinkt."
        );
      }
      cachedAccessToken = credential.accessToken;
      tokenExpiresAt = Date.now() + 50 * 60 * 1000;
      gisUser = null;
      const connectedUser: GoogleConnectedUser = {
        uid: result.user.uid,
        displayName: result.user.displayName,
        email: result.user.email,
        photoURL: result.user.photoURL,
      };
      notifyConnectionListeners();
      return { user: connectedUser, accessToken: cachedAccessToken };
    } catch (error: any) {
      const code = String(error?.code || "");
      const elapsedMs = Date.now() - startedAt;
      const hasPreloadedGis =
        typeof window !== "undefined" && Boolean((window as any).google?.accounts?.oauth2);
      const hasOAuthClient = Boolean(
        (firebaseConfig as { oAuthClientId?: string }).oAuthClientId
      );

      // If Firebase popup failed inside iframe or due to domain/environment rules,
      // try direct GIS token client immediately while user gesture is still fresh.
      const shouldTryImmediateGisFallback =
        !options?.silentOnCancel &&
        hasPreloadedGis &&
        hasOAuthClient &&
        (code === "auth/internal-error" ||
          code === "auth/unauthorized-domain" ||
          code === "auth/operation-not-supported-in-this-environment" ||
          (code === "auth/popup-closed-by-user" &&
            (elapsedMs < 2500 || isEmbeddedInIframe())));

      if (shouldTryImmediateGisFallback) {
        try {
          return await googleSignInViaGis();
        } catch (gisErr: any) {
          console.warn("Google GIS fallback kon niet worden voltooid:", gisErr?.code || gisErr?.message);
        }
      }

      if (POPUP_EXPECTED_CODES.has(code)) {
        if (options?.silentOnCancel) {
          return null;
        }
        console.warn("Google-aanmeldvenster gesloten of geblokkeerd:", code);
        const friendlyErr = new Error(formatGoogleAuthError(error));
        (friendlyErr as any).code = code;
        throw friendlyErr;
      }

      console.warn("Google-aanmelding kon niet worden voltooid:", error?.message || error);
      const friendlyErr = new Error(formatGoogleAuthError(error));
      (friendlyErr as any).code = code;
      throw friendlyErr;
    } finally {
      isSigningIn = false;
      inFlightSignInPromise = null;
    }
  })();

  return inFlightSignInPromise;
};

// Get current in-memory token (automatically invalidates expired tokens)
export const getAccessToken = async (): Promise<string | null> => {
  if (cachedAccessToken && tokenExpiresAt > 0 && Date.now() >= tokenExpiresAt) {
    invalidateGoogleSession();
    return null;
  }
  return cachedAccessToken;
};

// Logout
export const logout = async () => {
  const tokenToRevoke = cachedAccessToken;
  cachedAccessToken = null;
  tokenExpiresAt = 0;
  gisUser = null;
  try {
    await signOut(auth);
  } catch {
    // ignore Firebase signOut errors if session was GIS-only
  }
  try {
    const oauth2 = (window as any).google?.accounts?.oauth2;
    if (tokenToRevoke && oauth2?.revoke) {
      oauth2.revoke(tokenToRevoke);
    }
  } catch {
    // ignore revoke errors
  }
  notifyConnectionListeners();
};

// Switch Google account cleanly so another user can sign in with their own Google account
export const switchGoogleAccount = async (options?: {
  preferGis?: boolean;
}): Promise<{
  user: GoogleConnectedUser;
  accessToken: string;
} | null> => {
  await logout();
  if (options?.preferGis) {
    return await googleSignInViaGis();
  }
  return await googleSignIn();
};

export const parseGoogleDriveApiError = (errText: string, status?: number): string => {
  try {
    const parsed = JSON.parse(errText);
    const reason =
      parsed?.error?.errors?.[0]?.reason ||
      parsed?.error?.status ||
      "";
    const msg = parsed?.error?.message || "";
    if (status === 401 || reason === "authError" || reason === "UNAUTHENTICATED") {
      return "Uw Google Drive-sessie is verlopen (401). Meld u opnieuw aan met Google en probeer nogmaals op te slaan.";
    }
    if (
      status === 403 &&
      (String(reason).toLowerCase().includes("insufficient") ||
        String(msg).toLowerCase().includes("insufficient"))
    ) {
      return "Onvoldoende Google Drive-machtigingen. Meld u opnieuw aan met Google en vink de gevraagde rechten voor Google Drive aan.";
    }
    if (msg) {
      return status ? `${msg} (HTTP ${status})` : msg;
    }
  } catch {
    // plain text fallback
  }
  return errText || (status ? `Google Drive fout (HTTP ${status})` : "Onbekende Google Drive fout.");
};

async function googleApiFetch(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = await getAccessToken();
  if (!token) {
    const err = new Error(
      "Uw Google Drive-sessie is verlopen of niet gekoppeld. Klik op 'Koppeling Herstellen met Google' om opnieuw aan te melden."
    );
    (err as any).code = "auth/session-expired";
    throw err;
  }

  const headers = new Headers(init.headers || {});
  headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(url, {
    ...init,
    headers,
  });

  if (res.status === 401) {
    invalidateGoogleSession();
    const err = new Error(
      "Uw Google Drive-sessie is verlopen (401). Klik op 'Koppeling Herstellen met Google' om opnieuw aan te melden en probeer nogmaals op te slaan."
    );
    (err as any).code = "auth/session-expired";
    throw err;
  }

  if (res.status === 403) {
    const raw = await res.clone().text().catch(() => "");
    const lower = raw.toLowerCase();
    if (lower.includes("insufficient") || lower.includes("scope")) {
      invalidateGoogleSession();
      const err = new Error(
        "Onvoldoende Google Drive-machtigingen. Meld u opnieuw aan met Google en verleen toegang tot Google Drive en Docs."
      );
      (err as any).code = "auth/session-expired";
      throw err;
    }
  }

  return res;
}

// --- GOOGLE DRIVE OPERATIONS ---

/**
 * Find or create a specific folder in Google Drive
 */
export const findOrCreateFolder = async (
  folderName: string,
  parentFolderId?: string
): Promise<GoogleDriveFolder> => {
  // 1. Search for existing folder
  const escapedName = folderName.replace(/'/g, "\\'");
  let query = `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentFolderId) {
    query += ` and '${parentFolderId}' in parents`;
  }

  const searchRes = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&fields=files(id,name,webViewLink)&spaces=drive`
  );

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`Google Drive zoekfout: ${parseGoogleDriveApiError(errText, searchRes.status)}`);
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    const f = searchData.files[0];
    return {
      id: f.id,
      name: f.name,
      webViewLink: f.webViewLink || `https://drive.google.com/drive/folders/${f.id}`,
    };
  }

  // 2. Create new folder if not found
  const createRes = await googleApiFetch("https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: parentFolderId ? [parentFolderId] : undefined,
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Fout bij aanmaken van Google Drive map: ${parseGoogleDriveApiError(errText, createRes.status)}`);
  }

  const createdData = await createRes.json();
  return {
    id: createdData.id,
    name: createdData.name,
    webViewLink:
      createdData.webViewLink ||
      `https://drive.google.com/drive/folders/${createdData.id}`,
  };
};

const PLACEHOLDER_OPLEIDING_NAMES = new Set([
  "",
  "upload opleidingsdocument om te starten",
  "nieuw hbo curriculum",
  "nieuwe opleiding",
  "curriculum project",
]);

export const isValidOpleidingName = (name?: string): boolean => {
  const normalized = (name || "").trim().toLowerCase();
  return normalized.length >= 2 && !PLACEHOLDER_OPLEIDING_NAMES.has(normalized);
};

export const getOpleidingFolderName = (dossier: CurriculumDossier): string => {
  const rawName = (dossier.beroepsprofiel?.opleiding || "").trim();
  if (!isValidOpleidingName(rawName)) {
    throw new Error(
      `Geef eerst de naam van de opleiding aan. Deze naam wordt gebruikt als projectmap binnen "${ROOT_PROJECTS_FOLDER_NAME}" in Google Drive.`
    );
  }
  return rawName.replace(/[\\/:*?"<>|]/g, "_").trim();
};

export const ROOT_PROJECTS_FOLDER_NAME = "Curriculum Planner HBO Projecten";

export const findRootProjectsFolder = async (
  createIfMissing: boolean = false
): Promise<GoogleDriveFolder | null> => {
  if (createIfMissing) {
    return await findOrCreateFolder(ROOT_PROJECTS_FOLDER_NAME, "root");
  }

  const escaped = ROOT_PROJECTS_FOLDER_NAME.replace(/'/g, "\\'");
  const query = `name = '${escaped}' and 'root' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const res = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&fields=files(id,name,webViewLink)&spaces=drive`
  );
  if (!res.ok) return null;
  const data = await res.json();
  const f = data.files?.[0];
  if (!f) return null;
  return {
    id: f.id,
    name: f.name,
    webViewLink: f.webViewLink || `https://drive.google.com/drive/folders/${f.id}`,
  };
};

export const getDriveFolderMetadataIfAccessible = async (
  folderId: string
): Promise<{
  folder: GoogleDriveFolder;
  ownedByMe: boolean;
  canWrite: boolean;
} | null> => {
  try {
    const res = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        folderId
      )}?fields=id,name,webViewLink,trashed,ownedByMe,capabilities(canEdit,canAddChildren)`
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.id || data.trashed) return null;
    const ownedByMe = Boolean(data.ownedByMe);
    const canWrite =
      ownedByMe ||
      Boolean(data.capabilities?.canEdit || data.capabilities?.canAddChildren);
    return {
      folder: {
        id: data.id,
        name: data.name || "Projectmap",
        webViewLink: data.webViewLink || buildDriveFolderUrl(data.id),
      },
      ownedByMe,
      canWrite,
    };
  } catch (err: any) {
    if (isGoogleSessionError(err)) throw err;
    return null;
  }
};

export const ensureDriveFolderSharedViaLink = async (
  folderId: string,
  role: "reader" | "writer" = "reader"
): Promise<{
  webViewLink: string;
  sharedViaLink: boolean;
  shareRole?: "reader" | "writer";
  shareWarning?: string;
}> => {
  const webViewLink = buildDriveFolderUrl(folderId);

  try {
    const existingRes = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        folderId
      )}/permissions?fields=permissions(id,type,role)`
    );
    if (existingRes.ok) {
      const existingData = await existingRes.json();
      const permissions: Array<{ id: string; type: string; role: string }> =
        existingData.permissions || [];
      const anyonePerm = permissions.find((p) => p.type === "anyone");
      if (anyonePerm) {
        if (anyonePerm.role === role || (role === "reader" && anyonePerm.role === "writer")) {
          return {
            webViewLink,
            sharedViaLink: true,
            shareRole: anyonePerm.role === "writer" ? "writer" : "reader",
          };
        }
        // Upgrade/update existing anyone permission role
        const updatePermRes = await googleApiFetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
            folderId
          )}/permissions/${encodeURIComponent(anyonePerm.id)}?fields=id,role`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role }),
          }
        );
        if (updatePermRes.ok) {
          return {
            webViewLink,
            sharedViaLink: true,
            shareRole: role,
          };
        }
      }
    }

    const permRes = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        folderId
      )}/permissions?fields=id`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          role,
          type: "anyone",
        }),
      }
    );

    if (!permRes.ok) {
      const errText = await permRes.text();
      return {
        webViewLink,
        sharedViaLink: false,
        shareWarning: parseGoogleDriveApiError(errText, permRes.status),
      };
    }

    return {
      webViewLink,
      sharedViaLink: true,
      shareRole: role,
    };
  } catch (err: any) {
    if (isGoogleSessionError(err)) throw err;
    return {
      webViewLink,
      sharedViaLink: false,
      shareWarning: err?.message || "Kon deellink niet automatisch activeren.",
    };
  }
};

/**
 * Create or locate the main Project Folder inside the root folder
 * "Curriculum Planner HBO Projecten", named after the opleiding,
 * and make it available via link when requested (default: true).
 */
export const getOrCreateProjectFolder = async (
  dossier: CurriculumDossier,
  options?: {
    autoShare?: boolean;
    shareRole?: "reader" | "writer";
    shareRoot?: boolean;
  }
): Promise<GoogleDriveFolder> => {
  const folderName = getOpleidingFolderName(dossier);
  const rootFolder = await findOrCreateFolder(ROOT_PROJECTS_FOLDER_NAME, "root");
  const projectFolder = await findOrCreateFolder(folderName, rootFolder.id);
  const autoShare = options?.autoShare !== false;
  const shareRole = options?.shareRole || "reader";

  let sharedViaLink = false;
  let resolvedRole: "reader" | "writer" | undefined = undefined;
  let shareWarning: string | undefined = undefined;

  if (autoShare) {
    const shareRes = await ensureDriveFolderSharedViaLink(projectFolder.id, shareRole);
    sharedViaLink = shareRes.sharedViaLink;
    resolvedRole = shareRes.shareRole;
    shareWarning = shareRes.shareWarning;
    if (options?.shareRoot) {
      await ensureDriveFolderSharedViaLink(rootFolder.id, "reader").catch(() => null);
    }
  }

  return {
    ...projectFolder,
    webViewLink: projectFolder.webViewLink || buildDriveFolderUrl(projectFolder.id),
    rootFolderId: rootFolder.id,
    rootFolderUrl: rootFolder.webViewLink || buildDriveFolderUrl(rootFolder.id),
    sharedViaLink,
    shareRole: resolvedRole,
    shareWarning,
    ownerEmail: getConnectedUser()?.email || undefined,
  };
};

/**
 * List files within a Google Drive folder
 */
export const listFolderFiles = async (
  folderId: string
): Promise<GoogleDriveFile[]> => {
  const query = `'${folderId}' in parents and trashed = false`;
  const res = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&fields=files(id,name,mimeType,webViewLink,modifiedTime)&orderBy=name`
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Fout bij ophalen bestanden: ${parseGoogleDriveApiError(err, res.status)}`);
  }

  const data = await res.json();
  return data.files || [];
};

/**
 * Save any structured JSON payload inside the given Drive folder
 */
export const saveNamedJSONToDrive = async (
  folderId: string,
  fileName: string,
  payload: unknown
): Promise<GoogleDriveFile> => {
  const normalizedName = fileName.endsWith(".json") ? fileName : `${fileName}.json`;
  const escapedName = normalizedName.replace(/'/g, "\\'");
  const query = `name = '${escapedName}' and '${folderId}' in parents and trashed = false`;
  const searchRes = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&fields=files(id,name,webViewLink)`
  );
  const searchData = searchRes.ok ? await searchRes.json() : { files: [] };
  const existingFile = searchData.files && searchData.files[0];

  const jsonContent =
    typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);

  if (existingFile) {
    const updateRes = await googleApiFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingFile.id}?uploadType=media&fields=id,name,webViewLink`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
        },
        body: jsonContent,
      }
    );
    if (!updateRes.ok) {
      const errText = await updateRes.text();
      throw new Error(
        `Fout bij bijwerken van JSON-bestand '${normalizedName}' in Drive: ${parseGoogleDriveApiError(
          errText,
          updateRes.status
        )}`
      );
    }
    const updated = await updateRes.json().catch(() => ({}));
    return {
      id: existingFile.id,
      name: normalizedName,
      mimeType: "application/json",
      webViewLink:
        updated.webViewLink ||
        existingFile.webViewLink ||
        `https://drive.google.com/file/d/${existingFile.id}/view`,
    };
  }

  const form = new FormData();
  form.append(
    "metadata",
    new Blob(
      [
        JSON.stringify({
          name: normalizedName,
          mimeType: "application/json",
          parents: [folderId],
        }),
      ],
      { type: "application/json" }
    )
  );
  form.append("file", new Blob([jsonContent], { type: "application/json; charset=UTF-8" }));

  const createRes = await googleApiFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
    {
      method: "POST",
      body: form,
    }
  );

  if (!createRes.ok) {
    const err = await createRes.text();
    throw new Error(
      `Fout bij opslaan van JSON '${normalizedName}' in Drive: ${parseGoogleDriveApiError(
        err,
        createRes.status
      )}`
    );
  }

  const fileData = await createRes.json();
  return {
    id: fileData.id,
    name: fileData.name,
    mimeType: "application/json",
    webViewLink:
      fileData.webViewLink || `https://drive.google.com/file/d/${fileData.id}/view`,
  };
};

export const sanitizeDriveBaseName = (name: string): string => {
  return (name || "Opleiding")
    .trim()
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "") || "Opleiding";
};

const STEP_FILE_PREFIXES: Record<number, string> = {
  0: "00_Start_Curricula",
  1: "01_Kaders_en_Visie",
  2: "02_Strategische_Themas",
  3: "03_Kerntaken",
  4: "04_Deeltaken",
  5: "05_Eindprestaties",
  6: "06_Opleidingsprogramma",
  7: "07_Kennisbasis_BOKSA",
  8: "08_Toetsplan_en_Toetsdossiers",
  9: "09_Leerboog_10_Weken",
  10: "10_Lesopbouw_5_Fasen",
  11: "11_NVAO_Accreditatie",
};

export const getStepFileBaseName = (
  step: CurriculumStep,
  opleidingName?: string
): string => {
  const safeOpleiding = sanitizeDriveBaseName(
    isValidOpleidingName(opleidingName) ? opleidingName! : "Opleiding"
  );
  const prefix = STEP_FILE_PREFIXES[step] || `Stap_${String(step).padStart(2, "0")}`;
  return `${prefix}_${safeOpleiding}`;
};

export const getStepJsonFileName = (
  step: CurriculumStep,
  opleidingName?: string
): string => `${getStepFileBaseName(step, opleidingName)}.json`;

export const getDossierJsonFileName = (opleidingName?: string): string => {
  const safeOpleiding = sanitizeDriveBaseName(
    isValidOpleidingName(opleidingName) ? opleidingName! : "Curriculum"
  );
  return `${safeOpleiding}_Curriculumdossier.json`;
};

/**
 * Save complete curriculum dossier as a structured JSON backup inside the project folder
 */
export const saveDossierJSONToDrive = async (
  folderId: string,
  dossier: CurriculumDossier
): Promise<GoogleDriveFile> => {
  const fileName = getDossierJsonFileName(
    dossier.beroepsprofiel?.opleiding || dossier.beroepsprofiel?.id
  );
  return await saveNamedJSONToDrive(folderId, fileName, dossier);
};

/**
 * Save both the approved step JSON and the complete curriculum dossier JSON
 * inside the curriculum's main Google Drive folder (<Opleidingsnaam>).
 */
export const saveApprovedStepJsonToDrive = async (
  dossier: CurriculumDossier,
  step: CurriculumStep,
  stepJsonString: string,
  fullDossierJsonString?: string,
  options?: { autoShare?: boolean; shareRole?: "reader" | "writer"; shareRoot?: boolean }
): Promise<{
  folder: GoogleDriveFolder;
  stepFile: GoogleDriveFile;
  dossierFile: GoogleDriveFile;
}> => {
  const folder = await getOrCreateProjectFolder(dossier, options);
  const opleidingName = dossier.beroepsprofiel?.opleiding;
  const stepFileName = getStepJsonFileName(step, opleidingName);
  const dossierFileName = getDossierJsonFileName(opleidingName);

  const stepFile = await saveNamedJSONToDrive(folder.id, stepFileName, stepJsonString);
  const dossierFile = await saveNamedJSONToDrive(
    folder.id,
    dossierFileName,
    fullDossierJsonString || dossier
  );

  return { folder, stepFile, dossierFile };
};

/**
 * Read-only lookup: find the current user's accessible curriculum project folder inside
 * "Curriculum Planner HBO Projecten" (without creating one)
 * and list all files inside it, plus available Drive project folders.
 */
export const locateCurriculumFolderAndFiles = async (
  dossier: CurriculumDossier
): Promise<{
  rootFolder: GoogleDriveFolder | null;
  folder: GoogleDriveFolder | null;
  files: GoogleDriveFile[];
  allFolders: GoogleDriveFolder[];
}> => {
  const rootFolder = await findRootProjectsFolder(false);
  const allFolders = await listDriveProjectFolders();
  let matchedFolder: GoogleDriveFolder | null = null;
  const currentUserEmail = getConnectedUser()?.email?.toLowerCase();

  // 1. Prefer exact match inside current user's root folder "Curriculum Planner HBO Projecten"
  if (rootFolder && isValidOpleidingName(dossier.beroepsprofiel?.opleiding)) {
    const targetName = getOpleidingFolderName(dossier);
    const escapedTarget = targetName.replace(/'/g, "\\'");
    const q = `name = '${escapedTarget}' and '${rootFolder.id}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const res = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        q
      )}&fields=files(id,name,webViewLink)`
    );
    if (res.ok) {
      const data = await res.json();
      if (data.files?.[0]) {
        const f = data.files[0];
        matchedFolder = {
          id: f.id,
          name: f.name,
          webViewLink: f.webViewLink || buildDriveFolderUrl(f.id),
          rootFolderId: rootFolder.id,
          rootFolderUrl: rootFolder.webViewLink || buildDriveFolderUrl(rootFolder.id),
          ownerEmail: currentUserEmail,
        };
      }
    }
  }

  // 2. Fallback to saved folder entries only if accessible & writable for this Google account
  if (!matchedFolder) {
    const candidateIds: string[] = [];
    if (currentUserEmail && Array.isArray(dossier.driveFolders)) {
      const ownSaved = dossier.driveFolders.find(
        (f) => f.ownerEmail?.toLowerCase() === currentUserEmail
      );
      if (ownSaved?.folderId) candidateIds.push(ownSaved.folderId);
    }
    if (dossier.brondocumentenDriveFolderId) {
      candidateIds.push(dossier.brondocumentenDriveFolderId);
    }

    for (const cid of candidateIds) {
      const inAll = allFolders.find((f) => f.id === cid);
      if (inAll) {
        matchedFolder = inAll;
        break;
      }
      const meta = await getDriveFolderMetadataIfAccessible(cid);
      if (meta && meta.canWrite) {
        matchedFolder = meta.folder;
        break;
      }
    }
  }

  // 3. Fallback to case-insensitive match across listed project folders
  if (!matchedFolder && isValidOpleidingName(dossier.beroepsprofiel?.opleiding)) {
    const targetName = getOpleidingFolderName(dossier).toLowerCase();
    matchedFolder =
      allFolders.find((f) => f.name.trim().toLowerCase() === targetName) || null;
  }

  let files: GoogleDriveFile[] = [];
  if (matchedFolder) {
    try {
      files = await listFolderFiles(matchedFolder.id);
    } catch (err: any) {
      if (isGoogleSessionError(err)) throw err;
      files = [];
    }
  }

  return { rootFolder, folder: matchedFolder, files, allFolders };
};

/**
 * Load a curriculum JSON backup from Drive
 */
export const loadDossierFromDrive = async (
  fileId: string
): Promise<CurriculumDossier> => {
  const res = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Kan JSON-bestand niet downloaden uit Google Drive: ${parseGoogleDriveApiError(
        errText,
        res.status
      )}`
    );
  }

  const dossier = await res.json();
  return dossier as CurriculumDossier;
};

/**
 * Read any JSON file's raw text content from Google Drive (for step/dossier import)
 */
export const readJsonTextFromDrive = async (fileId: string): Promise<string> => {
  const res = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Kan JSON-bestand niet inlezen uit Google Drive: ${parseGoogleDriveApiError(
        errText,
        res.status
      )}`
    );
  }
  return await res.text();
};

/**
 * Read-only auto-import helper: finds the curriculum's project folder in
 * "Curriculum Planner HBO Projecten / <Opleidingsnaam>", reads all source documents
 * and checks for any saved dossier JSON inside that project folder.
 */
export const readAndImportCurriculumFilesFromDrive = async (
  dossier: CurriculumDossier
): Promise<{
  rootFolder: GoogleDriveFolder | null;
  folder: GoogleDriveFolder | null;
  files: GoogleDriveFile[];
  allFolders: GoogleDriveFolder[];
  uploadedProfileDoc?: CurriculumDossier["beroepsprofiel"]["uploadedProfileDoc"];
  aanvullendeDocumenten: UploadedDocumentItem[];
  dossierJsonFile?: GoogleDriveFile;
}> => {
  const located = await locateCurriculumFolderAndFiles(dossier);
  if (!located.folder) {
    return {
      ...located,
      aanvullendeDocumenten: [],
    };
  }

  const sourceRes = await importBrondocumentenFromDrive(located.folder.id);
  const dossierJsonFile = located.files.find(
    (f) =>
      (f.name.toLowerCase().includes("curriculumdossier") ||
        f.name.toLowerCase().includes("curriculum_dossier")) &&
      (f.mimeType.includes("json") || f.name.toLowerCase().endsWith(".json"))
  );

  return {
    rootFolder: located.rootFolder,
    folder: located.folder,
    files: located.files,
    allFolders: located.allFolders,
    uploadedProfileDoc: sourceRes.uploadedProfileDoc,
    aanvullendeDocumenten: sourceRes.aanvullendeDocumenten,
    dossierJsonFile,
  };
};

// --- BRONDOCUMENTEN GOOGLE DRIVE OPSLAG & DELEN ---

export interface RawSourceFileData {
  base64?: string;
  mimeType?: string;
  text?: string;
}

// Source files are saved directly in the projectmap (Curriculum Planner HBO Projecten / <Opleidingsnaam>) as all other documents
export const getOrCreateBrondocumentenFolder = async (
  dossier: CurriculumDossier,
  options?: { autoShare?: boolean; shareRole?: "reader" | "writer"; shareRoot?: boolean }
): Promise<GoogleDriveFolder> => {
  return await getOrCreateProjectFolder(dossier, options);
};

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export const uploadSourceFileToDrive = async (
  folderId: string,
  docMeta: {
    id?: string;
    name: string;
    content?: string;
    mimeType?: string;
    driveFileId?: string;
    category?: string;
    duiding?: string;
  },
  rawData?: RawSourceFileData
): Promise<{ driveFileId: string; driveWebViewLink: string; driveSyncedAt: string }> => {
  const hasBinary = Boolean(rawData?.base64);
  const targetName = hasBinary
    ? docMeta.name
    : /\.(txt|md|json|csv)$/i.test(docMeta.name)
    ? docMeta.name
    : `${docMeta.name.replace(/\.[^/.]+$/, "")}_tekstlaag.txt`;

  const mimeType = hasBinary
    ? rawData?.mimeType || docMeta.mimeType || "application/octet-stream"
    : "text/plain; charset=UTF-8";

  const contentBlob = hasBinary
    ? new Blob([base64ToUint8Array(rawData!.base64!) as unknown as BlobPart], { type: mimeType })
    : new Blob(
        [
          `BRONDOCUMENT: ${docMeta.name}\n` +
            (docMeta.category ? `CATEGORIE: ${docMeta.category}\n` : "") +
            (docMeta.duiding ? `DUIDING: ${docMeta.duiding}\n` : "") +
            `\n────────────────────────────────────────\n\n` +
            (rawData?.text || docMeta.content || "(Geen tekstinhoud beschikbaar)"),
        ],
        { type: "text/plain; charset=UTF-8" }
      );

  // Locate existing file by driveFileId or exact name inside folder
  let existingId = docMeta.driveFileId;
  let existingLink: string | undefined;

  if (!existingId) {
    const escapedName = targetName.replace(/'/g, "\\'");
    const query = `name = '${escapedName}' and '${folderId}' in parents and trashed = false`;
    const searchRes = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        query
      )}&fields=files(id,name,webViewLink)`
    );
    if (searchRes.ok) {
      const searchData = await searchRes.json();
      if (searchData.files && searchData.files.length > 0) {
        existingId = searchData.files[0].id;
        existingLink = searchData.files[0].webViewLink;
      }
    }
  }

  const syncedAt = new Date().toISOString();

  if (existingId) {
    const patchRes = await googleApiFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media&fields=id,name,webViewLink`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": mimeType,
        },
        body: contentBlob,
      }
    );
    if (patchRes.ok) {
      const patched = await patchRes.json();
      return {
        driveFileId: patched.id || existingId,
        driveWebViewLink:
          patched.webViewLink || existingLink || `https://drive.google.com/file/d/${existingId}/view`,
        driveSyncedAt: syncedAt,
      };
    }
    // If file was deleted from Drive externally (404), fall through to create new
  }

  const metadata = {
    name: targetName,
    mimeType,
    parents: [folderId],
    description: docMeta.duiding ? `${docMeta.category || "Kader"}: ${docMeta.duiding}` : docMeta.category,
  };

  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("file", contentBlob);

  const createRes = await googleApiFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
    {
      method: "POST",
      body: form,
    }
  );

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(
      `Fout bij uploaden van '${docMeta.name}' naar Google Drive: ${parseGoogleDriveApiError(
        errText,
        createRes.status
      )}`
    );
  }

  const created = await createRes.json();
  return {
    driveFileId: created.id,
    driveWebViewLink: created.webViewLink || `https://drive.google.com/file/d/${created.id}/view`,
    driveSyncedAt: syncedAt,
  };
};

export const saveBrondocumentenManifestToDrive = async (
  folderId: string,
  dossier: CurriculumDossier
): Promise<GoogleDriveFile> => {
  const fileName = "brondocumenten_manifest.json";
  const query = `name = '${fileName}' and '${folderId}' in parents and trashed = false`;
  const searchRes = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,webViewLink)`
  );
  const searchData = searchRes.ok ? await searchRes.json() : { files: [] };
  const existingFile = searchData.files?.[0];

  const manifestPayload = {
    app: "CRCPLNNRHBO",
    type: "brondocumenten_manifest",
    updatedAt: new Date().toISOString(),
    opleiding: dossier.beroepsprofiel?.opleiding || "",
    uploadedProfileDoc: dossier.beroepsprofiel?.uploadedProfileDoc || null,
    aanvullendeDocumenten: dossier.aanvullendeDocumenten || [],
  };

  const jsonContent = JSON.stringify(manifestPayload, null, 2);

  if (existingFile) {
    const updateRes = await googleApiFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingFile.id}?uploadType=media&fields=id,name,webViewLink`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: jsonContent,
      }
    );
    if (!updateRes.ok) {
      const errText = await updateRes.text();
      throw new Error(
        `Kon brondocumenten_manifest.json niet bijwerken in Drive: ${parseGoogleDriveApiError(
          errText,
          updateRes.status
        )}`
      );
    }
    const updated = await updateRes.json();
    return {
      id: updated.id || existingFile.id,
      name: fileName,
      mimeType: "application/json",
      webViewLink: updated.webViewLink || existingFile.webViewLink,
    };
  }

  const form = new FormData();
  form.append(
    "metadata",
    new Blob([JSON.stringify({ name: fileName, mimeType: "application/json", parents: [folderId] })], {
      type: "application/json",
    })
  );
  form.append("file", new Blob([jsonContent], { type: "application/json" }));

  const createRes = await googleApiFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
    {
      method: "POST",
      body: form,
    }
  );
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(
      `Kon brondocumenten_manifest.json niet aanmaken in Drive: ${parseGoogleDriveApiError(
        errText,
        createRes.status
      )}`
    );
  }
  const created = await createRes.json();
  return {
    id: created.id,
    name: created.name,
    mimeType: "application/json",
    webViewLink: created.webViewLink,
  };
};

export const syncAllBrondocumentenToDrive = async (
  dossier: CurriculumDossier,
  rawFilesMap: Record<string, RawSourceFileData> = {},
  options?: { autoShare?: boolean; shareRole?: "reader" | "writer"; shareRoot?: boolean }
): Promise<{
  folder: GoogleDriveFolder;
  updatedProfileDoc?: CurriculumDossier["beroepsprofiel"]["uploadedProfileDoc"];
  updatedAanvullendeDocs: UploadedDocumentItem[];
  syncedCount: number;
}> => {
  const folder = await getOrCreateBrondocumentenFolder(dossier, options);
  let syncedCount = 0;

  let updatedProfileDoc = dossier.beroepsprofiel?.uploadedProfileDoc
    ? { ...dossier.beroepsprofiel.uploadedProfileDoc }
    : undefined;

  if (updatedProfileDoc) {
    const raw = rawFilesMap["primary"] || rawFilesMap[updatedProfileDoc.name];
    const res = await uploadSourceFileToDrive(
      folder.id,
      {
        id: "primary",
        name: updatedProfileDoc.name,
        content: updatedProfileDoc.content,
        mimeType: updatedProfileDoc.mimeType,
        driveFileId: updatedProfileDoc.driveFileId,
        category: "Primair Landelijk Opleidingsprofiel",
      },
      raw
    );
    updatedProfileDoc = {
      ...updatedProfileDoc,
      driveFileId: res.driveFileId,
      driveWebViewLink: res.driveWebViewLink,
      driveSyncedAt: res.driveSyncedAt,
    };
    syncedCount++;
  }

  const docs = dossier.aanvullendeDocumenten || [];
  const updatedAanvullendeDocs: UploadedDocumentItem[] = [];

  for (const doc of docs) {
    const raw = rawFilesMap[doc.id] || rawFilesMap[doc.name];
    const res = await uploadSourceFileToDrive(folder.id, doc, raw);
    updatedAanvullendeDocs.push({
      ...doc,
      driveFileId: res.driveFileId,
      driveWebViewLink: res.driveWebViewLink,
      driveSyncedAt: res.driveSyncedAt,
    });
    syncedCount++;
  }

  // Save manifest with updated Drive IDs/links
  await saveBrondocumentenManifestToDrive(folder.id, {
    ...dossier,
    beroepsprofiel: {
      ...dossier.beroepsprofiel,
      uploadedProfileDoc: updatedProfileDoc,
    },
    aanvullendeDocumenten: updatedAanvullendeDocs,
  });

  return {
    folder,
    updatedProfileDoc,
    updatedAanvullendeDocs,
    syncedCount,
  };
};

export const listDriveProjectFolders = async (): Promise<GoogleDriveFolder[]> => {
  const rootQuery = `'root' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const rootRes = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      rootQuery
    )}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc`
  );
  if (!rootRes.ok) {
    const errText = await rootRes.text();
    throw new Error(
      `Kan Google Drive projectmappen niet ophalen: ${parseGoogleDriveApiError(
        errText,
        rootRes.status
      )}`
    );
  }
  const rootData = await rootRes.json();
  const rootFolders: any[] = rootData.files || [];

  const results: GoogleDriveFolder[] = [];
  const mainContainer = rootFolders.find(
    (f) => f.name === ROOT_PROJECTS_FOLDER_NAME
  );

  // 1. Primary: folders inside the dedicated root folder "Curriculum Planner HBO Projecten"
  if (mainContainer) {
    const subQuery = `'${mainContainer.id}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const subRes = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        subQuery
      )}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc`
    );
    if (subRes.ok) {
      const subData = await subRes.json();
      for (const f of subData.files || []) {
        results.push({
          id: f.id,
          name: f.name,
          webViewLink: f.webViewLink || `https://drive.google.com/drive/folders/${f.id}`,
        });
      }
    }
  }

  // 2. Backwards compatibility: include any legacy root-level folders not yet moved
  for (const f of rootFolders) {
    if (f.name === ROOT_PROJECTS_FOLDER_NAME) continue;
    if (!results.some((r) => r.id === f.id)) {
      results.push({
        id: f.id,
        name: f.name,
        webViewLink: f.webViewLink || `https://drive.google.com/drive/folders/${f.id}`,
      });
    }
  }

  return results;
};

export const importBrondocumentenFromDrive = async (
  dossierOrFolderId: CurriculumDossier | string
): Promise<{
  folder: GoogleDriveFolder;
  uploadedProfileDoc?: CurriculumDossier["beroepsprofiel"]["uploadedProfileDoc"];
  aanvullendeDocumenten: UploadedDocumentItem[];
}> => {
  let targetFolder: GoogleDriveFolder;
  if (typeof dossierOrFolderId === "string") {
    const folderMetaRes = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files/${dossierOrFolderId}?fields=id,name,webViewLink`
    );
    const folderMeta = folderMetaRes.ok ? await folderMetaRes.json() : null;
    targetFolder = {
      id: dossierOrFolderId,
      name: folderMeta?.name || "Opleidingsmap",
      webViewLink:
        folderMeta?.webViewLink || `https://drive.google.com/drive/folders/${dossierOrFolderId}`,
    };
  } else {
    targetFolder = await getOrCreateProjectFolder(dossierOrFolderId);
  }

  let files = await listFolderFiles(targetFolder.id);
  let manifestFile = files.find((f) => f.name === "brondocumenten_manifest.json");

  // Backwards compatibility: check legacy Brondocumenten subfolder if manifest is not in main folder
  if (!manifestFile) {
    const subQuery = `name = 'Brondocumenten' and '${targetFolder.id}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const subRes = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(subQuery)}&fields=files(id,name,webViewLink)`
    );
    const subData = subRes.ok ? await subRes.json() : { files: [] };
    if (subData.files?.[0]) {
      const legacySubFiles = await listFolderFiles(subData.files[0].id);
      const legacyManifest = legacySubFiles.find(
        (f) => f.name === "brondocumenten_manifest.json"
      );
      if (legacyManifest) {
        manifestFile = legacyManifest;
        files = legacySubFiles;
      }
    }
  }

  if (manifestFile) {
    const manifestRes = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files/${manifestFile.id}?alt=media`
    );
    if (manifestRes.ok) {
      const manifest = await manifestRes.json();
      const rawDocs: UploadedDocumentItem[] = Array.isArray(manifest.aanvullendeDocumenten)
        ? manifest.aanvullendeDocumenten
        : [];
      const dedupedManifestDocs: UploadedDocumentItem[] = [];
      const seenIds = new Set<string>();
      for (let i = 0; i < rawDocs.length; i++) {
        const item = rawDocs[i];
        if (!item) continue;
        let id = item.id || `doc-drive-${item.driveFileId || i}`;
        if (seenIds.has(id)) {
          id = `${id}-${i}`;
        }
        seenIds.add(id);
        dedupedManifestDocs.push({ ...item, id });
      }
      return {
        folder: targetFolder,
        uploadedProfileDoc: manifest.uploadedProfileDoc || undefined,
        aanvullendeDocumenten: dedupedManifestDocs,
      };
    }
  }

  // Fallback: reconstruct source items from non-generated files in the folder
  const reconstructed: UploadedDocumentItem[] = [];
  for (const file of files) {
    if (
      file.mimeType === "application/vnd.google-apps.folder" ||
      file.mimeType === "application/vnd.google-apps.document" ||
      file.name.endsWith(".json")
    ) {
      continue;
    }
    let content = "";
    try {
      if (file.mimeType.includes("text") || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
        const mediaRes = await googleApiFetch(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`);
        if (mediaRes.ok) content = await mediaRes.text();
      }
    } catch (err: any) {
      if (isGoogleSessionError(err)) throw err;
    }
    reconstructed.push({
      id: `doc-drive-${file.id}`,
      name: file.name,
      category: "Overig",
      uploadedAt: file.modifiedTime || new Date().toISOString(),
      content: content.slice(0, 15000),
      duiding: `Opgehaald uit gedeelde Google Drive map '${targetFolder.name}'.`,
      status: "richtinggevend",
      mimeType: file.mimeType,
      driveFileId: file.id,
      driveWebViewLink: file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
      driveSyncedAt: new Date().toISOString(),
    });
  }

  return {
    folder: targetFolder,
    aanvullendeDocumenten: reconstructed,
  };
};

export const shareDriveFolderWithTeam = async (
  folderId: string,
  role: "reader" | "writer" = "reader"
): Promise<{
  webViewLink: string;
  sharedViaLink: boolean;
  shareRole?: "reader" | "writer";
  shareWarning?: string;
}> => {
  const result = await ensureDriveFolderSharedViaLink(folderId, role);
  if (!result.sharedViaLink && result.shareWarning) {
    throw new Error(`Kon deellink voor Google Drive map niet activeren: ${result.shareWarning}`);
  }
  return result;
};

// --- GOOGLE DOCS GENERATION OPERATIONS ---

/**
 * Create or overwrite a Google Doc in the given folder.
 * Supports rich HTML (`isHtml = true`) which Google Drive converts into a styled Google Doc
 * with headings, tables, bold text and lists.
 */
export const createOrUpdateGoogleDoc = async (
  folderId: string,
  docTitle: string,
  documentContent: string,
  isHtml: boolean = false
): Promise<{ docId: string; webViewLink: string }> => {
  const escapedTitle = docTitle.replace(/'/g, "\\'");
  const query = `name = '${escapedTitle}' and '${folderId}' in parents and mimeType = 'application/vnd.google-apps.document' and trashed = false`;
  const searchRes = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&fields=files(id,name,webViewLink)`
  );
  const searchData = searchRes.ok ? await searchRes.json() : { files: [] };

  if (isHtml) {
    const existing = searchData.files?.[0];
    if (existing) {
      const updateRes = await googleApiFetch(
        `https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=media&fields=id,name,webViewLink`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "text/html; charset=UTF-8",
          },
          body: documentContent,
        }
      );
      if (!updateRes.ok) {
        const err = await updateRes.text();
        throw new Error(
          `Fout bij bijwerken opgemaakt Google Doc: ${parseGoogleDriveApiError(
            err,
            updateRes.status
          )}`
        );
      }
      const updated = await updateRes.json();
      return {
        docId: updated.id || existing.id,
        webViewLink:
          updated.webViewLink ||
          existing.webViewLink ||
          `https://docs.google.com/document/d/${existing.id}/edit`,
      };
    }

    const form = new FormData();
    form.append(
      "metadata",
      new Blob(
        [
          JSON.stringify({
            name: docTitle,
            mimeType: "application/vnd.google-apps.document",
            parents: [folderId],
          }),
        ],
        { type: "application/json" }
      )
    );
    form.append(
      "file",
      new Blob([documentContent], { type: "text/html; charset=UTF-8" })
    );

    const createRes = await googleApiFetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
      {
        method: "POST",
        body: form,
      }
    );
    if (!createRes.ok) {
      const err = await createRes.text();
      throw new Error(
        `Fout bij aanmaken opgemaakt Google Doc: ${parseGoogleDriveApiError(
          err,
          createRes.status
        )}`
      );
    }
    const created = await createRes.json();
    return {
      docId: created.id,
      webViewLink:
        created.webViewLink || `https://docs.google.com/document/d/${created.id}/edit`,
    };
  }

  let documentId: string;
  let webViewLink: string;

  if (searchData.files && searchData.files.length > 0) {
    documentId = searchData.files[0].id;
    webViewLink =
      searchData.files[0].webViewLink ||
      `https://docs.google.com/document/d/${documentId}/edit`;

    const getDocRes = await googleApiFetch(
      `https://docs.googleapis.com/v1/documents/${documentId}`
    );
    const existingDoc = await getDocRes.json();
    const docLength =
      existingDoc.body?.content?.[existingDoc.body.content.length - 1]?.endIndex ||
      1;

    const requests: any[] = [];
    if (docLength > 2) {
      requests.push({
        deleteContentRange: {
          range: {
            startIndex: 1,
            endIndex: docLength - 1,
          },
        },
      });
    }
    requests.push({
      insertText: {
        location: { index: 1 },
        text: documentContent,
      },
    });

    const updateRes = await googleApiFetch(
      `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ requests }),
      }
    );

    if (!updateRes.ok) {
      const err = await updateRes.text();
      throw new Error(
        `Fout bij bijwerken Google Doc: ${parseGoogleDriveApiError(
          err,
          updateRes.status
        )}`
      );
    }
  } else {
    const createDocRes = await googleApiFetch(
      "https://docs.googleapis.com/v1/documents",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: docTitle }),
      }
    );

    if (!createDocRes.ok) {
      const err = await createDocRes.text();
      throw new Error(
        `Fout bij aanmaken van Google Doc: ${parseGoogleDriveApiError(
          err,
          createDocRes.status
        )}`
      );
    }

    const docData = await createDocRes.json();
    documentId = docData.documentId;
    webViewLink = `https://docs.google.com/document/d/${documentId}/edit`;

    await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files/${documentId}?addParents=${folderId}&removeParents=root&fields=id,webViewLink`,
      {
        method: "PATCH",
      }
    );

    const updateRes = await googleApiFetch(
      `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: documentContent,
              },
            },
          ],
        }),
      }
    );

    if (!updateRes.ok) {
      const err = await updateRes.text();
      throw new Error(
        `Fout bij invoegen tekst in Google Doc: ${parseGoogleDriveApiError(
          err,
          updateRes.status
        )}`
      );
    }
  }

  return { docId: documentId, webViewLink };
};

// --- CONTENT GENERATORS FOR READABLE GOOGLE DOCS ---

const DIVIDER = "════════════════════════════════════════════════════════════════════════════════\n";
const SUB_DIVIDER = "────────────────────────────────────────────────────────────────────────────────\n";

/**
 * Stap 0: Landelijk Opleidingsprofiel Document
 */
export const generateStep0DocText = (dossier: CurriculumDossier): string => {
  const p = dossier.beroepsprofiel;
  const now = new Date().toLocaleDateString("nl-NL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `${p.titel.toUpperCase()} — LANDELIJK OPLEIDINGSPROFIEL
Onderwijskundig Curriculumdossier HBO (NLQF Niveau 6)
Gegenereerd op: ${now} via CRCPLNNRHBO
${DIVIDER}
1. ALGEMENE OPLEIDINGSGEGEVENS & ACCREDITATIE
${SUB_DIVIDER}
• Opleidingsnaam:        ${p.opleiding}
• Graad & Niveau:         Bachelor (NLQF 6)
• Domein:                 ${p.domein}
• Totale Studielast:      ${p.totaalEC || 240} EC (Europese Studiepunten)
• CROHO-code:             ${p.crohoCode || "Niet gespecificeerd"}
• Geldigheidsperiode:     ${p.vaststellingsjaar || "2022-2027"}
• Landelijk Overleg:      ${p.landelijkOverleg || "Vereniging Hogescholen"}
• Officiële Bron-PDF:     ${p.bronDocumentTitel || p.bron}
• Directe Bronlink:       ${p.pdfUrl || "N.v.t."}

${DIVIDER}
2. BEROEPSCONTEXT & MAATSCHAPPELIJKE RELEVANTIE
${SUB_DIVIDER}
${p.beschrijving}

${DIVIDER}
3. ONDERWIJSKUNDIGE VERANTWOORDING & REFERENTIEKADERS
${SUB_DIVIDER}
• Plomp Ontwerpfase:      ${p.onderwijskundigeKaders?.plompFase?.toUpperCase() || "ONTWERP"}
• Zelcom Integratie:      ${p.onderwijskundigeKaders?.zelcomFocus || "Opbouw van Laag via Midden naar Hoog"}
• Miller Piramide:        ${p.onderwijskundigeKaders?.millerFocus || "Van Knows How naar Does"}
• Kwaliteitskader:        Conform de standaarden van de Vereniging Hogescholen en de NVAO.

${p.onderwijskundigeKaders?.keuzeverantwoording || "Het curriculum is ontworpen op basis van constructieve afstemming (Biggs) en getoetst aan de landelijke eindkwalificaties."}

${DIVIDER}
4. LANDELIJKE KERNTAKEN OP HOOFDLIJNEN (${p.kerntaken.length} Kerntaken)
${SUB_DIVIDER}
${p.kerntaken
  .map(
    (kt, idx) =>
      `[${kt.code}] ${kt.titel}\n  • Zelcom-niveau: ${kt.zelcomNiveau || "Midden"} | Miller-niveau: ${kt.millerNiveau || "Shows How"}\n  • Omschrijving: ${kt.beschrijving}\n  • Aantal gekoppelde deeltaken: ${kt.deeltaken?.length || 0}\n`
  )
  .join("\n")}
${DIVIDER}
Einde document — Stap 0: Landelijk Opleidingsprofiel
`;
};

/**
 * Stap 1: Kerntaken & Beroepssituaties Document
 */
export const generateStep1DocText = (dossier: CurriculumDossier): string => {
  const p = dossier.beroepsprofiel;
  const now = new Date().toLocaleDateString("nl-NL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `STAP 1: LANDELIJKE KERNTAKEN & BEROEPSCONTEXT
Opleiding: ${p.opleiding} (${p.totaalEC || 240} EC)
Gegenereerd op: ${now} via CRCPLNNRHBO
${DIVIDER}
INLEIDING: DE ROL VAN KERNTAKEN IN HET HBO
Kerntaken representeren de betekenisvolle, integrale beroepshandelingen van de startbekwame professional. Zij vormen het functionele ordeningsprincipe voor de kwalificatie (Zelcom & Miller-raamwerk).
${DIVIDER}
OVERZICHT KERNTAKEN (${p.kerntaken.length} KERNTAKEN)
${SUB_DIVIDER}
${p.kerntaken
  .map(
    (kt, i) => `
KERTAAK ${i + 1}: [${kt.code}] ${kt.titel}
────────────────────────────────────────────────────────────────────────────────
• Zelcom-niveau:          ${kt.zelcomNiveau || "Midden"}
• Miller-streefniveau:    ${kt.millerNiveau || "Shows How"}
• Aantal deeltaken:       ${kt.deeltaken?.length || 0} deeltaken gedefinieerd

BEROEPSBESCHRIJVING & CONTEXT:
${kt.beschrijving}

ONDERWIJSKUNDIGE ANALYSE:
Deze kerntaak vereist van de student dat kennis, vaardigheden en professionele attitude integraal worden getoond in authentieke of gesimuleerde beroepssituaties conform het Zelcom-niveau (${kt.zelcomNiveau || "Midden"}).
`
  )
  .join("\n")}
${DIVIDER}
Einde document — Stap 1: Kerntaken
`;
};

/**
 * Stap 2: Deeltaken & Beroepsprestaties Document
 */
export const generateStep2DocText = (dossier: CurriculumDossier): string => {
  const p = dossier.beroepsprofiel;
  const now = new Date().toLocaleDateString("nl-NL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  let totalDeeltaken = 0;
  p.kerntaken.forEach((kt) => (totalDeeltaken += kt.deeltaken?.length || 0));

  return `STAP 2: DEELTAKEN & PRESTATIES PER KERNTAAK
Opleiding: ${p.opleiding}
Totaal aantal deeltaken: ${totalDeeltaken} deeltaken verdeeld over ${p.kerntaken.length} kerntaken
Gegenereerd op: ${now} via CRCPLNNRHBO
${DIVIDER}
${p.kerntaken
  .map((kt) => {
    const deeltakenText =
      kt.deeltaken && kt.deeltaken.length > 0
        ? kt.deeltaken
            .map(
              (dt, di) => `  ${di + 1}. [${dt.code}] ${dt.titel}
     • Zelcom-niveau:     ${dt.zelcomNiveau || kt.zelcomNiveau || "Midden"}
     • Prestaties:        ${dt.prestaties?.length || 0} prestaties op eindniveau
     • Omschrijving:      ${dt.beschrijving}
`
            )
            .join("\n")
        : "  (Nog geen deeltaken gedefinieerd voor deze kerntaak)\n";

    return `KERNTAAK: [${kt.code}] ${kt.titel}
Zelcom-niveau: ${kt.zelcomNiveau || "Midden"} | Miller-niveau: ${kt.millerNiveau || "Shows How"}
${SUB_DIVIDER}
DEELTAKEN:
${deeltakenText}`;
  })
  .join("\n" + DIVIDER + "\n")}
${DIVIDER}
Einde document — Stap 2: Deeltaken
`;
};

/**
 * Stap 3: Prestaties op Eindniveau Document
 */
export const generateStep3DocText = (dossier: CurriculumDossier): string => {
  const p = dossier.beroepsprofiel;
  const now = new Date().toLocaleDateString("nl-NL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `STAP 3: PRESTATIES OP EINDNIVEAU (TOETSBARE BEROEPSPRESTATIES)
Opleiding: ${p.opleiding}
Gegenereerd op: ${now} via CRCPLNNRHBO
${DIVIDER}
RICHTLIJN STAP 3:
Per deeltaak worden 1 tot maximaal 3 prestaties op eindniveau geformuleerd. Dit zijn de verifieerbare, gedragsmatige uitkomsten die aantonen dat de student startbekwaam is op NLQF-niveau 6.
${DIVIDER}
${p.kerntaken
  .map((kt) => {
    return `▶ KERNTAAK [${kt.code}]: ${kt.titel}
${kt.deeltaken
  ?.map((dt) => {
    const prestaties =
      dt.prestaties && dt.prestaties.length > 0
        ? dt.prestaties
            .map(
              (ep, ei) => `      [${ep.code || `EP${ei + 1}`}] ${ep.omschrijving}
      • Zelcom-niveau:       ${ep.zelcomNiveau || dt.zelcomNiveau || "Midden"}
      • Toetscriterium:      ${ep.toetscriterium || "Voldoet aan de professionele kwaliteitsstandaarden en ethische normen."}
`
            )
            .join("\n")
        : "      (Nog geen eindprestaties geformuleerd. Aanbeveling: formuleer 1 tot 3 prestaties per deeltaak)\n";

    return `  • DEELTAAK [${dt.code}]: ${dt.titel}
${prestaties}`;
  })
  .join("\n")}`;
  })
  .join("\n" + SUB_DIVIDER + "\n")}
${DIVIDER}
Einde document — Stap 3: Prestaties op Eindniveau
`;
};

/**
 * Stap 4 & 5: Leeruitkomsten & BOKSA Analyse Document
 */
export const generateStep4And5DocText = (dossier: CurriculumDossier): string => {
  const p = dossier.beroepsprofiel;
  const now = new Date().toLocaleDateString("nl-NL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `STAP 4 & 5: LEERUITKOMSTEN, LEERDOELEN & BOKSA-ANALYSE
Opleiding: ${p.opleiding} (${p.totaalEC || 240} EC)
Gegenereerd op: ${now} via CRCPLNNRHBO
${DIVIDER}
ONDERWIJSKUNDIG KADER: BOKSA (Body of Knowledge, Skills & Attitude)
Conform het BOKSA-model worden de leeruitkomsten uitgesplitst naar:
1. Knowledge (Theoretische kaders, modellen, concepten)
2. Skills (Praktische, cognitieve en communicatieve vaardigheden)
3. Attitude (Professionele houding, ethiek, reflectievermogen)
4. Context & Taak (Toepassingsdomein en Zelcom/Miller niveaus)

${DIVIDER}
CURSUSSEN & BOKSA ANALYSE OVER HET CURRICULUM
${dossier.leerjaren
  ?.map((lj) => {
    const modulesText = lj.modules
      ?.map((m) => {
        return `  ┌─────────────────────────────────────────────────────────────────────────────
  │ CURSUS: ${m.titel} (${m.ec} EC) [Code: ${m.code}]
  │ Periode: ${m.periode || "Semester 1"} | Zelcom: ${m.zelcomNiveau || "Midden"} | Miller: ${m.millerNiveau || "Shows How"}
  ├─────────────────────────────────────────────────────────────────────────────
  │ Korte Omschrijving:
  │ ${m.korteBeschrijving || "Geen beschrijving"}
  │
  │ Gekoppelde Deeltaken:
  │ ${m.gekoppeldeDeeltaken?.join(", ") || "Geen"}
  │
  │ BOKSA - KNOWLEDGE (Kennis):
  │ ${m.boksa?.knowledge?.map((k) => `• ${k}`).join("\n  │ ") || "• Vakinhoudelijke theorie en methodiek"}
  │
  │ BOKSA - SKILLS (Vaardigheden):
  │ ${m.boksa?.skills?.map((s) => `• ${s}`).join("\n  │ ") || "• Toepassen van onderzoek- en analysevaardigheden"}
  │
  │ BOKSA - ATTITUDE (Houding & Ethiek):
  │ ${m.boksa?.attitudes?.map((a) => `• ${a}`).join("\n  │ ") || m.cursusBoksa?.attitude?.map((a) => `• ${a}`).join("\n  │ ") || "• Zelfstandigheid, reflectie en professioneel handelen"}
  │
  │ TOETSVORM & CRITERIA:
  │ Vorm: ${m.toetsing?.toetsvorm || "Beroepsproduct & Mondeling assessment"}
  └─────────────────────────────────────────────────────────────────────────────`;
      })
      .join("\n\n");

    return `=== LEERJAAR ${lj.jaar}: ${lj.titel.toUpperCase()} (${lj.totaalEC} EC) ===\n${modulesText}`;
  })
  .join("\n\n" + DIVIDER + "\n")}
${DIVIDER}
Einde document — Stap 4 & 5: Leeruitkomsten & BOKSA
`;
};

/**
 * Stap 6 & 7: Cursussen, 10-Wekenboog & Toetsprogramma Document
 */
export const generateStep6And7DocText = (dossier: CurriculumDossier): string => {
  const p = dossier.beroepsprofiel;
  const now = new Date().toLocaleDateString("nl-NL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `STAP 6 & 7: CURRICULUMSTRUCTUUR, 10-WEKENBOOG & TOETSPROGRAMMA
Opleiding: ${p.opleiding} (${p.totaalEC || 240} EC)
Gegenereerd op: ${now} via CRCPLNNRHBO
${DIVIDER}
DIDACTISCHE OPBOUW: DE 10-WEKENBOOG
In het HBO is elk studiejaar typisch onderverdeeld in kwartielen/periodes van 10 collegeweken (9 weken onderwijs/ontwerp + 1 week toetsing/afronding).
Norm: 60 EC per leerjaar (15 EC per kwartiel).
${DIVIDER}
${dossier.leerjaren
  ?.map((lj) => {
    return `LEERJAAR ${lj.jaar}: ${lj.titel} (Totaal: ${lj.totaalEC} EC)
${SUB_DIVIDER}
${lj.modules && lj.modules.length > 0
  ? lj.modules
      .map(
        (m) =>
          `  • [${m.code}] ${m.titel} (${m.ec} EC) [${m.periode || "Periode n.b."}]
    - Type: ${m.isInterdisciplinair ? "Interdisciplinaire Cursus (30 EC)" : "Beroepskerncursus"} | Zelcom: ${m.zelcomNiveau || "Midden"} | Miller: ${m.millerNiveau || "Shows How"}
    - Toetsvorm: ${m.toetsing?.toetsvorm || "Portfolio & Beroepsproduct"}
    - Leerdoel / Beroepstaak: ${m.korteBeschrijving || "Integrale toepassing van vakkennis en beroepscompetenties."}
    - Gekoppelde deeltaken: ${m.gekoppeldeDeeltaken?.join(", ") || "Geen"}`
      )
      .join("\n\n")
  : "  (Geen cursussen gepland voor dit leerjaar)"}`;
  })
  .join("\n\n" + DIVIDER + "\n")}
${DIVIDER}
Einde document — Stap 6 & 7: Curriculumstructuur & Toetsplan
`;
};

/**
 * Master Document: Het volledige, integrale curriculumdossier
 */
export const generateMasterCurriculumDocText = (
  dossier: CurriculumDossier
): string => {
  const p = dossier.beroepsprofiel;
  const now = new Date().toLocaleDateString("nl-NL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const s0 = generateStep0DocText(dossier);
  const s1 = generateStep1DocText(dossier);
  const s2 = generateStep2DocText(dossier);
  const s3 = generateStep3DocText(dossier);
  const s45 = generateStep4And5DocText(dossier);
  const s67 = generateStep6And7DocText(dossier);

  return `╔══════════════════════════════════════════════════════════════════════════════╗
║                INTEGRAAL CURRICULUMONTWERP & DOSSIER HBO                     ║
║              ${p.opleiding.padEnd(64, " ").substring(0, 64)}║
╚══════════════════════════════════════════════════════════════════════════════╝

Datum van vaststelling: ${now}
Onderwijskundig Ontwerpsysteem: CRCPLNNRHBO
Accreditatie- en referentiekader: Vereniging Hogescholen / NLQF Niveau 6 (HBO Bachelor)
Totale studielast: ${p.totaalEC || 240} EC

INSTRUCTIE & LEESWIJZER:
Dit document bevat het volledige curriculumdossier, opgebouwd conform de 7 onderwijskundige stappen:
- Deel I:   Landelijk Opleidingsprofiel, Context & Accreditatie
- Deel II:  Kerntaken & Beroepssituaties
- Deel III: Deeltaken & Prestaties op Eindniveau
- Deel IV:  Leeruitkomsten, Leerdoelen & BOKSA-kennisraamwerk
- Deel V:   Curriculumstructuur, 10-wekenboog & Toetsprogramma (Jaar 1 t/m 4)

════════════════════════════════════════════════════════════════════════════════
DEEL I: LANDELIJK OPLEIDINGSPROFIEL & CONTEXT
════════════════════════════════════════════════════════════════════════════════
${s0}

════════════════════════════════════════════════════════════════════════════════
DEEL II: KERNTAKEN & BEROEPSSITUATIES
════════════════════════════════════════════════════════════════════════════════
${s1}

════════════════════════════════════════════════════════════════════════════════
DEEL III: DEELTAKEN & TOETSBARE PRESTATIES OP EINDNIVEAU
════════════════════════════════════════════════════════════════════════════════
${s2}
${s3}

════════════════════════════════════════════════════════════════════════════════
DEEL IV: LEERUITKOMSTEN & BOKSA MODEL
════════════════════════════════════════════════════════════════════════════════
${s45}

════════════════════════════════════════════════════════════════════════════════
DEEL V: CURRICULUMSTRUCTUUR, 10-WEKENBOOG & TOETSPROGRAMMA
════════════════════════════════════════════════════════════════════════════════
${s67}

════════════════════════════════════════════════════════════════════════════════
EINDE VAN HET INTEGRALE CURRICULUMDOSSIER
Gegenereerd door CRCPLNNRHBO — HBO Curriculum Planner
════════════════════════════════════════════════════════════════════════════════
`;
};
