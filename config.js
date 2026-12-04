// Configuración pública de Boletas ATO para GitHub Pages.
// IMPORTANTE: Nunca guarde contraseñas, secretos de cliente ni listas de estudiantes aquí.
window.APP_CONFIG = {
  institutionName: "Centro Educativo",
  documentTitle: "Boleta de Alerta Temprana",
  // Si se define al menos un dominio (ej. ["mep.go.cr"]), solo se aceptarán correos de esos dominios.
  // Si se deja vacío [], se exigirá un correo institucional válido y se bloquearán correos personales comunes.
  allowedInstitutionalDomains: [],
  enforceInstitutionalEmail: true,
  alwaysPromptLoginOnOneDrive: true,
  defaultOneDriveFolderName: "Boletas de Alerta Temprana",
  // URL opcional de carpeta compartida en OneDrive o SharePoint institucional
  defaultOneDriveFolderUrl: "",
  // Configuración opcional de Microsoft Entra ID (SPA + PKCE) para subida automática a OneDrive
  entraClientId: "",
  entraTenantId: "organizations"
};
