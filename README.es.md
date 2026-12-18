# Goliat Harbor

[English](README.md) · **Español**

Una plantilla de Terraform para DigitalOcean. Despliega una web estática, una API, procesos en segundo plano y tareas de despliegue en App Platform. Dev y Prod tienen entornos independientes y comparten un registro de contenedores.

![Goliat observa los buques portacontenedores desde el muelle](site/assets/harbor.webp)

**Marea** es la aplicación de ejemplo. Solicita un informe mensual de tráfico portuario, deja que un worker prepare el CSV y descárgalo. PostgreSQL registra las solicitudes, Valkey guarda los resultados en caché y un Space privado almacena los archivos. Los datos del puerto son ficticios.

[Daniel J. Saldaña](https://danieljsaldana.dev/) · [PolyForm Noncommercial 1.0.0](LICENSE) · [Aviso](NOTICE)
