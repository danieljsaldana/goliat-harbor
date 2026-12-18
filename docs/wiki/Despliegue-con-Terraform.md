# Despliegue con Terraform

[Home](Home.md) · [English](Terraform.md)

Ejecuta estos pasos desde la raíz del repositorio o del paquete de Terraform. Solo necesitas Terraform para gestionar la infraestructura. Puedes aportar tu propio repositorio de GitHub para la web y una imagen Linux amd64 para los contenedores. La plantilla completa incluye Marea para probar los valores iniciales.

## 1. Validar sin credenciales

Instala la versión indicada en `.terraform-version`. La inicialización descarga el proveedor. Las pruebas utilizan recursos simulados. Ejecuta las comprobaciones en una copia limpia antes de configurar un backend remoto.

```sh
terraform fmt -check -recursive modules
terraform fmt -check -recursive stacks
terraform -chdir=stacks/shared init -backend=false -lockfile=readonly
terraform -chdir=stacks/shared validate
terraform -chdir=stacks/shared test
terraform -chdir=stacks/environment init -backend=false -lockfile=readonly
terraform -chdir=stacks/environment validate
TF_WORKSPACE=dev terraform -chdir=stacks/environment test
```

## 2. Configurar la instalación

```sh
umask 077
cp -n environments/common.auto.tfvars.example environments/common.auto.tfvars
```

Edita `environments/common.auto.tfvars`. Elige identificadores únicos para el proyecto y el registro, la región y `repository = "propietario/repositorio"`. La web de prueba está en `apps/marea`. Adapta `source_dir` e `image_name` a tu aplicación. Revisa las ramas y los rangos de red de los dos entornos. Autoriza la integración de DigitalOcean con GitHub únicamente para el repositorio elegido.

Lee [Seguridad y Doppler](Seguridad.md). En equipo, configura un backend con cifrado, control de acceso y bloqueo. Para una prueba individual, el backend local guarda el estado sensible en las carpetas de los stacks. Inyecta las credenciales de infraestructura desde tu gestor de secretos. Mantén las claves fuera de los tfvars.

## 3. Crear el registro compartido

```sh
terraform -chdir=stacks/shared init -lockfile=readonly
terraform -chdir=stacks/shared workspace select default
terraform -chdir=stacks/shared plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars \
  -out=shared.tfplan
terraform -chdir=stacks/shared show shared.tfplan
```

Revisa el nombre, el plan del registro y la región. Si ya existe un registro en tu cuenta, [revisa primero su propiedad](Configuracion.md). El siguiente comando crea recursos que pueden generar costes.

```sh
terraform -chdir=stacks/shared apply shared.tfplan
terraform -chdir=stacks/shared output -raw image_repository
```

## 4. Preparar un entorno

```sh
TARGET=dev
terraform -chdir=stacks/environment init -lockfile=readonly
terraform -chdir=stacks/environment workspace select -or-create "$TARGET"
terraform -chdir=stacks/environment plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars \
  -var-file="../../environments/$TARGET.tfvars" \
  -out="$TARGET.tfplan"
terraform -chdir=stacks/environment show "$TARGET.tfplan"
```

Comprueba el coste y cada recurso antes de aplicar. La primera fase incluye una web provisional, proyecto, VPC, PostgreSQL, Valkey, reglas de acceso y un Space privado. Las bases gestionadas ya generan costes en esta fase.

```sh
terraform -chdir=stacks/environment apply "$TARGET.tfplan"
terraform -chdir=stacks/environment output
```

## 5. Sincronizar los secretos y activar la versión

Conecta [Doppler](Seguridad.md) con la nueva aplicación. Publica una imagen probada en el destino de `image_repository` mediante tu pipeline o el [ejemplo de publicación](Operacion.md). Espera a que termine el despliegue iniciado por Doppler.

```sh
cp -n "environments/$TARGET.auto.tfvars.example" "environments/$TARGET.auto.tfvars"
```

Sustituye la etiqueta de ejemplo en el archivo nuevo por la que has publicado. Establece `bootstrap = false`. Si usas tu aplicación, adapta también `environments/workload.tfvars.example` dentro de ese archivo. Declara cada variable una sola vez.

```sh
terraform -chdir=stacks/environment workspace select "$TARGET"
terraform -chdir=stacks/environment plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars \
  -var-file="../../environments/$TARGET.tfvars" \
  -var-file="../../environments/$TARGET.auto.tfvars" \
  -out="$TARGET.tfplan"
terraform -chdir=stacks/environment show "$TARGET.tfplan"
```

Revisa la imagen, la rama de la web, la migración y las sondas. Cuando apruebes el cambio, aplica **el plan que acabas de revisar**.

```sh
terraform -chdir=stacks/environment apply "$TARGET.tfplan"
terraform -chdir=stacks/environment output
```

Comprueba el despliegue, `app_url` y `probe_paths`. Conserva el archivo de activación en las siguientes versiones. Actualiza la etiqueta y vuelve a planificar con los cuatro archivos del paso 5. Para Prod repite los pasos 4 y 5 con `TARGET=prod`, sus propios secretos y la imagen probada. Conserva el estado y elimina los planes antiguos cuando termines.
