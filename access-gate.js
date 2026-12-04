(() => {
  const ACCESS_HASH = "31936735c21a8d9890046d1746dc155f779c062ca39c2827b225fefb460d5689";
  const STORAGE_KEY = "atoAccessGranted";
  const gate = document.getElementById("accessGate");
  const app = document.getElementById("appShell");
  const form = document.getElementById("accessForm");
  const field = document.getElementById("accessPassword");
  const message = document.getElementById("accessMessage");

  if (!gate || !app || !form || !field || !message) return;

  const grantAccess = () => {
    try { sessionStorage.setItem(STORAGE_KEY, "1"); } catch (_) {}
    gate.hidden = true;
    app.hidden = false;
  };

  try {
    if (sessionStorage.getItem(STORAGE_KEY) === "1") grantAccess();
  } catch (_) {}

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    message.textContent = "";
    const password = field.value;
    if (!password) {
      message.textContent = "Escribe la contraseña para continuar.";
      field.focus();
      return;
    }
    try {
      const bytes = new TextEncoder().encode(password);
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      if (hash === ACCESS_HASH) {
        grantAccess();
        return;
      }
    } catch (_) {
      message.textContent = "No se pudo verificar la clave. Abre la página con conexión segura (HTTPS).";
      return;
    }
    field.value = "";
    field.focus();
    message.textContent = "Contraseña incorrecta. Inténtalo de nuevo.";
  });
})();
