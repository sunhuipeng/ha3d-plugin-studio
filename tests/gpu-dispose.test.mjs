import test from 'node:test';
import assert from 'node:assert/strict';
import { collectResources, disposeObject3D } from '../client/src/engine/dispose.js';
import { createPluginEngine } from '../client/src/engine/plugin-engine.js';

function res(kind) {
  return { [kind]: true, disposed: 0, dispose() { this.disposed++; } };
}
function node(resource = {}, children = []) {
  return {
    children, parent: null, ...resource,
    traverse(fn) { fn(this); children.forEach((c) => c.traverse(fn)); },
  };
}

test('disposeObject3D 覆盖 PBR 贴图与 userData，shared 资源不释放', () => {
  const sharedGeo = res('isBufferGeometry');
  const sharedTex = res('isTexture');
  const sharedMat = Object.assign(res('isMaterial'), { map: sharedTex });
  const kept = node({ geometry: sharedGeo, material: sharedMat });

  const maps = Object.fromEntries(
    ['map', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'envMap', 'emissiveMap', 'alphaMap', 'normalMap']
      .map((k) => [k, res('isTexture')]),
  );
  const hiddenTex = res('isTexture');
  const mat = Object.assign(res('isMaterial'), maps, { userData: { extra: { nested: hiddenTex } } });
  const owned = node({ geometry: res('isBufferGeometry'), material: [mat, sharedMat] });
  const root = node({}, [kept, owned]);

  disposeObject3D(root, collectResources(kept));

  assert.equal(sharedGeo.disposed, 0);
  assert.equal(sharedTex.disposed, 0);
  assert.equal(sharedMat.disposed, 0);
  assert.equal(owned.geometry.disposed, 1);
  for (const [k, t] of Object.entries(maps)) assert.equal(t.disposed, 1, k);
  assert.equal(hiddenTex.disposed, 1);
  assert.equal(mat.disposed, 1);
});

test('摘节点后清理剩余场景：目标节点共享的几何/材质保留', () => {
  const geo = res('isBufferGeometry');
  const mat = Object.assign(res('isMaterial'), { map: res('isTexture') });
  const target = node({ geometry: geo, material: mat });
  const leftover = node({ geometry: res('isBufferGeometry'), material: res('isMaterial') });
  const scene = node({}, [target, leftover]);

  disposeObject3D(scene, collectResources(target));

  assert.equal(geo.disposed, 0);
  assert.equal(mat.disposed, 0);
  assert.equal(mat.map.disposed, 0);
  assert.equal(leftover.geometry.disposed, 1);
  assert.equal(leftover.material.disposed, 1);
});

/* 4-模.22：同一 canvas 的 plane 贴图复用，引用归零才释放 */
test('ctx.plane 复用 CanvasTexture，实例全清后只 dispose 一次', async () => {
  class Vec {
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  }
  class Obj3D {
    constructor() {
      this.isObject3D = true;
      this.children = [];
      this.parent = null;
      this.position = new Vec();
      this.scale = new Vec();
      this.rotation = new Vec();
    }
    add(c) { this.children.push(c); c.parent = this; }
    removeFromParent() {
      if (!this.parent) return;
      const i = this.parent.children.indexOf(this);
      if (i >= 0) this.parent.children.splice(i, 1);
      this.parent = null;
    }
    traverse(fn) { fn(this); this.children.forEach((c) => c.traverse(fn)); }
  }
  class Group extends Obj3D {}
  class Mesh extends Obj3D {
    constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
  }
  class FakeGeometry {
    constructor() { this.isBufferGeometry = true; this.disposed = 0; }
    dispose() { this.disposed++; }
  }
  class FakeTexture {
    constructor(image) { this.isTexture = true; this.image = image; this.disposed = 0; }
    dispose() { this.disposed++; }
  }
  class FakeMaterial {
    constructor(opts) { this.isMaterial = true; this.map = opts.map; this.disposed = 0; }
    dispose() { this.disposed++; }
  }
  const THREE = {
    Group, Mesh,
    PlaneGeometry: FakeGeometry, BoxGeometry: FakeGeometry,
    MeshLambertMaterial: FakeMaterial, CanvasTexture: FakeTexture,
  };

  const canvas = { width: 2048, height: 2048 };
  const def = {
    id: 'bg-test', kind: 'background',
    styles: [{ id: 'flat', apply(ctx) { return { group: ctx.plane(canvas) }; } }],
  };
  const engine = createPluginEngine({ THREE });
  const a = await engine.spawn(def, {}, { style: def.styles[0] });
  const b = await engine.spawn(def, {}, { style: def.styles[0] });
  const planeOf = (inst) => inst.group.children.find((c) => c.material && c.material.map);
  const texA = planeOf(a).material.map;
  const texB = planeOf(b).material.map;

  assert.equal(texA, texB, '同一 canvas 应复用同一张贴图');
  assert.equal(engine.sharedResources().textures.filter((t) => t === texA).length, 1);

  engine.clearInstances();
  assert.equal(texA.disposed, 1, '两个实例都清掉后贴图才释放一次');
  assert.equal(engine.sharedResources().textures.includes(texA), false);
});
