import * as THREE from 'three'
import { getTextures } from './textures.js'

// Surface presets. Every value is a number so changes can be blended.
export const SURFACES = {
  leather: { roughness: 0.48, clearcoat: 0.22, clearcoatRoughness: 0.45, sheen: 0, sheenRoughness: 0.5, bump: 'grain', bumpScale: 1.1, detail: 0.12 },
  suede: { roughness: 1, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 1, sheenRoughness: 0.42, bump: 'suede', bumpScale: 0.3, detail: 0.14 },
  mesh: { roughness: 0.72, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.25, sheenRoughness: 0.6, bump: 'mesh', bumpScale: 1.8, detail: 0.5 },
  canvas: { roughness: 0.92, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.35, sheenRoughness: 0.8, bump: 'weave', bumpScale: 1.1, detail: 0.28 },
  patent: { roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, sheen: 0, sheenRoughness: 0.5, bump: 'flat', bumpScale: 0, detail: 0 },
  // fixed surfaces for the other parts (they keep the model's own normal map)
  rubber: { roughness: 0.6, clearcoat: 0.05, clearcoatRoughness: 0.6, sheen: 0, sheenRoughness: 0.5, bump: 'flat', bumpScale: 0, detail: 0 },
  lace: { roughness: 0.88, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.4, sheenRoughness: 0.7, bump: 'weave', bumpScale: 0.5, detail: 0.12 },
  nylon: { roughness: 0.72, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.3, sheenRoughness: 0.6, bump: 'weave', bumpScale: 0.35, detail: 0.1 },
  textile: { roughness: 0.92, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.5, sheenRoughness: 0.6, bump: 'weave', bumpScale: 0.5, detail: 0.14 },
  tab: { roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.5, sheen: 0, sheenRoughness: 0.5, bump: 'grain', bumpScale: 0.9, detail: 0.08 },
}

// Parts with a user-selectable surface. Every part but the sole and the Air
// unit also gets a procedural bump (grain or weave) on top of the model's own
// normal map.
export const SELECTABLE = ['upper', 'swoosh']
export const NO_BUMP = ['sole', 'air']
// world-space size of one texture tile (the shoe is 3 units, ~30 cm, long)
export const TILE = { grain: 1.0, suede: 0.35, mesh: 0.3, weave: 0.3, flat: 1 }
export const FIXED_SURFACE = { overlay: 'leather', sole: 'rubber', laces: 'lace', tongue: 'nylon', heelTab: 'tab', lining: 'textile' }
export const surfaceFor = (part, design) => design.materials[part] || FIXED_SURFACE[part] || 'leather'

const NUMERIC = ['roughness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness']
const WHITE = new THREE.Color('#ffffff')
// linear-space highlight colour (a clear blue that reads on white and black)
export const HL_COLOR = new THREE.Color('#2f6bff')
const tmp = new THREE.Color()

// Animated state for one part, shared by all of its meshes and all models.
export function createPartState(surface, hex) {
  const s = SURFACES[surface]
  const st = { surface, fade: 1, color: new THREE.Color(hex) }
  for (const k of NUMERIC) st[k] = s[k]
  return st
}

// Moves the state toward its target colour and surface. k is 0..1 per frame.
export function stepState(st, targetHex, targetSurface, k) {
  tmp.set(targetHex)
  st.color.lerp(tmp, k)
  const target = SURFACES[targetSurface]
  for (const key of NUMERIC) st[key] += (target[key] - st[key]) * k
  // texture swap: fade the detail out, swap, fade back in
  if (st.surface !== targetSurface) {
    st.fade = Math.max(0, st.fade - k * 2.2)
    if (st.fade <= 0.01) st.surface = targetSurface
  } else {
    st.fade = Math.min(1, st.fade + k * 1.6)
  }
}

// One physical material per mesh. `shade` is the model's normalised shading
// map (stitches, seams, ambient occlusion) multiplied over the chosen colour.
export function createMeshMaterial({ shade, normal, procedural, repeat = 6 }) {
  const m = new THREE.MeshPhysicalMaterial({ metalness: 0, roughness: 0.6 })
  // sharper at grazing angles (three.js clamps to what the GPU supports)
  for (const t of [shade, normal]) if (t) t.anisotropy = 8
  if (shade) {
    shade.colorSpace = THREE.NoColorSpace
    m.map = shade
  }
  if (normal) {
    m.normalMap = normal
    m.normalScale = new THREE.Vector2(1, 1)
  }
  m.sheenColor = new THREE.Color('#ffffff')
  const uniforms = { uDetail: { value: 0 }, uRepeat: { value: repeat }, uHighlight: { value: 0 }, uHlColor: { value: HL_COLOR } }
  m.userData.uniforms = uniforms
  m.userData.procedural = procedural
  if (procedural) m.bumpMap = getTextures().flat
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = uniforms.uDetail
    shader.uniforms.uRepeat = uniforms.uRepeat
    shader.uniforms.uHighlight = uniforms.uHighlight
    shader.uniforms.uHlColor = uniforms.uHlColor
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float uRepeat;\nvoid main() {')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_BUMPMAP\n vBumpMapUv *= uRepeat;\n#endif')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uDetail;\nuniform float uHighlight;\nuniform vec3 uHlColor;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        [
          '#ifdef USE_MAP',
          ' diffuseColor.rgb *= clamp(texture2D(map, vMapUv).r * 2.0, 0.0, 1.6);',
          '#endif',
          '#ifdef USE_BUMPMAP',
          ' diffuseColor.rgb *= mix(1.0, 0.3 + 0.7 * texture2D(bumpMap, vBumpMapUv).r, uDetail);',
          '#endif',
        ].join('\n'),
      )
      // the model's normal map (stitching, panel edges) and the procedural
      // grain together: three.js applies only one of them by default
      .replace(
        '#include <normal_fragment_maps>',
        [
          '#include <normal_fragment_maps>',
          '#if defined(USE_BUMPMAP) && defined(USE_NORMALMAP_TANGENTSPACE)',
          ' normal = perturbNormalArb(-vViewPosition, normal, dHdxy_fwd(), faceDirection);',
          '#endif',
        ].join('\n'),
      )
      // selection highlight: a soft rim on the part's own edges plus a faint
      // tint, drawn in the part's material so it can never come apart
      .replace(
        '#include <opaque_fragment>',
        [
          'if (uHighlight > 0.001) {',
          ' float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));',
          ' outgoingLight = mix(outgoingLight, uHlColor, uHighlight * 0.6 * pow(rim, 5.0));',
          '}',
          '#include <opaque_fragment>',
        ].join('\n'),
      )
  }
  m.customProgramCacheKey = () => 'shoe-part-' + (procedural ? 'p' : 'f')
  return m
}

export function applyState(m, st) {
  m.color.copy(st.color)
  m.sheenColor.copy(st.color).lerp(WHITE, 0.35)
  for (const k of NUMERIC) m[k] = st[k]
  const cur = SURFACES[st.surface]
  if (m.userData.procedural) {
    const tex = getTextures()[cur.bump]
    if (m.bumpMap !== tex) m.bumpMap = tex
    m.bumpScale = cur.bumpScale * st.fade
    m.userData.uniforms.uDetail.value = cur.detail * st.fade
    // same physical grain size on every mesh, whatever its UV layout
    m.userData.uniforms.uRepeat.value = (m.userData.uvScale || 3) / TILE[cur.bump]
  }
}
