import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Input part for `mergeColoredGeometries`: geometry + linear-converted hex color. */
export interface ColoredGeometryPart {
  readonly geometry: THREE.BufferGeometry;
  readonly colorHex: string | number;
}

/** Geometry and draw-call telemetry measured directly from a Three.js object subtree. */
export interface RigGeometryStats {
  readonly meshCount: number;
  readonly triangleCount: number;
  readonly drawCalls: number;
  /** Extra draw calls issued by the shadow-map pass: visible meshes with `castShadow` (and lines are never shadow casters). */
  readonly shadowPassCalls: number;
}

const colorScratch = new THREE.Color();

/**
 * Normalize attributes (`position`, `normal`, `uv`), bake linear vertex colors into each part,
 * merge into one `BufferGeometry`, and dispose the intermediate part geometries.
 */
export function mergeColoredGeometries(parts: readonly ColoredGeometryPart[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    const geom = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    part.geometry.dispose();

    if (!geom.getAttribute('normal')) {
      geom.computeVertexNormals();
    }
    const pos = geom.getAttribute('position');
    if (!pos) {
      geom.dispose();
      continue;
    }
    const count = pos.count;
    if (!geom.getAttribute('uv')) {
      geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    colorScratch.set(part.colorHex);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const base = i * 3;
      colors[base] = colorScratch.r;
      colors[base + 1] = colorScratch.g;
      colors[base + 2] = colorScratch.b;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    prepared.push(geom);
  }

  if (prepared.length === 0) {
    return new THREE.BufferGeometry();
  }
  const merged = mergeGeometries(prepared, false);
  for (const geom of prepared) {
    geom.dispose();
  }
  return merged ?? new THREE.BufferGeometry();
}

function geometryTriangleCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index) {
    return Math.floor(index.count / 3);
  }
  const pos = geometry.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

function isObjectVisibleInHierarchy(obj: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr !== null) {
    if (!curr.visible) {
      return false;
    }
    curr = curr.parent;
  }
  return true;
}

function materialDrawCalls(obj: THREE.Mesh): number {
  return Array.isArray(obj.material) ? Math.max(1, obj.geometry.groups.length || 1) : 1;
}

/**
 * Count visible meshes, triangles, and draw calls under `root` in pure Node/Three.js without WebGL.
 * Matches Three.js `WebGLRenderer`: single-material meshes issue 1 draw call regardless of `geometry.groups`.
 */
export function measureRigGeometryStats(root: THREE.Object3D): RigGeometryStats {
  let meshCount = 0;
  let triangleCount = 0;
  let drawCalls = 0;
  let shadowPassCalls = 0;

  root.traverse((obj) => {
    if (!isObjectVisibleInHierarchy(obj)) {
      return;
    }
    if (obj instanceof THREE.InstancedMesh) {
      if (obj.count <= 0) {
        return;
      }
      meshCount += 1;
      triangleCount += geometryTriangleCount(obj.geometry) * obj.count;
      drawCalls += materialDrawCalls(obj);
      if (obj.castShadow) {
        shadowPassCalls += materialDrawCalls(obj);
      }
      return;
    }
    if (obj instanceof THREE.Mesh) {
      meshCount += 1;
      triangleCount += geometryTriangleCount(obj.geometry);
      drawCalls += materialDrawCalls(obj);
      if (obj.castShadow) {
        shadowPassCalls += materialDrawCalls(obj);
      }
      return;
    }
    if (obj instanceof THREE.Line) {
      drawCalls += 1;
    }
  });

  return { meshCount, triangleCount, drawCalls, shadowPassCalls };
}
