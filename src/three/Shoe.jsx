import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF, Outlines } from '@react-three/drei'
import * as THREE from 'three'
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js'
import { createPartState, stepState, createMeshMaterial, applyState, surfaceFor, SELECTABLE } from './materials.js'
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
          procedural: SELECTABLE.includes(part),
          repeat: part === 'swoosh' ? 10 : 7,
        })
      }
      list.push({ key: o.uuid, part, geometry: o.geometry, position, quaternion, scale, material, matrix: o.matrixWorld.clone() })
    })
    return list
  }, [gltf])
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
    const y = tab.length
      ? THREE.MathUtils.clamp((box.min.y + box.max.y) / 2, all.min.y + 0.45, all.max.y - 0.12)
      : all.min.y + (all.max.y - all.min.y) * 0.6
    const ray = new THREE.Raycaster(new THREE.Vector3(all.min.x - 2, y, 0), new THREE.Vector3(1, 0, 0))
    const hit = ray.intersectObjects(objs, false)[0]
    if (!hit) return null
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
    const helper = new THREE.Object3D()
    helper.position.copy(hit.point)
    helper.lookAt(hit.point.clone().add(normal))
    const geometry = new DecalGeometry(hit.object, hit.point, helper.rotation, new THREE.Vector3(0.5, 0.24, 0.5))
    return { geometry, part: hit.object.userData.part }
  }, [meshes])
}

export default function Shoe({ design, selected, hovered, onSelect, onHover, reducedMotion }) {
  const model = MODELS.find((m) => m.id === design.model) || MODELS[0]
  const gltf = useGLTF(model.file)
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
    for (const m of meshes) {
      if (m.part === 'air') m.material.color.copy(states.air.color)
      else applyState(m.material, states[m.part])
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
  const outlineColor = (part) => (luminance(design.colors[part]) > 0.45 ? '#111111' : '#ffffff')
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
            onClick={pick}
            onPointerOver={(e) => {
              e.stopPropagation()
              onHover(part)
            }}
            onPointerOut={() => onHover(null)}
          >
            {selected === part && part !== 'air' && (
              <Outlines name="outline" screenspace thickness={2.5} color={outlineColor(part)} opacity={0.85} transparent angle={0.5} />
            )}
            {selected !== part && hovered === part && part !== 'air' && (
              <Outlines name="outline" screenspace thickness={1.5} color="#777777" opacity={0.5} transparent angle={0.5} />
            )}
          </mesh>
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

export const preloadModels = () => MODELS.forEach((m) => useGLTF.preload(m.file))
