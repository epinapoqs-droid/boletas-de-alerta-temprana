(function () {
  const $ = (id) => document.getElementById(id);
  const state = { sections: [], students: [], boletas: [], importRows: [], settings: {} };
  let installPrompt = null;
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

  function renderAlerts() {
    $('alertsContainer').innerHTML = window.ATO_DIMENSIONES.map((dim, i) => `<details class="dimension" ${i === 0 ? 'open' : ''}><summary>${esc(dim.nombre)} <span class="count">${dim.alertas.length}</span></summary><div class="dimension-items">${dim.alertas.map(a => `<label class="alert-item"><input type="checkbox" class="alert-check" value="${a.codigo}"><span class="alert-code">${a.codigo}</span><span>${esc(a.descripcion)}</span></label>`).join('')}</div></details>`).join('');
  }
  function selectedAlerts() { return [...document.querySelectorAll('.alert-check:checked')].map(x => Number(x.value)); }
  function updateAlertCount() { $('alertCount').textContent = `${selectedAlerts().length} seleccionadas`; }
  function setMessage(text, error = false) { $('formMessage').textContent = text; $('formMessage').style.color = error ? '#b84b42' : ''; }
  async function loadAll() {
    const [sections, students, boletas, savedSettings] = await Promise.all([
      window.BoletasDB.listSections(), window.BoletasDB.listStudents(), window.BoletasDB.listBoletas(), window.BoletasDB.getSetting('atoSettings', {})
    ]);
    state.sections=sections; state.students=students; state.boletas=boletas; state.settings={...window.APP_CONFIG,...savedSettings,defaultOneDriveFolderUrl:window.APP_CONFIG.defaultOneDriveFolderUrl || savedSettings.defaultOneDriveFolderUrl || ''};
    renderSections(); renderStudents(); renderHistory(); updateSettingsBadge();
  }
  function renderSections() {
    const current = $('sectionSelect').value;
    $('sectionSelect').innerHTML = '<option value="">Selecciona o crea una sección</option>' + state.sections.map(s => `<option value="${esc(s.id)}">${esc([s.name,s.grade,s.shift,s.notes].filter(Boolean).join(' · '))}</option>`).join('');
    if (state.sections.some(s => String(s.id) === current)) $('sectionSelect').value = current;
    $('studentSelect').innerHTML = '<option value="">Escribir datos manualmente</option>' + state.students.map(s => `<option value="${esc(s.id)}">${esc(s.fullName)}${s.sectionName ? ` · ${esc(s.sectionName)}` : ''}</option>`).join('');
  }
  function renderStudents() {
    $('studentCount').textContent = String(state.students.length);
    $('studentsTable').innerHTML = state.students.length ? state.students.map(s => `<tr><td>${esc(s.fullName)}</td><td>${esc(s.studentIdNumber || '—')}</td><td>${esc(s.sectionName || '—')}</td><td>${esc(s.guardianName || '—')}</td><td>${esc(s.guardianPhone || s.phone || '—')}</td><td><button class="row-button" data-delete-student="${esc(s.id)}">Eliminar</button></td></tr>`).join('') : '<tr><td colspan="6" class="empty">Aún no hay estudiantes en este navegador.</td></tr>';
  }
  function renderHistory() {
    $('boletaCount').textContent = String(state.boletas.length);
    $('boletasTable').innerHTML = state.boletas.length ? state.boletas.map(b => `<tr><td>${esc(b.registrationDate || '')}</td><td>${esc(b.studentName || '')}</td><td>${esc(b.sectionName || '')}</td><td><span class="status-pill">${esc(b.status || '')}</span></td><td><span class="alert-number">${(b.alertCodes || []).length}</span></td><td><button class="row-button" data-download-boleta="${esc(b.id)}">Excel</button> <button class="row-button" data-delete-boleta="${esc(b.id)}">Eliminar</button></td></tr>`).join('') : '<tr><td colspan="6" class="empty">Aún no se han guardado boletas.</td></tr>';
  }
  function updateSettingsBadge() {
    $('cloudState').textContent = state.settings.entraClientId ? 'OneDrive configurado' : 'OneDrive: carga manual';
    $('teacherEmail').value = state.settings.teacherEmail || '';
    $('allowedDomains').value = (state.settings.allowedInstitutionalDomains || window.APP_CONFIG.allowedInstitutionalDomains || []).join(', ');
    $('entraClientId').value = state.settings.entraClientId || window.APP_CONFIG.entraClientId || '';
    $('entraTenantId').value = state.settings.entraTenantId || window.APP_CONFIG.entraTenantId || 'organizations';
    $('folderName').value = state.settings.defaultOneDriveFolderName || window.APP_CONFIG.defaultOneDriveFolderName || 'Boletas de Alerta Temprana';
    $('folderUrl').value = window.APP_CONFIG.defaultOneDriveFolderUrl || state.settings.defaultOneDriveFolderUrl || '';
  }
  function readForm() {
    const selectedSection = state.sections.find(s => String(s.id) === $('sectionSelect').value);
    const manualSectionName = $('manualSection').value.trim();
    const section = manualSectionName ? (state.sections.find(s => norm(s.name) === norm(manualSectionName)) || { name: manualSectionName }) : selectedSection;
    const student = state.students.find(s => String(s.id) === $('studentSelect').value);
    const actions = [];
    if (['action','responsible','actionStart','actionEnd','actionNotes','referredInstitution'].some(id => $(id).value.trim())) actions.push({ action: $('action').value.trim(), responsible: $('responsible').value.trim(), startDate: $('actionStart').value, endDate: $('actionEnd').value, notes: $('actionNotes').value.trim(), referredInstitution: $('referredInstitution').value.trim() });
    const contacts = [];
    if (['contactDate','contactChannel','contactPerson','contactNotes'].some(id => $(id).value.trim())) contacts.push({ contactDate: $('contactDate').value, channel: $('contactChannel').value.trim(), person: $('contactPerson').value.trim(), notes: $('contactNotes').value.trim() });
    return {
      id: student?.id || '', studentName: $('studentName').value.trim(), studentId: $('studentId').value.trim(), birthDate: $('birthDate').value,
      studentPhone: $('studentPhone').value.trim(), studentEmail: $('studentEmail').value.trim(), guardianName: $('guardianName').value.trim(), guardianPhone: $('guardianPhone').value.trim(), guardianEmail: $('guardianEmail').value.trim(), generalInfo: $('generalInfo').value.trim(),
      sectionId: section?.id || '', sectionName: section?.name || '', grade: section?.grade || '', registrationDate: $('registrationDate').value,
      activationDate: $('activationDate').value, closureDate: $('closureDate').value, status: $('status').value,
      observations: $('observations').value.trim(), alertCodes: selectedAlerts(), actions, contacts,
      teacherEmail: state.settings.teacherEmail || '', createdAt: new Date().toISOString()
    };
  }
  async function saveStudentIfNeeded(data) {
    if (!$('saveStudent').checked || !data.studentName) return;
    if (!data.sectionName) throw new Error('Escribe o selecciona una sección para guardar el estudiante.');
    const existing = state.students.find(s => s.id === data.id) || state.students.find(s => norm(s.fullName) === norm(data.studentName) && norm(s.sectionName) === norm(data.sectionName));
    await window.BoletasDB.saveStudent({ id: existing?.id, sectionId: data.sectionId, sectionName: data.sectionName,
      fullName: data.studentName, studentIdNumber: data.studentId, birthDate: data.birthDate, guardianName: data.guardianName,
      studentPhone: data.studentPhone, studentEmail: data.studentEmail, guardianPhone: data.guardianPhone, guardianEmail: data.guardianEmail, phone: data.guardianPhone || '', generalInfo: data.generalInfo });
    await loadAll();
  }
  async function saveBoleta(data) {
    const record = await window.BoletasDB.saveBoleta(data);
    await loadAll();
    return record;
  }
  async function makeExcel(data) {
    const buffer = await window.ExcelEngine.generateAtoExcelBuffer(data);
    const cleanPart = (value, fallback) => {
      const cleaned = String(value || fallback).trim()
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
        .replace(/[. ]+$/g, '')
        .replace(/\s+/g, ' ')
        .slice(0, 100);
      return cleaned || fallback;
    };
    const fileName = `${cleanPart(data.sectionName, 'Sin sección')}_${cleanPart(data.studentName, 'Estudiante')}.xlsx`;
    return { buffer, fileName };
  }
  async function handleDownload() {
    try {
      const data = readForm();
      if (!$('atoForm').reportValidity()) return;
      if (!data.sectionName) throw new Error('Escribe o selecciona una sección.');
      if (!data.alertCodes.length) throw new Error('Selecciona al menos un indicador ATO.');
      await saveStudentIfNeeded(data); await saveBoleta(data);
      const {buffer,fileName}=await makeExcel(data); window.ExcelEngine.triggerDownloadBuffer(buffer,fileName);
      setMessage('Boleta guardada y descargada usando el machote ATO.');
    } catch (e) { setMessage(e.message || 'No se pudo generar el Excel.', true); }
  }
  async function handleCloud() {
    const data = readForm();
    if (!$('atoForm').reportValidity()) return;
    if (!data.sectionName) return setMessage('Escribe o selecciona una sección.', true);
    if (!data.alertCodes.length) return setMessage('Selecciona al menos un indicador ATO.', true);
    const settings = state.settings;
    const email = settings.teacherEmail || '';
    const allowed = settings.allowedInstitutionalDomains || [];
    const check = window.OneDriveAuth.validateInstitutionalEmail(email, allowed, settings.enforceInstitutionalEmail !== false);
    if (!check.ok) { $('settingsDialog').showModal(); return setMessage(check.reason + ' Configura la cuenta en “Configurar nube”.', true); }
    const folderName = settings.defaultOneDriveFolderName || 'Boletas de Alerta Temprana';
    try {
      const folderUrl=window.APP_CONFIG.defaultOneDriveFolderUrl || settings.defaultOneDriveFolderUrl || window.OneDriveAuth.buildDirectInstitutionalOneDriveUrl(email);
      let folderWindow = null;
      if (!settings.entraClientId) {
        folderWindow = window.open(folderUrl, '_blank');
        if (folderWindow) folderWindow.opener = null;
      }
      await saveStudentIfNeeded(data);
      const {buffer,fileName}=await makeExcel(data);
      if (!settings.entraClientId) {
        window.ExcelEngine.triggerDownloadBuffer(buffer,fileName);
        data.oneDriveStatus='downloaded'; data.oneDriveUrl=folderUrl;
        await saveBoleta(data);
        setMessage(`Excel ${fileName} descargado. ${folderWindow ? 'Se abrió la carpeta de OneDrive; inicia sesión y usa Cargar > Archivos para subirlo.' : 'La carpeta no se pudo abrir automáticamente; abre el enlace de carpeta en Configurar nube y sube el Excel.'}`);
        return;
      }
      setMessage('Iniciando sesión institucional y cargando el Excel en la carpeta configurada…');
      const auth=await window.OneDriveAuth.signInInstitutionalMsal({email,clientId:settings.entraClientId,tenantId:settings.entraTenantId || 'organizations',allowedDomains:allowed,enforceInstitutional:true,forcePromptLogin:true});
      data.teacherEmail=auth.signedEmail;
      const uploaded=await window.OneDriveAuth.uploadExcelToOneDrive({accessToken:auth.accessToken,folderName,folderUrl,fileName,excelBuffer:buffer,signedEmail:auth.signedEmail});
      data.oneDriveStatus='uploaded'; data.oneDriveUrl=uploaded.fileUrl; data.teacherEmail=auth.signedEmail;
      await saveBoleta(data);
      setMessage(`Boleta cargada directamente en “${uploaded.folderName}” como ${uploaded.fileName}.`);
    } catch(e) { setMessage(e.message || 'No se pudo cargar la boleta a OneDrive.',true); }
  }
  function fillStudent(id) {
    const s=state.students.find(x=>String(x.id)===String(id)); if(!s) return;
    $('sectionSelect').value=s.sectionId || (state.sections.find(x=>x.name===s.sectionName)?.id || ''); $('manualSection').value='';
    $('studentName').value=s.fullName || ''; $('studentId').value=s.studentIdNumber || ''; $('birthDate').value=s.birthDate || '';
    $('guardianName').value=s.guardianName || ''; $('guardianPhone').value=s.guardianPhone || s.phone || ''; $('studentPhone').value=s.studentPhone || s.secondaryPhone || ''; $('studentEmail').value=s.studentEmail || ''; $('guardianEmail').value=s.guardianEmail || ''; $('generalInfo').value=s.generalInfo || '';
  }
  function bindTabs() { document.querySelectorAll('.tab').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===btn));document.querySelectorAll('.panel').forEach(x=>x.classList.toggle('active',x.id===btn.dataset.tab));})); }
  async function addSection() {
    const name=$('newSection').value.trim(); if(!name) return $('newSection').focus();
    if(state.sections.some(s=>norm(s.name)===norm(name)&&norm(s.grade)==norm($('newGrade').value)&&String(s.notes||'')===$('newYear').value)) return alert('Esa sección ya existe.');
    await window.BoletasDB.saveSection({name,grade:$('newGrade').value.trim(),notes:$('newYear').value,shift:''}); $('newSection').value=''; $('newGrade').value=''; $('newYear').value=''; await loadAll();
  }
  async function previewImport(file) {
    if(!file) return;
    try {
      const wb=window.ExcelEngine.parseWorkbookBuffer(await file.arrayBuffer());
      const table=window.ExcelEngine.extractSheetTable(wb,wb.SheetNames[0]);
      const mapping=window.ExcelEngine.guessColumnMapping(table.headers);
      const rows=window.ExcelEngine.mapRowsToStudents(table.rows,mapping,'',table.headers);
      state.importRows=rows; const preview=rows.slice(0,8);
      $('importPreview').classList.remove('hidden');
      $('importPreview').innerHTML=`<b>Vista previa: ${rows.length} registros encontrados</b><p class="muted">Se detectaron estas columnas. Los datos se guardarán localmente.</p><div class="table-wrap"><table><thead><tr><th>Estudiante</th><th>Sección</th><th>Identificación</th><th>Encargado</th><th>Teléfono</th><th>Información general</th></tr></thead><tbody>${preview.map(s=>`<tr><td>${esc(s.fullName)}</td><td>${esc(s.sectionName)}</td><td>${esc(s.studentIdNumber)}</td><td>${esc(s.guardianName)}</td><td>${esc(s.phone)}</td><td>${esc(s.generalInfo)}</td></tr>`).join('')}</tbody></table></div><div class="actions" style="margin-top:12px"><button class="button subtle" id="cancelImport">Cancelar</button><button class="button download" id="confirmImport">Guardar ${rows.length} estudiantes</button></div>`;
      $('cancelImport').onclick=()=>{state.importRows=[];$('importPreview').classList.add('hidden');};
      $('confirmImport').onclick=async()=>{let added=0;for(const row of state.importRows){if(!row.sectionName)continue;const sec=await window.BoletasDB.ensureSectionByName(row.sectionName);const duplicate=state.students.some(s=>norm(s.fullName)===norm(row.fullName)&&norm(s.sectionName)===norm(row.sectionName));if(!duplicate){await window.BoletasDB.saveStudent({...row,sectionId:sec.id});added++;}}state.importRows=[];$('importPreview').classList.add('hidden');await loadAll();alert(`Se guardaron ${added} estudiantes. Las filas sin sección o duplicadas se omitieron.`);};
    } catch(e) { alert(e.message || 'No se pudo leer el archivo.'); }
  }
  function downloadBackup() { window.BoletasDB.exportAllData().then(data=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=`respaldo_boletas_ato_${today()}.json`;a.click();URL.revokeObjectURL(a.href);}); }
  async function saveSettings(event) {
    event.preventDefault();
    const cfg={teacherEmail:$('teacherEmail').value.trim().toLowerCase(),allowedInstitutionalDomains:window.OneDriveAuth.parseAllowedDomains($('allowedDomains').value),enforceInstitutionalEmail:true,entraClientId:$('entraClientId').value.trim(),entraTenantId:$('entraTenantId').value.trim()||'organizations',defaultOneDriveFolderName:$('folderName').value.trim()||'Boletas de Alerta Temprana',defaultOneDriveFolderUrl:window.APP_CONFIG.defaultOneDriveFolderUrl || $('folderUrl').value.trim()};
    await window.BoletasDB.setSetting('atoSettings',cfg); state.settings=cfg; updateSettingsBadge(); $('settingsDialog').close();
  }
  async function handleBackupImport(file) { if(!file)return;try{const data=JSON.parse(await file.text());await window.BoletasDB.importBackupData(data,false);await loadAll();alert('Respaldo importado.');}catch(e){alert(e.message||'Respaldo no válido.');} }
  function bindEvents() {
    bindTabs(); $('registrationDate').value=today(); $('newYear').value=new Date().getFullYear(); renderAlerts();
    $('studentSelect').addEventListener('change',e=>fillStudent(e.target.value)); $('sectionSelect').addEventListener('change',()=>{ $('studentSelect').value=''; if($('sectionSelect').value) $('manualSection').value=''; }); $('manualSection').addEventListener('input',()=>{ if($('manualSection').value) $('sectionSelect').value=''; });
    $('downloadBtn').addEventListener('click',handleDownload); $('cloudBtn').addEventListener('click',handleCloud); $('addSectionBtn').addEventListener('click',addSection);
    $('settingsBtn').addEventListener('click',()=>$('settingsDialog').showModal()); $('settingsForm').addEventListener('submit',saveSettings);
    $('alertsContainer').addEventListener('change',updateAlertCount);
    $('importFile').addEventListener('change',e=>previewImport(e.target.files[0]));
    $('sampleBtn').addEventListener('click',()=>window.ExcelEngine.downloadImportSampleExcel());
    $('backupBtn').addEventListener('click',downloadBackup); $('exportBackupBtn').addEventListener('click',downloadBackup);
    $('importBackupBtn').addEventListener('click',()=>$('backupFile').click());
    $('backupFile').addEventListener('change',e=>handleBackupImport(e.target.files[0]));
    $('atoForm').addEventListener('reset',()=>setTimeout(()=>{ $('registrationDate').value=today(); $('studentSelect').value=''; $('sectionSelect').value=''; $('manualSection').value=''; updateAlertCount(); setMessage(''); },0));
    document.addEventListener('click',async e=>{
      const ds=e.target.closest('[data-delete-student]'); if(ds){if(confirm('¿Eliminar este estudiante del padrón local?')){await window.BoletasDB.deleteStudent(ds.dataset.deleteStudent);await loadAll();}}
      const db=e.target.closest('[data-delete-boleta]'); if(db){if(confirm('¿Eliminar esta boleta guardada?')){await window.BoletasDB.deleteBoleta(db.dataset.deleteBoleta);await loadAll();}}
      const dl=e.target.closest('[data-download-boleta]'); if(dl){const b=state.boletas.find(x=>String(x.id)===dl.dataset.downloadBoleta);if(b){const {buffer,fileName}=await makeExcel(b);window.ExcelEngine.triggerDownloadBuffer(buffer,fileName);}}
    });
    window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('installBtn').classList.remove('hidden');});
    $('installBtn').addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('installBtn').classList.add('hidden');});
  }
  document.addEventListener('DOMContentLoaded',async()=>{try{bindEvents();if('serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('./sw.js').catch(()=>{});await loadAll();}catch(e){setMessage(e.message||'No se pudo abrir la base local.',true);}});
})();
