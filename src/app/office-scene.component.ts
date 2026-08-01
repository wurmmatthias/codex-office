import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnDestroy,
  Output,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CSS2DObject,
  CSS2DRenderer,
} from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AgentStatus, OfficeAgent, STATUS_LABELS } from './agent.model';

interface AgentController {
  agent: OfficeAgent;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  currentAnimation: string;
  target: THREE.Vector3;
  label: HTMLElement;
  selection: THREE.Mesh;
}

type VerticalAnchor = 'floor' | 'center' | 'ceiling';

interface OfficeAssets {
  cardboardBoxes: GLTF;
  couch: GLTF;
  houseplant: GLTF;
  man: GLTF;
  woman: GLTF;
  desk: GLTF;
  plant: GLTF;
  vendingMachine: GLTF;
  wallArt1: GLTF;
  wallArt2: GLTF;
  waterCooler: GLTF;
  whiteboard: GLTF;
  ceilingLight: GLTF;
}

const CHARACTER_HEIGHT = 2.35;
const CHARACTER_LABEL_HEIGHT = 2.68;
const CHARACTER_SELECTION_INNER_RADIUS = 0.59;
const CHARACTER_SELECTION_OUTER_RADIUS = 0.7;
const CEILING_HEIGHT = 5;

@Component({
  selector: 'app-office-scene',
  standalone: true,
  template: `
    <div #canvasHost class="office-canvas" aria-label="Virtual Codex office"></div>
    @if (loading) {
      <div class="scene-loading"><span></span> Setting up the office…</div>
    }
  `,
  styleUrl: './office-scene.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class OfficeSceneComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvasHost', { static: true }) private host!: ElementRef<HTMLDivElement>;
  @Output() readonly agentSelected = new EventEmitter<string>();

  @Input() set agents(value: OfficeAgent[]) {
    this.agentSnapshot = value;
    if (this.ready) void this.syncAgents();
  }

  @Input() set selectedId(value: string | null) {
    this.selectedAgentId = value;
    this.updateSelection();
  }

  loading = true;

  private agentSnapshot: OfficeAgent[] = [];
  private selectedAgentId: string | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  private renderer!: THREE.WebGLRenderer;
  private labelRenderer!: CSS2DRenderer;
  private controls!: OrbitControls;
  private readonly loader = new GLTFLoader();
  private readonly clock = new THREE.Clock();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly controllers = new Map<string, AgentController>();
  private readonly workPositions = [
    new THREE.Vector3(-2.75, 0, 0.8),
    new THREE.Vector3(2.75, 0, 0.8),
  ];
  private readonly idlePositions = [
    new THREE.Vector3(-4.5, 0, 3.6),
    new THREE.Vector3(4.5, 0, 3.6),
  ];
  private assetTemplates?: OfficeAssets;
  private resizeObserver?: ResizeObserver;
  private animationFrame = 0;
  private labelTimer = 0;
  private ready = false;

  constructor(
    private readonly zone: NgZone,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => void this.initialize());
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.animationFrame);
    window.clearInterval(this.labelTimer);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.renderer?.dispose();
    this.host.nativeElement.replaceChildren();
  }

  private async initialize(): Promise<void> {
    const container = this.host.nativeElement;
    if (typeof WebGLRenderingContext === 'undefined') {
      window.setTimeout(() => this.zone.run(() => (this.loading = false)));
      return;
    }
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.labelRenderer = new CSS2DRenderer();
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.scene.background = new THREE.Color(0x15191d);
    this.camera.position.set(9.5, 8.2, 12.5);
    this.camera.lookAt(0, 0.8, 0);

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'webgl-layer';
    container.appendChild(this.renderer.domElement);

    this.labelRenderer.domElement.className = 'label-layer';
    this.labelRenderer.domElement.style.pointerEvents = 'none';
    container.appendChild(this.labelRenderer.domElement);

    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 24;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.target.set(0, 0.8, 0);

    this.addEnvironment();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.renderer.domElement.addEventListener('pointerup', (event) => this.pickAgent(event));

    try {
      const [
        man,
        woman,
        desk,
        plant,
        vendingMachine,
        wallArt1,
        wallArt2,
        waterCooler,
        whiteboard,
        ceilingLight,
        cardboardBoxes,
        couch,
        houseplant,
      ] = await Promise.all([
        this.loader.loadAsync('/assets/characters/man.glb'),
        this.loader.loadAsync('/assets/characters/woman.glb'),
        this.loader.loadAsync('/assets/props/standingdesk.glb'),
        this.loader.loadAsync('/assets/props/plant1.glb'),
        this.loader.loadAsync('/assets/props/vendingmachine.glb'),
        this.loader.loadAsync('/assets/props/wallart1.glb'),
        this.loader.loadAsync('/assets/props/wallart2.glb'),
        this.loader.loadAsync('/assets/props/watercooler.glb'),
        this.loader.loadAsync('/assets/props/whiteboard.glb'),
        this.loader.loadAsync('/assets/props/ceiling-light.glb'),
        this.loader.loadAsync('/assets/props/cardboardboxes.glb'),
        this.loader.loadAsync('/assets/props/couch.glb'),
        this.loader.loadAsync('/assets/props/houseplant.glb'),
      ]);
      this.assetTemplates = {
        cardboardBoxes,
        couch,
        houseplant,
        man,
        woman,
        desk,
        plant,
        vendingMachine,
        wallArt1,
        wallArt2,
        waterCooler,
        whiteboard,
        ceilingLight,
      };
      this.addDesks();
      this.addOfficeProps();
      this.addCeilingLight();
      this.ready = true;
      await this.syncAgents();
    } catch (error) {
      console.error('The GLB assets could not be loaded.', error);
    } finally {
      this.zone.run(() => {
        this.loading = false;
        this.changeDetector.detectChanges();
      });
    }

    this.labelTimer = window.setInterval(() => this.updateLabels(), 1000);
    this.animate();
  }

  private addEnvironment(): void {
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 14),
      new THREE.MeshStandardMaterial({ color: 0x6f7478, roughness: 0.92, metalness: 0.02 }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    this.scene.add(plane);

    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(20, CEILING_HEIGHT),
      new THREE.MeshStandardMaterial({ color: 0x42484d, roughness: 0.9, metalness: 0 }),
    );
    backWall.position.set(0, CEILING_HEIGHT / 2, -7);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const grid = new THREE.GridHelper(20, 20, 0x8b9094, 0x7b8084);
    grid.position.y = 0.006;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.24;
    this.scene.add(grid);

    const hemisphere = new THREE.HemisphereLight(0xe7f2ff, 0x343638, 2.1);
    this.scene.add(hemisphere);

    const key = new THREE.DirectionalLight(0xffffff, 3.4);
    key.position.set(-4, 9, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x6aa8ff, 1.1);
    fill.position.set(7, 4, -5);
    this.scene.add(fill);
  }

  private addDesks(): void {
    if (!this.assetTemplates) return;
    for (let index = 0; index < 2; index += 1) {
      const desk = cloneSkeleton(this.assetTemplates.desk.scene);
      const wrapper = this.normalizeAsset(desk, 3.4, false);
      wrapper.position.set(index === 0 ? -2.75 : 2.75, 0, -1.05);
      wrapper.rotation.y = Math.PI;
      wrapper.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      this.scene.add(wrapper);
    }
  }

  private addOfficeProps(): void {
    if (!this.assetTemplates) return;

    const couchSide = Math.random() < 0.5 ? -1 : 1;
    const couch = this.createProp(this.assetTemplates.couch.scene, 1.45, true, 'floor');
    couch.position.set(couchSide * 6.6, 0, -5.55);
    couch.lookAt(0, 0.72, 0);
    this.scene.add(couch);

    const floorSlots = this.shuffle([
      new THREE.Vector3(couchSide * -7.6, 0, -5.55),
      new THREE.Vector3(-8, 0, 1.35),
      new THREE.Vector3(8, 0, 1.35),
      new THREE.Vector3(-7.35, 0, -2),
      new THREE.Vector3(7.35, 0, -2),
    ]);
    const floorProps = this.shuffle([
      { scene: this.assetTemplates.plant.scene, height: 1.75, freeRotation: true },
      { scene: this.assetTemplates.houseplant.scene, height: 1.6, freeRotation: true },
      { scene: this.assetTemplates.vendingMachine.scene, height: 2.65, freeRotation: false },
      { scene: this.assetTemplates.waterCooler.scene, height: 1.9, freeRotation: false },
      { scene: this.assetTemplates.cardboardBoxes.scene, height: 0.82, freeRotation: true },
    ]);

    floorProps.forEach((prop, index) => {
      const wrapper = this.createProp(prop.scene, prop.height, true, 'floor');
      wrapper.position.copy(floorSlots[index]);
      if (prop.freeRotation) {
        wrapper.rotation.y = Math.random() * Math.PI * 2;
      } else {
        wrapper.lookAt(0, prop.height / 2, 0);
        wrapper.rotation.y += (Math.random() - 0.5) * 0.22;
      }
      this.scene.add(wrapper);
    });

    const wallSlots = this.shuffle([-4.7, 0, 4.7]);
    const wallProps = this.shuffle([
      { scene: this.assetTemplates.wallArt1.scene, height: 1.35, rotation: Math.PI, wallOffset: 0.06 },
      { scene: this.assetTemplates.wallArt2.scene, height: 1.35, rotation: Math.PI, wallOffset: 0.06 },
      {
        scene: this.assetTemplates.whiteboard.scene,
        height: 2.25,
        rotation: -Math.PI / 2,
        wallOffset: 0.24,
      },
    ]);

    wallProps.forEach((prop, index) => {
      const wrapper = this.createProp(prop.scene, prop.height, true, 'center');
      wrapper.position.set(
        wallSlots[index],
        2.65 + (Math.random() - 0.5) * 0.25,
        -7 + prop.wallOffset,
      );
      wrapper.rotation.y = prop.rotation;
      this.scene.add(wrapper);
    });
  }

  private addCeilingLight(): void {
    if (!this.assetTemplates) return;

    const fixture = this.createProp(
      this.assetTemplates.ceilingLight.scene,
      0.82,
      true,
      'ceiling',
    );
    const position = new THREE.Vector3((Math.random() - 0.5) * 1.6, CEILING_HEIGHT, -0.25);
    fixture.position.copy(position);
    fixture.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.emissive.set(0xfff1c7);
          material.emissiveIntensity = 0.45;
        }
      }
    });
    this.scene.add(fixture);

    const light = new THREE.SpotLight(0xffefc4, 85, 9, Math.PI / 3.2, 0.58, 1.35);
    light.position.copy(position).add(new THREE.Vector3(0, -0.72, 0));
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.bias = -0.00015;
    light.target.position.set(position.x, 0, position.z);
    this.scene.add(light, light.target);
  }

  private createProp(
    template: THREE.Object3D,
    targetHeight: number,
    byHeight: boolean,
    anchor: VerticalAnchor,
  ): THREE.Group {
    const wrapper = this.normalizeAsset(cloneSkeleton(template), targetHeight, byHeight, anchor);
    wrapper.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    return wrapper;
  }

  private shuffle<T>(values: T[]): T[] {
    for (let index = values.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
    }
    return values;
  }

  private async syncAgents(): Promise<void> {
    if (!this.assetTemplates) return;
    const currentIds = new Set(this.agentSnapshot.map((agent) => agent.id));

    for (const [id, controller] of this.controllers) {
      if (!currentIds.has(id)) {
        controller.label.remove();
        this.scene.remove(controller.root);
        this.controllers.delete(id);
      }
    }

    for (const agent of this.agentSnapshot) {
      let controller = this.controllers.get(agent.id);
      if (!controller) {
        controller = this.createAgent(agent);
        this.controllers.set(agent.id, controller);
        this.scene.add(controller.root);
      }
      controller.agent = agent;
      controller.target.copy(this.targetFor(agent));
    }
    this.updateSelection();
    this.updateLabels();
  }

  private createAgent(agent: OfficeAgent): AgentController {
    const template = this.assetTemplates![agent.avatar];
    const character = cloneSkeleton(template.scene);
    const root = this.normalizeAsset(character, CHARACTER_HEIGHT, true);
    root.position.copy(this.idlePositions[agent.deskIndex % 2]);
    root.userData['agentId'] = agent.id;
    root.traverse((object) => {
      object.userData['agentId'] = agent.id;
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });

    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'agent-label';
    label.style.pointerEvents = 'auto';
    label.addEventListener('click', () => this.zone.run(() => this.agentSelected.emit(agent.id)));
    const labelObject = new CSS2DObject(label);
    labelObject.position.set(0, CHARACTER_LABEL_HEIGHT, 0);
    root.add(labelObject);

    const selection = new THREE.Mesh(
      new THREE.RingGeometry(
        CHARACTER_SELECTION_INNER_RADIUS,
        CHARACTER_SELECTION_OUTER_RADIUS,
        36,
      ),
      new THREE.MeshBasicMaterial({ color: 0x78a9ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    selection.rotation.x = -Math.PI / 2;
    selection.position.y = 0.018;
    selection.visible = false;
    root.add(selection);

    return {
      agent,
      root,
      mixer: new THREE.AnimationMixer(character),
      clips: template.animations,
      currentAnimation: '',
      target: this.targetFor(agent),
      label,
      selection,
    };
  }

  private normalizeAsset(
    object: THREE.Object3D,
    targetSize: number,
    byHeight: boolean,
    verticalAnchor: VerticalAnchor = 'floor',
  ): THREE.Group {
    const wrapper = new THREE.Group();
    wrapper.add(object);
    const initial = this.geometryBounds(object);
    const size = initial.getSize(new THREE.Vector3());
    const reference = byHeight ? size.y : Math.max(size.x, size.z);
    const scale = reference > 0 ? targetSize / reference : 1;
    console.debug(`Codex Office asset bounds ${JSON.stringify({ byHeight, size: size.toArray(), reference, scale })}`);
    object.scale.setScalar(scale);
    object.updateMatrixWorld(true);
    const box = this.geometryBounds(object);
    const center = box.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.z -= center.z;
    if (verticalAnchor === 'floor') object.position.y -= box.min.y;
    if (verticalAnchor === 'center') object.position.y -= center.y;
    if (verticalAnchor === 'ceiling') object.position.y -= box.max.y;
    return wrapper;
  }

  private geometryBounds(object: THREE.Object3D): THREE.Box3 {
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().makeEmpty();
    const corner = new THREE.Vector3();

    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.computeBoundingBox();
      const box = child.geometry.boundingBox;
      if (!box) return;

      for (const x of [box.min.x, box.max.x]) {
        for (const y of [box.min.y, box.max.y]) {
          for (const z of [box.min.z, box.max.z]) {
            bounds.expandByPoint(corner.set(x, y, z).applyMatrix4(child.matrixWorld));
          }
        }
      }
    });

    return bounds.isEmpty() ? new THREE.Box3().setFromObject(object) : bounds;
  }

  private targetFor(agent: OfficeAgent): THREE.Vector3 {
    const index = agent.deskIndex % 2;
    return agent.status === 'idle'
      ? this.idlePositions[index].clone()
      : this.workPositions[index].clone();
  }

  private animate = (): void => {
    this.animationFrame = requestAnimationFrame(this.animate);
    const delta = Math.min(this.clock.getDelta(), 0.05);
    for (const controller of this.controllers.values()) {
      const offset = controller.target.clone().sub(controller.root.position);
      offset.y = 0;
      const distance = offset.length();
      if (distance > 0.04) {
        const step = Math.min(distance, delta * 1.65);
        controller.root.position.add(offset.normalize().multiplyScalar(step));
        controller.root.lookAt(controller.target.x, controller.root.position.y, controller.target.z);
        this.playAnimation(controller, 'walk');
      } else {
        if (controller.agent.status !== 'idle') controller.root.rotation.y = 0;
        this.playAnimation(controller, this.animationFor(controller.agent.status));
      }
      controller.mixer.update(delta);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  };

  private animationFor(status: AgentStatus): string {
    if (status === 'completed') return 'clap';
    if (status === 'working' || status === 'waiting') return 'stand';
    return 'idle';
  }

  private playAnimation(controller: AgentController, kind: string): void {
    if (controller.currentAnimation === kind) return;
    const terms: Record<string, string[]> = {
      walk: ['walking', '_walk', '|walk'],
      stand: ['standing', 'idle'],
      clap: ['clapping', 'idle'],
      idle: ['|idle', '_idle', 'idle'],
    };
    const clip = controller.clips.find((candidate) =>
      terms[kind].some((term) => candidate.name.toLowerCase().includes(term)),
    );
    if (!clip) return;
    controller.mixer.stopAllAction();
    controller.mixer.clipAction(clip).reset().fadeIn(0.18).play();
    controller.currentAnimation = kind;
  }

  private updateLabels(): void {
    for (const controller of this.controllers.values()) {
      const { agent, label } = controller;
      label.dataset['status'] = agent.status;
      label.replaceChildren();
      const top = document.createElement('span');
      top.className = 'agent-label__top';
      const dot = document.createElement('i');
      const name = document.createElement('b');
      name.textContent = agent.name;
      const time = document.createElement('span');
      time.textContent = this.elapsed(agent.startedAt);
      top.append(dot, name, time);
      const state = document.createElement('small');
      state.textContent = STATUS_LABELS[agent.status];
      label.append(top, state);
    }
  }

  private elapsed(startedAt?: string): string {
    if (!startedAt) return 'ready';
    const seconds = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
    const minutes = Math.floor(seconds / 60);
    return `${minutes.toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }

  private updateSelection(): void {
    for (const controller of this.controllers.values()) {
      controller.selection.visible = controller.agent.id === this.selectedAgentId;
      controller.label.classList.toggle('is-selected', controller.agent.id === this.selectedAgentId);
    }
  }

  private pickAgent(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const roots = [...this.controllers.values()].map((controller) => controller.root);
    const hit = this.raycaster.intersectObjects(roots, true)[0];
    const id = hit?.object.userData['agentId'] as string | undefined;
    if (id) this.zone.run(() => this.agentSelected.emit(id));
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.host.nativeElement;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.labelRenderer.setSize(width, height);
  }
}
