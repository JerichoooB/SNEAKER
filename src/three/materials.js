import * as THREE from 'three'
import { getTextures } from './textures.js'

// Surface presets. Every value is a number so changes can be blended.
export const SURFACES = {
  leather: { roughness: 0.5, clearcoat: 0.22, clearcoatRoughness: 0.45, sheen: 0, sheenRoughness: 0.5, bump: 'grain', bumpScale: 0.55, detail: 0.12 },
  suede: { roughness: 1, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 1, sheenRoughness: 0.42, bump: 'suede', bumpScale: 0.35, detail: 0.16 },
  mesh: { roughness: 0.72, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.25, sheenRoughness: 0.6, bump: 'mesh', bumpScale: 2.4, detail: 0.6 },
  canvas: { roughness: 0.92, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.35, sheenRoughness: 0.8, bump: 'weave', bumpScale: 1.3, detail: 0.3 },
  patent: { roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, sheen: 0, sheenRoughness: 0.5, bump: 'flat', bumpScale: 0, detail: 0 },
  // fixed surfaces for the other parts
  rubber: { roughness: 0.62, clearcoat: 0.05, clearcoatRoughness: 0.6, sheen: 0, sheenRoughness: 0.5, bump: 'suede', bumpScale: 0.12, detail: 0.04 },
  lace: { roughness: 0.88, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.4, sheenRoughness: 0.7, bump: 'weave', bumpScale: 0.6, detail: 0.22 },
  nylon: { roughness: 0.7, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.3, sheenRoughness: 0.6, bump: 'mesh', bumpScale: 1.2, detail: 0.3 },
  textile: { roughness: 0.95, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0.6, sheenRoughness: 0.6, bump: 'suede', bumpScale: 0.3, detail: 0.1 },
}

export const FIXED_SURFACE = { sole: 'rubber', laces: 'lace', tongue: 'nylon', heelTab: 'leather', lining: 'textile' }

const NUMERIC = ['roughness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness']

// Physical material whose bump texture also darkens the colour a little
// (uDetail), so mesh holes and weave read clearly. Both can be faded to 0,
// which lets us swap textures without a visible pop.
export function createPartMaterial(surfaceId, hex, repeat = 1) {
  const s = SURFACES[surfaceId]
  const tex = getTextures()
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: s.roughness,
    metalness: 0,
    clearcoat: s.clearcoat,
    clearcoatRoughness: s.clearcoatRoughness,
    sheen: s.sheen,
    sheenRoughness: s.sheenRoughness,
    bumpMap: tex[s.bump],
    bumpScale: s.bumpScale,
  })
  m.sheenColor = new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.35)
  const uniforms = { uDetail: { value: s.detail }, uRepeat: { value: repeat } }
  m.userData.uniforms = uniforms
  m.userData.state = { surface: surfaceId, fade: 1, pending: null, ...pickNumeric(s) }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = uniforms.uDetail
    shader.uniforms.uRepeat = uniforms.uRepeat
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\n#ifdef USE_BUMPMAP\n vBumpMapUv *= uRepeat;\n#endif',
    ).replace('void main() {', 'uniform float uRepeat;\nvoid main() {')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uDetail;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n#ifdef USE_BUMPMAP\n diffuseColor.rgb *= mix(1.0, 0.3 + 0.7 * texture2D(bumpMap, vBumpMapUv).r, uDetail);\n#endif',
      )
  }
  m.customProgramCacheKey = () => 'part-detail'
  return m
}

function pickNumeric(s) {
  const o = {}
  for (const k of NUMERIC) o[k] = s[k]
  return o
}

const tmp = new THREE.Color()
const WHITE = new THREE.Color('#ffffff')

// Moves a material toward its target colour and surface. k is 0..1 per frame.
export function stepMaterial(m, targetHex, targetSurface, k) {
  tmp.set(targetHex)
  m.color.lerp(tmp, k)
  m.sheenColor.copy(m.color).lerp(WHITE, 0.35)
  const st = m.userData.state
  const target = SURFACES[targetSurface]
  if (!target) return
  for (const key of NUMERIC) {
    st[key] += (target[key] - st[key]) * k
    m[key] = st[key]
  }
  // texture swap: fade detail out, swap the map, fade back in
  if (st.surface !== targetSurface) {
    st.fade = Math.max(0, st.fade - k * 2.2)
    if (st.fade <= 0.01) {
      st.surface = targetSurface
      m.bumpMap = getTextures()[target.bump]
    }
  } else {
    st.fade = Math.min(1, st.fade + k * 1.6)
  }
  const cur = SURFACES[st.surface]
  m.bumpScale = cur.bumpScale * st.fade
  m.userData.uniforms.uDetail.value = cur.detail * st.fade
}

export function snapMaterial(m, targetHex, targetSurface) {
  for (let i = 0; i < 40; i++) stepMaterial(m, targetHex, targetSurface, 1)
}
