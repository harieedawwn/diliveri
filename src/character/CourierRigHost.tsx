import { useEffect, useMemo, type MutableRefObject } from 'react';
import { useThree } from '@react-three/fiber';
import type { CourierGender } from '../game/types';
import { GltfCourierRig } from './GltfCourierRig';
import { preloadCourierModel, useCourierGLTF } from './models';
import type { CharacterRig } from './types';

export interface CourierRigHostProps {
  gender: CourierGender;
  parcelCount: number;
  rigRef: MutableRefObject<CharacterRig | null>;
  onRigReady?: (rig: CharacterRig) => void;
}

/**
 * Mounts the active GLB courier rig via useGLTF + MeshoptDecoder, preloads the alternate
 * variant for instant NỮ/NAM swaps, keeps parcel state synced, and disposes cleanly on swap.
 */
export function CourierRigHost({ gender, parcelCount, rigRef, onRigReady }: CourierRigHostProps) {
  const { scene } = useThree();
  const gltf = useCourierGLTF(gender);

  useEffect(() => {
    preloadCourierModel(gender === 'female' ? 'male' : 'female');
  }, [gender]);

  const rig = useMemo(
    () => new GltfCourierRig(gltf.scene, gltf.animations, gender),
    [gltf, gender],
  );

  useEffect(() => {
    rig.setParcelCount(parcelCount);
  }, [rig, parcelCount]);

  useEffect(() => {
    scene.add(rig.group);
    rigRef.current = rig;
    onRigReady?.(rig);
    return () => {
      if (rigRef.current === rig) {
        rigRef.current = null;
      }
      scene.remove(rig.group);
      rig.dispose();
    };
  }, [scene, rig, rigRef, onRigReady]);

  return null;
}
