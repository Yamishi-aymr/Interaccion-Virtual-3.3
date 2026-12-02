/* =====================================================
   PRACTICA 3.3 - INTERACCION VIRTUAL
   MODULO: XR.JS
   Seguimiento de manos WebXR para Meta Quest 3.
===================================================== */

import * as THREE from 'three';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';

const XR_CONFIG = {
    pinchStartDistance: 0.035,
    pinchReleaseDistance: 0.055,
    handModelType: 'spheres',
    laserLength: 2.2,
    laserRadius: 0.014,
    debugInterval: 1000
};

const JOINTS = {
    THUMB_TIP: 'thumb-tip',
    INDEX_TIP: 'index-finger-tip',
    WRIST: 'wrist'
};

export function createXRSystem(renderer, scene) {
    console.log('[XR] Inicializando sistema XR...');

    if (!renderer?.xr) {
        throw new Error('[XR] Se necesita un WebGLRenderer con XR habilitado.');
    }
    if (!scene?.isScene) {
        throw new Error('[XR] Se necesita una escena THREE.Scene válida.');
    }

    const handFactory = new XRHandModelFactory();
    let sessionActive = false;
    let disposed = false;

    // No se crea THREE.Clock: no se utiliza en este módulo y evita
    // la advertencia de API obsoleta de versiones recientes de Three.js.

    function createHandState(index) {
        const hand = renderer.xr.getHand(index);
        const controller = renderer.xr.getController(index);

        if (!hand || !controller) {
            throw new Error(`[XR] No se pudo crear la mano/controlador ${index}.`);
        }

        const model = handFactory.createHandModel(hand, XR_CONFIG.handModelType);
        if (!model) {
            throw new Error(`[XR] No se pudo crear el modelo de mano ${index}.`);
        }

        hand.add(model);
        hand.visible = false;
        hand.name = `XR-Hand-${index}`;
        controller.name = `XR-Controller-${index}`;

        const rayGeometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 0, -1)
        ]);

        const rayMaterial = new THREE.LineBasicMaterial({
            color: index === 0 ? 0x28D9FF : 0xA78BFA,
            transparent: true,
            opacity: 0.85,
            depthTest: true
        });

        const laser = new THREE.Line(rayGeometry, rayMaterial);
        laser.scale.z = XR_CONFIG.laserLength;
        laser.visible = false;
        controller.add(laser);

        const cursorGeometry = new THREE.SphereGeometry(
            XR_CONFIG.laserRadius, 14, 10
        );

        const cursorMaterial = new THREE.MeshBasicMaterial({
            color: index === 0 ? 0x28D9FF : 0xA78BFA,
            depthTest: false,
            transparent: true,
            opacity: 0.95
        });

        const cursor = new THREE.Mesh(cursorGeometry, cursorMaterial);
        cursor.position.set(0, 0, -XR_CONFIG.laserLength);
        cursor.visible = false;
        controller.add(cursor);

        return {
            index,
            hand,
            controller,
            model,
            laser,
            cursor,
            inputSource: null,
            handedness: index === 0 ? 'left' : 'right',
            connected: false,
            tracked: false,
            pinching: false,
            pinchDistance: Infinity,
            lastTrackingTime: 0,
            lastDebugLog: 0,
            pinchStartPosition: new THREE.Vector3(),
            thumbPosition: new THREE.Vector3(),
            indexPosition: new THREE.Vector3(),
            wristPosition: new THREE.Vector3(),
            centerPosition: new THREE.Vector3(),
            pinchSignal: false,
            selectSignal: false,
            // Evita reutilizar una pinza que quedó activa al cerrar/reabrir VR.
            awaitPinchRelease: true,
            listeners: {}
        };
    }

    const hands = [createHandState(0), createHandState(1)];

    hands.forEach(state => {
        scene.add(state.hand);
        scene.add(state.controller);
    });

    function getJoint(hand, jointName) {
        if (!hand?.joints) return null;
        const joint = hand.joints[jointName];
        return joint?.position ? joint : null;
    }

    function updateJointPositions(state) {
        const thumb = getJoint(state.hand, JOINTS.THUMB_TIP);
        const index = getJoint(state.hand, JOINTS.INDEX_TIP);
        const wrist = getJoint(state.hand, JOINTS.WRIST);

        if (!thumb || !index) {
            state.tracked = false;
            state.laser.visible = false;
            state.cursor.visible = false;
            return false;
        }

        state.hand.updateMatrixWorld(true);
        thumb.getWorldPosition(state.thumbPosition);
        index.getWorldPosition(state.indexPosition);
        if (wrist) wrist.getWorldPosition(state.wristPosition);

        state.pinchDistance = state.thumbPosition.distanceTo(state.indexPosition);
        state.centerPosition.addVectors(
            state.thumbPosition, state.indexPosition
        ).multiplyScalar(0.5);

        state.tracked = true;
        state.lastTrackingTime = performance.now();
        state.hand.visible = true;
        state.controller.visible = true;
        state.laser.visible = true;
        state.cursor.visible = true;
        state.controller.updateMatrixWorld(true);

        const now = performance.now();
        if (!state.lastDebugLog || now - state.lastDebugLog >= XR_CONFIG.debugInterval) {
            console.log(
                '[XR DEBUG]', state.handedness,
                'Distancia:', state.pinchDistance.toFixed(4),
                'Pinching:', state.pinching
            );
            state.lastDebugLog = now;
        }
        return true;
    }

    function updatePinch(state) {
        if (!state.tracked) {
            if (state.pinching) {
                state.pinching = false;
                return {
                    type: 'pinchend',
                    hand: state.handedness,
                    controller: state.controller,
                    handIndex: state.index,
                    position: state.centerPosition.clone(),
                    tracked: true,
                    handState: state
                };
            }
            return null;
        }

        const distance = state.pinchDistance;
        const inputPinching = state.hand.inputState?.pinching === true;

        // Al entrar o reentrar en VR, exigir que la mano se abra una vez.
        // Así una pinza sostenida durante la salida no se interpreta como
        // un nuevo pinchstart (por ejemplo, sobre el botón SALIR VR).
        if (state.awaitPinchRelease) {
            const handIsOpen =
                distance >= XR_CONFIG.pinchReleaseDistance &&
                !state.pinchSignal &&
                !state.selectSignal &&
                !inputPinching;

            if (handIsOpen) {
                state.awaitPinchRelease = false;
                console.log(`[XR] Mano ${state.handedness} lista para nuevas interacciones.`);
            }

            return null;
        }
        const pinchDetected =
            distance <= XR_CONFIG.pinchStartDistance ||
            state.pinchSignal ||
            inputPinching;
        const selectDetected = state.selectSignal;

        if (!state.pinching && (pinchDetected || selectDetected)) {
            state.pinching = true;
            state.pinchStartPosition.copy(state.centerPosition);
            console.log(`[XR] Pinza iniciada: ${state.handedness}`);
            return {
                type: 'pinchstart',
                hand: state.handedness,
                controller: state.controller,
                handIndex: state.index,
                position: state.centerPosition.clone(),
                distance,
                tracked: true,
                handState: state
            };
        }

        const released =
            distance >= XR_CONFIG.pinchReleaseDistance &&
            !state.pinchSignal &&
            !state.selectSignal &&
            !inputPinching;

        if (state.pinching && released) {
            state.pinching = false;
            console.log(`[XR] Pinza finalizada: ${state.handedness}`);
            return {
                type: 'pinchend',
                hand: state.handedness,
                controller: state.controller,
                handIndex: state.index,
                position: state.centerPosition.clone(),
                distance,
                tracked: true,
                handState: state
            };
        }
        return null;
    }

    function handleConnected(state, event) {
        const data = event?.data || {};
        state.connected = true;

        state.inputSource = data;
        state.handedness = data.handedness || state.handedness;
        if (data.hand) state.hand.visible = true;

        state.controller.visible = true;
        console.log(`[XR] Fuente conectada: ${state.handedness}`);
    }

    function handleDisconnected(state) {
        const wasPinching = state.pinching;
        state.connected = false;
        state.inputSource = null;
        state.tracked = false;
        state.pinching = false;
        state.pinchDistance = Infinity;
        state.pinchSignal = false;
        state.selectSignal = false;
        state.awaitPinchRelease = true;
        state.hand.visible = false;
        state.controller.visible = false;
        state.laser.visible = false;
        state.cursor.visible = false;

        if (wasPinching) console.log('[XR] Pinza cancelada por desconexión.');
        console.log(`[XR] Fuente desconectada: ${state.index}`);
    }

    hands.forEach(state => {
        state.listeners.pinchStart = () => { state.pinchSignal = true; };
        state.listeners.pinchEnd = () => { state.pinchSignal = false; };
        state.listeners.selectStart = () => { state.selectSignal = true; };
        state.listeners.selectEnd = () => { state.selectSignal = false; };
        state.listeners.connected = event => handleConnected(state, event);
        state.listeners.disconnected = () => handleDisconnected(state);

        // Los eventos de pinza pertenecen a XRHand; los eventos de
        // selección/conexión pertenecen al XRController. No registrar
        // los mismos listeners en ambos objetos evita eventos duplicados.
        const handEventMap = [
            ['pinchstart', state.listeners.pinchStart],
            ['pinchend', state.listeners.pinchEnd]
        ];
        const controllerEventMap = [
            ['selectstart', state.listeners.selectStart],
            ['selectend', state.listeners.selectEnd],
            ['connected', state.listeners.connected],
            ['disconnected', state.listeners.disconnected]
        ];

        for (const [name, listener] of handEventMap) {
            state.hand.addEventListener(name, listener);
        }
        for (const [name, listener] of controllerEventMap) {
            state.controller.addEventListener(name, listener);
        }
    });

    function handleSessionStart() {
        sessionActive = true;

        hands.forEach(state => {
            state.tracked = false;
            state.pinching = false;
            state.pinchDistance = Infinity;
            state.pinchSignal = false;
            state.selectSignal = false;
            state.inputSource = null;
            state.awaitPinchRelease = true;
            state.hand.visible = false;
            state.controller.visible = false;
            state.laser.visible = false;
            state.cursor.visible = false;
        });

        console.log('[XR] Sesión VR iniciada. Esperando liberación inicial de manos.');
    }

    function handleSessionEnd() {
        sessionActive = false;
        hands.forEach(handleDisconnected);
        console.log('[XR] Sesión VR finalizada.');
    }

    renderer.xr.addEventListener('sessionstart', handleSessionStart);
    renderer.xr.addEventListener('sessionend', handleSessionEnd);

    function update() {
        if (disposed || !sessionActive) return { hands: [], events: [] };

        const events = [];
        const currentHands = [];

        hands.forEach(state => {
            if (!state.connected) return;

            const valid = updateJointPositions(state);
            const pinchEvent = updatePinch(state);
            if (pinchEvent) events.push(pinchEvent);
            if (!valid) return;

            currentHands.push({
                index: state.index,
                handedness: state.handedness,
                tracked: state.tracked,
                pinching: state.pinching,
                pinchDistance: state.pinchDistance,
                position: state.centerPosition.clone(),
                thumbPosition: state.thumbPosition.clone(),
                indexPosition: state.indexPosition.clone(),
                wristPosition: state.wristPosition.clone(),
                hand: state.hand,
                controller: state.controller,
                laser: state.laser,
                cursor: state.cursor
            });
        });

        return { hands: currentHands, events };
    }

    function getHand(handednessOrIndex) {
        if (Number.isInteger(handednessOrIndex)) {
            return hands.find(state => state.index === handednessOrIndex) || null;
        }
        return hands.find(state => state.handedness === handednessOrIndex) || null;
    }

    function getHandByIndex(index) {
        return hands.find(state => state.index === index) || null;
    }

    function isPinching(handedness) {
        const state = getHand(handedness);
        return Boolean(state && state.tracked && state.pinching);
    }

    function getHandPosition(handedness) {
        const state = getHand(handedness);
        return state?.tracked ? state.centerPosition.clone() : null;
    }

    function getStatus() {
        return {
            sessionActive,
            leftHand: hands.some(state => state.handedness === 'left' && state.tracked),
            rightHand: hands.some(state => state.handedness === 'right' && state.tracked),
            totalConnected: hands.filter(state => state.connected).length,
            totalTracked: hands.filter(state => state.tracked).length,
            totalPinching: hands.filter(state => state.pinching).length
        };
    }

    function dispose() {
        if (disposed) return;
        disposed = true;

        renderer.xr.removeEventListener('sessionstart', handleSessionStart);
        renderer.xr.removeEventListener('sessionend', handleSessionEnd);

        hands.forEach(state => {
            const eventMap = [
                ['pinchstart', state.listeners.pinchStart],
                ['pinchend', state.listeners.pinchEnd],
                ['selectstart', state.listeners.selectStart],
                ['selectend', state.listeners.selectEnd],
                ['connected', state.listeners.connected],
                ['disconnected', state.listeners.disconnected]
            ];

            for (const [name, listener] of eventMap) {
                const isHandEvent = name === 'pinchstart' || name === 'pinchend';
                (isHandEvent ? state.hand : state.controller).removeEventListener(name, listener);
            }

            scene.remove(state.hand);
            scene.remove(state.controller);
            state.laser.geometry.dispose();
            state.laser.material.dispose();
            state.cursor.geometry.dispose();
            state.cursor.material.dispose();
            state.hand.clear();
            state.controller.clear();
        });

        console.log('[XR] Sistema XR liberado correctamente.');
    }

    console.log('[XR] Sistema XR preparado correctamente.');

    return {
        hands,
        update,
        getHand,
        getHandByIndex,
        getHandPosition,
        isPinching,
        getStatus,
        dispose
    };
}
