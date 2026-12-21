import { Suspense, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, ContactShadows, Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import Shoe, { preloadModels } from './Shoe.jsx'
import { PART_VIEWS } from '../data.js'

export const FOV = 30
export const BASE_DISTANCE = 8.4
const TARGET = new THREE.Vector3(0, -0.05, 0)

// Distance that keeps the shoe the same size as the square poster image:
// height-fitted on wide stages, width-fitted on tall ones.
const fitDistance = (aspect) => BASE_DISTANCE * Math.max(1, 1 / aspect)

function viewPosition(view, distance, target = TARGET) {
  const r = distance * view.zoom
  return new THREE.Vector3(
    target.x + r * Math.sin(view.polar) * Math.sin(view.az),
    target.y + r * Math.cos(view.polar),
    target.z + r * Math.sin(view.polar) * Math.cos(view.az),
  )
}

function Rig({ apiRef, selected, reducedMotion, onFirstFrame, modelId }) {
  const controls = useRef()
  const { size, gl, scene, camera } = useThree()
  const lastInteraction = useRef(performance.now())
  const firstFrame = useRef(false)
  const aspect = size.width / Math.max(1, size.height)
  const dist = fitDistance(aspect)

  // initial pose (must match the poster render)
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const p = viewPosition(PART_VIEWS.overview, dist)
    c.setLookAt(p.x, p.y, p.z, TARGET.x, TARGET.y, TARGET.z, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // keep zoom limits relative to the fitted distance
  useEffect(() => {
    const c = controls.current
    if (!c) return
    c.minDistance = dist * 0.5
    c.maxDistance = dist * 1.45
    if (c.distance > c.maxDistance || c.distance < c.minDistance) c.dollyTo(dist, false)
  }, [dist])

  const goTo = (view, animate = !reducedMotion) => {
    const c = controls.current
    if (!c) return
    lastInteraction.current = performance.now()
    // turn the shortest way round
    const cur = c.azimuthAngle
    let az = view.az
    while (az - cur > Math.PI) az -= Math.PI * 2
    while (cur - az > Math.PI) az += Math.PI * 2
    c.rotateTo(az, view.polar, animate)
    c.dollyTo(dist * view.zoom, animate)
    c.moveTo(TARGET.x, TARGET.y, TARGET.z, animate)
  }

  useEffect(() => {
    if (selected) goTo(PART_VIEWS[selected] || PART_VIEWS.overview)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])

  const prevModel = useRef(modelId)
  useEffect(() => {
    if (prevModel.current === modelId) return
    prevModel.current = modelId
    goTo(PART_VIEWS.overview)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelId])

  useImperativeHandle(apiRef, () => ({
    reset: () => goTo(PART_VIEWS.overview),
    rotate: (daz, dpolar) => {
      lastInteraction.current = performance.now()
      controls.current?.rotate(daz, dpolar, !reducedMotion)
    },
    zoom: (f) => {
      lastInteraction.current = performance.now()
      const c = controls.current
      if (c) c.dollyTo(THREE.MathUtils.clamp(c.distance * f, c.minDistance, c.maxDistance), !reducedMotion)
    },
    capture: () => capture(gl, scene, camera),
  }))

  useFrame((state, dt) => {
    if (!firstFrame.current) {
      firstFrame.current = true
      requestAnimationFrame(() => onFirstFrame?.())
    }
    const idle = performance.now() - lastInteraction.current
    if (!reducedMotion && idle > 4500 && !controls.current?.active) {
      controls.current?.rotate(dt * 0.16, 0, false)
    }
  })

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minPolarAngle={0.25}
      maxPolarAngle={1.78}
      minDistance={dist * 0.5}
      maxDistance={dist * 1.45}
      smoothTime={reducedMotion ? 0 : 0.45}
      draggingSmoothTime={reducedMotion ? 0 : 0.12}
      truckSpeed={0}
      dollySpeed={0.6}
      mouseButtons={{ left: 1, middle: 0, right: 0, wheel: 16 }}
      touches={{ one: 32, two: 4096, three: 0 }}
      onStart={() => (lastInteraction.current = performance.now())}
      onEnd={() => (lastInteraction.current = performance.now())}
    />
  )
}

// Renders the current view to a PNG on a clean background.
function capture(gl, scene, camera) {
  const hidden = []
  scene.traverse((o) => {
    if (o.name === 'outline' && o.visible) {
      o.visible = false
      hidden.push(o)
    }
  })
  const prevRatio = gl.getPixelRatio()
  gl.setPixelRatio(Math.min(3, Math.max(2, prevRatio)))
  gl.render(scene, camera)
  const src = gl.domElement
  const W = 1600, H = 1200
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const g = out.getContext('2d')
  const grd = g.createRadialGradient(W / 2, H * 0.45, 50, W / 2, H / 2, W * 0.7)
  grd.addColorStop(0, '#ffffff')
  grd.addColorStop(1, '#ececec')
  g.fillStyle = grd
  g.fillRect(0, 0, W, H)
  const scale = Math.min((W * 0.92) / src.width, (H * 0.92) / src.height)
  const w = src.width * scale, h = src.height * scale
  g.drawImage(src, (W - w) / 2, (H - h) / 2, w, h)
  gl.setPixelRatio(prevRatio)
  hidden.forEach((o) => (o.visible = true))
  return out
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 6, 5]} intensity={1.1} />
      <Environment resolution={256} frames={1}>
        <group rotation={[-Math.PI / 3, 0, 1]}>
          <Lightformer form="rect" intensity={4} position={[0, 5, -9]} scale={[10, 10, 1]} />
          <Lightformer form="rect" intensity={2} rotation-y={Math.PI / 2} position={[-5, 1, -1]} scale={[50, 2, 1]} />
          <Lightformer form="rect" intensity={2} rotation-y={Math.PI / 2} position={[-5, -1, -1]} scale={[50, 2, 1]} />
          <Lightformer form="rect" intensity={2} rotation-y={-Math.PI / 2} position={[10, 1, 0]} scale={[50, 2, 1]} />
          <Lightformer form="ring" intensity={3} position={[2, 3, 6]} scale={3} />
        </group>
      </Environment>
    </>
  )
}

export default function Scene({ apiRef, design, selected, hovered, outlines = true, onSelect, onHover, reducedMotion, lowPower, active, onReady }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!ready) return
    const id = setTimeout(preloadModels, 600)
    return () => clearTimeout(id)
  }, [ready])
  return (
    <Canvas
      className="stage-canvas"
      frameloop={active ? 'always' : 'never'}
      dpr={lowPower ? [1, 1.5] : [1, 2]}
      gl={{ antialias: !lowPower, alpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }}
      camera={{ fov: FOV, near: 0.1, far: 100, position: [0, 0, BASE_DISTANCE] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.toneMappingExposure = 1.3
      }}
      onDoubleClick={() => apiRef.current?.reset()}
    >
      <Lights />
      <Suspense fallback={null}>
        <Shoe design={design} selected={outlines ? selected : null} hovered={outlines ? hovered : null} onSelect={onSelect} onHover={onHover} reducedMotion={reducedMotion} />
        <Rig
          apiRef={apiRef}
          selected={selected}
          reducedMotion={reducedMotion}
          modelId={design.model}
          onFirstFrame={() => {
            setReady(true)
            onReady?.()
          }}
        />
      </Suspense>
      <ContactShadows position={[0, -1.02, 0]} opacity={0.42} scale={7} blur={2.6} far={2.2} resolution={lowPower ? 256 : 512} frames={reducedMotion ? 1 : Infinity} />
    </Canvas>
  )
}
