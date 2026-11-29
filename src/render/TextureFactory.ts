import * as THREE from 'three';

export class TextureFactory {
  private textures: THREE.CanvasTexture[] = [];

  createGrassTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const shade = 225 + Math.floor(Math.random() * 30);
      ctx.fillStyle = `rgb(${shade - 10}, ${shade}, ${shade - 14})`;
      ctx.fillRect(x, y, 2, 3);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return tex;
  }

  createWaterTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 140; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const w = 14 + Math.random() * 32;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(186, 230, 253, 0.28)' : 'rgba(3, 105, 161, 0.22)';
      ctx.fillRect(x, y, w, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return tex;
  }

  createFacadeTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 128, 128);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
    for (let y = 0; y < 128; y += 16) {
      ctx.fillRect(0, y, 128, 2);
    }
    for (let x = 0; x < 128; x += 32) {
      ctx.fillRect(x, 0, 1, 128);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return tex;
  }

  dispose(): void {
    for (const t of this.textures) {
      t.dispose();
    }
    this.textures = [];
  }
}
