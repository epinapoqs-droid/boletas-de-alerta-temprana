// Pruebas de exportar_asistencia en PGlite, con el seed ficticio.
// Uso, fuera del repo: npm i @electric-sql/pglite && node <repo>/scripts/probar-exportar-asistencia.mjs <repo>
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import assert from 'node:assert';
const { PGlite } = createRequire(path.join(process.cwd(), 'x.js'))('@electric-sql/pglite');
const R = path.join(process.argv[2] ?? '.', 'supabase');
const db=new PGlite();
await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin; create schema auth; create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create function public.rls_auto_enable() returns void language sql as $$ select $$;`);
for(const f of fs.readdirSync(R+'/migrations').sort()) try{ await db.exec(fs.readFileSync(R+'/migrations/'+f,'utf8')) }catch(e){ console.log('FALLO',f,e.message); process.exit(1) }
await db.exec(fs.readFileSync(R+'/seed.sql','utf8'));
const q=async(s,p)=>(await db.query(s,p)).rows;
const uid=n=>`00000000-0000-4000-8000-0000000000${n}`;
for(const n of ['01','02','03','25']) await q('insert into auth.users values ($1,$2)',[uid(n),`docente${n}@colegio-prueba.test`]);
const inst=(await q('select id from instituciones'))[0].id;
const doc=async n=>(await q('select id from docentes where id_externo=$1',['DOC-00'+n]))[0].id;
const [d1,d2,d3]=[await doc('01'),await doc('02'),await doc('03')];
await q('update docentes set es_auxiliar=true where id=$1',[d3]);
const sec=(await q("select id from secciones where nombre='7-1'"))[0].id;
for(let n=1;n<=8;n++) await q('insert into bloques_horario(institucion_id,numero,hora_inicio,hora_fin) values($1,$2,$3,$4)',[inst,n,`${String(6+n).padStart(2,'0')}:00`,`${String(6+n).padStart(2,'0')}:40`]);
const mat=async(c,n,p=null)=>(await q("insert into materias(institucion_id,codigo,nombre,materia_principal_id) values($1,$2,$3,$4) returning id",[inst,c,n,p]))[0].id;
const M=await mat('MAT','Matemática'); const F=await mat('FAE','Fortalecimiento',M); const E=await mat('ESP','Español');
const asi=async(d,m)=>(await q('insert into asignaciones(institucion_id,docente_id,seccion_id,materia_id) values($1,$2,$3,$4) returning id',[inst,d,sec,m]))[0].id;
const aM=await asi(d1,M), aF=await asi(d1,F), aE=await asi(d2,E);
const como=async(n,f)=>{ await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${uid(n)}',false)`); try{ return await f() } finally { await db.exec('reset role') } };
const lista=async(n,a,fecha,b,c,marcas,cerrar=true)=>como(n,async()=>{ const s=(await q('select abrir_sesion($1,$2,$3,$4) id',[a,fecha,b,c]))[0].id;
  if(marcas.length) await q('select guardar_asistencia($1,$2)',[s,JSON.stringify(marcas)]); if(cerrar) await q('select cerrar_sesion($1)',[s]); return s });
const est=await q("select e.id from estudiantes e join matriculas m on m.estudiante_id=e.id where m.seccion_id=$1 and vigente order by apellido1,apellido2,nombre,e.id",[sec]);
const hoy=(await q("select private.hoy_cr() h, to_char(private.hoy_cr()-1,'YYYY-MM-DD') a, to_char(private.hoy_cr(),'YYYY-MM-DD') b"))[0];
const mk=(i,l)=>({estudiante_id:est[i].id,lecciones:l,minutos:l.map(()=>null)});
const s1=await lista('01',aM,hoy.a,1,3,[mk(0,['AI','AI','P']),mk(1,['E','E','E']),mk(2,['T','P','P'])]);
await lista('01',aF,hoy.a,5,1,[mk(0,['AI'])]); await lista('01',aM,hoy.b,1,2,[],false); await lista('02',aE,hoy.b,3,2,[mk(4,['AI','AI'])]);
await como('01',()=>q('select justificar_en_mi_registro($1,$2,$3)',[s1,est[0].id,'cita']));
const ex=(n,...a)=>como(n,async()=>(await q('select exportar_asistencia($1,$2,$3) r',[sec,...a]))[0].r);
const r=await ex('01',false,null); 
assert.equal(r.grupos.length,1); assert.equal(r.grupos[0].sesiones.length,2); assert.equal(r.sin_confirmar,1); assert.deepEqual(r.grupos[0].sesiones[0].justificadas,[0]);
const t=await ex('03',true,null); assert.equal(t.grupos.length,2); assert(t.grupos[0].estudiantes[0].cedula);
const no=async(n,...a)=>{ try{ await ex(n,...a) }catch(e){ return e.message } throw Error('debió fallar') };
console.log(await no('02',true,null)); assert.equal((await ex('02',false,null)).grupos[0].materia,'Español'); assert.equal((await ex('03',false,null)).grupos.length,0);
assert.equal((await ex('01',false,2)).grupos.length,0);
await db.exec('set role anon'); try{ await q('select exportar_asistencia($1)',[sec]); throw 1 }catch(e){ console.log(e.message) } await db.exec('reset role');
// quitar a uno de la lista => fuera
await q("delete from asistencia_lista where sesion_id=$1 and estudiante_id=$2",[s1,est[5].id]).catch(e=>console.log('lista:',e.message));
console.log(JSON.stringify((await ex('01',false,1)).grupos[0].sesiones));
console.log('OK');
