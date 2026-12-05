/**
 * A small GLB writer for one static, textured mesh.
 *
 * Deliberately narrow: positions, normals, UVs, indices, PNG images and a
 * material that references them. That is enough to author a test asset whose
 * textures, UVs and material slots are real, without pulling in a 3D pipeline.
 */

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

function pad4(buffer, padByte) {
  const remainder = buffer.length % 4;
  if (!remainder) return buffer;
  return Buffer.concat([buffer, Buffer.alloc(4 - remainder, padByte)]);
}

function accessorFor(componentType, type, count, extra = {}) {
  return { componentType, type, count, ...extra };
}

/**
 * @param {object} input
 * @param {string} input.name scene/node name
 * @param {Float32Array} input.positions
 * @param {Float32Array} input.normals
 * @param {Float32Array} input.uvs
 * @param {Uint16Array|Uint32Array} input.indices
 * @param {Buffer[]} input.images PNG buffers in texture order
 * @param {object[]} input.textures glTF textures, each { source: imageIndex }
 * @param {object} input.material glTF material referencing texture indices
 */
export function buildTexturedGLB({ name = 'Textured asset', positions, normals, uvs, indices, images, textures, material }) {
  const chunks = [];
  let offset = 0;

  const addView = (buffer, target) => {
    const padded = Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4)]);
    const view = { buffer: 0, byteOffset: offset, byteLength: buffer.length };
    if (target) view.target = target;
    chunks.push(padded);
    offset += padded.length;
    return view;
  };

  const positionView = addView(Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength), 34962);
  const normalView = addView(Buffer.from(normals.buffer, normals.byteOffset, normals.byteLength), 34962);
  const uvView = addView(Buffer.from(uvs.buffer, uvs.byteOffset, uvs.byteLength), 34962);
  const indexView = addView(Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength), 34963);

  const imageViews = images.map((png) => addView(png));

  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < positions.length; index += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = positions[index + axis];
      if (value < min[axis]) min[axis] = value;
      if (value > max[axis]) max[axis] = value;
    }
  }

  const indexComponent = indices instanceof Uint32Array ? 5125 : 5123;
  const accessors = [
    accessorFor(5126, 'VEC3', positions.length / 3, { min, max, bufferView: 0 }),
    accessorFor(5126, 'VEC3', normals.length / 3, { bufferView: 1 }),
    accessorFor(5126, 'VEC2', uvs.length / 2, { bufferView: 2 }),
    accessorFor(indexComponent, 'SCALAR', indices.length, { bufferView: 3 }),
  ];

  const gltf = {
    asset: { version: '2.0', generator: 'TGG texture authoring (scripts/lib/glb.mjs)' },
    scene: 0,
    scenes: [{ name, nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [
      {
        name,
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
            material: 0,
            mode: 4,
          },
        ],
      },
    ],
    materials: [material],
    textures,
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    images: imageViews.map((view, index) => ({
      name: `map-${index}`,
      // The four geometry views precede the images in bufferViews.
      bufferView: 4 + index,
      mimeType: 'image/png',
    })),
    accessors,
    bufferViews: [positionView, normalView, uvView, indexView, ...imageViews],
    buffers: [{ byteLength: offset }],
  };

  const json = pad4(Buffer.from(JSON.stringify(gltf), 'utf8'), 0x20);
  const bin = Buffer.concat(chunks);
  const total = 12 + 8 + json.length + 8 + bin.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(json.length, 0);
  jsonHeader.writeUInt32LE(CHUNK_JSON, 4);

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length, 0);
  binHeader.writeUInt32LE(CHUNK_BIN, 4);

  return Buffer.concat([header, jsonHeader, json, binHeader, bin]);
}
