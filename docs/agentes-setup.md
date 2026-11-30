# Agentes: sincronización y cambios desde el panel

## Cómo fluye un cambio de manual

1. Un socio edita el manual en **Agentes → ficha → Editar manual** y lo envía a revisión con un motivo.
2. El **otro socio** lo ve en la ficha del agente y lo aprueba o lo rechaza con un comentario. Nadie aprueba su propio cambio.
3. Cada 2 horas, o a mano desde GitHub → Actions → _Sincronizar agentes_ → _Run workflow_, GitHub:
   1. escribe el cambio en `agentes/`;
   2. lo **valida** (reglas protegidas, secciones y ejemplos);
   3. hace el commit con el nombre de quien propuso y de quien aprobó;
   4. lo copia a Supabase.
4. El agente lo usa desde su siguiente ejecución. El historial queda en la ficha (pestaña Historial) y en GitHub.

Los **parámetros** (pestaña Parámetros) se guardan al instante en Supabase y quedan en la auditoría con el nombre de quien los cambió.

## Configuración (una sola vez)

En GitHub: **repositorio → Settings → Secrets and variables → Actions → New repository secret**. Crea estos tres:

| Nombre                 | Valor                                                                                 | Dónde se obtiene                       |
| ---------------------- | ------------------------------------------------------------------------------------- | -------------------------------------- |
| `SUPABASE_URL`         | `https://qrhzjfymzbqsiggfzwqq.supabase.co`                                            | Este documento                         |
| `SUPABASE_SERVICE_KEY` | Clave **secreta** de Supabase (empieza por `sb_secret_`, o la antigua `service_role`) | Supabase → Project Settings → API Keys |
| `SUPABASE_ANON_KEY`    | Clave **publishable** (la misma que usa Cloudflare)                                   | Supabase → Project Settings → API Keys |

La clave secreta da acceso total a la base de datos: **solo** se guarda en los secretos de GitHub. Nunca va en el chat, en el código ni en Cloudflare.

Después: **Actions → Sincronizar agentes → Run workflow**. En un minuto los manuales aparecen en el panel.
