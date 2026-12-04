// Autenticación institucional obligatoria y conexión con OneDrive (Microsoft Entra + Graph / Enlace directo).

(function () {
  const PERSONAL_DOMAINS = new Set([
    "gmail.com",
    "googlemail.com",
    "hotmail.com",
    "hotmail.es",
    "outlook.com",
    "outlook.es",
    "live.com",
    "msn.com",
    "yahoo.com",
    "yahoo.es",
    "icloud.com",
    "me.com",
    "mac.com",
    "proton.me",
    "protonmail.com",
    "aol.com",
    "gmx.com"
  ]);

  let msalClient = null;
  let msalConfigSignature = "";

  function parseAllowedDomains(input) {
    if (Array.isArray(input)) {
      return input.map((d) => String(d || "").trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
    }
    return String(input || "")
      .split(/[\s,;]+/)
      .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean);
  }

  function validateInstitutionalEmail(rawEmail, allowedDomainsInput = [], enforce = true) {
    const email = String(rawEmail || "").trim().toLowerCase();
    if (!email) {
      return { ok: false, email: "", reason: "Debe ingresar su correo institucional obligatoriamente." };
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailPattern.test(email)) {
      return { ok: false, email, reason: "El formato del correo electrónico no es válido." };
    }

    const domain = email.split("@")[1];
    const allowed = parseAllowedDomains(allowedDomainsInput);

    if (enforce) {
      if (PERSONAL_DOMAINS.has(domain)) {
        return {
          ok: false,
          email,
          domain,
          reason: `No se permiten correos personales (@${domain}). Debe usar su correo institucional.`
        };
      }
      if (allowed.length > 0) {
        const matches = allowed.some((d) => domain === d || domain.endsWith(`.${d}`));
        if (!matches) {
          return {
            ok: false,
            email,
            domain,
            reason: `El correo debe pertenecer al dominio institucional permitido (${allowed.join(", ")}).`
          };
        }
      }
    }

    return { ok: true, email, domain };
  }

  function getRedirectUri() {
    // Compatible con GitHub Pages en subruta (/repo/) o dominio propio
    return window.location.origin + window.location.pathname;
  }

  async function getMsalInstance(clientId, tenantId) {
    if (!window.msal || !window.msal.PublicClientApplication) {
      throw new Error("La librería MSAL no está cargada en el navegador.");
    }
    const cleanClientId = String(clientId || "").trim();
    const cleanTenant = String(tenantId || "").trim() || "organizations";
    const signature = `${cleanClientId}::${cleanTenant}`;

    if (msalClient && msalConfigSignature === signature) {
      return msalClient;
    }

    const pca = new window.msal.PublicClientApplication({
      auth: {
        clientId: cleanClientId,
        authority: `https://login.microsoftonline.com/${cleanTenant}`,
        redirectUri: getRedirectUri()
      },
      cache: {
        cacheLocation: "sessionStorage",
        storeAuthStateInCookie: false
      }
    });

    await pca.initialize();
    msalClient = pca;
    msalConfigSignature = signature;
    return pca;
  }

  async function signInInstitutionalMsal({
    email,
    clientId,
    tenantId,
    allowedDomains = [],
    enforceInstitutional = true,
    forcePromptLogin = true
  }) {
    const check = validateInstitutionalEmail(email, allowedDomains, enforceInstitutional);
    if (!check.ok) {
      throw new Error(check.reason);
    }

    const pca = await getMsalInstance(clientId, tenantId);
    const scopes = ["User.Read", "Files.ReadWrite"];

    const loginResult = await pca.loginPopup({
      scopes,
      loginHint: check.email,
      prompt: forcePromptLogin ? "login" : "select_account"
    });

    const account = loginResult.account || pca.getAllAccounts()[0];
    if (!account) {
      throw new Error("No se completó el inicio de sesión institucional.");
    }

    const signedEmail = (account.username || "").trim().toLowerCase();
    const signedCheck = validateInstitutionalEmail(signedEmail, allowedDomains, enforceInstitutional);
    if (!signedCheck.ok) {
      await pca.logoutPopup({ account }).catch(() => {});
      throw new Error(`La cuenta autenticada (${signedEmail}) no cumple con el dominio institucional requerido.`);
    }

    const tokenRes = await pca.acquireTokenSilent({
      scopes,
      account
    }).catch(async () => {
      return await pca.acquireTokenPopup({
        scopes,
        account,
        loginHint: signedEmail
      });
    });

    return {
      account,
      signedEmail,
      accessToken: tokenRes.accessToken
    };
  }

  async function signOutMsal(clientId, tenantId) {
    if (!clientId) return;
    try {
      const pca = await getMsalInstance(clientId, tenantId);
      const accounts = pca.getAllAccounts();
      if (accounts.length > 0) {
        await pca.logoutPopup({ account: accounts[0] });
      }
      msalClient = null;
      msalConfigSignature = "";
    } catch {
      // Ignorar si el usuario cerró la ventana de cierre de sesión
    }
  }

  async function graphFetch(accessToken, url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(options.headers || {})
      }
    });
    if (!res.ok) {
      let detail = "";
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || "";
      } catch {
        detail = await res.text().catch(() => "");
      }
      throw new Error(`Error de OneDrive (${res.status}): ${detail || res.statusText}`);
    }
    return res;
  }

  async function ensureOneDriveFolder(accessToken, folderName) {
    const cleanName = (folderName || "Boletas de Temprano").replace(/[\\/:*?"<>|]/g, "-").trim();
    const encoded = encodeURIComponent(cleanName);
    const getUrl = `https://graph.microsoft.com/v1.0/me/drive/root:/${encoded}`;

    const checkRes = await fetch(getUrl, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    if (checkRes.ok) {
      return await checkRes.json();
    }

    if (checkRes.status !== 404) {
      const text = await checkRes.text().catch(() => "");
      throw new Error(`No se pudo verificar la carpeta en OneDrive (${checkRes.status}): ${text}`);
    }

    const createRes = await graphFetch(accessToken, "https://graph.microsoft.com/v1.0/me/drive/root/children", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: cleanName,
        folder: {},
        "@microsoft.graph.conflictBehavior": "fail"
      })
    });
    return await createRes.json();
  }

  async function uploadExcelToOneDrive({
    accessToken,
    folderName,
    fileName,
    excelBuffer
  }) {
    const folderItem = await ensureOneDriveFolder(accessToken, folderName);
    const cleanFolder = encodeURIComponent(folderItem.name);
    const cleanFile = encodeURIComponent(fileName);
    const uploadUrl = `https://graph.microsoft.com/v1.0/me/drive/root:/${cleanFolder}/${cleanFile}:/content`;

    const uploadRes = await graphFetch(accessToken, uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      },
      body: excelBuffer
    });

    const uploadedFile = await uploadRes.json();
    return {
      folderName: folderItem.name,
      folderUrl: folderItem.webUrl,
      fileName: uploadedFile.name || fileName,
      fileUrl: uploadedFile.webUrl || folderItem.webUrl
    };
  }

  function buildDirectInstitutionalOneDriveUrl(email, customFolderUrl = "") {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const domain = cleanEmail.includes("@") ? cleanEmail.split("@")[1] : "";
    const trimmedCustom = String(customFolderUrl || "").trim();

    if (trimmedCustom) {
      return trimmedCustom;
    }

    // Acceso corporativo/educativo Microsoft 365 forzado al dominio institucional (no cuenta personal)
    const params = new URLSearchParams();
    if (domain) params.set("whr", domain);
    if (cleanEmail) params.set("login_hint", cleanEmail);
    return `https://login.microsoftonline.com/?${params.toString()}`;
  }

  window.OneDriveAuth = {
    validateInstitutionalEmail,
    parseAllowedDomains,
    getRedirectUri,
    signInInstitutionalMsal,
    signOutMsal,
    uploadExcelToOneDrive,
    buildDirectInstitutionalOneDriveUrl
  };
})();
