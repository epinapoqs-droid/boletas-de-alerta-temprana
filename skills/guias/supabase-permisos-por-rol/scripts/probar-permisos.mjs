// Prueba la plantilla de permisos con dos organizaciones ficticias.
// Uso: node probar-permisos.mjs <plantilla-permisos.sql>   (necesita @electric-sql/pglite instalado)
import { crearBase, como, contador } from './arnes.mjs';
const db = await crearBase({ migraciones: [process.argv[2]] });
const { t, fin } = contador();
const u = n => `00000000-0000-4000-8000-00000000000${n}`;
await db.exec(`insert into auth.users (id) values ('${u(1)}'), ('${u(2)}'), ('${u(3)}'), ('${u(4)}');
  insert into organizaciones values ('${u(1)}', 'Uno'), ('${u(2)}', 'Dos');
  insert into personas (id, organizacion_id, usuario_id, nombre, es_admin) values
    ('${u(1)}', '${u(1)}', '${u(1)}', 'Ana', false), ('${u(2)}', '${u(1)}', '${u(2)}', 'Beto', false),
    ('${u(3)}', '${u(1)}', '${u(3)}', 'Jefa', true), ('${u(4)}', '${u(2)}', '${u(4)}', 'Ajeno', true);
  insert into grupos values ('${u(1)}', '${u(1)}', 'A'), ('${u(2)}', '${u(1)}', 'B'), ('${u(3)}', '${u(2)}', 'C');
  insert into persona_grupo values ('${u(1)}', '${u(1)}'), ('${u(2)}', '${u(2)}');
  insert into registros (id, grupo_id, texto) values ('${u(1)}', '${u(1)}', 'a'), ('${u(2)}', '${u(2)}', 'b'), ('${u(3)}', '${u(3)}', 'c');`);
const [ana, jefa, ajeno] = [u(1), u(3), u(4)];
const ve = async q => (await como(db, q, 'select texto from registros order by texto')).filas.map(f => f.texto).join('');
t('miembro ve solo su grupo', await ve(ana) === 'a');
t('administradora ve toda su organización y nada más', await ve(jefa) === 'ab');
t('otra organización no se cruza', await ve(ajeno) === 'c');
t('sin sesión: rechazado', !!(await como(db, null, 'select * from registros')).error);
// Con ids directos: un «insert … select» podría dar 0 filas solo porque RLS oculta el origen.
t('miembro no crea en un grupo ajeno', !!(await como(db, ana, `insert into registros (grupo_id, texto) values ('${u(2)}', 'x')`)).error);
t('miembro no mueve su registro a otro grupo', !!(await como(db, ana, `update registros set grupo_id = '${u(2)}' where id = '${u(1)}'`)).error);
t('miembro sí edita lo suyo', (await como(db, ana, `update registros set texto = 'a' where id = '${u(1)}'`)).n === 1);
t('miembro no se hace administrador', (await como(db, ana, `update personas set es_admin = true where id = '${u(1)}' returning id`)).filas.length === 0);
t('administradora no toca a personas de otra organización', (await como(db, jefa, `update personas set activa = false where id = '${u(4)}' returning id`)).filas.length === 0);
t('miembro no borra', (await como(db, ana, `delete from registros where id = '${u(1)}' returning id`)).filas.length === 0);
await db.exec(`update personas set activa = false where id = '${u(1)}'`);
t('persona inactiva deja de ver', await ve(ana) === '');
fin();
