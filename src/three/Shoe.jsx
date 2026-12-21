import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF, Outlines } from '@react-three/drei'
import * as THREE from 'three'
import { createPartMaterial, stepMaterial, snapMaterial, FIXED_SURFACE } from './materials.js'
import { makeHeelPrint, makeLabel } from './textures.js'
import { MODELS, luminance } from '../data.js'

const REPEAT = { upper: 1, swoosh: 1.4, sole: 1, laces: 3, tongue: 1, heelTab: 1, lining: 1 }

// Materials live for the whole session and are shared by all three models,
// so colours keep blending smoothly when the model changes.
function useMaterials(design) {
  return useMemo(() => {
    const mats = {}
    for (const part of ['upper', 'swoosh', 'sole', 'laces', 'tongue', 'heelTab', 'lining']) {
      const surface = design.materials[part] || FIXED_SURFACE[part]
      mats[part] = createPartMaterial(surface, design.colors[part], REPEAT[part])
    }
    mats.air = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(design.colors.air),
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      specularIntensity: 1,
      ior: 1.5,
    })
    const label = makeLabel()
    const heel = makeHeelPrint()
    mats.tongueLabel = new THREE.MeshStandardMaterial({ map: label.tex, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })
    mats.heelPrint = heel
    mats.labelPrint = label
    mats.heelTab.map = heel.tex
    mats.heelTab.color.set('#ffffff')
    return mats
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

const tmp = new THREE.Color()

export default function Shoe({ design, selected, hovered, onSelect, onHover, reducedMotion }) {
  const model = MODELS.find((m) => m.id === design.model) || MODELS[0]
  const gltf = useGLTF(model.file)
  const mats = useMaterials(design)
  const group = useRef()
  const swap = useRef({ from: null, t: 1 })
  const prevModel = useRef(design.model)
  const heelColor = useRef(new THREE.Color(design.colors.heelTab))
  const printKey = useRef('')

  // apply the starting design instantly (no blend on first paint)
  useEffect(() => {
    for (const part of ['upper', 'swoosh', 'sole', 'laces', 'tongue', 'lining']) {
      snapMaterial(mats[part], design.colors[part], design.materials[part] || FIXED_SURFACE[part])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  const list = useMemo(() => {
    const out = []
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      // quantized meshes carry their scale/offset on the node, so keep it
      if (o.isMesh) {
        const position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3()
        o.matrixWorld.decompose(position, quaternion, scale)
        out.push({ name: o.name, geometry: o.geometry, position, quaternion, scale })
      }
    })
    return out
  }, [gltf])

  useFrame((state, dt) => {
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7)
    for (const part of ['upper', 'swoosh', 'sole', 'laces', 'tongue', 'lining']) {
      stepMaterial(mats[part], design.colors[part], design.materials[part] || FIXED_SURFACE[part], k)
    }
    tmp.set(design.colors.air)
    mats.air.color.lerp(tmp, k)
    // printed heel tab + tongue label follow their colours
    tmp.set(design.colors.heelTab)
    heelColor.current.lerp(tmp, k)
    const heelHex = '#' + heelColor.current.getHexString()
    const swooshHex = '#' + mats.swoosh.color.getHexString()
    const tongueHex = '#' + mats.tongue.color.getHexString()
    const key = heelHex + swooshHex + tongueHex + design.text
    if (key !== printKey.current) {
      printKey.current = key
      const heelInk = luminance(heelHex) > 0.35 ? '#141414' : '#f4f4f2'
      mats.heelPrint.draw(heelHex, heelInk, design.text)
      const labelBg = luminance(swooshHex) > 0.5 ? '#141414' : '#f4f4f2'
      mats.labelPrint.draw(labelBg, swooshHex)
    }
    // model swap: a quick spin-and-grow
    const s = swap.current
    if (s.t < 1) s.t = Math.min(1, s.t + dt * 1.8)
    if (group.current) {
      const e = 1 - Math.pow(1 - s.t, 3)
      group.current.rotation.y = (1 - e) * -1.2
      group.current.scale.setScalar(0.82 + 0.18 * e)
      const time = state.clock.elapsedTime
      group.current.position.y = reducedMotion ? 0 : Math.sin(time * 0.9) * 0.045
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
        {list.map(({ name, geometry, position, quaternion, scale }) => {
          const part = name === 'tongueLabel' ? 'tongue' : name
          const material = mats[name]
          const isSel = selected === part && name !== 'tongueLabel'
          return (
            <mesh
              key={design.model + name}
              geometry={geometry}
              position={position}
              quaternion={quaternion}
              scale={scale}
              material={material}
              userData={{ part }}
              renderOrder={name === 'air' ? 2 : 0}
              onClick={pick}
              onPointerOver={(e) => {
                e.stopPropagation()
                onHover(part)
              }}
              onPointerOut={() => onHover(null)}
            >
              {isSel && (
                <Outlines name="outline" screenspace thickness={3} color={luminance(design.colors[part]) > 0.45 ? '#111111' : '#ffffff'} opacity={0.9} transparent angle={0.4} />
              )}
              {!isSel && hovered === part && name !== 'tongueLabel' && (
                <Outlines name="outline" screenspace thickness={2} color="#777777" opacity={0.5} transparent angle={0.4} />
              )}
            </mesh>
          )
        })}
      </group>
    </group>
  )
}

export const preloadModels = () => MODELS.forEach((m) => useGLTF.preload(m.file))
