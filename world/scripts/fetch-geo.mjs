/**
 * Acquire real, licensed geography for the places TGG World plays in.
 *
 * Sources
 *  - OpenStreetMap via the Overpass API — ODbL 1.0, © OpenStreetMap contributors.
 *  - Terrain: AWS "elevation-tiles-prod" Terrarium PNG tiles (Mapzen/Amazon
 *    public dataset, built from SRTM/GMTED), served under CC-BY 4.0 attribution.
 *
 * Output: world/public/geo/<slug>.json, already projected to local metres
 * around a fixed origin, simplified, and quantised to 0.5 m so the runtime
 * never has to deal with lat/lon or float64 noise.
 *
 * Usage: node scripts/fetch-geo.mjs [slug ...]
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

const MIRRORS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const UA = 'TGGWorld-RealityEngine/2027 (offline game world; tggm803sc)';
const OUT = 'public/geo';

/** Half-width of each playable box, in degrees. ~1.1 km north-south. */
export const PLACES = Object.freeze({
  chester: { name: 'Chester, South Carolina', origin: [-81.2143, 34.7049], half: 0.0105, zoom: 14 },
  'rock-hill': { name: 'Rock Hill, South Carolina', origin: [-81.0251, 34.9249], half: 0.0115, zoom: 14 },
  'fort-mill': { name: 'Fort Mill, South Carolina', origin: [-80.9451, 35.0074], half: 0.0115, zoom: 14 },
  charlotte: { name: 'Charlotte, North Carolina', origin: [-80.8431, 35.2271], half: 0.0125, zoom: 14 },
  '721-east': { name: '721 East Apartments, Charlotte', origin: [-80.7510, 35.1960], half: 0.009, zoom: 14 },
  'i77': { name: 'I-77 · Chester to Charlotte', origin: [-81.0250, 34.9600], half: 0.060, zoom: 12, corridor: true },
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = v => Math.round(v * 2) / 2; // 0.5 m
const M_PER_DEG_LAT = 110574;

/** Local equirectangular projection to metres around the place origin. */
export function projection(originLon, originLat) {
  const mPerDegLon = 111320 * Math.cos(originLat * Math.PI / 180);
  const project = ([lon, lat]) => [
    (lon - originLon) * mPerDegLon,
    -(lat - originLat) * M_PER_DEG_LAT,
  ];
  project.mPerDegLon = mPerDegLon;
  project.mPerDegLat = M_PER_DEG_LAT;
  return project;
}

/** Ramer–Douglas–Peucker over [x,z] pairs. */
export function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const sq = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let worst = 0;
    let index = -1;
    const [ax, az] = points[first];
    const [bx, bz] = points[last];
    const dx = bx - ax;
    const dz = bz - az;
    const denom = dx * dx + dz * dz || 1;
    for (let i = first + 1; i < last; i++) {
      const [px, pz] = points[i];
      let t = ((px - ax) * dx + (pz - az) * dz) / denom;
      t = clamp(t, 0, 1);
      const ex = ax + dx * t - px;
      const ez = az + dz * t - pz;
      const d = ex * ex + ez * ez;
      if (d > worst) { worst = d; index = i; }
    }
    if (worst > sq && index > 0) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function ringArea(points) {
  let area = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    area += points[j][0] * points[i][1] - points[i][0] * points[j][1];
  }
  return Math.abs(area / 2);
}

const ROAD_CLASSES = new Set([
  'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link',
  'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'residential',
  'unclassified', 'living_street', 'service',
]);

const QUERY = bbox => `
[out:json][timeout:120];
(
  way["highway"~"^(${[...ROAD_CLASSES].join('|')})$"](${bbox});
  way["building"](${bbox});
  way["waterway"~"^(river|stream|canal|ditch)$"](${bbox});
  way["natural"="water"](${bbox});
  way["landuse"~"^(residential|commercial|industrial|retail|grass|forest|meadow)$"](${bbox});
  way["leisure"~"^(park|pitch)$"](${bbox});
  way["amenity"~"^(fuel|rest_area|parking|school|fast_food)$"](${bbox});
  way["highway"="services"](${bbox});
  way["highway"="rest_area"](${bbox});
  way["tourism"="information"](${bbox});
  node["barrier"="gate"](${bbox});
);
out geom tags;`.trim();

/** Wrong-corridor guard: a corridor query is clipped to a band after download. */
function inBox(project, half, corridor) {
  if (!corridor) return () => true;
  // I-77 runs roughly NE from Chester to Charlotte: allow a diagonal band.
  const halfWidth = 1400;
  return (x, z) => {
    // Line through the origin along the interstate bearing (~40° east of north).
    const along = -z * Math.cos(0.7) + x * Math.sin(0.7);
    const across = x * Math.cos(0.7) + z * Math.sin(0.7);
    return Math.abs(across) < halfWidth || along > 0;
  };
}

async function overpass(query, cacheKey) {
  const cache = `/tmp/tgg-geo-${cacheKey}.json`;
  try {
    const cached = await readFile(cache, 'utf8');
    if (cached.length > 1000) return JSON.parse(cached);
  } catch { /* no cache */ }
  let lastError = 'no mirror answered';
  for (const mirror of MIRRORS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(mirror, {
          method: 'POST',
          headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(180_000),
        });
        const text = await response.text();
        if (!response.ok) throw new Error(`${response.status} ${text.slice(0, 80)}`);
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed.elements) || parsed.elements.length < 5) {
          throw new Error('empty answer');
        }
        await writeFile(cache, text);
        return parsed;
      } catch (error) {
        lastError = `${mirror} → ${error.message}`;
        await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
  }
  throw new Error(`Overpass failed: ${lastError}`);
}

/* ── Terrarium DEM ─────────────────────────────────────────────────────── */

const pngCache = new Map();
async function fetchPng(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (pngCache.has(key)) return pngCache.get(key);
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const response = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`terrain tile ${key}: ${response.status}`);
  const png = decodePng(Buffer.from(await response.arrayBuffer()));
  pngCache.set(key, png);
  return png;
}

/** Minimal PNG decoder: 8-bit truecolour (colour type 2/6), no interlace. */
export function decodePng(buffer) {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('not a png');
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error('unsupported png depth/interlace');
      colorType = data[9];
      if (colorType !== 2 && colorType !== 6) throw new Error('unsupported png colour type');
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const channels = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const target = out.subarray(y * stride, (y + 1) * stride);
    const previous = y ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? target[i - channels] : 0;
      const b = previous ? previous[i] : 0;
      const c = previous && i >= channels ? previous[i - channels] : 0;
      let value = row[i];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      target[i] = value & 0xff;
    }
  }
  return { width, height, channels, data: out };
}

function lonLatToTile(lon, lat, z) {
  const n = 2 ** z;
  const x = (lon + 180) / 360 * n;
  const rad = lat * Math.PI / 180;
  const y = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n;
  return [x, y];
}

export function terrariumHeight(png, x, y) {
  const i = (y * png.width + x) * png.channels;
  return (png.data[i] * 256 + png.data[i + 1] + png.data[i + 2] / 256) - 32768;
}

/** Sample a regular grid of real elevations over the place, in metres. */
export async function elevationGrid(place, project, size = 96) {
  const [lon, lat] = place.origin;
  const half = place.half;
  const zoom = place.zoom;
  const grid = new Float32Array(size * size);
  let min = Infinity;
  let max = -Infinity;
  const requested = new Map();
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const lonAt = lon + (col / (size - 1) * 2 - 1) * half;
      const latAt = lat + (row / (size - 1) * 2 - 1) * half;
      const [tx, ty] = lonLatToTile(lonAt, latAt, zoom);
      requested.set(`${Math.floor(tx)}/${Math.floor(ty)}`, [Math.floor(tx), Math.floor(ty)]);
    }
  }
  const tiles = [...requested.values()];
  let firstError = null;
  const loaded = await Promise.all(tiles.map(([x, y]) => fetchPng(zoom, x, y).catch(error => {
    firstError ??= error;
    return null;
  })));
  const pngs = new Map();
  tiles.forEach(([x, y], i) => { if (loaded[i]) pngs.set(`${x}/${y}`, loaded[i]); });
  if (!pngs.size) throw new Error(`no terrain tiles decoded (${firstError?.message || 'unknown'})`);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const lonAt = lon + (col / (size - 1) * 2 - 1) * half;
      const latAt = lat + (row / (size - 1) * 2 - 1) * half;
      const [tx, ty] = lonLatToTile(lonAt, latAt, zoom);
      const png = pngs.get(`${Math.floor(tx)}/${Math.floor(ty)}`);
      let value = 0;
      if (png) {
        const px = clamp(Math.floor((tx % 1) * png.width), 0, png.width - 1);
        const py = clamp(Math.floor((ty % 1) * png.height), 0, png.height - 1);
        value = terrariumHeight(png, px, py);
      }
      grid[row * size + col] = value;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  return { size, min, max, grid: Array.from(grid, v => Math.round(v * 10) / 10), mPerCell: 2 * half * project.mPerDegLon / (size - 1) };
}

/* ── Main ──────────────────────────────────────────────────────────────── */

export function convert(elements, place, project, { tolerance = 0.35 } = {}) {
  const half = place.half;
  const keepPoint = inBox(project, half, place.corridor);
  const roads = [];
  const buildings = [];
  const water = [];
  const areas = [];
  const points = [];
  const rejected = [];
  const seenBuildings = new Set();

  for (const element of elements) {
    const tags = element.tags || {};
    const geometry = element.geometry;
    if (!Array.isArray(geometry) || geometry.length < 2) continue;
    const projected = geometry.map(g => {
      const [x, z] = project([g.lon, g.lat]);
      return [round(x), round(z)];
    });

    if (tags.highway && ROAD_CLASSES.has(tags.highway)) {
      const path = simplify(projected, tolerance);
      if (path.length < 2) continue;
      if (!path.some(([x, z]) => keepPoint(x, z))) continue;
      const lanes = Number(tags.lanes);
      const width = Number(tags.width);
      roads.push({
        id: `w${element.id}`,
        kind: tags.highway,
        name: tags.name || tags.ref || '',
        ref: tags.ref || '',
        oneway: tags.oneway === 'yes' || tags.oneway === '1' || tags.oneway === '-1',
        bridge: Boolean(tags.bridge && tags.bridge !== 'no'),
        tunnel: Boolean(tags.tunnel && tags.tunnel !== 'no'),
        layer: Number(tags.layer) || 0,
        lanes: Number.isInteger(lanes) && lanes > 0 && lanes <= 12 ? lanes : undefined,
        width: Number.isFinite(width) && width > 1 && width < 40 ? width : undefined,
        points: path,
      });
      continue;
    }

    if (tags.building) {
      const closed = projected.length > 3 && projected[0][0] === projected.at(-1)[0] && projected[0][1] === projected.at(-1)[1];
      if (!closed) { rejected.push({ id: element.id, reason: 'open building ring' }); continue; }
      const ring = simplify(projected.slice(0, -1), 0.4);
      if (ring.length < 3) { rejected.push({ id: element.id, reason: 'degenerate footprint' }); continue; }
      if (ringArea(ring) < 12) { rejected.push({ id: element.id, reason: 'footprint under 12 m²' }); continue; }
      const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
      const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      if (!keepPoint(cx, cz)) continue;
      const key = `${Math.round(cx)},${Math.round(cz)}`;
      if (seenBuildings.has(key)) continue;
      seenBuildings.add(key);
      const levels = Number(tags['building:levels']);
      const height = Number(tags.height);
      buildings.push({
        id: `w${element.id}`,
        kind: tags.building,
        name: tags.name || '',
        ring: ring.flat(),
        area: Math.round(ringArea(ring)),
        height: Number.isFinite(height) && height > 0 ? Math.round(height * 10) / 10
          : Number.isFinite(levels) && levels > 0 ? Math.round(levels * 3.3 * 10) / 10
            : 0,
        estimated: !(Number.isFinite(height) && height > 0),
        amenity: tags.amenity || '',
      });
      continue;
    }

    if (tags.waterway) {
      const path = simplify(projected, 1.2);
      if (path.length < 2) continue;
      water.push({ id: `w${element.id}`, kind: tags.waterway, name: tags.name || '', width: Number(tags.width) || (tags.waterway === 'river' ? 45 : 6), points: path });
      continue;
    }

    if (tags.natural === 'water' || tags.landuse || tags.leisure || tags.amenity) {
      const closed = projected.length > 2;
      if (!closed) continue;
      const ring = simplify(projected, 1.0);
      if (ring.length < 3 || ringArea(ring) < 60) continue;
      const kind = tags.natural === 'water' ? 'water' : tags.landuse || tags.leisure || tags.amenity;
      areas.push({ id: `w${element.id}`, kind, ring: ring.flat(), area: Math.round(ringArea(ring)) });
    }
  }

  for (const element of elements) {
    if (element.type !== 'node' || !element.lat) continue;
    if (element.tags?.barrier !== 'gate' && element.tags?.highway !== 'traffic_signals' && element.tags?.amenity !== 'fuel') continue;
    const [x, z] = project([element.lon, element.lat]);
    if (!keepPoint(x, z)) continue;
    points.push({ id: `n${element.id}`, kind: element.tags.barrier || element.tags.highway || element.tags.amenity, name: element.tags.name || '', x: round(x), z: round(z) });
  }

  return { roads, buildings, water, areas, points, rejected };
}

async function build(slug) {
  const place = PLACES[slug];
  if (!place) throw new Error(`unknown place ${slug}`);
  const [lon, lat] = place.origin;
  const half = place.half;
  const bbox = `${(lat - half).toFixed(5)},${(lon - half).toFixed(5)},${(lat + half).toFixed(5)},${(lon + half).toFixed(5)}`;
  process.stdout.write(`${slug}: querying ${bbox} … `);
  const data = await overpass(QUERY(bbox), slug);
  const project = projection(lon, lat);
  const converted = convert(data.elements, place, project);
  process.stdout.write(`${data.elements.length} elements → ${converted.roads.length} roads, ${converted.buildings.length} buildings, ${converted.water.length} waterways. `);
  const terrain = await elevationGrid(place, project);
  process.stdout.write(`terrain ${terrain.min.toFixed(0)}–${terrain.max.toFixed(0)} m. `);
  const payload = {
    schema: 2,
    place: place.name,
    slug,
    origin: [lon, lat],
    provenance: {
      source: 'OpenStreetMap contributors, via the Overpass API',
      license: 'ODbL-1.0',
      licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
      attribution: '© OpenStreetMap contributors',
      terrain: 'AWS elevation-tiles-prod (Terrarium), Mapzen/Amazon, SRTM & GMTED data, CC-BY 4.0',
      version: new Date().toISOString().slice(0, 10),
      fetched: new Date().toISOString(),
      bbox,
      projected: 'local equirectangular metres around origin',
    },
    terrain,
    ...converted,
  };
  await mkdir(OUT, { recursive: true });
  const path = `${OUT}/${slug}.json`;
  await writeFile(path, JSON.stringify(payload));
  const size = (JSON.stringify(payload).length / 1024).toFixed(0);
  console.log(`wrote ${path} (${size} KB)`);
  return payload;
}

if (process.argv[1] && process.argv[1].endsWith('fetch-geo.mjs')) {
  const wanted = process.argv.slice(2).filter(a => !a.startsWith('-'));
  const slugs = wanted.length ? wanted : Object.keys(PLACES);
  for (const slug of slugs) {
    try { await build(slug); } catch (error) { console.error(`${slug}: FAILED ${error.message}`); }
  }
}
