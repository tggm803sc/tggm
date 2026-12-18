/**
 * Rivers, creeks and ponds from the real waterway network.
 *
 * Streams are drawn as ribbons along their OSM centreline with the tagged
 * width; standing water is drawn from the OSM polygon. Both are clipped to the
 * fabric radius so a long river does not stretch past the district.
 */
import * as THREE from 'three';

const QUALITY = { high: { pond: true, banks: true }, balanced: { pond: true, banks: false }, low: { pond: false, banks: false } };

function ribbon(positions, indices, points, width, y) {
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const nx = (-dz / len) * (width / 2);
    const nz = (dx / len) * (width / 2);
    const base = positions.length / 3;
    positions.push(
      ax + nx, y, az + nz,
      ax - nx, y, az - nz,
      bx + nx, y, bz + nz,
      bx - nx, y, bz - nz,
    );
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
}

export function buildWater(data, {
  transform = {},
  quality = 'balanced',
  radius = 900,
  heightAt = null,
} = {}) {
  const preset = QUALITY[quality] || QUALITY.balanced;
  const scale = transform.scale ?? 1;
  const rotation = transform.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const toScene = (x, z) => {
    const sx = x * scale;
    const sz = z * scale;
    return {
      x: (transform.x ?? 0) + sx * cos - sz * sin,
      z: (transform.z ?? 0) + sx * sin + sz * cos,
    };
  };
  const groundAt = (x, z) => {
    const p = toScene(x, z);
    return heightAt ? heightAt(p.x, p.z) : 0;
  };

  const group = new THREE.Group();
  group.name = 'geo-water';
  const geometries = [];
  const materials = [];
  let streams = 0;
  let surfaces = 0;

  // Streams and rivers.
  const positions = [];
  const indices = [];
  for (const way of data.water || []) {
    if (!Array.isArray(way.points) || way.points.length < 2) continue;
    if (!way.points.some(([x, z]) => Math.hypot(x, z) < radius)) continue;
    const width = Math.max(2, way.width || (way.kind === 'river' ? 45 : 6)) * scale;
    const scenePoints = way.points.map(([x, z]) => {
      const p = toScene(x, z);
      return [p.x, p.z];
    });
    // Water sits just below the local ground so banks read as banks.
    const midY = groundAt(way.points[Math.floor(way.points.length / 2)][0], way.points[Math.floor(way.points.length / 2)][1]) - 0.35;
    ribbon(positions, indices, scenePoints, width, midY);
    streams += 1;
  }
  if (indices.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: '#2c4a52', roughness: 0.14, metalness: 0.35, transparent: true, opacity: 0.9,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'water:streams';
    group.add(mesh);
    geometries.push(geometry);
    materials.push(material);
  }

  // Standing water polygons.
  if (preset.pond) {
    for (const area of data.areas || []) {
      if (area.kind !== 'water' || !area.ring || area.ring.length < 6) continue;
      const points = [];
      let inside = false;
      for (let i = 0; i + 1 < area.ring.length; i += 2) {
        const p = toScene(area.ring[i], area.ring[i + 1]);
        points.push(p);
        if (Math.hypot(area.ring[i], area.ring[i + 1]) < radius) inside = true;
      }
      if (!inside || points.length < 3) continue;
      const shape = new THREE.Shape();
      points.forEach((p, index) => (index ? shape.lineTo(p.x, p.z) : shape.moveTo(p.x, p.z)));
      shape.closePath();
      const geometry = new THREE.ShapeGeometry(shape);
      geometry.rotateX(Math.PI / 2);
      const y = groundAt(area.ring[0], area.ring[1]) - 0.3;
      geometry.translate(0, y, 0);
      const material = new THREE.MeshStandardMaterial({
        color: '#32545c', roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `water:${area.id}`;
      group.add(mesh);
      geometries.push(geometry);
      materials.push(material);
      surfaces += 1;
    }
  }

  return {
    group,
    stats: { draws: group.children.length, streams, surfaces, triangles: indices.length / 3 },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
