# Cómo contribuir

[English](CONTRIBUTING.md)

Crea una rama desde main. Ejecuta `./harbor check` y `git diff --check`. Revisa ambos idiomas e indica cómo reproducir el resultado con datos ficticios.

Para cambios en los contenedores ejecuta la prueba de Compose que describe [Marea](apps/marea/README.md). Si modificas infraestructura añade una prueba con el proveedor simulado en el stack correspondiente, actualiza ambos idiomas de la wiki y comprueba los nombres de las variables. Abre una pull request sin credenciales ni planes. Se aplica la [licencia del proyecto](LICENSE).
