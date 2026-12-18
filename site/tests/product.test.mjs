import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, statSync } from 'node:fs';
import { Script } from 'node:vm';
import { demoReports } from '../../apps/marea/src/reports.mjs';
import '../assets/model.js';

const root = new URL('../../', import.meta.url);
const file = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const { environments, excerpts, invalidField, maps, setup, stages, rows, csv, tfvars, regions } = globalThis.harbor;
const html = file('index.html');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id);

function translations(pair) {
  assert.equal(pair.length, 2);
  for (const value of pair) assert.ok(value.trim().length);
}

test('standalone page resolves its own icons, anchors, fonts, scripts and images', () => {
  assert.equal(new Set(ids).size, ids.length);
  for (const [, target] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (target.startsWith('#')) assert.ok(ids.includes(target.slice(1)), target);
    else if (!target.startsWith('https://')) {
      assert.match(target, /^assets\//);
      assert.ok(statSync(new URL('../' + target, import.meta.url)).isFile());
    }
  }
  for (const [, font] of file('assets/site.css').matchAll(/url\("([^"]+)"\)/g)) {
    assert.ok(statSync(new URL('../assets/' + font, import.meta.url)).isFile());
  }
  for (const script of ['model.js', 'site.js']) new Script(file('assets/' + script));
  assert.match(html, /data-language="es"/);
  assert.match(html, /data-language="en"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/);
});

test('the Goliat project cards link to each product site and have bilingual descriptions', () => {
  const section = html.split('<div class="related">')[1].split('</section>')[0];
  const cards = [...section.matchAll(/<a [^>]*href="([^"]+)">([\s\S]*?)<\/a>/g)];
  const projects = [
    ['goliat-forge', 'Goliat Forge'],
    ['goliat-nexus', 'Goliat Nexus'],
    ['goliat-cloud-inventory', 'Goliat Cloud Inventory']
  ];
  for (const [slug, name] of projects) {
    const matches = cards.filter(([, href]) => href === 'https://danieljsaldana.github.io/' + slug + '/');
    assert.equal(matches.length, 1, slug);
    const content = matches[0][2];
    assert.ok(content.includes('<strong>' + name + '</strong>'));
    assert.match(content, /<small data-en="[^"]+">[^<]+<\/small>/);
  }
});

test('the platform overview uses the project networks and sizing defaults', () => {
  const defaults = readFileSync(new URL('stacks/environment/variables.tf', root), 'utf8');
  assert.match(html, /data-map="platform"/);
  for (const [key, env] of Object.entries(environments)) {
    translations(env.title);
    translations(env.kind);
    translations(env.description);
    const lane = html.split('data-env="' + key + '"')[1]?.split('</button>')[0];
    assert.ok(lane);
    const path = env.source.replace(/^(tree|blob)\/main\//, '');
    assert.ok(statSync(new URL(path, root)));
    if (key === 'shared') continue;
    const vars = readFileSync(new URL(path, root), 'utf8');
    const size = field => vars.match(new RegExp(field + '\\s*=\\s*(\\d+)'))?.[1] ??
      defaults.match(new RegExp(field + '\\s*=\\s*optional\\(number, (\\d+)\\)'))[1];
    assert.ok(lane.includes(vars.match(/cidr\s*=\s*"([^"]+)"/)[1]));
    assert.ok(lane.includes('API ×' + size('api_instances')));
    assert.ok(lane.includes(size('postgres_nodes') + ' nodo'));
  }
});

test('each module opens an offline excerpt matching its Terraform file', () => {
  const modules = [...html.matchAll(/data-excerpt="(\w+)"/g)].map(([, key]) => key);
  assert.deepEqual(modules.sort(), ['dev', 'monitoring', 'network', 'prod', 'registry', 'storage', 'workload']);
  const normalize = code => code.replace(/^[ \t]+/gm, '').replaceAll('\r', '');
  for (const key of modules) {
    const { path, code } = excerpts[key];
    assert.ok(code.trim().length > 50);
    const source = readFileSync(new URL(path, root), 'utf8');
    if (key === 'dev' || key === 'prod') assert.equal(code + '\n', source, path);
    else assert.ok(normalize(source).includes(normalize(code)), path);
  }
  for (const [, path] of html.matchAll(/(?:wiki\/|data-path=")([\w-]+)"/g)) {
    assert.ok(statSync(new URL('docs/wiki/' + path + '.md', root)).isFile());
  }
});

test('the local configurator identifies the invalid field before enabling download', () => {
  assert.ok(html.includes('download="common.auto.tfvars"'));
  assert.equal(invalidField('demo', 'fra1', 'user/project'), null);
  assert.equal(invalidField('bad-', 'fra1', 'user/project'), 'project');
  assert.equal(invalidField('demo', 'n/a', 'user/project'), 'region');
  assert.equal(invalidField('demo', 'fra1', 'user/..'), 'repository');
});

test('both architecture maps connect every node and point to real source directories', () => {
  for (const [view, { nodes, links, start }] of Object.entries(maps)) {
    assert.ok(html.includes('data-map="' + view + '"'));
    assert.ok(nodes[start]);
    for (const node of nodes) {
      translations(node.title);
      translations(node.kind);
      translations(node.description);
      assert.ok(ids.includes(node.icon), node.icon);
      assert.ok(statSync(new URL(node.source, root)).isDirectory());
    }
    const seen = new Set([start]);
    for (let i = 0; i < nodes.length; i++) {
      for (const [a, b] of links) {
        assert.ok(nodes[a] && nodes[b] && a !== b);
        if (seen.has(a) || seen.has(b)) seen.add(a).add(b);
      }
    }
    assert.equal(seen.size, nodes.length);
  }
  assert.ok(maps.release.nodes.some(node => node.contract.includes('PRE_DEPLOY')));
  assert.ok(maps.release.nodes.some(node => node.contract.includes('POST_DEPLOY')));
});

test('June CSV download matches the example worker byte for byte', async () => {
  const service = demoReports();
  const month = '2026-06';
  assert.equal(await service.enqueue(month), 'queued');
  assert.equal(await service.process(), true);
  assert.equal(await service.download(month), csv);
  const report = (await service.list()).find(item => item.month === month);
  assert.equal(report.status, 'ready');
  assert.equal(report.calls, rows.reduce((sum, row) => sum + row[1], 0));
  assert.equal(report.tonnes, rows.reduce((sum, row) => sum + row[2], 0));
  for (const { text, action } of stages) {
    translations(text);
    if (action) translations(action);
  }
});

test('the interactive HCL covers every region and rejects malformed inputs', () => {
  for (const region of regions) {
    const hcl = tfvars('port-app', region, 'sample/project');
    assert.ok(html.includes('<option>' + region + '</option>'));
    assert.ok(hcl.includes('region        = "' + region + '"'));
    assert.ok(hcl.includes('registry_name = "port-app-registry"'));
    assert.ok(hcl.includes('repository    = "sample/project"'));
  }
  assert.equal(tfvars('port-app', 'fra1', 'user/' + '$' + '{module.x}'), null);
  assert.equal(tfvars('port-app', 'fra1', 'user/..'), null);
  assert.equal(tfvars('port-app', 'unknown', 'sample/project'), null);
  assert.equal(tfvars('a"', 'fra1', 'sample/project'), null);
  assert.ok(html.includes(tfvars('harbor-demo', 'fra1', 'example-owner/example-project')));
});

test('native Terraform examples stop at reviewing the plan and match both root paths', () => {
  assert.ok(html.indexOf('id="start"') < html.indexOf('id="example"'));
  assert.ok(html.includes('/generate"'));
  assert.ok(html.includes('/actions/workflows/ci.yml'));
  for (const [step, { command, hint }] of Object.entries(setup)) {
    assert.ok(html.includes('data-step="' + step + '"'));
    translations(hint);
    if (step === 'config') continue;
    const directory = step === 'shared' ? 'stacks/shared' : 'stacks/environment';
    assert.ok(command.includes('terraform -chdir=' + directory + ' plan'));
    assert.ok(command.includes('terraform -chdir=' + directory + ' show'));
    assert.ok(!command.includes('./harbor'));
    assert.doesNotMatch(command, /\b(apply|destroy)\b/);
    for (const [, path] of command.matchAll(/-var-file=(\S+)/g)) {
      if (!path.endsWith('.auto.tfvars')) {
        assert.ok(statSync(new URL(directory + '/' + path, root)).isFile());
      }
    }
  }
  assert.ok(setup.dev.command.includes('workspace select -or-create dev'));
});
