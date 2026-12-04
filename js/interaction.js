
/* =====================================================
   PRACTICA 3.2 - INTERACCION VIRTUAL
   MODULO: INTERACTION.JS

   Interacción física mediante seguimiento de manos.

   Funciones:
   - Selección de objetos.
   - Detección de proximidad.
   - Raycasting de apoyo.
   - Agarre mediante pinza.
   - Movimiento de objetos.
   - Liberación física.
   - Control de agarres simultáneos.
===================================================== */

import * as THREE from 'three';


// =============================================
// CONFIGURACIÓN
// =============================================

const INTERACTION_CONFIG = {

    // Distancia máxima para seleccionar una figura.
    grabDistance: 0.30,

    // Distancia para considerar que una figura
    // está siendo manipulada.
    selectionDistance: 0.42,

    // Velocidad máxima al soltar un objeto.
    maxReleaseSpeed: 3.5,

    // Masa original de cada categoría.
    masses: {

        sphere: 0.75,

        cube: 0.95,

        pyramid: 0.85,

        hexagonalPrism: 0.90

    }

};


// =============================================
// CREAR SISTEMA DE INTERACCIÓN
// =============================================

export function createInteractionSystem({

    xr,

    physics,

    objects,

    camera = null,

    hud = null

}) {

    console.log(

        '[INTERACTION] Inicializando interacción...'

    );


    if (!xr || !physics || !objects) {

        throw new Error(

            '[INTERACTION] Faltan dependencias obligatorias.'

        );

    }


    // =================================
    // ESTADO GENERAL
    // =================================

    const raycaster = new THREE.Raycaster();

    const direction = new THREE.Vector3();

    const temporaryPosition = new THREE.Vector3();


    const grabbedObjects = new Map();

    const selectedObjects = new Map();


    let disposed = false;


    // =================================
    // VALIDAR OBJETO
    // =================================

    function isGrabbable(object) {

        if (!object) {
            return false;
        }


        if (!object.mesh || !object.body) {
            return false;
        }


        if (object.isClassified) {
            return false;
        }


        if (object.isGrabbed) {
            return false;
        }


        if (object.isBeingProcessed) {
            return false;
        }


        return true;

    }


    // =================================
    // OBTENER POSICIÓN MUNDIAL
    // =================================

    function getObjectPosition(object) {

        object.mesh.getWorldPosition(

            temporaryPosition

        );


        return temporaryPosition.clone();

    }


    // =================================
    // DISTANCIA ENTRE MANO Y OBJETO
    // =================================

    function getDistanceToObject(handPosition, object) {

        const objectPosition = getObjectPosition(object);


        return handPosition.distanceTo(

            objectPosition

        );

    }


    // =================================
    // BUSCAR OBJETO CERCANO
    // =================================

    function findNearestObject(handPosition, handState) {

        let nearestObject = null;

        let nearestDistance =

            INTERACTION_CONFIG.grabDistance;


        for (const object of objects) {

            if (!isGrabbable(object)) {
                continue;
            }


            const distance = getDistanceToObject(

                handPosition,

                object

            );


            if (distance < nearestDistance) {

                nearestDistance = distance;

                nearestObject = object;

            }

        }


        return {

            object: nearestObject,

            distance: nearestDistance

        };

    }


    // =================================
    // RAYCASTING DE APOYO
    // =================================

    /**
     * Proyecta un rayo desde la muñeca hacia
     * el dedo índice.
     *
     * Sirve como apoyo para seleccionar una
     * figura cuando la trayectoria la atraviesa.
     */
    function raycastHandObjects(handState) {

        if (!handState || !handState.tracked || !handState.controller) return null;

        const controller = handState.controller;
        controller.updateMatrixWorld(true);

        const origin = new THREE.Vector3();
        const rayDirection = new THREE.Vector3();
        controller.getWorldPosition(origin);
        rayDirection.set(0, 0, -1).transformDirection(controller.matrixWorld);
        if (rayDirection.lengthSq() < 0.0001) return null;
        rayDirection.normalize();

        raycaster.set(origin, rayDirection);
        raycaster.near = 0.03;
        raycaster.far = 5.0;

        const buttonIntersections = hud?.buttons?.length
            ? raycaster.intersectObjects(hud.buttons, false)
            : [];
        const buttonHit = buttonIntersections[0] || null;

        const meshes = objects.filter(isGrabbable).map(object => object.mesh);
        const objectIntersections = raycaster.intersectObjects(meshes, true);
        const objectHit = objectIntersections.find(intersection => {
            let node = intersection.object;
            while (node) {
                const owner = objects.find(object => object.mesh === node);
                if (owner) return isGrabbable(owner);
                node = node.parent;
            }
            return false;
        }) || null;

        const buttonIsNearest = Boolean(
            buttonHit && (!objectHit || buttonHit.distance <= objectHit.distance)
        );
        const nearestDistance = buttonIsNearest
            ? buttonHit.distance
            : (objectHit?.distance ?? raycaster.far);

        if (handState.laser) {
            handState.laser.visible = true;
            handState.laser.scale.z = nearestDistance;
        }
        if (handState.cursor) {
            handState.cursor.visible = Boolean(buttonHit || objectHit);
            handState.cursor.position.set(0, 0, -nearestDistance);
        }

        if (hud?.setHoveredButton) {
            hud.setHoveredButton(buttonIsNearest ? buttonHit.object : null);
        }

        if (buttonIsNearest || !objectHit) return null;

        let node = objectHit.object;
        while (node) {
            const owner = objects.find(object => object.mesh === node);
            if (owner && isGrabbable(owner)) return owner;
            node = node.parent;
        }

        return null;
    }

    // =================================
    // SELECCIONAR FIGURA
    // =================================

    function selectObject(handState) {

        if (!handState || !handState.tracked) return null;

        const handId = handState.handedness;
        if (grabbedObjects.has(handId)) {
            return grabbedObjects.get(handId).object;
        }

        // IMPORTANTE:
        // El rayo se conserva para apuntador/láser y para los botones del HUD,
        // pero NO autoriza agarrar figuras. Las figuras solo se pueden tomar
        // cuando la mano está físicamente dentro del rango de proximidad.
        const handPosition = handState.centerPosition?.isVector3
            ? handState.centerPosition
            : handState.position;

        if (
            !handPosition?.isVector3 ||
            !Number.isFinite(handPosition.x) ||
            !Number.isFinite(handPosition.y) ||
            !Number.isFinite(handPosition.z)
        ) {
            return null;
        }

        const nearest = findNearestObject(handPosition, handState);
        const object = nearest.object;
        if (!object || !isGrabbable(object)) {
            console.log('[INTERACTION] No hay figuras dentro del alcance de la mano.');
            return null;
        }

        selectedObjects.set(handId, object);
        object.mesh.userData.selected = true;
        console.log(
            `[INTERACTION] Seleccionado por proximidad: ${object.categoryName} ` +
            `(distancia: ${nearest.distance.toFixed(3)} m)`
        );
        return object;
    }

    // =================================
    // INICIAR AGARRE
    // =============================================

    function grabObject(handState) {

        if (
            !handState ||
            !handState.tracked ||
            !handState.centerPosition?.isVector3 ||
            !Number.isFinite(handState.centerPosition.x) ||
            !Number.isFinite(handState.centerPosition.y) ||
            !Number.isFinite(handState.centerPosition.z)
        ) {

            console.warn(
                '[INTERACTION] Agarre omitido: la mano no tiene una posición 3D válida.'
            );

            return false;

        }


        const handId = handState.handedness;


        // Una mano no puede recoger dos objetos.
        if (grabbedObjects.has(handId)) {

            return false;

        }


        // Evitar que dos manos sujeten el mismo objeto.
        const object = selectObject(handState);


        if (!object) {

            console.log(

                '[INTERACTION] No se encontró una figura cercana.'

            );

            return false;

        }


        const alreadyGrabbed = [...grabbedObjects.values()]

            .some(entry => entry.object === object);


        if (alreadyGrabbed) {

            return false;

        }


        // Guardar posición relativa entre la mano
        // y el centro de la figura.
        const offset = new THREE.Vector3(

            object.body.position.x,

            object.body.position.y,

            object.body.position.z

        ).sub(handState.centerPosition);


        // Cambiar el cuerpo a cinemático.
        physics.setKinematic(object.body);


        object.isGrabbed = true;

        object.mesh.userData.grabbed = true;


        const grabData = {

            object,

            handId,

            offset,

            lastHandPosition: handState.centerPosition.clone(),

            previousHandPosition: handState.centerPosition.clone(),

            lastUpdateTime: performance.now(),

            velocity: new THREE.Vector3(),

            originalMass:

                INTERACTION_CONFIG.masses[object.category] || 1

        };


        grabbedObjects.set(

            handId,

            grabData

        );


        selectedObjects.delete(handId);


        console.log(

            `[INTERACTION] Objeto sujetado: ${object.categoryName}`

        );


        return true;

    }


    // =================================
    // ACTUALIZAR MOVIMIENTO
    // =================================

    function updateGrabbedObject(handState, deltaTime) {

        const handId = handState.handedness;


        const grabData = grabbedObjects.get(handId);


        if (!grabData) {

            return;

        }


        const object = grabData.object;


        if (!object || !object.body) {

            releaseObject(handId);

            return;

        }


        // Immersive Web Emulator puede entregar temporalmente un estado de
        // mano sin centerPosition durante una actualización XR. No intentar
        // clonar una posición inexistente: se conserva el agarre y se omite
        // únicamente este fotograma. Si se pierde el tracking, el bloque de
        // liberación de update() se encarga de soltar el objeto.
        // xr.update() publica la posición actual como `position`.
        // Los eventos de pinza, en cambio, usan `centerPosition`.
        // Aceptamos ambos nombres para que el agarre siga la mano
        // durante todos los fotogramas, no solo en el evento inicial.
        const handPosition =
            handState.centerPosition?.isVector3
                ? handState.centerPosition
                : handState.position;

        if (
            !handPosition?.isVector3 ||
            !Number.isFinite(handPosition.x) ||
            !Number.isFinite(handPosition.y) ||
            !Number.isFinite(handPosition.z) ||
            !grabData.offset?.isVector3
        ) {

            if (!grabData.invalidPoseWarningShown) {
                console.warn(
                    `[INTERACTION] Pose temporal inválida para ${handId}; se omite este fotograma.`
                );
                grabData.invalidPoseWarningShown = true;
            }

            return;

        }

        grabData.invalidPoseWarningShown = false;


        // Posición deseada del objeto.
        const targetPosition =

            handPosition.clone().add(

                grabData.offset

            );


        // Mover el cuerpo cinemático.
        physics.moveKinematicBody(

            object.body,

            targetPosition,

            deltaTime

        );


        // Calcular velocidad aproximada de la mano.
        const safeDelta = Math.max(

            deltaTime,

            1 / 120

        );


        grabData.velocity.subVectors(

            handPosition,

            grabData.previousHandPosition

        ).divideScalar(safeDelta);


        grabData.velocity.clampLength(

            0,

            INTERACTION_CONFIG.maxReleaseSpeed

        );


        grabData.previousHandPosition.copy(

            handPosition

        );


        grabData.lastHandPosition.copy(

            handPosition

        );


        grabData.lastUpdateTime = performance.now();

    }


    // =================================
    // LIBERAR FIGURA
    // =================================

    function releaseObject(handId, options = {}) {

        const grabData = grabbedObjects.get(handId);


        if (!grabData) {

            return false;

        }


        const object = grabData.object;


        // Recuperar comportamiento dinámico.
        physics.setDynamic(

            object.body,

            grabData.originalMass

        );


        // Aplicar velocidad de lanzamiento suave.
        if (!options.stopVelocity) {

            object.body.velocity.set(

                grabData.velocity.x,

                grabData.velocity.y,

                grabData.velocity.z

            );

        }


        object.isGrabbed = false;

        object.mesh.userData.grabbed = false;

        object.mesh.userData.selected = false;


        // Limpiar estado.
        grabbedObjects.delete(handId);

        selectedObjects.delete(handId);


        console.log(

            `[INTERACTION] Objeto liberado: ${object.categoryName}`

        );


        return true;

    }

    // =============================================
// RAYCASTING EXCLUSIVO PARA BOTONES DEL HUD
// =============================================

function raycastHandButtons(handState) {

    if (
        !handState ||
        !handState.tracked ||
        !handState.controller ||
        !hud ||
        !hud.buttons ||
        hud.buttons.length === 0
    ) {
        return null;
    }

    const controller = handState.controller;

    controller.updateMatrixWorld(true);

    const origin = new THREE.Vector3();
    const rayDirection = new THREE.Vector3();

    controller.getWorldPosition(origin);

    rayDirection
        .set(0, 0, -1)
        .transformDirection(controller.matrixWorld)
        .normalize();

    raycaster.set(origin, rayDirection);

    raycaster.near = 0.03;
    raycaster.far = 5.0;

    const intersections = raycaster.intersectObjects(
        hud.buttons,
        false
    );

    if (intersections.length === 0) {
        return null;
    }

    return intersections[0];

}

    // =================================
    // PROCESAR EVENTOS XR
    // =================================

    function resolveEventHandState(event, handStates) {
        const byIndex = Number.isInteger(event.handIndex)
            ? handStates.find(hand => hand.index === event.handIndex) || xr.getHandByIndex?.(event.handIndex)
            : null;
        const bySide = handStates.find(hand => hand.handedness === event.hand)
            || xr.getHand(event.hand);
        const source = event.handState || byIndex || bySide;

        // El evento pinchstart se genera únicamente después de validar las
        // articulaciones. Su posición es una instantánea válida aunque la
        // lista xrData.hands todavía no incluya esa mano en este frame.
        const eventPosition = event.position?.isVector3
            ? event.position.clone()
            : source?.centerPosition?.clone?.();

        if (!eventPosition) return null;

        return {
            ...(source || {}),
            index: Number.isInteger(event.handIndex) ? event.handIndex : source?.index,
            handedness: event.hand || source?.handedness || 'right',
            tracked: true,
            pinching: true,
            centerPosition: eventPosition,
            controller: event.controller || source?.controller,
            laser: source?.laser,
            cursor: source?.cursor
        };
    }

    function processXREvents(events, handStates) {
        if (!events || events.length === 0) return;

        events.forEach(event => {
            if (event.type === 'pinchstart') {
                const handState = resolveEventHandState(event, handStates);

                if (!handState) {
                    console.warn('[INTERACTION] Pinza detectada sin pose válida; se omite este evento.');
                    return;
                }

                console.log('[INTERACTION] Pinza recibida:', {
                    hand: handState.handedness,
                    tracked: handState.tracked,
                    index: handState.index,
                    position: handState.centerPosition.toArray()
                });

                const buttonHit = raycastHandButtons(handState);
                if (buttonHit && hud?.activateButton) {
                    hud.activateButton(buttonHit.object);
                } else {
                    grabObject(handState);
                }
            }

            if (event.type === 'pinchend') {
                releaseObject(event.hand || xr.getHandByIndex?.(event.handIndex)?.handedness);
            }
        });
    }


    // =================================
    // ACTUALIZAR SISTEMA
    // =================================

    function update(deltaTime = 1 / 60) {

        if (disposed) {

            return;

        }


        // Obtener estado actualizado de XR.
        const xrData = xr.update();


        const handStates = xrData.hands;


        // Procesar inicio y fin de pinza.
        processXREvents(

            xrData.events,

            handStates

        );


        // Actualizar rayo, láser y cursor continuamente, incluso antes del agarre.
        handStates.forEach(handState => {
            if (handState.tracked && !grabbedObjects.has(handState.handedness)) {
                raycastHandObjects(handState);
            }
        });

        // Mover objetos que continúan sujetados.
        handStates.forEach(handState => {

            if (!handState.pinching) {

                return;

            }


            updateGrabbedObject(

                handState,

                deltaTime

            );

        });


        // Liberar agarres si se pierde el seguimiento.
        for (const [handId] of grabbedObjects) {

            const trackedHand = handStates.find(

                hand => hand.handedness === handId

            );


            if (!trackedHand || !trackedHand.tracked) {

                releaseObject(handId);

            }

        }

    }


    // =================================
    // LIBERAR TODOS LOS OBJETOS
    // =================================

    function releaseAll() {

        const handIds = [...grabbedObjects.keys()];


        handIds.forEach(handId => {

            releaseObject(handId);

        });


        selectedObjects.clear();

    }


    // =================================
    // CONSULTAR OBJETOS SUJETADOS
    // =================================

    function getGrabbedObjects() {

        return [...grabbedObjects.values()].map(

            entry => entry.object

        );

    }


    // =================================
    // CONSULTAR ESTADO DE INTERACCIÓN
    // =================================

    function getStatus() {

        return {

            totalGrabbed: grabbedObjects.size,

            totalSelected: selectedObjects.size,

            grabbedObjects: getGrabbedObjects().map(

                object => ({

                    id: object.id,

                    category: object.category,

                    categoryName: object.categoryName

                })

            )

        };

    }


    // =================================
    // DESTRUIR SISTEMA
    // =================================

    function dispose() {

        if (disposed) {

            return;

        }


        releaseAll();

        disposed = true;


        console.log(

            '[INTERACTION] Sistema liberado.'

        );

    }


    // =================================
    // API PÚBLICA
    // =================================

    console.log(

        '[INTERACTION] Sistema preparado correctamente.'

    );


    return {

        update,

        grabObject,

        releaseObject,

        releaseAll,

        selectObject,

        getGrabbedObjects,

        getStatus,

        dispose

    };

}
