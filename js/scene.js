
/* =====================================================
   PRACTICA 3.2 - INTERACCION VIRTUAL
   MODULO: SCENE.JS

   Escenario 3D:
   - 4 mesas de trabajo
   - 20 objetos geométricos
   - 4 recipientes
   - Suelo y paredes
   - Iluminación ambiental

   Three.js + Cannon-es
===================================================== */

import * as THREE from 'three';
import { cargarSalon } from './salon.js';

import {
    randomRange,
    shuffleArray,
    CATEGORIES,
    TABLE_POSITIONS,
    CONTAINER_POSITIONS
} from './utils.js';


// =============================================
// CONFIGURACIÓN DEL LABORATORIO
// =============================================

const SCENE_CONFIG = {

    floorSize: 8.6,

    wallHeight: 3.5,

    wallThickness: 0.3,

    tableWidth: 1.55,

    tableDepth: 1.25,

    tableHeight: 0.72,

    tableThickness: 0.12,

    tableLegHeight: 0.66,

    objectsPerTable: 5,

    totalObjects: 20,

    containerWidth: 0.78,

    containerDepth: 0.78,

    containerHeight: 0.58,

    containerWallThickness: 0.06, 
        figureScale: 0.6  // 1 = tamaño original

};


// =============================================
// MATERIALES VISUALES
// =============================================


const COLORS = {

    // Ambiente pastel
    floor: 0xD9E2ED,
    floorGrid: 0xB5B6D4,

    // Mobiliario
    table: 0xC4C5DD,
    tableEdge: 0xA6DDE8,

    // Figuras
    sphere: 0x69BFE6,
    cube: 0xE99AAE,
    pyramid: 0xEBC77D,
    hexagonalPrism: 0xB49BD9,

    // Recipientes
    containerBase: 0xD5D0E5,

    // Paredes
    walls: 0xD9D0E8

};

// =============================================
// CREAR MATERIALES
// =============================================

function createMaterials() {

    return {

        floor: new THREE.MeshStandardMaterial({

            color: COLORS.floor,

            roughness: 0.85,

            metalness: 0.2

        }),


        table: new THREE.MeshStandardMaterial({

            color: COLORS.table,

            roughness: 0.55,

            metalness: 0.55

        }),


        tableEdge: new THREE.MeshStandardMaterial({

            color: COLORS.tableEdge,

            emissive: COLORS.tableEdge,

            emissiveIntensity: 0.35,

            metalness: 0.65,

            roughness: 0.3

        }),


        containerBase: new THREE.MeshStandardMaterial({

            color: COLORS.containerBase,

            metalness: 0.65,

            roughness: 0.35

        }),



        wall: new THREE.MeshStandardMaterial({

            color: COLORS.walls,

            roughness: 0.9,

            metalness: 0.05,

            transparent: true,

            opacity: 0.88,

            side: THREE.DoubleSide,

            depthWrite: true

        })


    };

}


// =============================================
// MATERIALES DE CATEGORÍAS
// =============================================

function createCategoryMaterials() {

    return {

        sphere: new THREE.MeshStandardMaterial({

            color: COLORS.sphere,

            roughness: 0.24,

            metalness: 0.25,

            emissive: COLORS.sphere,

            emissiveIntensity: 0.08

        }),


        cube: new THREE.MeshStandardMaterial({

            color: COLORS.cube,

            roughness: 0.3,

            metalness: 0.2,

            emissive: COLORS.cube,

            emissiveIntensity: 0.06

        }),


        pyramid: new THREE.MeshStandardMaterial({

            color: COLORS.pyramid,

            roughness: 0.3,

            metalness: 0.25,

            emissive: COLORS.pyramid,

            emissiveIntensity: 0.08

        }),


        hexagonalPrism: new THREE.MeshStandardMaterial({

            color: COLORS.hexagonalPrism,

            roughness: 0.25,

            metalness: 0.3,

            emissive: COLORS.hexagonalPrism,

            emissiveIntensity: 0.08

        })

    };

}


// =============================================
// ILUMINACIÓN
// =============================================


function createLighting(scene) {
    const ambient = new THREE.HemisphereLight(0xf1f5ff, 0x8a8075, 0.85);
    scene.add(ambient);
    const fill = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(fill);
    const mainLight = new THREE.DirectionalLight(0xfff4e5, 1.5);
    mainLight.position.set(-4, 7, 3);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(1024, 1024);
    Object.assign(mainLight.shadow.camera, {left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 30});
    mainLight.shadow.camera.updateProjectionMatrix();
    mainLight.shadow.bias = -0.0002;
    mainLight.shadow.normalBias = 0.02;
    scene.add(mainLight, mainLight.target);
    return { ambient, fill, mainLight };
}


// =============================================
// CREAR SUELO
// =============================================

function createFloor(scene, physics, materials) {

    const size = SCENE_CONFIG.floorSize;


    // Suelo visual.
    const geometry = new THREE.PlaneGeometry(

        size,

        size

    );


    const floor = new THREE.Mesh(

        geometry,

        materials.floor

    );


    floor.rotation.x = -Math.PI / 2;

    floor.position.y = 0;

    floor.receiveShadow = true;

    floor.name = 'Laboratory-Floor';

    scene.add(floor);


    // Suelo físico.
    physics.createStaticBox({

        position: {

            x: 0,

            y: -0.1,

            z: 0

        },

        halfExtents: {

            x: size / 2,

            y: 0.1,

            z: size / 2

        },

        name: 'Laboratory-Floor-Physics'

    });


    // Cuadrícula decorativa.
    const grid = new THREE.GridHelper(
    size,
    32,
    0xB8A8D9,
    0xC5D7E6
);
    grid.position.y = 0.008;

    scene.add(grid);


    return {

        floor,

        grid

    };

}


// =============================================
// CREAR PAREDES DEL LABORATORIO
// =============================================

function createWalls(scene, physics, materials) {

    const size = SCENE_CONFIG.floorSize;

    const half = size / 2;

    const height = SCENE_CONFIG.wallHeight;

    const thickness = SCENE_CONFIG.wallThickness;


    const walls = [];


    const definitions = [

        {

            name: 'Wall-Back',

            position: {

                x: 0,

                y: height / 2,

                z: -half

            },

            dimensions: {

                x: half,

                y: height / 2,

                z: thickness / 2

            },

            visual: {

                x: size,

                y: height,

                z: thickness

            }

        },


        {

            name: 'Wall-Front',

            position: {

                x: 0,

                y: height / 2,

                z: half

            },

            dimensions: {

                x: half,

                y: height / 2,

                z: thickness / 2

            },

            visual: {

                x: size,

                y: height,

                z: thickness

            }

        },


        {

            name: 'Wall-Left',

            position: {

                x: -half,

                y: height / 2,

                z: 0

            },

            dimensions: {

                x: thickness / 2,

                y: height / 2,

                z: half

            },

            visual: {

                x: thickness,

                y: height,

                z: size

            }

        },


        {

            name: 'Wall-Right',

            position: {

                x: half,

                y: height / 2,

                z: 0

            },

            dimensions: {

                x: thickness / 2,

                y: height / 2,

                z: half

            },

            visual: {

                x: thickness,

                y: height,

                z: size

            }

        }

    ];


    definitions.forEach(definition => {

        // Visual.
        const mesh = new THREE.Mesh(

            new THREE.BoxGeometry(

                definition.visual.x,

                definition.visual.y,

                definition.visual.z

            ),

            materials.wall

        );


        mesh.position.set(

            definition.position.x,

            definition.position.y,

            definition.position.z

        );


        mesh.name = definition.name;

        scene.add(mesh);


        // Física.
        physics.createStaticBox({

            position: definition.position,

            halfExtents: definition.dimensions,

            name: `${definition.name}-Physics`

        });


        walls.push(mesh);

    });


    return walls;

}


// =============================================
// CREAR MESA DE TRABAJO
// =============================================

function createTable(scene, physics, position, index, materials) {

    const group = new THREE.Group();

    group.name = `Work-Table-${index + 1}`;


    const width = SCENE_CONFIG.tableWidth;

    const depth = SCENE_CONFIG.tableDepth;

    const tableHeight = SCENE_CONFIG.tableHeight;

    const thickness = SCENE_CONFIG.tableThickness;

    const legHeight = SCENE_CONFIG.tableLegHeight;


    // =================================
    // SUPERFICIE PRINCIPAL
    // =================================

    const top = new THREE.Mesh(

        new THREE.BoxGeometry(

            width,

            thickness,

            depth

        ),

        materials.table

    );


    top.position.y = tableHeight;

    top.name = `Table-${index + 1}-Surface`;

    group.add(top);


    // Borde luminoso.
    const edge = new THREE.Mesh(

        new THREE.BoxGeometry(

            width + 0.04,

            0.035,

            depth + 0.04

        ),

        materials.tableEdge

    );


    edge.position.y = tableHeight - thickness / 2;

    group.add(edge);


    // =================================
    // PATAS
    // =================================

    const legGeometry = new THREE.BoxGeometry(

        0.13,

        legHeight,

        0.13

    );


    const legPositions = [

        [-width / 2 + 0.15, -depth / 2 + 0.15],

        [width / 2 - 0.15, -depth / 2 + 0.15],

        [-width / 2 + 0.15, depth / 2 - 0.15],

        [width / 2 - 0.15, depth / 2 - 0.15]

    ];


    legPositions.forEach((offset, legIndex) => {

        const leg = new THREE.Mesh(

            legGeometry,

            materials.table

        );


        leg.position.set(

            offset[0],

            legHeight / 2,

            offset[1]

        );


        leg.name = `Table-${index + 1}-Leg-${legIndex + 1}`;

        group.add(leg);


        // Colisión física de cada pata.
        physics.createStaticBox({

            position: {

                x: position.x + offset[0],

                y: legHeight / 2,

                z: position.z + offset[1]

            },

            halfExtents: {

                x: 0.065,

                y: legHeight / 2,

                z: 0.065

            },

            name: `Table-${index + 1}-Leg-Physics`

        });

    });


    group.position.set(

        position.x,

        0,

        position.z

    );


    scene.add(group);


    // Colisión física de la superficie.
    physics.createStaticBox({

        position: {

            x: position.x,

            y: tableHeight,

            z: position.z

        },

        halfExtents: {

            x: width / 2,

            y: thickness / 2,

            z: depth / 2

        },

        name: `Table-${index + 1}-Top-Physics`

    });


    return {

        id: index + 1,

        mesh: group,

        position: group.position.clone(),

        width,

        depth,

        height: tableHeight

    };

}


// =============================================
// CREAR ETIQUETA 3D
// =============================================

function createLabel(scene, text, color, position) {

    const canvas = document.createElement('canvas');

    canvas.width = 512;

    canvas.height = 128;


    const context = canvas.getContext('2d');


    // Fondo.
    context.fillStyle = 'rgba(248, 245, 252, 0.95)';

    context.fillRect(

        0,

        0,

        canvas.width,

        canvas.height

    );


    // Borde.
    context.strokeStyle = color;

    context.lineWidth = 6;

    context.strokeRect(

        4,

        4,

        canvas.width - 8,

        canvas.height - 8

    );


    // Texto.
    context.font = 'bold 42px Arial';

    context.textAlign = 'center';

    context.textBaseline = 'middle';

    context.fillStyle = '#526078';

    context.fillText(

        text.toUpperCase(),

        canvas.width / 2,

        canvas.height / 2

    );


    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;


    const material = new THREE.SpriteMaterial({

        map: texture,

        transparent: true,

        depthWrite: false

    });


    const sprite = new THREE.Sprite(material);


    sprite.scale.set(

        0.95,

        0.24,

        1

    );


    sprite.position.copy(position);

    sprite.name = `Label-${text}`;


    scene.add(sprite);


    return sprite;

}


// =============================================
// CREAR RECIPIENTE VISUAL
// =============================================

function createContainerVisual(

    scene,

    physics,

    position,

    category,

    index,

    materials

) {

    const width = SCENE_CONFIG.containerWidth;

    const depth = SCENE_CONFIG.containerDepth;

    const height = SCENE_CONFIG.containerHeight;

    const thickness = SCENE_CONFIG.containerWallThickness;


    const categoryData = CATEGORIES[category.toUpperCase()];


    if (!categoryData) {

        throw new Error(

            `Categoría de recipiente inválida: ${category}`

        );

    }


    const color = categoryData.color;


    const accentMaterial = new THREE.MeshStandardMaterial({

        color,

        emissive: color,

        emissiveIntensity: 0.35,

        metalness: 0.55,

        roughness: 0.3

    });


    // Material opaco para que las paredes de las cajas sean visibles
    // desde cualquier ángulo, también en Meta Quest 3.
    const wallMaterial = new THREE.MeshStandardMaterial({

        color,

        emissive: color,

        emissiveIntensity: 0.08,

        transparent: false,

        opacity: 1,

        metalness: 0.08,

        roughness: 0.72,

        side: THREE.DoubleSide,

        depthWrite: true

    });


    const group = new THREE.Group();

    group.name = `Container-${category}`;


    // =================================
    // FONDO DEL RECIPIENTE
    // =================================

    const bottom = new THREE.Mesh(

        new THREE.BoxGeometry(

            width + thickness * 2,

            thickness,

            depth + thickness * 2

        ),

        materials.containerBase

    );


    bottom.position.y = -thickness / 2;
    bottom.castShadow = true;
    bottom.receiveShadow = true;

    group.add(bottom);


    // Borde luminoso del fondo.
    const baseBorder = new THREE.Mesh(

        new THREE.BoxGeometry(

            width + thickness * 2 + 0.04,

            0.025,

            depth + thickness * 2 + 0.04

        ),

        accentMaterial

    );


    baseBorder.position.y = -thickness / 2;
    baseBorder.castShadow = true;
    baseBorder.receiveShadow = true;

    group.add(baseBorder);


    // =================================
    // PAREDES DEL RECIPIENTE
    // =================================

    const wallDefinitions = [

        {

            name: 'Left',

            position: {

                x: -width / 2 - thickness / 2,

                y: height / 2,

                z: 0

            },

            dimensions: [

                thickness,

                height,

                depth

            ]

        },


        {

            name: 'Right',

            position: {

                x: width / 2 + thickness / 2,

                y: height / 2,

                z: 0

            },

            dimensions: [

                thickness,

                height,

                depth

            ]

        },


        {

            name: 'Front',

            position: {

                x: 0,

                y: height / 2,

                z: depth / 2 + thickness / 2

            },

            dimensions: [

                width,

                height,

                thickness

            ]

        },


        {

            name: 'Back',

            position: {

                x: 0,

                y: height / 2,

                z: -depth / 2 - thickness / 2

            },

            dimensions: [

                width,

                height,

                thickness

            ]

        }

    ];


    wallDefinitions.forEach(definition => {

        const wall = new THREE.Mesh(

            new THREE.BoxGeometry(

                ...definition.dimensions

            ),

            wallMaterial

        );


        // Las paredes son hijas del grupo: sus coordenadas deben ser locales.
        // Antes se sumaba la posición mundial aquí y también en group.position,
        // desplazando las paredes fuera de la caja y dejando solo sombras visibles.
        wall.position.set(

            definition.position.x,

            definition.position.y,

            definition.position.z

        );


        wall.name = `Container-${category}-${definition.name}`;
        wall.castShadow = true;
        wall.receiveShadow = true;

        group.add(wall);

    });


    group.position.set(

        position.x,

        0,

        position.z

    );


    scene.add(group);


    // =================================
    // CUERPOS FÍSICOS
    // =================================

    const physicalContainer = physics.createContainer({

        position,

        width,

        depth,

        height,

        wallThickness: thickness,

        name: `Container-${category}`

    });


    // =================================
    // SENSOR LÓGICO DE LA BOCA
    // =================================
    // El nodo queda como hijo del grupo visual para mantener la misma
    // transformación que la caja. La detección se calcula en game.js
    // usando el cruce descendente del plano superior y su abertura útil.

    const categoryCode = {
        sphere: 'ESF',
        cube: 'CUB',
        pyramid: 'PIR',
        hexagonalPrism: 'HEX'
    }[category];

    const containerCode = `CONT-${categoryCode}`;
    const sensorNode = new THREE.Object3D();
    sensorNode.name = `SENSOR-${containerCode}`;
    sensorNode.position.set(0, height, 0);
    group.add(sensorNode);

    const mouthSensor = {
        id: `SENSOR-${containerCode}`,
        // ID legible del contenedor y el ID numérico del backend son
        // campos distintos; ambos quedan vinculados al mismo sensor.
        containerId: containerCode,
        backendContainerId: index + 1,
        category,
        // Vinculación explícita entre ID del contenedor y prefijo de figuras permitido.
        allowedObjectPrefix: categoryCode,
        allowedCategory: category,
        node: sensorNode,
        planeY: position.y + height,
        minX: position.x - (width / 2 - thickness),
        maxX: position.x + (width / 2 - thickness),
        minZ: position.z - (depth / 2 - thickness),
        maxZ: position.z + (depth / 2 - thickness),
        width: width - thickness * 2,
        depth: depth - thickness * 2
    };


    // =================================
    // ETIQUETA
    // =================================

    const label = createLabel(

        scene,

        categoryData.name,

        categoryData.hexColor,

        new THREE.Vector3(

            position.x,

            position.y + height + 0.34,

            position.z

        )

    );


    return {

        // id numérico se conserva para el contrato de la API/MySQL.
        id: index + 1,
        backendId: index + 1,
        // Identificador estable para vincular caja, sensor y categoría.
        code: containerCode,
        containerId: containerCode,
        sensor: mouthSensor,

        category: category.toLowerCase(),

        categoryName: categoryData.name,

        color,

        mesh: group,

        label,

        physics: physicalContainer,

        position: new THREE.Vector3(

            position.x,

            position.y,

            position.z

        ),

        width,

        depth,

        height,

        objectsInside: []

    };

}


// =============================================
// CREAR GEOMETRÍA DE OBJETOS
// =============================================

function createObjectGeometry(category) {

    const s = SCENE_CONFIG.figureScale;

    switch (category) {

        case 'sphere':
            return new THREE.SphereGeometry(0.20 * s, 24, 18);

        case 'cube':
            return new THREE.BoxGeometry(0.38 * s, 0.38 * s, 0.38 * s);

        case 'pyramid':
            return new THREE.ConeGeometry(0.28 * s, 0.48 * s, 4);

        case 'hexagonalPrism':
            return new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.38 * s, 6, 1, false);

        default:
            throw new Error(`Geometría desconocida: ${category}`);
    }
}


// =============================================
// CONFIGURACIÓN FÍSICA DE OBJETOS
// =============================================

function getObjectPhysicsOptions(category) {

    const s = SCENE_CONFIG.figureScale;

    switch (category) {

        case 'sphere':
            return { mass: 0.75, shapeOptions: { radius: 0.20 * s } };

        case 'cube':
            return { mass: 0.95, shapeOptions: { width: 0.38 * s, height: 0.38 * s, depth: 0.38 * s } };

        case 'pyramid':
            return { mass: 0.85, shapeOptions: { width: 0.56 * s, height: 0.48 * s, depth: 0.56 * s } };

        case 'hexagonalPrism':
            return { mass: 0.90, shapeOptions: { radius: 0.22 * s, height: 0.38 * s } };

        default:
            throw new Error(`Física desconocida: ${category}`);
    }
}


// =============================================
// POSICIONES DE LOS OBJETOS EN LAS MESAS
// =============================================

function getTableObjectPositions(table, count) {

    // Cinco posiciones compactas dentro de la superficie reducida.
    const offsets = [
        [-0.38, -0.28],
        [0, -0.28],
        [0.38, -0.28],
        [-0.19, 0.28],
        [0.19, 0.28]
    ];


    const positions = [];


    for (let i = 0; i < count; i++) {

        const offset = offsets[i];


        positions.push({

            x: table.x + offset[0] + randomRange(-0.025, 0.025),

                        y: SCENE_CONFIG.tableHeight + 0.24,

            z: table.z + offset[1] + randomRange(-0.025, 0.025)

        });

    }


    return positions;

}


// =============================================
// CREAR OBJETO GEOMÉTRICO
// =============================================

function createGeometricObject(

    scene,

    physics,

    category,

    position,

    categoryMaterials,

    index,

    tableIndex,

    code

) {

    const geometry = createObjectGeometry(category);

    const material = categoryMaterials[category];


    const mesh = new THREE.Mesh(

        geometry,

        material

    );


    mesh.position.set(

        position.x,

        position.y,

        position.z

    );


    mesh.rotation.set(

        randomRange(-0.2, 0.2),

        randomRange(0, Math.PI * 2),

        randomRange(-0.2, 0.2)

    );


    mesh.castShadow = true;

    mesh.receiveShadow = true;

    mesh.name = `Object-${category}-${index}`;


    // =================================
    // DATOS FÍSICOS
    // =================================

    const physicsOptions = getObjectPhysicsOptions(category);


    const body = physics.createDynamicBody({

        category,

        position,

        mass: physicsOptions.mass,

        shapeOptions: physicsOptions.shapeOptions,

        friction: 0.5,

        restitution: 0.12,

        name: mesh.name

    });


    // Sincronizar rotación inicial.
    body.quaternion.setFromEuler(

        mesh.rotation.x,

        mesh.rotation.y,

        mesh.rotation.z

    );


    // =================================
    // DATOS DEL OBJETO
    // =================================

    const objectData = {

        id: code,

        code,

        category,

        categoryName: CATEGORIES[category.toUpperCase()].name,

        mesh,

        body,

        tableIndex,

        initialPosition: new THREE.Vector3(

            position.x,

            position.y,

            position.z

        ),

        isGrabbed: false,

        isClassified: false,

        isCorrect: false,

        isBeingProcessed: false

    };


    // Datos para interacción.
    mesh.userData.objectData = objectData;

    mesh.userData.objectId = objectData.id;

    mesh.userData.category = category;

    mesh.userData.isGrabbable = true;


    body.userData.objectData = objectData;


    scene.add(mesh);


    return objectData;

}


// =============================================
// GENERAR LOS 20 OBJETOS
// =============================================

function createAllObjects(scene, physics, tables, categoryMaterials) {
    const categories = [];

    Object.keys(CATEGORIES).forEach(categoryKey => {
        const category = CATEGORIES[categoryKey];
        for (let i = 0; i < category.count; i++) {
            categories.push(category.id);
        }
    });

    const shuffledCategories = shuffleArray(categories);
    const objects = [];
    const categoryCounters = Object.fromEntries(
        Object.values(CATEGORIES).map(category => [category.id, 0])
    );
    let objectIndex = 0;

    tables.forEach((table, tableIndex) => {
        const positions = getTableObjectPositions(
            table.position,
            SCENE_CONFIG.objectsPerTable
        );

        for (let i = 0; i < SCENE_CONFIG.objectsPerTable; i++) {
            const category = shuffledCategories[objectIndex];
            const position = positions[i];
            const definition = Object.values(CATEGORIES)
                .find(item => item.id === category);

            categoryCounters[category] += 1;
            const code = `${definition.codePrefix}-${String(categoryCounters[category]).padStart(2, '0')}`;

            const object = createGeometricObject(
                scene,
                physics,
                category,
                position,
                categoryMaterials,
                objectIndex + 1,
                tableIndex,
                code
            );

            objects.push(object);
            objectIndex++;
        }
    });

    console.log(`[SCENE] ${objects.length} objetos generados.`, categoryCounters);
    return objects;
}


// =============================================
// CREAR ELEMENTOS DECORATIVOS
// =============================================

function createDecorations(scene) {

    const decorations = [];


    // Anillo central decorativo.
    const ringGeometry = new THREE.TorusGeometry(

        0.8,

        0.015,

        8,

        80

    );


    const ringMaterial = new THREE.MeshBasicMaterial({

        color: 0x7865FF,

        transparent: true,

        opacity: 0.5

    });


    const ring = new THREE.Mesh(

        ringGeometry,

        ringMaterial

    );


    ring.rotation.x = Math.PI / 2;

    ring.position.set(

        0,

        0.025,

        0

    );


    scene.add(ring);

    decorations.push(ring);


    // Marcadores luminosos en el suelo.
    const markerMaterial = new THREE.MeshBasicMaterial({

        color: 0x28D9FF,

        transparent: true,

        opacity: 0.5

    });


    const markerGeometry = new THREE.TorusGeometry(

        0.12,

        0.012,

        6,

        24

    );


    const markerPositions = [

        [-5.5, -5.5],

        [5.5, -5.5],

        [-5.5, 5.5],

        [5.5, 5.5]

    ];


    markerPositions.forEach((position, index) => {

        const marker = new THREE.Mesh(

            markerGeometry,

            markerMaterial

        );


        marker.rotation.x = Math.PI / 2;

        marker.position.set(

            position[0],

            0.025,

            position[1]

        );


        marker.name = `Floor-Marker-${index + 1}`;

        scene.add(marker);

        decorations.push(marker);

    });


    return decorations;

}


// =============================================
// CREAR ESCENA COMPLETA
// =============================================

export async function createLaboratoryScene(scene, physics) {

    console.log(

        '[SCENE] Construyendo laboratorio 3D...'

    );


    // =================================
    // CONFIGURAR ESCENA
    // =================================

    scene.background = new THREE.Color(0xdce2ea);

    scene.fog = null;


    const materials = createMaterials();

    const categoryMaterials = createCategoryMaterials();


    // =================================
    // ILUMINACIÓN
    // =================================

    const lights = createLighting(scene);


    // =================================
    // SUELO
    // =================================

    const { salon, floor, walls } = await cargarSalon(scene, physics);


    // =================================
    // PAREDES
    // =================================

    // Los límites físicos se crean en salon.js.


    // =================================
    // MESAS
    // =================================

    const tables = [];


    TABLE_POSITIONS.forEach((position, index) => {

        const table = createTable(

            scene,

            physics,

            position,

            index,

            materials

        );


        tables.push(table);

    });


    // =================================
    // RECIPIENTES
    // =================================

    const categoryKeys = [

        'sphere',

        'cube',

        'pyramid',

        'hexagonalPrism'

    ];


    const containers = [];


    categoryKeys.forEach((category, index) => {

        const container = createContainerVisual(

            scene,

            physics,

            CONTAINER_POSITIONS[index],

            category,

            index,

            materials

        );


        containers.push(container);

    });


    // =================================
    // OBJETOS
    // =================================

    const objects = createAllObjects(

        scene,

        physics,

        tables,

        categoryMaterials

    );


    // =================================
    // DECORACIONES
    // =================================

    const decorations = [];


    // =================================
    // RESULTADO
    // =================================

    console.log(

        '[SCENE] Laboratorio creado correctamente.'

    );


    console.log({

        mesas: tables.length,

        recipientes: containers.length,

        objetos: objects.length,

        categorias: categoryKeys.length,

        cuerposFisicos: physics.getStats().bodies

    });


    return {

        scene,

        salon,

        floor,

        walls,

        tables,

        containers,

        objects,

        decorations,

        lights,

        materials,

        categoryMaterials,

        config: SCENE_CONFIG

    };

}


// =============================================
// LIBERAR RECURSOS VISUALES
// =============================================

export function disposeLaboratoryScene(laboratory) {

    if (!laboratory) {
        return;
    }


    const resources = new Set();


    laboratory.scene.traverse(object => {

        if (object.geometry) {

            resources.add(object.geometry);

        }


        if (object.material) {

            const materials = Array.isArray(object.material)

                ? object.material

                : [object.material];


            materials.forEach(material => {

                if (!material) {
                    return;
                }


                resources.add(material);


                Object.values(material).forEach(value => {

                    if (value && value.isTexture) {

                        resources.add(value);

                    }

                });

            });

        }

    });


    resources.forEach(resource => {

        if (resource.dispose) {

            resource.dispose();

        }

    });


    console.log(

        '[SCENE] Recursos visuales liberados.'

    );

}
