# Despachador en tu ordenador (Windows)

Hugo necesita ver el panel de afiliado de Hotmart, y esa sesión vive en tu Chrome. Por eso el despachador (el jefe de turno que pone a trabajar a los agentes) corre en **tu ordenador**, con la app de escritorio de Claude, y no en la nube.

## Parte A · Preparar el ordenador (una sola vez, ~20 min)

### A1. Programas

1. **App de escritorio de Claude** actualizada (menú → _Buscar actualizaciones_). Hace falta un plan Pro, Max, Team o Enterprise.
2. **Git para Windows**: descárgalo de [git-scm.com](https://git-scm.com/download/win) e instálalo con las opciones por defecto. Trae _Git Bash_, que el despachador usa para hablar con la base.

### A2. Copia del repositorio

1. Abre **Git Bash** (menú Inicio → «Git Bash»).
2. Pega estas dos líneas (una cada vez, Enter después de cada una):

```bash
cd ~/Documents
```

```bash
git clone https://github.com/clipoidoficial/ClipOid-Oficial.git
```

3. Si pide iniciar sesión en GitHub, hazlo con la cuenta que tiene acceso al repositorio. Queda la carpeta `Documentos\ClipOid-Oficial`.

### A3. Llave de acceso a la base (token de Supabase)

1. En [supabase.com](https://supabase.com), tu foto (arriba a la derecha) → **Account preferences** → **Access Tokens** → **Generate new token**.
2. Nombre: `Despachador ClipOid`. Copia el token (empieza por `sbp_`). Solo se muestra una vez.
3. Menú Inicio → escribe **variables de entorno** → **Editar las variables de entorno de esta cuenta**.
4. En la parte de arriba («Variables de usuario»): **Nueva…**
   - Nombre: `SUPABASE_ACCESS_TOKEN`
   - Valor: pega el token
5. **Aceptar** y **Aceptar**.
6. **Cierra del todo la app de Claude** (también desde el icono junto al reloj → _Salir_) y vuelve a abrirla para que lea la variable.

> Este token da acceso completo a la cuenta de Supabase. Solo vive en este ordenador: nunca lo pegues en el chat, en el repositorio ni en el panel. Si sospechas que se filtró, bórralo en _Access Tokens_ y crea otro.

### A4. Chrome

En el perfil **ClipOid Agentes**:

1. Extensión **Claude** instalada y con sesión iniciada con **la misma cuenta de Claude** que la app de escritorio.
2. Sesión iniciada en Hotmart: `app.hotmart.com/market` muestra el mercado de afiliados.
3. Deja esa ventana de Chrome abierta mientras trabajen los agentes.

## Parte B · Primera ronda de prueba (~10 min)

1. En el panel, pulsa **Oficina cerrada** (arriba a la derecha) para abrirla. El primer turno le crea a Hugo una ronda automática; si prefieres una prueba corta, encárgale antes en **Oficina → Hugo** «revisa como máximo 5 productos del nicho X».
2. En la app de Claude: pestaña **Code** → elige la carpeta local **ClipOid-Oficial**.
3. Comprueba Chrome escribiendo: `Abre app.hotmart.com/market en Chrome y dime qué ves, sin hacer clic en nada.` Si describe el mercado de afiliados, la conexión funciona.
4. Lanza el turno escribiendo solo **`/despachador`** y Enter. (Si la app no reconoce el comando, pega las instrucciones de abajo.)
   - La sesión debe ser **local** (en la barra de abajo, tu carpeta; nunca «Nube»): en la nube no hay Chrome y Hugo devuelve la ronda a la cola.
5. Cuando pida permiso para `scripts/sql.sh` o para usar Chrome, elige **permitir siempre** (así la tarea programada no se queda esperando).
6. Al terminar, comprueba:
   - Panel → Oficina → Hugo → Preparación → Hotmart muestra «Sesión comprobada por el agente: …».
   - Los productos que pasaron la puerta ya están en la cola de Iris (su brief pasa directo, sin tu aprobación). El informe de la ronda queda en el historial de Hugo.

## Parte C · Dejarlo programado

1. App de Claude → pestaña **Code** → **Scheduled** (barra lateral, o en _More_) → **New task** → **Set up manually**.
2. **Name:** `Despachador ClipOid`. **Instrucciones:** `/despachador` (o, si no lo acepta, el texto de abajo).
3. **Advanced settings → General →** activa **Only on this computer**.
4. **Local folder:** `Documentos\ClipOid-Oficial`.
5. **Trigger → Custom**: `*/15 * * * *` (cada 15 minutos). Si la app no acepta esa frecuencia, usa la más corta que ofrezca (cada 30 o 60 minutos). Con la oficina cerrada, cada turno se detiene en segundos.
6. Modo de permisos: el de por defecto. Los permisos que diste en la Parte B con «permitir siempre» ya cuentan.
7. **Create**. Luego pulsa **Run now** una vez y aprueba lo que pida con «permitir siempre».
8. **Settings → Desktop app → Keep computer awake**: activado.

Para que corra: el ordenador encendido (sin suspender), la app de Claude abierta y la ventana de Chrome del perfil ClipOid Agentes abierta. Si se salta un turno, la app hace uno de recuperación al volver.

## Parte D · Uso diario

1. Llegas a la oficina, abres Chrome (perfil **ClipOid Agentes**) y en el panel pulsas **Oficina cerrada → abrir**.
2. Cada 15 minutos el despachador mira si hay trabajo. Hugo busca solo (hasta las rondas por día de sus Parámetros) y lo que encuentra pasa directo a Iris. Tú solo revisas la **Bandeja**: el veredicto de Iris y, más adelante, las piezas de Lola, Coco y Max.
3. Al irte, pulsas **Oficina abierta → cerrar**, o simplemente cierras Chrome: el siguiente turno se detiene y la oficina queda «En pausa: abre Chrome». Lo que un agente tenía entre manos lo termina.

El botón de la oficina te avisa si algo no va: **Sin Chrome** (abre el perfil ClipOid Agentes) o **Sin turnos** (el PC está apagado, suspendido o la app de Claude cerrada).

## Instrucciones del despachador (solo si `/despachador` no funciona)

```text
Eres el despachador de ClipOid. Lee agentes/despachador.md y ejecuta un turno completo siguiendo esas instrucciones al pie de la letra. Usa scripts/sql.sh para hablar con la base. Para Hotmart y las demás plataformas usa Chrome (perfil ClipOid Agentes) solo para mirar: nunca inicies sesión, te afilies ni aceptes términos. No modifiques archivos del repositorio. Antes de empezar, actualiza la copia con: git pull --ff-only
```

## Si algo falla

| Síntoma                              | Qué hacer                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| «Falta SUPABASE_ACCESS_TOKEN»        | Repite A3 y cierra del todo la app de Claude antes de abrirla.                               |
| Error 401 al usar `scripts/sql.sh`   | El token caducó o se borró: crea uno nuevo (A3).                                             |
| Claude no ve Chrome                  | La extensión debe tener sesión con la misma cuenta de Claude; abre la ventana del perfil.    |
| Hotmart vuelve a «falta» en el panel | La sesión caducó: inicia sesión de nuevo en el perfil ClipOid Agentes y márcala conectada.   |
| La tarea programada no corrió        | El ordenador estaba suspendido o la app cerrada. Revisa _Scheduled → Despachador → History_. |
| El botón dice «Sin turnos»           | La tarea programada no está corriendo: mira la fila de arriba.                               |
| El botón dice «Sin Chrome»           | Abre la ventana de Chrome del perfil ClipOid Agentes; el siguiente turno retoma.             |
