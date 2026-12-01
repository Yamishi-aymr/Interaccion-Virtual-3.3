import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Escenario de SketchUp: unidades en metros, centrado en X/Z.
export async function cargarSalon(scene, physics) {
    const loader = new GLTFLoader();
    const url = new URL('../assets/models/Salon.glb', import.meta.url);
    const gltf = await loader.loadAsync(url.href);
    const salon = gltf.scene;
    salon.name = 'Salon-SketchUp';
    salon.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(salon);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    salon.position.x -= center.x;
    salon.position.z -= center.z;
    salon.position.y -= bounds.min.y;
    salon.traverse(obj => {
        if (!obj.isMesh) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        obj.receiveShadow = true;
        obj.castShadow = mats.every(m => m && !m.transparent);
    });
    scene.add(salon);

    // Colisiones simplificadas: suelo y cuatro límites cerrados.
    const x = size.x / 2;
    const z = size.z / 2;
    const h = size.y / 2;
    const t = 0.20;
    const box = (name, px, py, pz, hx, hy, hz) => physics.createStaticBox({
        name, position: { x: px, y: py, z: pz },
        halfExtents: { x: hx, y: hy, z: hz }
    });
    const floor = box('Salon-Suelo', 0, -0.1, 0, x, 0.1, z);
    const walls = [
        box('Salon-Pared-X-', -x + t/2, h, 0, t/2, h, z),
        box('Salon-Pared-X+',  x - t/2, h, 0, t/2, h, z),
        box('Salon-Pared-Z-', 0, h, -z + t/2, x, h, t/2),
        box('Salon-Pared-Z+', 0, h,  z - t/2, x, h, t/2)
    ];
    console.log('[SALON] Dimensiones:', size.toArray());
    return { salon, floor, walls, size };
}
