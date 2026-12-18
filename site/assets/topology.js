// The same graph supplies the inline view, the wide view and the offline SVG.
(() => {
  const { maps } = globalThis.harbor;
  const [web, api, worker, cache, database, bucket] = maps.app.nodes;
  const [registry, migration, platform, secrets, maintenance, probes] = maps.release.nodes;
  const resource = (icon, title, description, source) => ({ icon, title, description, source });

  function topology(view, scope, language, compact = false) {
    const t = (es, en) => language === 'en' ? en : es;
    const pair = values => t(...values);
    const targets = scope === 'both' ? ['dev', 'prod'] : [scope];
    const stacked = compact && targets.length === 2;
    const shared = view === 'overview' || view === 'release';
    const offset = stacked ? (shared ? 506 : 576) : 0;
    const width = stacked ? 488 : targets.length * 472 + 16;
    const nodes = [], areas = [], edges = [];
    const items = {
      registry, web, api, worker, cache, database, bucket, migration, platform, secrets, maintenance,
      github: resource('branch', ['GitHub', 'GitHub'], [
        'App Platform compila la web desde la rama y el directorio configurados. La web y la imagen se actualizan por separado.',
        'App Platform builds the site from the configured branch and folder. Site and image versions are independent.'
      ], 'modules/workload'),
      jobs: resource('clock', ['Trabajos', 'Jobs'], [
        'La migración se ejecuta antes de activar la versión. El trabajo de mantenimiento se ejecuta después. Puedes desactivar cada uno por separado.',
        'The migration runs before activation. Maintenance runs after deployment. Each job can be disabled independently.'
      ], 'modules/workload'),
      uptime: { ...probes, title: ['Uptime', 'Uptime'] },
      client: resource('globe', ['Navegador', 'Browser'], [
        'El navegador carga los archivos de la web y llama a la API en el mismo origen.',
        'The browser loads the static site and calls the API on the same origin.'
      ], 'modules/workload'),
      ingress: resource('network', ['Entrada HTTPS', 'HTTPS ingress'], [
        'Las rutas de entrada de App Platform distinguen la web de la API. Ajusta el prefijo y las sondas para tu aplicación.',
        'App Platform ingress routes distinguish website and API traffic. Adapt the API prefix and probes to your application.'
      ], 'modules/workload'),
      firewall: resource('shield', ['Cortafuegos', 'Firewall'], [
        'Las reglas de los clústeres permiten inicialmente el rango privado del entorno. Puedes limitarlas a las IP de salida privadas de la aplicación.',
        'Cluster rules initially allow the private network range of this environment. Narrow access to the private egress IPs of the application.'
      ], 'modules/storage'),
      bootstrap: resource('tf', ['Preparación', 'Bootstrap'], [
        'El primer despliegue crea una página provisional y los servicios de datos. Estos recursos ya pueden generar costes.',
        'The first deployment creates a temporary page and the data services. These resources may already incur charges.'
      ], 'stacks/environment'),
      reports: resource('ship', ['Informe de Marea', 'Marea report'], [
        'Marea recibe el mes, registra una solicitud y devuelve el CSV cuando el worker termina de generarlo.',
        'Marea receives a month, queues a request and returns the CSV once the worker finishes generating it.'
      ], 'apps/marea'),
      queue: resource('db', ['PostgreSQL', 'PostgreSQL'], [
        'La propia base de datos conserva las solicitudes y el estado de cada informe. El worker toma de aquí el siguiente trabajo.',
        'The database holds requests and the status of each report. The worker claims its next job here.'
      ], 'apps/marea')
    };
    function add(env, key, x, y, w, h, subtitle, access, vertical = false) {
      const item = items[key];
      const node = {
        key, id: env + '-' + key, env, x, y, w, h, vertical, subtitle, access,
        title: pair(item.title), description: pair(item.description), icon: item.icon, source: item.source
      };
      nodes.push(node);
      return node;
    }
    const root = shared && add('shared', 'registry', width / 2 - 150, 16, 300, 64,
      t('Imágenes compartidas · DOCR', 'Shared images · DOCR'),
      t('Una etiqueta de imagen por entorno. Los secretos y los datos permanecen separados.',
        'One image tag per environment. Secrets and data stay separate.'));
    if (shared) root.title = 'Container Registry';

    // Routes end at the edges of the cards. Offsets keep branches distinct.
    function down(a, b, type, split, start = 0, end = 0) {
      const x = a.x + a.w / 2 + start, dx = b.x + b.w / 2 + end;
      const y = a.y + a.h;
      const shift = b.env === 'prod' ? offset : 0;
      const junction = split + shift;
      // The registry reaches the lower lane around the outside of the upper one.
      let path = 'M' + x + ' ' + y;
      if (shift && a === root) path += 'V' + split + 'H8V' + junction + 'H' + dx;
      else if (x !== dx) path += 'V' + junction + 'H' + dx;
      path += 'V' + b.y;
      edges.push({ from: a.id, to: b.id, type, path });
    }
    function across(a, b, type) {
      const forward = b.x > a.x;
      const path = 'M' + (forward ? a.x + a.w : a.x) + ' ' + (a.y + a.h / 2) + 'H' + (forward ? b.x : b.x + b.w);
      edges.push({ from: a.id, to: b.id, type, path });
    }

    targets.forEach((env, index) => {
      const left = (stacked ? 0 : index * 472) + 16;
      const dy = index * offset;
      const prod = env === 'prod';
      const range = prod ? '10.43.0.0/20' : '10.42.0.0/20';
      const replicas = prod ? '2' : '1';
      const lane = (key, x, y, w, sub, access, vertical = false) =>
        add(env, key, x + left, y + dy, w, vertical ? 78 : 64, sub, access, vertical);
      const area = (x, y, w, h, label, note, kind) =>
        areas.push({ x: x + left, y: y + dy, w, h, label, note, kind });
      const top = shared ? 114 : 16;
      area(0, top, 456, 574 - top, prod ? t('PROD · Producción', 'PROD · Production') : t('DEV · Desarrollo', 'DEV · Development'),
        'fra1', env);
      const internal = t('Conexión privada por la VPC ', 'Private connection via VPC ') + range + '.';
      const s3 = t('Acceso S3 autenticado a un bucket privado, fuera de la VPC.', 'Authenticated S3 access to a private bucket outside the VPC.');
      const privateJob = t('Proceso interno sin ruta HTTP pública.', 'Internal process with no public HTTP route.');
      const appAccess = t('HTTPS público para la web y la API. Conexión a la VPC del entorno.', 'Public HTTPS for website and API. Attached to the environment VPC.');
      const source = t('Rama de GitHub por entorno. Compilación desde source_dir.', 'A GitHub branch per environment. Built from source_dir.');
      const keys = t('Configuración independiente por entorno. Sincronización a nivel de aplicación.', 'Separate configuration per environment. Secrets sync at app level.');
      const check = t('Comprobación HTTPS opcional de /api/readyz desde fuera del entorno.', 'Optional external HTTPS check at /api/readyz.');
      function storage() {
        area(15, view === 'network' ? 423 : 406, 287, view === 'network' ? 141 : 158, 'VPC', range, 'vpc');
        const pg = lane('database', 25, 452, 130, prod ? t('2 nodos', '2 nodes') : t('1 nodo', '1 node'), internal, true);
        const kv = lane('cache', 165, 452, 126, t('1 nodo', '1 node'), internal, true);
        const files = lane('bucket', 320, 452, 120, t('S3 privado', 'Private S3'), s3, true);
        return { pg, kv, files };
      }
      if (view === 'overview') {
        const gh = lane('github', 16, 170, 95, '', source, true);
        const app = lane('platform', 132, 177, 192, 'HTTPS · / · /api', appAccess);
        const doppler = lane('secrets', 345, 170, 95, '', keys, true);
        down(root, app, 'delivery', 97);
        across(gh, app, 'delivery');
        across(doppler, app, 'delivery');
        const site = lane('web', 16, 286, 97, '', 'HTTPS · /', true);
        site.title = 'Web';
        const service = lane('api', 125, 286, 97, '×' + replicas + ' · 8080', 'HTTPS · /api', true);
        const process = lane('worker', 234, 286, 97, '', privateJob, true);
        site.subtitle = t('Estática', 'Static');
        const jobs = lane('jobs', 343, 286, 97, '', 'PRE_DEPLOY · POST_DEPLOY', true);
        [site, service, process, jobs].forEach((n, i) => down(app, n, i < 2 ? 'traffic' : 'delivery', 267, (i - 1.5) * 32));
        const { pg, kv, files } = storage();
        for (const n of [service, process, jobs]) {
          down(n, pg, 'private', 384);
          down(n, files, 'private', 384);
        }
        down(service, kv, 'private', 384);
      }
      if (view === 'network') {
        const browser = lane('client', 16, 68, 200, 'HTTPS', appAccess);
        const uptime = lane('uptime', 240, 68, 200, '/api/readyz', check);
        const ingress = lane('ingress', 112, 165, 232, 'App Platform', appAccess);
        const site = lane('web', 16, 259, 163, '/', 'HTTPS · /');
        const service = lane('api', 205, 259, 235, '/api · TCP 8080', appAccess);
        const firewall = lane('firewall', 42, 349, 194, range, internal);
        const { pg, kv, files } = storage();
        down(browser, ingress, 'traffic', 147, 0, -52);
        down(uptime, ingress, 'traffic', 147, 0, 52);
        down(ingress, site, 'traffic', 244, -48);
        down(ingress, service, 'traffic', 244, 48);
        down(service, firewall, 'private', 335, -50);
        down(service, files, 'private', 335, 57);
        down(firewall, pg, 'private', 431, -49);
        down(firewall, kv, 'private', 431, 30);
      }
      if (view === 'app') {
        const request = lane('reports', 90, 69, 276, 'POST /api/reports', t('Solicitud mensual desde la web de ejemplo.', 'A monthly request from the sample site.'));
        const service = lane('api', 90, 174, 276, 'GET /api/reports/2026-06.csv', appAccess);
        const queue = lane('queue', 16, 287, 207, t('Cola de informes', 'Report queue'), internal);
        const kv = lane('cache', 246, 287, 194, t('Caché del CSV', 'CSV cache'), internal);
        const process = lane('worker', 16, 459, 207, t('Generación CSV', 'CSV generation'), privateJob);
        const files = lane('bucket', 246, 459, 194, t('Informes', 'Reports'), s3);
        down(request, service, 'traffic');
        down(service, queue, 'private', 262, -60);
        down(service, kv, 'private', 262, 60);
        down(queue, process, 'private');
        across(process, files, 'private');
        edges.push({ from: service.id, to: files.id, type: 'private',
          path: 'M' + (left + 228) + ' ' + (dy + 238) + 'V' + (dy + 396) + 'H' + (left + 343) + 'V' + (dy + 459) });
      }
      if (view === 'release') {
        const prepare = lane('bootstrap', 16, 166, 157, 'Terraform', internal);
        const doppler = lane('secrets', 288, 166, 152, t('Secretos', 'Secrets'), keys);
        const migrate = lane('migration', 126, 263, 204, 'PRE_DEPLOY', privateJob);
        const gh = lane('github', 16, 355, 117, '', source);
        const app = lane('platform', 154, 355, 204, t('Web, API y worker', 'Web, API and worker'), appAccess);
        const job = lane('maintenance', 16, 477, 208, 'POST_DEPLOY', privateJob);
        const uptime = lane('uptime', 246, 477, 194, '/api/readyz', check);
        down(root, migrate, 'delivery', 97);
        down(prepare, migrate, 'delivery', 246, 0, -60);
        down(doppler, migrate, 'delivery', 246, 0, 60);
        down(migrate, app, 'delivery', 340, 0, -28);
        across(gh, app, 'delivery');
        down(app, job, 'delivery', 449, -40);
        // The external probe requests readiness from the running app.
        edges.push({ from: uptime.id, to: app.id, type: 'traffic',
          path: 'M' + (uptime.x + uptime.w / 2) + ' ' + uptime.y + 'V' + (dy + 449) +
            'H' + (app.x + app.w / 2 + 40) + 'V' + (app.y + app.h) });
      }
    });
    // Keep parallel environments in sync. In overview, the API, worker
    // and jobs share a data bus, so show one source at a time.
    const steps = {
      overview: { registry: 0, github: 0, secrets: 0, platform: 1, api: 2, worker: 3, jobs: 4 },
      network: { client: 0, uptime: 0, ingress: 1, api: 2, firewall: 3 },
      app: { reports: 0, api: 1, queue: 2, worker: 3 },
      release: { registry: 0, secrets: 0, bootstrap: 0, migration: 1, github: 1, platform: 2, uptime: 3 }
    }[view];
    for (const edge of edges) edge.step = steps[edge.from.split('-')[1]];
    return { width, height: 592 + offset, stacked, nodes, edges, areas };
  }
  globalThis.harbor.topology = topology;
})();
