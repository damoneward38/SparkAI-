import * as THREE from 'three';

export class SparkBurstController {
  readonly count: number;
  readonly pos: Float32Array;
  readonly vel: Float32Array;
  readonly lifetimes: Float32Array;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.PointsMaterial;
  readonly points: THREE.Points;
  private readonly posAttr: THREE.BufferAttribute;

  constructor(particleTexture: THREE.Texture, count = 200) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.lifetimes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this.pos[i * 3] = 999;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.geometry.setAttribute('position', this.posAttr);

    this.material = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.22,
      map: particleTexture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
  }

  trigger(originX: number, originY: number, originZ: number): void {
    for (let i = 0; i < this.count; i++) {
      this.pos[i * 3] = originX;
      this.pos[i * 3 + 1] = originY;
      this.pos[i * 3 + 2] = originZ;

      const speed = 0.05 + Math.random() * 0.12;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      this.vel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      this.vel[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
      this.vel[i * 3 + 2] = Math.cos(phi) * speed;
      this.lifetimes[i] = 1.0;
    }
    this.posAttr.needsUpdate = true;
  }

  step(deltaSeconds: number): void {
    let activeAny = false;
    for (let i = 0; i < this.count; i++) {
      if (this.lifetimes[i] > 0) {
        activeAny = true;
        this.lifetimes[i] -= deltaSeconds * 1.5;
        this.pos[i * 3] += this.vel[i * 3];
        this.pos[i * 3 + 1] += this.vel[i * 3 + 1];
        this.pos[i * 3 + 2] += this.vel[i * 3 + 2];
        this.vel[i * 3 + 1] -= 0.001;
      } else if (this.pos[i * 3] !== 999) {
        this.pos[i * 3] = 999;
        activeAny = true;
      }
    }
    if (activeAny) {
      this.posAttr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
