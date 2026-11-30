# Publicar el panel en Cloudflare Pages

Cloudflare Pages es gratuito y permite uso comercial. Se conecta al repositorio de GitHub: cada vez que se fusiona algo en `main`, el panel se vuelve a publicar solo. No hace falta guardar ninguna llave.

## 1. Conectar el repositorio (una sola vez)

1. Entra en [dash.cloudflare.com](https://dash.cloudflare.com) con la cuenta de la empresa.
2. **Workers & Pages → Create → pestaña Pages → Connect to Git** (puede aparecer como _Import an existing Git repository_).
3. Autoriza GitHub y elige `clipoidoficial/ClipOid-Oficial`.
4. Configuración del build:

| Campo                  | Valor                                                             |
| ---------------------- | ----------------------------------------------------------------- |
| Project name           | `clipoid-oficial` (la dirección será `clipoid-oficial.pages.dev`) |
| Production branch      | `main`                                                            |
| Framework preset       | None                                                              |
| Build command          | `pnpm --filter @clipoid/web build`                                |
| Build output directory | `web/dist`                                                        |
| Root directory         | (vacío)                                                           |

5. **Environment variables (Production):**

| Variable                 | Valor                                                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_VERSION`           | `22`                                                                                                                                                                                                  |
| `VITE_SUPABASE_URL`      | `https://qrhzjfymzbqsiggfzwqq.supabase.co`                                                                                                                                                            |
| `VITE_SUPABASE_ANON_KEY` | Clave **publishable** de Supabase (Project Settings → API Keys, empieza por `sb_publishable_`). Es pública por diseño: los datos los protege RLS. Nunca pongas aquí la clave `secret`/`service_role`. |

6. **Save and Deploy.**
7. Después: **Settings → Builds → Branch control → Preview branches: None**. Así solo se publica `main`.

## 2. Preparar el inicio de sesión en Supabase

1. **Authentication → URL Configuration**
   - Site URL: `https://clipoid-oficial.pages.dev`
   - Redirect URLs: añade `https://clipoid-oficial.pages.dev`
2. **Authentication → Users → Invite user**: invita a `juanp31.inversiones@gmail.com` y `aristyc7@gmail.com`. Entran con rol `socio` automáticamente.
3. **Authentication → Sign In / Providers**: registros públicos desactivados.

El correo de enlace mágico gratuito de Supabase permite pocos envíos por hora. Basta para dos socios; en la fase 5 se conecta el SMTP de Gmail para ampliarlo.

## 3. Dominio propio (cuando haya un producto viable)

Ver `docs/dominio.md` (fase 6).
