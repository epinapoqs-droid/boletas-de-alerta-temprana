// @skill: administrar-cuentas
import { randomInt } from 'node:crypto';

// Palabras cortas y comunes, sin tildes ni ñ, fáciles de leer en voz alta y de escribir en un celular.
const PALABRAS = `abeja abrigo aceite agenda aguja alambre aldea algodon almohada alumno ancla anillo antena arbol arcilla arena armario arroyo arroz atlas
avena avion azucar bahia balcon ballena bandeja bandera barco barro barril bicicleta boca bolsa bosque bota botella brisa brocha bronce
brujula buho burbuja caballo cabina cable cacao cadena cafe caja calle camino camisa campana campo canasta canela canoa caracol carbon
carpeta carreta carta casa cascada casco castillo cebolla cedro ceniza cereza cerro chaleco ciruela cobre cocina coco cofre cohete cola
colibri collar colmena cometa concha conejo copa corcho coral corona cortina cuaderno cuadro cuchara cuento cuerda cueva dado danza delfin desierto
diario dibujo disco duende durazno eco edificio elefante enero escalera escoba escudo espejo espiga esponja estrella estufa fabrica faro
farol feria fiesta flauta flecha flor foca fogata fresa fuente galleta ganso garza gato gaveta girasol globo goma gorra grano
granja grillo guante guitarra hamaca harina helado hielo hierba hilo hoja hongo hormiga horno huerta imprenta isla jabon jardin jarra
jirafa jugo laguna lampara lana lapiz lechuza lenteja leon letra libro limon linterna llave lluvia loma loro luna madera maiz
maleta mango manta manzana mapa marea marco mariposa martillo melon mercado mesa miel molino moneda montana mora motor muelle mundo
museo musica naranja nave nido nieve nube nuez oceano oliva ola olla orilla oso oveja pagina pajaro palma paloma pan
papaya papel paraguas parque pasto patio pato pelota pepino pera perla piano piedra pincel pino pintura piscina pizarra planeta planta
plato playa pluma pozo pradera puente puerta puerto pulpo queso radio rama rana raqueta regla reloj remo rio roble roca
rosa rueda ruta sal salon sandia semilla sendero silla sol sombra sombrero sopa tambor tapete taza techo teclado tela telar
tienda tierra tigre tijera tiza tomate torre tortuga tren trigo trompeta tucan tunel uva vainilla valle vaso vela velero ventana
verano viento violin volcan yate yoyo zanja zapato zorro`.split(/\s+/);

/**
 * Contraseña inicial al azar: tres palabras y cuatro números. Ej.: mesa-tigre-lago-4827.
 * No sale del nombre ni de ningún dato de la persona, así que conocer la fórmula no ayuda a adivinarla.
 */
export function contrasenaInicial() {
  const palabras = Array.from({ length: 3 }, () => PALABRAS[randomInt(PALABRAS.length)]);
  return [...palabras, String(randomInt(10_000)).padStart(4, '0')].join('-');
}

/** Marca de la cuenta mientras use una contraseña que le entregaron. Solo el servidor puede cambiar app_metadata. */
export const CLAVE_ENTREGADA = { debe_cambiar_clave: true };
export const CLAVE_PROPIA = { debe_cambiar_clave: false };
export const debeCambiarClave = (meta: unknown) => (meta as { debe_cambiar_clave?: unknown } | null | undefined)?.debe_cambiar_clave === true;
