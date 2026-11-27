/**
 * Kiểm tra quy tắc phụ thuộc giữa các tầng (chạy: npm run lint:arch).
 * Thất bại → exit code 1 để CI chặn merge. Quy tắc mô tả ở docs/ARCHITECTURE.md.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(process.cwd(), 'src');
const files: string[] = [];
(function walk(d: string) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(f)) files.push(p);
  }
})(ROOT);

type Info = { area: 'module' | 'shared' | 'app' | 'other'; module?: string; layer?: string; client: boolean; test: boolean };

function info(file: string, src?: string): Info {
  const rel = relative(ROOT, file).split('\\').join('/');
  const client = !!src && /^\s*['"]use client['"]/.test(src);
  const test = /\.test\.tsx?$/.test(rel);
  const m = rel.match(/^modules\/([^/]+)\/(domain|application|infrastructure|ui)?/);
  if (m) {
    const tail = rel.split('/').slice(2).join('/').replace(/\.tsx?$/, '');
    const layer = m[2] ?? (tail === '' || tail === 'index' ? 'index' : tail === 'actions' ? 'actions' : 'other');
    return { area: 'module', module: m[1], layer, client, test };
  }
  if (rel.startsWith('shared/')) return { area: 'shared', layer: rel.split('/')[1], client, test };
  if (rel.startsWith('app/')) return { area: 'app', client, test };
  return { area: 'other', client, test };
}

function targetPath(spec: string, from: string): string | null {
  if (spec.startsWith('@/')) return join(ROOT, spec.slice(2));
  if (spec.startsWith('.')) return resolve(dirname(from), spec);
  return null; // package npm
}

const SERVER_PKGS = /^(next\/(headers|cache|server)|drizzle-orm|@libsql\/client|pg$|@electric-sql\/pglite|server-only|bcryptjs|jose|qrcode)/;
const FRAMEWORK = /^(next(\/|$)|react(\/|$)|react-dom|next-intl|drizzle-orm|@libsql\/client|pg$|@electric-sql|server-only|bcryptjs|jose|qrcode)/;

const errors: string[] = [];
const fail = (file: string, spec: string, why: string) => errors.push(`✗ ${relative(process.cwd(), file)}\n    import "${spec}"\n    → ${why}`);

for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const me = info(file, src);
  const specs = [...src.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g)].map((m) => m[1] ?? m[2] ?? m[3]);

  for (const spec of specs) {
    const tp = targetPath(spec, file);
    const isPkg = tp === null;
    const t = tp ? info(tp) : null;
    const tRel = tp ? relative(ROOT, tp).split('\\').join('/') : '';

    // 1. Domain: thuần – không framework, không DB, không tầng khác, chỉ domain (của mình hoặc module khác) + shared/lib
    if (me.area === 'module' && me.layer === 'domain') {
      if (isPkg && FRAMEWORK.test(spec)) fail(file, spec, 'domain phải thuần: không phụ thuộc framework/DB');
      if (t?.area === 'module' && t.layer !== 'domain') fail(file, spec, 'domain chỉ được import domain');
      if (t?.area === 'shared' && t.layer !== 'lib') fail(file, spec, 'domain chỉ được dùng shared/lib (thuần)');
      if (t?.area === 'app') fail(file, spec, 'domain không được biết tầng trình bày');
    }
    // 2. Application: chỉ domain + ports của mình; không DB, không Next, không infrastructure
    if (me.area === 'module' && me.layer === 'application') {
      if (isPkg && FRAMEWORK.test(spec)) fail(file, spec, 'application không phụ thuộc framework/DB – dùng port');
      if (t?.area === 'module' && t.module === me.module && !['domain', 'application'].includes(t.layer!)) fail(file, spec, 'application không được import infrastructure/ui/index');
      if (t?.area === 'module' && t.module !== me.module && t.layer !== 'domain') fail(file, spec, 'application chỉ được dùng domain của module khác (qua port)');
      if (t?.area === 'shared' && t.layer !== 'lib') fail(file, spec, 'application chỉ được dùng shared/lib');
      if (t?.area === 'app') fail(file, spec, 'application không được biết tầng trình bày');
    }
    // 3. Infrastructure: không ui, không module khác (trừ domain)
    if (me.area === 'module' && me.layer === 'infrastructure') {
      if (t?.area === 'module' && t.module === me.module && ['ui', 'index', 'actions'].includes(t.layer!)) fail(file, spec, 'infrastructure không được import ui/index/actions');
      if (t?.area === 'module' && t.module !== me.module && t.layer !== 'domain') fail(file, spec, 'infrastructure không được chạm vào module khác (trừ domain)');
      if (t?.area === 'app') fail(file, spec, 'infrastructure không được biết tầng trình bày');
    }
    // 4. Ranh giới module: từ ngoài chỉ được vào cửa công khai (index, actions, ui/*, domain/*)
    if (t?.area === 'module' && (me.area !== 'module' || me.module !== t.module)) {
      if (!['index', 'actions', 'ui', 'domain'].includes(t.layer!)) fail(file, spec, `chỉ được import "@/modules/${t.module}" (index), actions, ui/* hoặc domain/* – không đụng vào ${t.layer}`);
    }
    // 5. shared không được phụ thuộc modules hay app
    if (me.area === 'shared' && (t?.area === 'module' || t?.area === 'app')) fail(file, spec, 'shared là tầng nền, không được phụ thuộc modules/app');
    // 6. Component client không được kéo code máy chủ (DB, cấu hình bí mật, composition root)
    if (me.client) {
      if (isPkg && SERVER_PKGS.test(spec)) fail(file, spec, 'client component không được import thư viện máy chủ');
      if (t?.area === 'shared' && ['db', 'config', 'infrastructure'].includes(t.layer!)) fail(file, spec, 'client component không được import DB/cấu hình/hạ tầng');
      if (t?.area === 'module' && ['index', 'infrastructure', 'application'].includes(t.layer!)) fail(file, spec, 'client component chỉ được dùng actions/ui/domain');
    }
    // 7. Tầng trình bày không truy cập DB trực tiếp
    if (me.area === 'app' && (tRel.startsWith('shared/db') || spec === 'drizzle-orm')) fail(file, spec, 'trang/route phải gọi service của module, không truy vấn DB trực tiếp');
  }
}

if (errors.length) {
  console.error(`Kiểm tra kiến trúc: ${errors.length} vi phạm\n\n${errors.join('\n\n')}\n`);
  process.exit(1);
}
console.log(`✓ Kiến trúc hợp lệ (${files.length} tệp, 7 quy tắc phụ thuộc)`);
