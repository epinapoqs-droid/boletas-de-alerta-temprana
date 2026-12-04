// Almacenamiento local del navegador con IndexedDB.
// Mantiene los datos de estudiantes y boletas únicamente en el equipo/navegador del docente,
// evitando exponer datos personales en el repositorio público de GitHub.

(function () {
  const DB_NAME = "boletas_temprano_db";
  const DB_VERSION = 1;

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains("sections")) {
          const s = db.createObjectStore("sections", { keyPath: "id" });
          s.createIndex("name", "name", { unique: false });
        }
        if (!db.objectStoreNames.contains("students")) {
          const st = db.createObjectStore("students", { keyPath: "id" });
          st.createIndex("sectionId", "sectionId", { unique: false });
          st.createIndex("fullName", "fullName", { unique: false });
        }
        if (!db.objectStoreNames.contains("boletas")) {
          const b = db.createObjectStore("boletas", { keyPath: "id" });
          b.createIndex("createdAt", "createdAt", { unique: false });
        }
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function withStore(storeName, mode, callback) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let result;
      try {
        result = callback(store, tx);
      } catch (err) {
        reject(err);
        return;
      }
      tx.oncomplete = () => resolve(result?._value !== undefined ? result._value : result);
      tx.onerror = () => reject(tx.error || new Error("Error en IndexedDB"));
    });
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function makeId(prefix) {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  async function getAll(storeName) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function putItem(storeName, item) {
    const db = await openDb();
    const tx = db.transaction(storeName, "readwrite");
    const req = tx.objectStore(storeName).put(item);
    await reqToPromise(req);
    return item;
  }

  async function deleteItem(storeName, id) {
    const db = await openDb();
    const tx = db.transaction(storeName, "readwrite");
    await reqToPromise(tx.objectStore(storeName).delete(id));
  }

  async function clearStore(storeName) {
    const db = await openDb();
    const tx = db.transaction(storeName, "readwrite");
    await reqToPromise(tx.objectStore(storeName).clear());
  }

  // --- Secciones ---
  async function listSections() {
    const list = await getAll("sections");
    return list.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
  }

  async function ensureSectionByName(name, extra = {}) {
    const clean = (name || "").trim();
    if (!clean) return null;
    const all = await listSections();
    const existing = all.find((s) => s.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      return existing;
    }
    const now = new Date().toISOString();
    const item = {
      id: makeId("sec"),
      name: clean,
      grade: (extra.grade || "").trim(),
      shift: (extra.shift || "").trim(),
      notes: (extra.notes || "").trim(),
      createdAt: now,
      updatedAt: now
    };
    await putItem("sections", item);
    return item;
  }

  async function saveSection(section) {
    const now = new Date().toISOString();
    const item = {
      id: section.id || makeId("sec"),
      name: (section.name || "").trim(),
      grade: (section.grade || "").trim(),
      shift: (section.shift || "").trim(),
      notes: (section.notes || "").trim(),
      createdAt: section.createdAt || now,
      updatedAt: now
    };
    await putItem("sections", item);
    return item;
  }

  async function deleteSectionAndStudents(sectionId) {
    const students = await listStudents();
    for (const st of students) {
      if (st.sectionId === sectionId) {
        await deleteItem("students", st.id);
      }
    }
    await deleteItem("sections", sectionId);
  }

  // --- Estudiantes ---
  async function listStudents(sectionId = "") {
    const all = await getAll("students");
    const filtered = sectionId ? all.filter((s) => s.sectionId === sectionId) : all;
    return filtered.sort((a, b) => a.fullName.localeCompare(b.fullName, "es"));
  }

  async function saveStudent(student) {
    const now = new Date().toISOString();
    let sectionId = student.sectionId || "";
    let sectionName = (student.sectionName || "").trim();

    if (!sectionId && sectionName) {
      const sec = await ensureSectionByName(sectionName);
      if (sec) {
        sectionId = sec.id;
        sectionName = sec.name;
      }
    } else if (sectionId && !sectionName) {
      const sections = await listSections();
      const found = sections.find((s) => s.id === sectionId);
      if (found) sectionName = found.name;
    }

    const item = {
      id: student.id || makeId("stu"),
      sectionId,
      sectionName,
      fullName: (student.fullName || "").trim(),
      studentIdNumber: (student.studentIdNumber || "").trim(),
      guardianName: (student.guardianName || "").trim(),
      studentEmail: (student.studentEmail || "").trim(),
      guardianEmail: (student.guardianEmail || "").trim(),
      generalInfo: (student.generalInfo || "").trim(),
      birthDate: (student.birthDate || "").trim(),
      studentPhone: (student.studentPhone || "").trim(),
      guardianPhone: (student.guardianPhone || student.phone || "").trim(),
      phone: (student.phone || "").trim(),
      secondaryPhone: (student.secondaryPhone || "").trim(),
      guardianEmail: (student.guardianEmail || "").trim(),
      generalInfo: (student.generalInfo || "").trim(),
      createdAt: student.createdAt || now,
      updatedAt: now
    };
    await putItem("students", item);
    return item;
  }

  async function bulkSaveStudents(rows) {
    const saved = [];
    for (const row of rows) {
      if (!row.fullName || !row.fullName.trim()) continue;
      saved.push(await saveStudent(row));
    }
    return saved;
  }

  async function deleteStudent(id) {
    await deleteItem("students", id);
  }

  // --- Boletas ---
  async function listBoletas() {
    const all = await getAll("boletas");
    return all.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  }

  async function saveBoleta(boleta) {
    const now = new Date().toISOString();
    const item = {
      ...boleta,
      id: boleta.id || makeId("bol"),
      createdAt: boleta.createdAt || now
    };
    await putItem("boletas", item);
    return item;
  }

  async function deleteBoleta(id) {
    await deleteItem("boletas", id);
  }

  // --- Configuración y plantilla ---
  async function getSetting(key, fallback = null) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("settings", "readonly");
      const req = tx.objectStore("settings").get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : fallback);
      req.onerror = () => reject(req.error);
    });
  }

  async function setSetting(key, value) {
    await putItem("settings", { key, value });
  }

  async function exportAllData() {
    const [sections, students, boletas, settings] = await Promise.all([
      getAll("sections"),
      getAll("students"),
      getAll("boletas"),
      getAll("settings")
    ]);
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      sections,
      students,
      boletas,
      settings
    };
  }

  async function importBackupData(payload, replaceExisting = false) {
    if (!payload || typeof payload !== "object") {
      throw new Error("Archivo de respaldo inválido.");
    }
    if (replaceExisting) {
      await clearStore("sections");
      await clearStore("students");
      await clearStore("boletas");
    }
    for (const sec of payload.sections || []) {
      await putItem("sections", sec);
    }
    for (const stu of payload.students || []) {
      await putItem("students", stu);
    }
    for (const bol of payload.boletas || []) {
      await putItem("boletas", bol);
    }
    for (const cfg of payload.settings || []) {
      if (cfg && cfg.key) await putItem("settings", cfg);
    }
  }

  window.BoletasDB = {
    listSections,
    ensureSectionByName,
    saveSection,
    deleteSectionAndStudents,
    listStudents,
    saveStudent,
    bulkSaveStudents,
    deleteStudent,
    listBoletas,
    saveBoleta,
    deleteBoleta,
    getSetting,
    setSetting,
    exportAllData,
    importBackupData,
    withStore
  };
})();
