# Plan: trabajar varios tickets en paralelo

## Objetivo
Que dos o más agentes desarrollen tickets distintos a la vez, sin pisarse, sin volver a clonar repos y sin tocar la carpeta donde estás probando.

## Idea
`git worktree` crea otra carpeta del mismo repo, en otra rama, compartiendo el historial. Cada ticket tiene una carpeta con solo los repos que toca:

```
/root/projects/
├── front/  legajo/  …           ← carpetas principales: lo que probás
└── _wt/
    ├── 34900/  front/  legajo/  ← agente A
    └── 34901/  documentos/      ← agente B
```

## Qué se comparte y qué no

| Cosa | En la carpeta del ticket | Motivo |
|---|---|---|
| Historial git | compartido | lo hace git solo |
| `node_modules` | enlace al de la carpeta principal **si el lockfile es igual**; si no, `yarn install --frozen-lockfile` propio | evita ~1,4 GB por copia del front |
| `.env` versionado | ya viene con la rama | la mayoría de los repos todavía lo versionan |
| `.env` no versionado (`leia`, `file-manager`, `recruiting`) | enlace al original | no se copian claves; el agente no lo abre |
| Caché de Angular (`.angular`) | propia, se borra al limpiar | compartirla entre dos procesos puede corromperla. Hoy la del front pesa 16 GB |
| Base de datos, puertos, contenedores | **únicos** | por eso se prueba de a un ticket |

## Reglas para los agentes
- Trabajan solo dentro de su carpeta `_wt/<ticket>/`.
- No cambian de rama, no pushean, no levantan servicios.
- Los tests pesados (`ng test`, jest grande) pasan por un **turno único**: si otro está corriendo, esperan. La máquina tiene 16 GB y hoy quedan unos 4 libres.
- Máximo **2 agentes implementando** a la vez.
- Crear ramas sigue pidiendo tu confirmación.

## Cómo se prueba un ticket
Sin cambiar de rama en la carpeta principal: se genera un archivo de override de Docker Compose que monta `_wt/<ticket>/<repo>/src` en los contenedores afectados y se reinician solo esos. El front se sirve desde la carpeta del ticket. Al terminar se quita el override y todo vuelve a la normalidad. Sigue siendo **un ticket a la vez**, porque comparten puertos y base.

## Comandos (script `wt`, en `server/scripts/wt.mjs`)

| Comando | Hace |
|---|---|
| `wt crear <ticket> <rama> <base> <repos…>` | muestra lo que va a hacer, pide confirmación, crea carpetas y enlaces |
| `wt lista` | tickets abiertos, rama, cambios sin commitear, commits sin pushear |
| `wt test <ticket> <repo> -- <comando>` | corre el comando respetando el turno único |
| `wt probar <ticket>` / `wt soltar` (fase 2, pendiente) | pone o quita el override y reinicia los servicios afectados |
| `wt limpiar <ticket>` | borra carpetas **solo si no hay nada sin commitear**; las ramas quedan |

## Fases

| Fase | Contenido | Listo cuando |
|---|---|---|
| 0. Piloto | Un worktree de `front` y otro de un backend Node | `tsc`, un `ng test` acotado y un jest corren con `node_modules` enlazado |
| 1. Script | `crear`, `lista`, `test`, `limpiar` | se puede lanzar un agente sobre un ticket sin pasos a mano |
| 2. Probar | `probar` / `soltar` con el override | un ticket se prueba en el navegador sin tocar las carpetas principales |
| 3. Panel | Vista con los tickets en paralelo y botones | opcional, si las fases 1 y 2 se usan |

Para dejar el entorno listo alcanza con las fases 0 y 1. **Fases 0 y 1 hechas el 10/12/2026.**

## Riesgos
- **Angular con `node_modules` enlazado:** probado en el piloto del 10/12/2026; `tsc` (26 s), un `ng test` acotado (9/9, 28 s, caché de 208 MB) y jest en `legajo` (33/33) funcionan.
- **Enlace al `.env`:** escribirlo desde la carpeta del ticket modifica el original.
- **Dependencias nuevas:** si un ticket cambia `package.json`, esa carpeta deja de usar el enlace e instala.
- **Conflictos:** dos tickets sobre los mismos archivos no se pisan al trabajar, pero chocan al mergear.
- **Disco:** lo que cuenta es el espacio libre en `C:` (unos 200 GB después de limpiar y compactar Docker), no el del disco virtual de Linux. El límite principal son memoria y procesadores.

## Uso
```bash
wt crear 34900 feature/34900-algo desarrollo front legajo   # muestra el plan y pide confirmación
wt lista
wt test 34900 legajo -- yarn jest ruta.test.ts
wt limpiar 34900
```
Cada carpeta de ticket trae un `LEEME.md` con las reglas para pasarle al agente.

## Pendiente menor
En `liquidacion` quedó registrado un worktree viejo de una sesión anterior (marcado como «prunable»). Se quita con `git worktree prune`.
