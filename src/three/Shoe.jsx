import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createPartState, stepState, createMeshMaterial, applyState, surfaceFor, NO_BUMP, HL_COLOR } from './materials.js'
import { makeHeelText } from './textures.js'
import { MODELS, PARTS, luminance } from '../data.js'

const PART_IDS = PARTS.map((p) => p.id)

// Animated part states live for the whole session and are shared by all three
// models, so colours keep blending smoothly when the model changes.
function usePartStates(design) {
  return useMemo(() => {
    const st = {}
    for (const part of PART_IDS) st[part] = createPartState(part === 'air' ? 'patent' : surfaceFor(part, design), design.colors[part])
    return st
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

function partOf(o) {
  for (let n = o; n; n = n.parent) if (n.userData?.part) return n.userData.part
  return null
}

// Splits a loaded model into meshes with their own materials.
function useMeshes(gltf) {
  return useMemo(() => {
    gltf.scene.updateMatrixWorld(true)
    const list = []
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return
      const part = partOf(o)
      if (!part) return
      const position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3()
      o.matrixWorld.decompose(position, quaternion, scale)
      let material
      if (part === 'air') {
        material = new THREE.MeshPhysicalMaterial({
          roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03,
          transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide,
        })
      } else {
        material = createMeshMaterial({
          shade: o.material.map,
          normal: o.material.normalMap,
          procedural: !NO_BUMP.includes(part),
        })
        material.userData.uvScale = uvScale(o.geometry, scale)
      }
      list.push({ key: o.uuid, part, geometry: o.geometry, position, quaternion, scale, material, matrix: o.matrixWorld.clone() })
    })
    return list
  }, [gltf])
}

// Models ship gzipped (model.glb.gz): the browser unpacks them with the
// built-in DecompressionStream, so the GLB it parses is byte-identical to
// model.glb with ~30% less to download. If a host already decoded the gzip
// on the way (Content-Encoding), the bytes are used as they are.
const GZ = typeof DecompressionStream !== 'undefined'
export const modelUrl = (file) => (GZ ? file + '.gz' : file)
function gunzipLoader(loader) {
  if (!GZ || loader.__gz) return
  loader.__gz = true
  const load = loader.load.bind(loader)
  loader.load = (url, onLoad, onProgress, onError) => {
    if (!url.endsWith('.gz')) return load(url, onLoad, onProgress, onError)
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${url}: ${r.status}`)
        return r.arrayBuffer()
      })
      .then((buf) => {
        const b = new Uint8Array(buf, 0, 2)
        if (b[0] !== 0x1f || b[1] !== 0x8b) return buf
        return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      })
      .then((buf) => loader.parse(buf, url.slice(0, url.lastIndexOf('/') + 1), onLoad, onError))
      .catch((e) => onError?.(e))
  }
}
const useModel = (file) => useGLTF(modelUrl(file), false, true, gunzipLoader)

// World units per UV unit of a mesh (area-weighted over a sample of its
// triangles), so procedural textures can be sized in world space.
function uvScale(geometry, scale) {
  const pos = geometry.attributes.position, uv = geometry.attributes.uv, idx = geometry.index
  if (!uv) return 3
  const tris = (idx ? idx.count : pos.count) / 3
  const step = Math.max(1, Math.floor(tris / 4000))
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  let world = 0, tex = 0
  for (let t = 0; t < tris; t += step) {
    const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
    a.fromBufferAttribute(pos, i0).multiply(scale); b.fromBufferAttribute(pos, i1).multiply(scale); c.fromBufferAttribute(pos, i2).multiply(scale)
    world += b.sub(a).cross(c.sub(a)).length()
    const u0 = uv.getX(i0), v0 = uv.getY(i0)
    tex += Math.abs((uv.getX(i1) - u0) * (uv.getY(i2) - v0) - (uv.getX(i2) - u0) * (uv.getY(i1) - v0))
  }
  return tex > 1e-9 ? Math.sqrt(world / tex) : 3
}

// Projects the heel text onto the back of the shoe.
function useHeelDecal(meshes) {
  return useMemo(() => {
    const holder = new THREE.Group()
    const objs = meshes.filter((m) => m.part !== 'air' && m.part !== 'laces').map((m) => {
      const mesh = new THREE.Mesh(m.geometry)
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(m.matrix)
      mesh.userData.part = m.part
      holder.add(mesh)
      return mesh
    })
    holder.updateMatrixWorld(true)
    const tab = objs.filter((o) => o.userData.part === 'heelTab')
    const box = new THREE.Box3()
    ;(tab.length ? tab : objs).forEach((o) => box.expandByObject(o))
    const all = new THREE.Box3()
    objs.forEach((o) => all.expandByObject(o))
    // Scan up the back of the shoe and print on the middle of the band where
    // a ray from behind lands on the heel tab (or, without one, at 60%).
    const cast = (y) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(all.min.x - 2, y, 0), new THREE.Vector3(1, 0, 0))
      return ray.intersectObjects(objs, false)[0] || null
    }
    const lo = tab.length ? box.min.y : all.min.y, hi = tab.length ? box.max.y : all.max.y
    const band = []
    for (let i = 1; i < 40; i++) {
      const y = lo + ((hi - lo) * i) / 40
      const h = cast(y)
      if (h && h.object.userData.part === 'heelTab') band.push(y)
    }
    let y, size
    if (band.length >= 3) {
      // take the longest run of consecutive hits
      const step = (hi - lo) / 40
      let best = [band[0], band[0]], cur = [band[0], band[0]]
      for (const v of band.slice(1)) {
        if (v - cur[1] < step * 1.5) cur[1] = v
        else cur = [v, v]
        if (cur[1] - cur[0] > best[1] - best[0]) best = [...cur]
      }
      y = (best[0] + best[1]) / 2
      size = THREE.MathUtils.clamp((best[1] - best[0]) * 0.8, 0.09, 0.22)
    } else {
      y = all.min.y + (all.max.y - all.min.y) * 0.6
      size = 0.2
    }
    const hit = cast(y)
    if (!hit) return null
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
    const helper = new THREE.Object3D()
    helper.position.copy(hit.point)
    helper.lookAt(hit.point.clone().add(normal))
    // project onto every mesh of that part: a heel can be several panels
    const targets = objs.filter((o) => o.userData.part === hit.object.userData.part)
    const dims = new THREE.Vector3(size * 2.1, size, 0.5)
    const pieces = targets.map((o) => new DecalGeometry(o, hit.point, helper.rotation, dims)).filter((g) => g.attributes.position.count)
    const geometry = pieces.length > 1 ? mergeGeometries(pieces) : pieces[0]
    if (!geometry) return null
    return { geometry, part: hit.object.userData.part }
  }, [meshes])
}

export default function Shoe({ design, selected, hovered, onSelect, onHover, reducedMotion }) {
  const model = MODELS.find((m) => m.id === design.model) || MODELS[0]
  const gltf = useModel(model.file)
  const states = usePartStates(design)
  const meshes = useMeshes(gltf)
  const decal = useHeelDecal(meshes)
  const heelText = useMemo(() => makeHeelText(), [])
  const group = useRef()
  const swap = useRef({ t: 1 })
  const prevModel = useRef(design.model)
  const printKey = useRef('')
  const snapped = useRef(false)

  // canvas prints use the display font: redraw once it has loaded
  useEffect(() => {
    document.fonts?.ready.then(() => (printKey.current = ''))
  }, [])

  useEffect(() => {
    if (prevModel.current !== design.model) {
      swap.current = { t: reducedMotion ? 1 : 0 }
      prevModel.current = design.model
    }
  }, [design.model, reducedMotion])

  useFrame((state, dt) => {
    // the first frame (and reduced motion) jumps straight to the target
    const instant = reducedMotion || !snapped.current
    snapped.current = true
    const k = instant ? 1 : 1 - Math.exp(-dt * 7)
    for (const part of PART_IDS) {
      const target = part === 'air' ? 'patent' : surfaceFor(part, design)
      const steps = instant ? 20 : 1
      for (let i = 0; i < steps; i++) stepState(states[part], design.colors[part], target, k)
    }
    // highlight: full for the selected part, softer for the hovered one
    const hk = instant ? 1 : 1 - Math.exp(-dt * 10)
    for (const m of meshes) {
      const target = m.part === selected ? 0.8 : m.part === hovered ? 0.4 : 0
      m.hl = (m.hl || 0) + (target - (m.hl || 0)) * hk
      if (m.part === 'air') {
        m.material.color.copy(states.air.color)
        m.material.emissive.copy(HL_COLOR).multiplyScalar(m.hl * 0.6)
      } else {
        applyState(m.material, states[m.part])
        m.material.userData.uniforms.uHighlight.value = m.hl
      }
    }
    // heel text ink follows the colour under it
    if (decal) {
      const under = '#' + states[decal.part].color.getHexString()
      const ink = luminance(under) > 0.35 ? '#141414' : '#f4f4f2'
      const key = ink + design.text
      if (key !== printKey.current) {
        printKey.current = key
        heelText.draw(ink, design.text)
      }
    }
    // model swap: a quick spin-and-grow
    const s = swap.current
    if (s.t < 1) s.t = Math.min(1, s.t + dt * 1.8)
    if (group.current) {
      const e = 1 - Math.pow(1 - s.t, 3)
      group.current.rotation.y = (1 - e) * -1.2
      group.current.scale.setScalar(0.82 + 0.18 * e)
      group.current.position.y = reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 0.9) * 0.045
    }
  })

  const pick = (e) => {
    e.stopPropagation()
    if (e.delta > 5) return
    const part = e.object.userData.part
    if (part) onSelect(part)
  }
  return (
    <group rotation={[0.12, 0, 0.07]}>
      <group ref={group}>
        {meshes.map(({ key, part, geometry, position, quaternion, scale, material }) => (
          <mesh
            key={key}
            geometry={geometry}
            material={material}
            position={position}
            quaternion={quaternion}
            scale={scale}
            userData={{ part }}
            renderOrder={part === 'air' ? 2 : 0}
            castShadow={part !== 'air'}
            receiveShadow={part !== 'air'}
            onClick={pick}
            onPointerOver={(e) => {
              e.stopPropagation()
              onHover(part)
            }}
            onPointerOut={() => onHover(null)}
          />
        ))}
        {decal && design.text && (
          <mesh geometry={decal.geometry} renderOrder={3} raycast={() => null}>
            <meshStandardMaterial map={heelText.tex} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-4} roughness={0.5} />
          </mesh>
        )}
      </group>
    </group>
  )
}

export const preloadModels = () => MODELS.forEach((m) => useGLTF.preload(modelUrl(m.file), false, true, gunzipLoader))
