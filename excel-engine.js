// Motor de lectura de Excel (SheetJS) y generación de Boletas de Temprano (ExcelJS).

(function () {
  function normalizeText(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function sanitizeFilename(value) {
    return String(value || "archivo")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "boleta";
  }

  function parseWorkbookBuffer(arrayBuffer) {
    if (!window.XLSX) {
      throw new Error("La librería XLSX no se cargó correctamente.");
    }
    const wb = window.XLSX.read(arrayBuffer, { type: "array" });
    return wb;
  }

  function findHeaderRowIndex(rows) {
    const keywords = [
      "nombre",
      "estudiante",
      "alumno",
      "apellido",
      "telefono",
      "celular",
      "encargado",
      "responsable",
      "cedula",
      "seccion",
      "grupo"
    ];
    let bestIdx = 0;
    let bestScore = -1;
    const limit = Math.min(rows.length, 15);
    for (let i = 0; i < limit; i++) {
      const row = rows[i] || [];
      let nonEmpty = 0;
      let score = 0;
      for (const cell of row) {
        const text = normalizeText(cell);
        if (!text) continue;
        nonEmpty++;
        if (keywords.some((kw) => text.includes(kw))) {
          score += 3;
        }
      }
      if (nonEmpty >= 2 && score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function extractSheetTable(workbook, sheetName) {
    const targetName = sheetName || workbook.SheetNames[0];
    const sheet = workbook.Sheets[targetName];
    if (!sheet) throw new Error("No se encontró la hoja seleccionada.");
    const rawRows = window.XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: "",
      blankrows: false
    });
    if (!rawRows.length) {
      return { sheetName: targetName, headers: [], rows: [] };
    }
    const headerIdx = findHeaderRowIndex(rawRows);
    const rawHeaders = rawRows[headerIdx] || [];
    const colCount = rawHeaders.length;
    const headers = [];
    for (let c = 0; c < colCount; c++) {
      const val = String(rawHeaders[c] || "").trim();
      headers.push(val || `Columna ${c + 1}`);
    }
    const dataRows = [];
    for (let r = headerIdx + 1; r < rawRows.length; r++) {
      const row = rawRows[r] || [];
      const hasAnyValue = row.some((v) => String(v || "").trim() !== "");
      if (!hasAnyValue) continue;
      dataRows.push(row);
    }
    return { sheetName: targetName, headers, rows: dataRows };
  }

  function guessColumnMapping(headers) {
    const map = {
      fullName: -1,
      firstName: -1,
      lastName: -1,
      sectionName: -1,
      studentIdNumber: -1,
      birthDate: -1,
      guardianName: -1,
      phone: -1,
      studentPhone: -1,
      guardianPhone: -1,
      secondaryPhone: -1,
      studentEmail: -1,
      guardianEmail: -1,
      generalInfo: -1
    };

    headers.forEach((h, idx) => {
      const n = normalizeText(h);
      if (!n) return;

      if (map.fullName === -1 && (n.includes("nombre completo") || n.includes("estudiante") || n.includes("alumno"))) {
        map.fullName = idx;
      } else if (map.lastName === -1 && (n.includes("apellido") || n.includes("apellidos"))) {
        map.lastName = idx;
      } else if (map.firstName === -1 && n === "nombre") {
        map.firstName = idx;
      } else if (map.fullName === -1 && n.includes("nombre") && !n.includes("encargado") && !n.includes("madre") && !n.includes("padre") && !n.includes("responsable")) {
        map.fullName = idx;
      }

      if (map.sectionName === -1 && (n.includes("seccion") || n.includes("grupo") || n.includes("nivel") || n.includes("grado"))) {
        map.sectionName = idx;
      }
      if (map.studentIdNumber === -1 && (n.includes("cedula") || n.includes("identificacion") || n === "id" || n.includes("carne") || n.includes("nie"))) {
        map.studentIdNumber = idx;
      }
      if (map.birthDate === -1 && (n.includes("fecha nacimiento") || n.includes("nacimiento"))) map.birthDate = idx;
      if (map.guardianName === -1 && (n.includes("encargado") || n.includes("responsable") || n.includes("tutor") || n.includes("acudiente") || n.includes("padre") || n.includes("madre"))) {
        map.guardianName = idx;
      }
      if (map.secondaryPhone === -1 && (n.includes("emergencia") || n.includes("telefono 2") || n.includes("tel 2") || n.includes("otro tel"))) {
        map.secondaryPhone = idx;
      } else if (map.guardianPhone === -1 && n.includes("telefono") && (n.includes("encargado") || n.includes("responsable") || n.includes("madre") || n.includes("padre"))) {
        map.guardianPhone = idx;
      } else if (map.studentPhone === -1 && n.includes("telefono") && (n.includes("estudiante") || n.includes("alumno"))) {
        map.studentPhone = idx;
      } else if (map.phone === -1 && (n.includes("telefono") || n.includes("celular") || n.includes("movil") || n.includes("tel") || n.includes("whatsapp") || n.includes("contacto"))) {
        map.phone = idx;
      }
      if (n.includes("correo") || n.includes("email") || n.includes("mail")) {
        if (map.studentEmail === -1 && (n.includes("estudiante") || n.includes("alumno"))) map.studentEmail = idx;
        else if (map.guardianEmail === -1 && (n.includes("encargado") || n.includes("responsable") || n.includes("madre") || n.includes("padre"))) map.guardianEmail = idx;
        else if (map.guardianEmail === -1 && map.studentEmail === -1) map.guardianEmail = idx;
      }
      if (map.generalInfo === -1 && (n.includes("general") || n.includes("observacion") || n.includes("nota") || n.includes("detalle") || n.includes("direccion") || n.includes("alergia") || n.includes("adecuacion"))) {
        map.generalInfo = idx;
      }
    });

    if (map.fullName === -1 && map.firstName !== -1 && map.lastName === -1) {
      map.fullName = map.firstName;
      map.firstName = -1;
    }

    return map;
  }

  function mapRowsToStudents(rows, mapping, fallbackSectionName = "", headers = []) {
    const usedIndexes = new Set(
      Object.values(mapping).filter((v) => typeof v === "number" && v >= 0)
    );

    const students = [];
    for (const row of rows) {
      const read = (idx) => (idx >= 0 && idx < row.length ? String(row[idx] ?? "").trim() : "");

      let fullName = read(mapping.fullName);
      if (!fullName && (mapping.firstName >= 0 || mapping.lastName >= 0)) {
        fullName = [read(mapping.firstName), read(mapping.lastName)].filter(Boolean).join(" ").trim();
      } else if (fullName && mapping.lastName >= 0 && mapping.lastName !== mapping.fullName) {
        const ln = read(mapping.lastName);
        if (ln && !fullName.toLowerCase().includes(ln.toLowerCase())) {
          fullName = `${fullName} ${ln}`.trim();
        }
      }

      if (!fullName) continue;

      const sectionName = read(mapping.sectionName) || fallbackSectionName.trim();
      let generalInfo = read(mapping.generalInfo);

      // Si hay columnas extra no mapeadas con datos, las resumimos en información general para no perder nada.
      const extraBits = [];
      for (let i = 0; i < row.length; i++) {
        if (usedIndexes.has(i)) continue;
        const val = read(i);
        if (!val) continue;
        const label = headers[i] || `Col ${i + 1}`;
        extraBits.push(`${label}: ${val}`);
      }
      if (extraBits.length) {
        generalInfo = [generalInfo, extraBits.join(" | ")].filter(Boolean).join(" | ");
      }

      students.push({
        fullName,
        sectionName,
        studentIdNumber: read(mapping.studentIdNumber),
        birthDate: read(mapping.birthDate),
        guardianName: read(mapping.guardianName),
        studentPhone: read(mapping.studentPhone),
        guardianPhone: read(mapping.guardianPhone),
        phone: read(mapping.phone),
        secondaryPhone: read(mapping.secondaryPhone),
        studentEmail: read(mapping.studentEmail),
        guardianEmail: read(mapping.guardianEmail),
        generalInfo
      });
    }
    return students;
  }

  function buildTemplateTokens(data) {
    return {
      "{{INSTITUCION}}": data.institutionName || "Centro Educativo",
      "{{TITULO}}": data.documentTitle || "Boleta de Salida Temprano",
      "{{CONSECUTIVO}}": data.folio || "",
      "{{TIPO}}": data.type || "",
      "{{FECHA}}": data.date || "",
      "{{HORA}}": data.time || "",
      "{{NOMBRE}}": data.studentName || "",
      "{{ESTUDIANTE}}": data.studentName || "",
      "{{CEDULA}}": data.studentIdNumber || "",
      "{{SECCION}}": data.sectionName || "",
      "{{ENCARGADO}}": data.guardianName || "",
      "{{TELEFONO}}": data.phone || "",
      "{{TELEFONO_2}}": data.secondaryPhone || "",
      "{{CORREO_ENCARGADO}}": data.guardianEmail || "",
      "{{INFO_GENERAL}}": data.generalInfo || "",
      "{{MOTIVO}}": data.reason || "",
      "{{RETIRA}}": data.pickedUpBy || "",
      "{{DOCENTE}}": data.teacherName || "",
      "{{CORREO_DOCENTE}}": data.teacherEmail || "",
      "{{OBSERVACIONES}}": data.observations || "",
      "{{GENERADO_EN}}": new Date().toLocaleString("es-CR")
    };
  }

  async function fillCustomTemplateWorkbook(templateBuffer, data) {
    if (!window.ExcelJS) {
      throw new Error("La librería ExcelJS no se cargó correctamente.");
    }
    const wb = new window.ExcelJS.Workbook();
    await wb.xlsx.load(templateBuffer);
    const tokens = buildTemplateTokens(data);

    wb.eachSheet((sheet) => {
      sheet.eachRow({ includeEmpty: false }, (row) => {
        row.eachCell({ includeEmpty: false }, (cell) => {
          if (typeof cell.value === "string") {
            let text = cell.value;
            let changed = false;
            for (const [token, val] of Object.entries(tokens)) {
              if (text.includes(token)) {
                text = text.split(token).join(val);
                changed = true;
              }
            }
            if (changed) cell.value = text;
          } else if (cell.value && typeof cell.value === "object" && Array.isArray(cell.value.richText)) {
            const full = cell.value.richText.map((r) => r.text || "").join("");
            let replaced = full;
            let changed = false;
            for (const [token, val] of Object.entries(tokens)) {
              if (replaced.includes(token)) {
                replaced = replaced.split(token).join(val);
                changed = true;
              }
            }
            if (changed) {
              cell.value = replaced;
            }
          }
        });
      });
    });

    return await wb.xlsx.writeBuffer();
  }

  async function generateAtoExcelBuffer(data) {
    if (!window.ExcelJS) throw new Error("La librería ExcelJS no se cargó correctamente.");
    const templateUrl = new URL("./templates/BOLETAATOFERTAIIICICLOYEDUCDIVERSIFICADA%20(6).xlsx", location.href);
    const response = await fetch(templateUrl);
    if (!response.ok) throw new Error("No se pudo cargar el machote ATO oficial. Revisa que la carpeta templates esté incluida en GitHub Pages.");
    const wb = new window.ExcelJS.Workbook();
    await wb.xlsx.load(await response.arrayBuffer());
    const fullName = String(data.studentName || "").trim();
    const alertSet = new Set((data.alertCodes || []).map(Number));
    const main = wb.getWorksheet("2.BOLETA_III_CICLO_Y_EDUC__DIV_");
    if (!main) throw new Error("El machote no contiene la hoja de boleta ATO esperada.");
    main.getCell("E2").value = fullName;
    main.getCell("J2").value = data.studentId || "";
    main.getCell("L2").value = "";
    main.getCell("E3").value = ageFromDate(data.birthDate);
    main.getCell("J3").value = `${data.sectionName || ""} ${data.grade || ""}`.trim();
    main.getCell("L3").value = data.registrationDate || "";
    main.getCell("E4").value = data.guardianName || "";
    main.getCell("K4").value = data.guardianPhone || "";
    main.getCell("E5").value = "";
    main.getCell("K5").value = "";
    for (let row = 16; row <= 75; row++) {
      const left = Number.parseInt(String(main.getCell(row, 2).value ?? ""), 10);
      const right = Number.parseInt(String(main.getCell(row, 9).value ?? ""), 10);
      if (Number.isInteger(left) && alertSet.has(left)) main.getCell(row, 7).value = "X";
      if (Number.isInteger(right) && alertSet.has(right)) main.getCell(row, 14).value = "X";
    }
    const followup = wb.getWorksheet("3.BOLETA_DE_SEGUIMIENTO");
    if (followup) {
      followup.getCell("D3").value = fullName;
      followup.getCell("D4").value = data.studentId || "";
      followup.getCell("D5").value = data.sectionName || "";
      followup.getCell("L5").value = data.registrationDate || "";
      const statusRows = { "Activada": 10, "En proceso": 11, "En espera": 12, "Cerrada": 13, "Eliminada": 14 };
      const statusRow = statusRows[data.status];
      if (statusRow) followup.getCell(statusRow, 2).value = "X";
      followup.getCell("B17").value = data.observations || "";
      followup.getCell("F28").value = data.activationDate || "";
      followup.getCell("F29").value = data.closureDate || "";
    }
    const plan = wb.getWorksheet("4.PLAN_DE_ATENCIÓN");
    if (plan) {
      plan.getCell("D3").value = fullName;
      plan.getCell("D4").value = data.studentId || "";
      plan.getCell("D5").value = data.sectionName || "";
      plan.getCell("D6").value = data.guardianPhone || "";
      plan.getCell("D7").value = (data.alertCodes || []).join(", ");
      const actions = data.actions || [];
      actions.slice(0, 4).forEach((a, i) => {
        const row = 12 + i;
        plan.getCell(`A${row}`).value = a.action || "";
        plan.getCell(`C${row}`).value = a.startDate || "";
        plan.getCell(`D${row}`).value = a.endDate || "";
        plan.getCell(`E${row}`).value = a.responsible || "";
        plan.getCell(`F${row}`).value = a.notes || "";
      });
      const referred = actions.map(a => a.referredInstitution).filter(Boolean).join(", ");
      if (referred) plan.getCell("D16").value = referred;
      (data.contacts || []).slice(0, 5).forEach((c, i) => {
        const row = 21 + i;
        plan.getCell(`A${row}`).value = c.contactDate || "";
        plan.getCell(`C${row}`).value = c.channel || "";
        plan.getCell(`D${row}`).value = c.person || "";
        plan.getCell(`E${row}`).value = c.notes || "";
      });
    }
    return await wb.xlsx.writeBuffer();
  }

  function ageFromDate(value) {
    if (!value) return "";
    const birth = new Date(`${value}T00:00:00`);
    if (Number.isNaN(birth.getTime())) return "";
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
    return age >= 0 && age < 120 ? age : "";
  }

  async function generateBoletaExcelBuffer(data, customTemplateBuffer = null) {
    if (customTemplateBuffer) {
      return await fillCustomTemplateWorkbook(customTemplateBuffer, data);
    }

    if (!window.ExcelJS) {
      throw new Error("La librería ExcelJS no se cargó correctamente.");
    }

    const wb = new window.ExcelJS.Workbook();
    wb.creator = data.teacherName || data.teacherEmail || "Boletas de Temprano";
    wb.created = new Date();

    const ws = wb.addWorksheet("Boleta de Temprano", {
      pageSetup: {
        paperSize: 1, // Letter
        orientation: "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        margins: { left: 0.45, right: 0.45, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }
      }
    });

    ws.columns = [
      { width: 26 },
      { width: 30 },
      { width: 22 },
      { width: 28 }
    ];

    const navy = "FF0F4C81";
    const softBlue = "FFEAF1F8";
    const lightGray = "FFF4F7FB";
    const borderThin = {
      top: { style: "thin", color: { argb: "FF94A3B8" } },
      left: { style: "thin", color: { argb: "FF94A3B8" } },
      bottom: { style: "thin", color: { argb: "FF94A3B8" } },
      right: { style: "thin", color: { argb: "FF94A3B8" } }
    };

    // Título institucional
    ws.mergeCells("A1:D1");
    const c1 = ws.getCell("A1");
    c1.value = (data.institutionName || "CENTRO EDUCATIVO").toUpperCase();
    c1.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
    c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: navy } };
    c1.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(1).height = 28;

    ws.mergeCells("A2:D2");
    const c2 = ws.getCell("A2");
    c2.value = `${(data.documentTitle || "BOLETA DE SALIDA TEMPRANO").toUpperCase()} — ${data.type || "Salida temprana"}`;
    c2.font = { name: "Calibri", size: 11, bold: true, color: { argb: navy } };
    c2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: softBlue } };
    c2.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(2).height = 22;

    // Metadata fila 3
    ws.getCell("A3").value = "Consecutivo / Folio";
    ws.getCell("B3").value = data.folio || "N/A";
    ws.getCell("C3").value = "Fecha / Hora boleta";
    ws.getCell("D3").value = `${data.date || ""}  ${data.time || ""}`.trim();
    styleDataRow(ws, 3, lightGray, borderThin);

    // Sección Estudiante
    ws.mergeCells("A5:D5");
    styleSectionBanner(ws.getCell("A5"), "1. DATOS GENERALES DEL ESTUDIANTE", navy);
    ws.getRow(5).height = 22;

    ws.getCell("A6").value = "Nombre del estudiante";
    ws.mergeCells("B6:D6");
    ws.getCell("B6").value = data.studentName || "";
    styleDataRow(ws, 6, lightGray, borderThin);

    ws.getCell("A7").value = "Sección / Grupo";
    ws.getCell("B7").value = data.sectionName || "N/A";
    ws.getCell("C7").value = "Cédula / ID";
    ws.getCell("D7").value = data.studentIdNumber || "N/A";
    styleDataRow(ws, 7, lightGray, borderThin);

    ws.getCell("A8").value = "Nombre del encargado";
    ws.getCell("B8").value = data.guardianName || "N/A";
    ws.getCell("C8").value = "Teléfono principal";
    ws.getCell("D8").value = data.phone || "N/A";
    styleDataRow(ws, 8, lightGray, borderThin);

    ws.getCell("A9").value = "Teléfono secundario";
    ws.getCell("B9").value = data.secondaryPhone || "N/A";
    ws.getCell("C9").value = "Correo encargado";
    ws.getCell("D9").value = data.guardianEmail || "N/A";
    styleDataRow(ws, 9, lightGray, borderThin);

    ws.getCell("A10").value = "Información general";
    ws.mergeCells("B10:D10");
    ws.getCell("B10").value = data.generalInfo || "Sin anotaciones adicionales";
    styleDataRow(ws, 10, lightGray, borderThin);
    ws.getRow(10).height = 34;

    // Sección Movimiento / Salida Temprano
    ws.mergeCells("A12:D12");
    styleSectionBanner(ws.getCell("A12"), "2. DETALLE DE LA BOLETA DE TEMPRANO", navy);
    ws.getRow(12).height = 22;

    ws.getCell("A13").value = "Tipo de movimiento";
    ws.getCell("B13").value = data.type || "Salida temprana";
    ws.getCell("C13").value = "Persona que retira";
    ws.getCell("D13").value = data.pickedUpBy || data.guardianName || "N/A";
    styleDataRow(ws, 13, lightGray, borderThin);

    ws.getCell("A14").value = "Docente / Funcionario";
    ws.getCell("B14").value = data.teacherName || "N/A";
    ws.getCell("C14").value = "Correo institucional";
    ws.getCell("D14").value = data.teacherEmail || "N/A";
    styleDataRow(ws, 14, lightGray, borderThin);

    ws.getCell("A15").value = "Motivo";
    ws.mergeCells("B15:D15");
    ws.getCell("B15").value = data.reason || "";
    styleDataRow(ws, 15, lightGray, borderThin);
    ws.getRow(15).height = 38;

    ws.getCell("A16").value = "Observaciones";
    ws.mergeCells("B16:D16");
    ws.getCell("B16").value = data.observations || "";
    styleDataRow(ws, 16, lightGray, borderThin);
    ws.getRow(16).height = 40;

    // Firmas
    ws.getRow(19).height = 24;
    ws.mergeCells("A20:B20");
    ws.getCell("A20").value = "________________________________________";
    ws.getCell("A20").alignment = { horizontal: "center", vertical: "bottom" };
    ws.mergeCells("C20:D20");
    ws.getCell("C20").value = "________________________________________";
    ws.getCell("C20").alignment = { horizontal: "center", vertical: "bottom" };

    ws.mergeCells("A21:B21");
    ws.getCell("A21").value = "Firma del Encargado / Persona que retira";
    ws.getCell("A21").alignment = { horizontal: "center", vertical: "top" };
    ws.getCell("A21").font = { name: "Calibri", size: 10, bold: true };

    ws.mergeCells("C21:D21");
    ws.getCell("C21").value = "Firma del Docente / Coordinación";
    ws.getCell("C21").alignment = { horizontal: "center", vertical: "top" };
    ws.getCell("C21").font = { name: "Calibri", size: 10, bold: true };

    ws.mergeCells("A23:D23");
    ws.getCell("A23").value = `Documento generado el ${new Date().toLocaleString("es-CR")}`;
    ws.getCell("A23").font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF64748B" } };
    ws.getCell("A23").alignment = { horizontal: "right" };

    return await wb.xlsx.writeBuffer();
  }

  function styleSectionBanner(cell, title, navy) {
    cell.value = title;
    cell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: navy } };
    cell.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  }

  function styleDataRow(ws, rowIndex, labelFill, borderThin) {
    const row = ws.getRow(rowIndex);
    if (!row.height) row.height = 22;
    for (let col = 1; col <= 4; col++) {
      const cell = row.getCell(col);
      cell.border = borderThin;
      const isLabel = col === 1 || (col === 3 && !cell.isMerged);
      cell.font = {
        name: "Calibri",
        size: 10.5,
        bold: isLabel,
        color: { argb: "FF1E293B" }
      };
      if (isLabel) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: labelFill } };
      }
      cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    }
  }

  function buildBoletaFilename(data) {
    const sec = sanitizeFilename(data.sectionName || "General");
    const stu = sanitizeFilename(data.studentName || "Estudiante");
    const date = sanitizeFilename(data.date || new Date().toISOString().slice(0, 10));
    return `Boleta_Temprano_${sec}_${stu}_${date}.xlsx`;
  }

  function triggerDownloadBuffer(buffer, fileName, mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
    const blob = new Blob([buffer], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function downloadImportSampleExcel() {
    if (!window.ExcelJS) {
      throw new Error("ExcelJS no está disponible.");
    }
    const wb = new window.ExcelJS.Workbook();
    const ws = wb.addWorksheet("Estudiantes");
    ws.addRow([
      "Nombre completo",
      "Sección",
      "Cédula",
      "Nombre del encargado",
      "Teléfono",
      "Teléfono secundario",
      "Correo encargado",
      "Información general"
    ]);
    ws.addRow([
      "Sofía Ramírez Mora",
      "8-1",
      "1-1945-0321",
      "Laura Mora Jiménez",
      "8812-3456",
      "8701-2233",
      "laura.mora@ejemplo.com",
      "Autorizada para retiro con madre o padre"
    ]);
    ws.addRow([
      "Mateo Vargas Solís",
      "8-1",
      "1-1950-0812",
      "Carlos Vargas Castro",
      "8990-1122",
      "",
      "",
      "Alergia leve al polen"
    ]);
    ws.columns.forEach((col) => {
      col.width = 24;
    });
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    });
    const buffer = await wb.xlsx.writeBuffer();
    triggerDownloadBuffer(buffer, "Plantilla_Importar_Seccion_Estudiantes.xlsx");
  }

  window.ExcelEngine = {
    parseWorkbookBuffer,
    extractSheetTable,
    guessColumnMapping,
    mapRowsToStudents,
    generateBoletaExcelBuffer,
    generateAtoExcelBuffer,
    buildBoletaFilename,
    triggerDownloadBuffer,
    downloadImportSampleExcel
  };
})();
