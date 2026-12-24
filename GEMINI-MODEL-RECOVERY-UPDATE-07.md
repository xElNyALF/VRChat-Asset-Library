# Gemini Model Catalogue & Quota Recovery — Update 07

## Objetivo

Corregir dos problemas de la configuración de Gemini:

1. El selector podía mostrar solo los modelos devueltos por `models.list`, aunque la Interactions API documentara otros modelos compatibles.
2. Los errores HTTP 429 se clasificaban de manera demasiado limitada y el proceso podía finalizar sin probar alternativas disponibles.

## Catálogo de modelos

El selector ahora combina dos fuentes, agrupadas visualmente:

- **Devueltos por tu API Key:** modelos que Google devolvió expresamente para la clave configurada mediante `GET /v1beta/models` y que exponen `generateContent`.
- **Compatibles con Interactions API — acceso por verificar:** modelos generales de texto/multimodales que Google documenta para Interactions, aunque no aparezcan en la respuesta de `models.list` de esa clave.

La lista integrada actual contiene los modelos generales documentados para este flujo: Gemini 4 Hydrogen, Neon, Carbon y Argon, además de Gemini 3.8 Flash, 3.7 Flash, 3.6 Flash, 3.5 Flash, 3.5 Flash-Lite, 3.1 Pro Preview y 3.1 Flash-Lite. Los modelos del segundo grupo se pueden seleccionar y probar; la aceptación final depende del acceso que tenga el proyecto/API Key.

La lista se carga automáticamente al abrir Configuración, incluso antes de que se guarde una API Key. Se puede actualizar manualmente. El selector no depende de pulsar primero «Probar conexión».

## Respaldo automático

Al analizar una publicación, la aplicación:

1. Intenta primero el modelo elegido por el usuario.
2. Si Google devuelve una cuota HTTP 429, un modelo no disponible, un error temporal 5xx o un fallo de red/timeout, intenta modelos alternativos.
3. Prioriza los modelos que `models.list` devolvió expresamente para la clave y después usa los modelos generales documentados para Interactions.
4. Puede probar hasta diez alternativas además del modelo seleccionado.
5. Conserva la preferencia del usuario; usar una alternativa no cambia permanentemente el modelo guardado.

Un límite de facturación o presupuesto identificado explícitamente como general del proyecto detiene el respaldo, porque cambiar de modelo no lo soluciona. Cuando el mensaje de Google no especifica el alcance, se prueban alternativas y se informa el resultado.

## Límite importante

Cambiar de modelo puede ayudar cuando la cuota está limitada por modelo, pero no evade límites compartidos del proyecto, límites de facturación ni falta de acceso a la API. Google documenta límites por proyecto y límites que pueden variar según el modelo. Por eso un respaldo puede probar otros modelos y aun así fallar si el límite afecta al proyecto completo.

## Pruebas de esta actualización

- Verificación sintáctica de los archivos TypeScript/TSX.
- Typecheck estricto aislado de `src/shared/gemini-interactions.ts`.
- Pruebas directas de los helpers de combinación del catálogo, clasificación de 429 y orden de respaldo.
- No se pudo ejecutar Vitest, el typecheck completo ni el build de Electron porque el directorio `node_modules` disponible está incompleto y no contiene los ejecutables/definiciones requeridos. No se verificó una llamada real usando la API Key del usuario.


## Referencias oficiales

- [Interactions API — modelos compatibles](https://docs.cloud.google.com/gemini/platform/models/capabilities/interactions)
- [Gemini API — Model resource y models.list](https://ai.google.dev/api/models)
- [Gemini platform — cuotas y límites](https://docs.cloud.google.com/gemini/platform/models/quotas)
