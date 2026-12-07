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
  defaultOneDriveFolderUrl: "https://adminmepcr-my.sharepoint.com/my?id=%2Fpersonal%2Fcarlos%5Felizondo%5Fcastillo%5Fmep%5Fgo%5Fcr%2FDocuments%2FBoletas%20ATO%20%2D%20Prueba&ga=1",
  // Enlaces de Solicitar archivos por grado; no conceden acceso general a las carpetas.
  fileRequestLinks: {
    septimo: "https://adminmepcr-my.sharepoint.com/:f:/g/personal/carlos_elizondo_castillo_mep_go_cr/IgB__G1JFUj6QISm8Ux_e2koATX84W4Ax3-SAviO2QYyeAg",
    octavo: "https://adminmepcr-my.sharepoint.com/:f:/g/personal/carlos_elizondo_castillo_mep_go_cr/IgB__G1JFUj6QISm8Ux_e2koATX84W4Ax3-SAviO2QYyeAg",
    noveno: "https://adminmepcr-my.sharepoint.com/:f:/g/personal/carlos_elizondo_castillo_mep_go_cr/IgAuvNYVCP-NQbDGt3HTMnY-ARAFitLM-JYkwtFpD3EmIuU",
    decimo: "https://adminmepcr-my.sharepoint.com/:f:/g/personal/carlos_elizondo_castillo_mep_go_cr/IgBHoGcGsM30SYhGNTH7geWyAZtIOOzBNiHcDvRQjiGxiqM",
    undecimo: "https://adminmepcr-my.sharepoint.com/:f:/g/personal/carlos_elizondo_castillo_mep_go_cr/IgCKKITN4smMQIO_IiSiJGWyAQm7pEetilah0e-98GMbHIw",
    duodecimo: ""
  },
  // Configuración opcional de Microsoft Entra ID (SPA + PKCE) para subida automática a OneDrive
  entraClientId: "",
  entraTenantId: "organizations"
};
