import * as THREE from 'three';

export function createSparkGlowTexture(): THREE.CanvasTexture {
  const sparkCanvas = document.createElement('canvas');
  sparkCanvas.width = 64;
  sparkCanvas.height = 64;
  const ctx = sparkCanvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 250, 230, 1)');
    grad.addColorStop(0.35, 'rgba(245, 158, 11, 0.85)');
    grad.addColorStop(0.7, 'rgba(217, 119, 6, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(sparkCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SparkParticleSystem {
  readonly count: number;
  readonly positions: Float32Array;
  readonly velocities: Float32Array;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.PointsMaterial;
  readonly points: THREE.Points;
  private readonly posAttr: THREE.BufferAttribute;

  constructor(texture: THREE.Texture, count = 1200) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const radius = 2.0 + Math.random() * 5.0;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      this.positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      this.positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      this.positions[i * 3 + 2] = radius * Math.cos(phi);

      this.velocities[i * 3] = (Math.random() - 0.5) * 0.008;
      this.velocities[i * 3 + 1] = 0.004 + Math.random() * 0.012;
      this.velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.008;

      sizes[i] = 0.04 + Math.random() * 0.09;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    this.material = new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: 0.16,
      map: texture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
  }

  step(elapsedSeconds: number): void {
    const posArray = this.positions;
    for (let i = 0; i < this.count; i++) {
      posArray[i * 3 + 1] += this.velocities[i * 3 + 1];
      posArray[i * 3] += Math.sin(elapsedSeconds + i) * 0.002;
      if (posArray[i * 3 + 1] > 5) {
        posArray[i * 3 + 1] = -4;
      }
    }
    this.posAttr.needsUpdate = true;
  }

  setColorHex(hex: number): void {
    this.material.color.setHex(hex);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
