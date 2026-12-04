// Configuración pública de Boletas ATO para GitHub Pages.
// IMPORTANTE: Nunca guarde contraseñas, secretos de cliente ni listas de estudiantes aquí.
window.APP_CONFIG = {
  institutionName: "Centro Educativo",
  documentTitle: "Boleta de Alerta Temprana",
  // Si se define al menos un dominio (ej. ["mep.go.cr"]), solo se aceptarán correos de esos dominios.
  // Si se deja vacío [], se exigirá un correo institucional válido y se bloquearán correos personales comunes.
  allowedInstitutionalDomains: ["mep.go.cr"],
  enforceInstitutionalEmail: true,
  alwaysPromptLoginOnOneDrive: true,
  defaultOneDriveFolderName: "Boletas ATO - Prueba",
  // URL opcional de carpeta compartida en OneDrive o SharePoint institucional
  defaultOneDriveFolderUrl: "https://adminmepcr-my.sharepoint.com/:f:/g/personal/carlos_elizondo_castillo_mep_go_cr/IgDpClKzRObfTaxHbPmTqZoqAXt-xi3SZPzHcTCJ5fw4a1s?e=gZeDSJ",
  // Configuración opcional de Microsoft Entra ID (SPA + PKCE) para subida automática a OneDrive
  entraClientId: "",
  entraTenantId: "organizations"
};
