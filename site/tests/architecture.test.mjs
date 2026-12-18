import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, statSync } from 'node:fs';
import { Script } from 'node:vm';
import '../assets/model.js';
import '../assets/topology.js';

const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const html = read('site/index.html');
const { topology } = globalThis.harbor;
const scopes = ['both', 'dev', 'prod'];
const views = ['overview', 'network', 'app', 'release'];

test('the detailed diagram has linked, localized nodes in each perspective and scope', () => {
  for (const file of ['picker', 'diagram', 'topology', 'motion']) new Script(read('site/assets/' + file + '.js'));
  for (const view of views) {
    assert.ok(html.includes('value="' + view + '"'));
    for (const scope of scopes) {
      assert.ok(html.includes('data-scope="' + scope + '"'));
      for (const language of ['en', 'es']) {
        const { nodes, areas, edges, width, height } = topology(view, scope, language);
        const ids = new Set(nodes.map(n => n.id));
        assert.equal(nodes.length, ids.size);
        assert.ok(nodes.length >= 5);
        assert.equal(areas.filter(a => a.kind !== 'vpc').length, scope === 'both' ? 2 : 1);
        for (const n of nodes) {
          assert.ok(n.title && n.description && n.access);
          assert.ok(n.env === 'shared' || scope === 'both' || scope === n.env);
          assert.ok(html.includes('id="' + n.icon + '"'));
          assert.ok(statSync(new URL(n.source, root)).isDirectory());
          assert.ok(n.x >= 0 && n.x + n.w <= width && n.y >= 0 && n.y + n.h <= height, n.id);
          assert.ok(edges.some(e => e.to === n.id || e.from === n.id), n.id);
          for (const other of nodes) {
            if (n === other) continue;
            assert.ok(n.x + n.w <= other.x || other.x + other.w <= n.x ||
              n.y + n.h <= other.y || other.y + other.h <= n.y, view + ': ' + n.id + ' / ' + other.id);
          }
        }
        for (const edge of edges) {
          assert.ok(Number.isInteger(edge.step) && edge.step >= 0, view + ': ' + edge.from);
          assert.ok(ids.has(edge.from) && ids.has(edge.to) && !edge.path.includes('NaN'));
          const [a, b] = [edge.from, edge.to].map(id => id.split('-')[0]);
          assert.ok(a === b || a === 'shared');
        }
      }
    }
  }
});

test('animated stages follow the routes and separate shared data paths', () => {
  for (const view of views) {
    const { edges } = topology(view, 'both', 'es');
    const seen = new Map();
    for (const edge of edges) {
      // Uptime probes the ready app after rollout, not before deployment.
      if (view !== 'release' || !edge.from.endsWith('-uptime')) {
        for (const next of edges.filter(other => other.from === edge.to)) {
          assert.ok(edge.step < next.step, edge.from + ' before ' + next.from);
        }
      }
      const route = [edge.from, edge.to].join('/').replace(/(?:dev|prod)-/g, '');
      if (seen.has(route)) assert.equal(edge.step, seen.get(route));
      seen.set(route, edge.step);
    }
    if (view === 'overview') {
      assert.equal(new Set(['api', 'worker', 'jobs'].map(key => seen.get(key + '/database'))).size, 3);
    }
    if (view === 'release') {
      assert.ok(seen.get('uptime/platform') > seen.get('platform/maintenance'));
      assert.ok(globalThis.harbor.maps.release.links.some(([from, to]) => from === 5 && to === 2));
    }
  }
});

test('each VPC contains the managed databases, while Spaces stays outside', () => {
  for (const view of ['overview', 'network']) {
    const { nodes, areas } = topology(view, 'both', 'es');
    const networks = areas.filter(area => area.kind === 'vpc');
    for (const [index, env] of ['dev', 'prod'].entries()) {
      const area = networks[index];
      assert.ok(read('environments/' + env + '.tfvars').includes(area.note));
      for (const key of ['database', 'cache', 'bucket']) {
        const node = nodes.find(n => n.id === env + '-' + key);
        const inside = node.x > area.x && node.y > area.y &&
          node.x + node.w < area.x + area.w && node.y + node.h < area.y + area.h;
        assert.equal(inside, key !== 'bucket');
      }
    }
  }
});

test('architecture preview, referral links and funding destinations are complete', () => {
  const svg = read('site/assets/architecture.svg');
  for (const node of topology('overview', 'both', 'es').nodes) assert.ok(svg.includes(node.title));
  for (const [, ref] of svg.matchAll(/href="#([^"]+)"/g)) assert.ok(svg.includes('id="' + ref + '"'));
  assert.doesNotMatch(svg, /<script|<animate|data-flow-layer|(?:href|src)="https?:/);
  const badge = read('site/assets/digitalocean-badge.svg');
  assert.match(badge, /viewBox="0 0 200 65"/);
  assert.doesNotMatch(badge, /<script|<foreignObject|<image|(?:href|src)="https?:/i);
  assert.match(html, /srcset="assets\/digitalocean-badge\.svg 1x"/);
  assert.match(html, /refcode=79a1c965880f&amp;utm_campaign=Referral_Invite&amp;utm_medium=Referral_Program&amp;utm_source=badge/);
  assert.match(html, /data-en="Referral links">Enlaces de referido</);
  const doppler = html.match(/<a [^>]*href="https:\/\/doppler\.com\/join\?invite=6800CCBF"[^>]*>[\s\S]*?<\/a>/)?.[0];
  assert.ok(doppler);
  assert.match(doppler, /target="_blank" rel="sponsored noopener noreferrer"/);
  assert.match(doppler, /src="assets\/doppler\.svg"/);
  assert.doesNotMatch(read('site/assets/doppler.svg'), /<script|<foreignObject|<image|(?:href|src)="https?:/i);
  assert.match(read('.github/FUNDING.yml'), /github: \[danieljsaldana\]/);
  const sponsor = html.match(/<a\s+[^>]*\bclass="sponsor"[^>]*>/)?.[0];
  assert.equal(sponsor?.match(/\shref="([^"]+)"/)?.[1], 'https://github.com/sponsors/danieljsaldana');
  assert.equal(html.match(/data-star-count/g).length, 2);
});

test('small screens stack both complete lanes and retain each connection', () => {
  for (const view of views) {
    const wide = topology(view, 'both', 'es');
    const small = topology(view, 'both', 'es', true);
    assert.equal(small.width, topology(view, 'dev', 'es').width);
    assert.ok(small.height > wide.height);
    const [dev, prod] = small.areas.filter(area => area.kind !== 'vpc');
    assert.ok(dev.y + dev.h < prod.y);
    assert.deepEqual(small.nodes.map(n => n.id), wide.nodes.map(n => n.id));
    assert.deepEqual(small.edges.map(e => [e.from, e.to]), wide.edges.map(e => [e.from, e.to]));
    for (const node of small.nodes) {
      const area = node.env === 'dev' ? dev : prod;
      if (node.env === 'shared') continue;
      assert.ok(node.x >= area.x && node.x + node.w <= area.x + area.w, node.id);
      assert.ok(node.y >= area.y && node.y + node.h <= area.y + area.h, node.id);
    }
    for (const edge of small.edges) {
      assert.doesNotMatch(edge.path, /undefined|NaN/);
      const target = small.nodes.find(n => n.id === edge.to);
      const source = small.nodes.find(n => n.id === edge.from);
      if (edge.path.includes('V')) {
        const bottom = source.y > target.y;
        assert.ok(edge.path.endsWith('V' + (target.y + (bottom ? target.h : 0))), edge.path);
      } else assert.ok(edge.path.includes(' ' + (target.y + target.h / 2) + 'H'));
    }
  }
});
