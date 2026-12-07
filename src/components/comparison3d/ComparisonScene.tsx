import { Edges, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, type ComponentRef, type RefObject } from 'react';
import { Group, MathUtils, OrthographicCamera, Spherical, Vector3 } from 'three';
import { BAND, LENGTH, SLABS, TREES, WIDTH, type SlabKey } from '../beneath/data';
import { Infrastructure, Roots, SealedPaving, SlabBody, StreetPlanting, StreetSurface } from '../beneath/StreetModel';
import type { PartId, Selection } from '../compare/content';
import type { ComparisonSim } from '../compare/waterModel';
import { SharedRain, StreetWater } from './ComparisonWater';

export type ViewCommand = 'left' | 'right' | 'up' | 'down' | 'near' | 'far' | 'reset';

interface Props {
  sim: ComparisonSim;
  register: (draw: () => void) => () => void;
  selection: Selection | null;
  layer: SlabKey | null;
  reduced: boolean;
  stacked: boolean;
  command: RefObject<((command: ViewCommand) => void) | null>;
}

const HOME: [number, number, number] = [17, 15, 37];
const TARGET: [number, number, number] = [0, 1.4, 0];
const MIN_POLAR = 0.8;
const MAX_POLAR = 1.48;
const MIN_ZOOM = 0.72;
const MAX_ZOOM = 1.32;

type Box = { position: [number, number, number]; size: [number, number, number] };
const slabBox = (top: number, bottom: number, from: number, to: number): Box => ({
  position: [(from + to) / 2, (top + bottom) / 2, 0],
  size: [to - from + 0.04, top - bottom + 0.04, LENGTH + 0.07],
});
const FOCUS: Record<PartId, Box> = {
  soil: slabBox(...BAND.deep, -WIDTH / 2, WIDTH / 2),
  surface: slabBox(0.04, -0.01, -6.05, 0.53),
  sewer: { position: [-2.6, -1.08, LENGTH / 2 + 0.05], size: [0.91, 0.91, 0.09] },
  storage: slabBox(...BAND.substrate, 1.03, 7.52),
  roots: slabBox(...BAND.roots, 0.53, 6.4),
  paving: slabBox(0.058, 0, 4.55, 7.52),
  hollow: slabBox(0.13, -0.08, 1.03, 4.55),
  drain: { position: [0.73, 0.1, 5.82], size: [0.35, 0.13, 0.55] },
  tree: { position: [TREES[1][0], 2.75, TREES[1][1]], size: [4, 5.65, 4] },
};

function Highlight({ box, color }: { box: Box; color: string }) {
  return (
    <mesh position={box.position}>
      <boxGeometry args={box.size} />
      <meshBasicMaterial visible={false} />
      <Edges color={color} />
    </mesh>
  );
}

function ComparisonWorld({ sim, register, selection, layer, stacked, reduced, command }: Props) {
  const before = useRef<Group>(null);
  const after = useRef<Group>(null);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, gl, invalidate } = useThree();
  const sharedCamera = camera as OrthographicCamera;

  useLayoutEffect(() => register(invalidate), [invalidate, register]);

  useLayoutEffect(() => {
    const orbit = controls.current!;
    const offset = new Vector3();
    const angles = new Spherical();
    command.current = (action) => {
      if (action === 'reset') {
        sharedCamera.position.set(...HOME);
        orbit.target.set(...TARGET);
        sharedCamera.zoom = 1;
      } else if (action === 'near' || action === 'far') {
        sharedCamera.zoom = MathUtils.clamp(sharedCamera.zoom * (action === 'near' ? 1.12 : 1 / 1.12), MIN_ZOOM, MAX_ZOOM);
      } else {
        angles.setFromVector3(offset.copy(sharedCamera.position).sub(orbit.target));
        if (action === 'left') angles.theta += 0.15;
        if (action === 'right') angles.theta -= 0.15;
        if (action === 'up') angles.phi -= 0.13;
        if (action === 'down') angles.phi += 0.13;
        sharedCamera.position.copy(orbit.target).add(offset.setFromSpherical(angles));
      }
      sharedCamera.updateProjectionMatrix();
      orbit.update();
      invalidate();
    };
    command.current('reset');
    return () => { command.current = null; };
  }, [command, invalidate, sharedCamera]);

  // One model shell and one camera are drawn into both viewports. Only the street treatment and its water change.
  useFrame(({ size, scene }) => {
    const width = stacked ? size.width : Math.floor(size.width / 2);
    const height = stacked ? Math.floor(size.height / 2) : size.height;
    const scale = Math.min(width / 32, height / 24);
    if (scale <= 0) return;
    sharedCamera.left = -width / (2 * scale);
    sharedCamera.right = width / (2 * scale);
    sharedCamera.top = height / (2 * scale);
    sharedCamera.bottom = -height / (2 * scale);
    sharedCamera.updateProjectionMatrix();

    gl.setScissorTest(true);
    before.current!.visible = true;
    after.current!.visible = false;
    gl.setViewport(0, stacked ? size.height - height : 0, width, height);
    gl.setScissor(0, stacked ? size.height - height : 0, width, height);
    gl.render(scene, sharedCamera);
    before.current!.visible = false;
    after.current!.visible = true;
    gl.setViewport(stacked ? 0 : size.width - width, 0, width, height);
    gl.setScissor(stacked ? 0 : size.width - width, 0, width, height);
    gl.render(scene, sharedCamera);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
  }, 1);

  return (
    <>
      <hemisphereLight args={['#c9d7f0', '#3a2e23', 1.75]} />
      <directionalLight position={[-19, 32, 14]} intensity={2.05} color="#fff1dc" />
      <directionalLight position={[19, 10, -14]} intensity={0.7} color="#6fb6ff" />
      <directionalLight position={[6, 4, -26]} intensity={0.45} color="#22e4ff" />
      <StreetSurface planting={false} />
      <Infrastructure />
      {SLABS.map((layer) => <SlabBody key={layer} layer={layer} />)}
      {layer && <Highlight key={layer} box={slabBox(...BAND[layer], -WIDTH / 2, WIDTH / 2)} color="#9fefff" />}
      <SharedRain sim={sim} />
      <group ref={before}>
        <SealedPaving />
        <StreetWater kind="before" sim={sim} />
        {selection?.kind === 'before' && <Highlight key={selection.id} box={FOCUS[selection.id]} color="#75f0ff" />}
      </group>
      <group ref={after}>
        <StreetPlanting />
        <Roots />
        <StreetWater kind="after" sim={sim} />
        {selection?.kind === 'after' && <Highlight key={selection.id} box={FOCUS[selection.id]} color="#81f4bf" />}
      </group>
      <OrbitControls ref={controls} domElement={gl.domElement} enablePan={false} enableDamping={!reduced}
        target={TARGET} minAzimuthAngle={-0.98} maxAzimuthAngle={0.98}
        minPolarAngle={MIN_POLAR} maxPolarAngle={MAX_POLAR} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} />
    </>
  );
}

export default function ComparisonScene(props: Props) {
  return (
    <Canvas orthographic frameloop="demand" dpr={[1, 1.65]} camera={{ position: HOME, near: 0.1, far: 160 }}
      gl={{ antialias: true, alpha: true }}
      fallback={<p className="compare3d-loading" role="status">3D is unavailable in this browser. Switch to the 2D comparison to see the water move.</p>}>
      <ComparisonWorld {...props} />
    </Canvas>
  );
}
