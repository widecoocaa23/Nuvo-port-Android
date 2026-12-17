# Modificaciones recientes de Android

Actualizado: 17 de diciembre de 2026

## Refresco de géneros en Home

- Cada toque en el botón de refresco solicita una nueva lista de radio, en vez de reutilizar la lista obtenida al abrir Home.
- La búsqueda va rotando el tema semilla de la radio para ofrecer canciones distintas.
- Verificado en el dispositivo: los botones de **Rock Classics** y **Electronic** actualizaron sus canciones.

## Consistencia del tema

- El fondo difuminado derivado de la portada ahora conserva solo un matiz sutil, para que predomine el color del tema seleccionado.
- Se aplica una capa de color del tema en modo oscuro y claro.
- Los fondos personalizados elegidos en **Background** siguen siendo independientes.

## Verificación

- Pruebas de Home y géneros: **31 pasaron**.
- Pruebas del fondo y sincronización del tema: **12 pasaron**.
- TypeScript, Oxlint y Prettier: correctos.
- APK Android compilado e instalado en el dispositivo para comprobar los cambios.
