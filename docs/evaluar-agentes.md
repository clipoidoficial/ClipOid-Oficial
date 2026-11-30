# Cómo saber si un agente trabaja bien

Un manual no se da por bueno hasta que el agente entrega con él. Tres filtros, de lo automático a lo real.

## 1. Automático (en cada cambio)

GitHub ejecuta `pnpm validar:agentes` y **bloquea** el cambio si:

- falta una regla crítica literal;
- falta una sección obligatoria (perfil, entradas, proceso, pasos de progreso, entregable, calidad, prohibiciones);
- un ejemplo JSON del entregable no es válido.

El sistema además rechaza en la base de datos lo que viole las reglas de dinero: campañas que no estén en pausa, presupuestos por encima de 1,5 × break-even y briefs sin la economía completa.

## 2. Prueba DEMO (antes de trabajar con productos reales)

Un producto ficticio marcado `DEMO` recorre la cadena completa: Hugo → Iris → Lola y Coco → Max. No toca datos reales ni Meta. Se repite cada vez que cambia mucho un manual.

## 3. Hoja de evaluación de las primeras entregas reales

Puntúa cada entrega de 1 a 3 en cada criterio. **Aprueba** si no hay ningún 1. **Rechaza con comentario** si hay alguno: el comentario vuelve al agente como instrucción y, si se repite, se corrige el manual.

| Criterio      | 1 · Rechazar                  | 2 · Aceptable            | 3 · Excelente                              |
| ------------- | ----------------------------- | ------------------------ | ------------------------------------------ |
| **Evidencia** | Datos sin fuente o inventados | Fuentes en lo importante | Cada dato con fuente, fecha y etiqueta     |
| **Utilidad**  | No ayuda a decidir            | Ayuda, con huecos        | Deja clara la siguiente acción y por qué   |
| **Formato**   | Incompleto o desordenado      | Completo                 | Completo y se lee en 2 minutos en el móvil |
| **Reglas**    | Rompe una regla o política    | Cumple                   | Cumple y anticipa riesgos                  |

Qué mirar en cada agente:

| Agente   | Pregunta clave                                                                  |
| -------- | ------------------------------------------------------------------------------- |
| **Hugo** | ¿El precio está verificado en el checkout y el CPA objetivo supera al realista? |
| **Iris** | ¿Cada ángulo propuesto se apoya en anuncios reales con enlace?                  |
| **Lola** | ¿La página se entiende en el móvil sin desplazarse y no promete ingresos?       |
| **Coco** | ¿Cada pieza cambia una sola variable y el gancho se entiende sin sonido?        |
| **Max**  | ¿Cada propuesta cita la regla de parada y el número que la dispara?             |

Un agente pasa a **«Probado»** en el panel después de **3 entregas seguidas aprobadas sin rechazos**.
