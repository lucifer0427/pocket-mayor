import './style.css';
import { SoundFX } from './audio/SoundFX';
import { CityRenderer } from './render/CityRenderer';
import {
  type SavePayload,
  clearLocalStorageSave,
  deserializeSimulation,
  loadFromLocalStorage,
  saveToLocalStorage,
  serializeSimulation,
} from './sim/SaveManager';
import { Simulation } from './sim/Simulation';
import { type SimSpeed, TOOL_LIST, type ToolType } from './sim/types';
import { HudController } from './ui/HudController';

function bootstrap(): void {
  const viewport = document.getElementById('viewport');
  if (!viewport) return;

  const sim = new Simulation(Date.now() & 0xffff);
  const sound = new SoundFX();
  const loaded = loadFromLocalStorage(sim);
  if (!loaded) {
    sim.seedStarterTown();
  }

  let renderer: CityRenderer;
  try {
    renderer = new CityRenderer(viewport, sim);
  } catch (err) {
    viewport.innerHTML =
      '<div style="padding:2rem;font-family:sans-serif"><h2>無法初始化 WebGL</h2><p>您的瀏覽器或裝置目前不支援 WebGL2 3D 渲染。</p></div>';
    console.error(err);
    return;
  }

  let currentTool: ToolType = 'road';
  renderer.setTool(currentTool);

  const hud = new HudController({
    onSelectTool: (tool) => {
      currentTool = tool;
      renderer.setTool(tool);
    },
    onSelectSpeed: (speed) => {
      sim.speed = speed;
    },
    onSelectTimeMode: (mode) => {
      renderer.setTimeMode(mode);
    },
    onSelectOverlay: (mode) => {
      renderer.setOverlay(mode);
    },
    onTaxChange: (rate) => {
      sim.setTaxRate(rate);
    },
    onTakeLoan: () => {
      if (sim.takeLoan()) {
        sound.playLevelUp();
        hud.showToast('已申請 $1,000 市政貸款');
      } else {
        sound.playError();
        hud.showToast('已達最高貸款額度上限');
      }
    },
    onRepayLoan: () => {
      if (sim.repayLoan()) {
        sound.playPlace(false);
        hud.showToast('已償還 $500 債務');
      } else {
        sound.playError();
        hud.showToast('目前無債務或資金不足');
      }
    },
    onToggleMute: () => {
      sound.muted = !sound.muted;
      return sound.muted;
    },
    onResetCamera: () => {
      renderer.cameraRig.reset();
    },
    onExport: () => {
      const payload = JSON.stringify(serializeSimulation(sim), null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pocket-mayor-${sim.stats.year}-${sim.stats.month}.json`;
      a.click();
      URL.revokeObjectURL(url);
      hud.showToast('已匯出城市存檔');
    },
    onImport: (file) => {
      void file.text().then((text) => {
        try {
          const parsed = JSON.parse(text) as SavePayload;
          if (deserializeSimulation(sim, parsed)) {
            saveToLocalStorage(sim);
            hud.showToast('已成功載入城市存檔');
          } else {
            hud.showToast('存檔格式不相容');
          }
        } catch {
          hud.showToast('讀取存檔失敗');
        }
      });
    },
    onNewCity: () => {
      clearLocalStorageSave();
      sim.reset(Date.now() & 0xffff);
      sim.seedStarterTown();
      hud.showInspector(null);
      hud.showToast('已重置為全新地形城市');
    },
  });

  if (loaded) {
    hud.showToast('已自動恢復上次的城市進度');
  }

  sim.onChange = () => {
    hud.updateStats(sim.stats, sim.getAdvisorTip());
    renderer.syncGrid();
  };

  sim.onLevelUp = () => {
    sound.playLevelUp();
  };

  sim.onMilestone = (tier, bonus) => {
    sound.playLevelUp();
    hud.showToast(`🎉 城市晉升為「${tier}」，獲得補助 $${bonus}！`);
  };

  sim.onCrisis = () => {
    sound.playError();
    hud.setActiveSpeed(0);
    hud.showCrisisModal();
  };

  renderer.onTileAction = (x, z, tool) => {
    const res = sim.placeTool(x, z, tool);
    if (res.changed) {
      if (tool === 'bulldoze') {
        sound.playBulldoze();
      } else {
        sound.playPlace(tool === 'road');
      }
      saveToLocalStorage(sim);
    } else if (res.reason === 'insufficient_funds') {
      sound.playError();
      hud.showToast('城市資金不足！');
    } else if (res.reason === 'terrain_blocked') {
      sound.playError();
      hud.showToast('此地形無法建造該設施（水域僅可架橋）');
    }
  };

  renderer.onInspectTile = (tile) => {
    hud.showInspector(tile);
  };

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    renderer.cameraRig.onKeyDown(e.code);

    const upper = e.key.toUpperCase();
    const matchedTool = TOOL_LIST.find((t) => t.hotkey === upper);
    if (matchedTool) {
      currentTool = matchedTool.id;
      renderer.setTool(currentTool);
      hud.setActiveTool(currentTool);
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      const nextSpeed: SimSpeed = sim.speed === 0 ? 1 : 0;
      sim.speed = nextSpeed;
      hud.setActiveSpeed(nextSpeed);
    } else if (upper === 'R') {
      renderer.cameraRig.reset();
    } else if (e.code === 'Escape') {
      currentTool = 'inspect';
      renderer.setTool('inspect');
      hud.setActiveTool('inspect');
      hud.showInspector(null);
    }
  });

  window.addEventListener('keyup', (e) => {
    renderer.cameraRig.onKeyUp(e.code);
  });

  window.setInterval(() => saveToLocalStorage(sim), 10000);

  hud.updateStats(sim.stats, sim.getAdvisorTip());

  let lastTime = performance.now();
  let elapsed = 0;
  let rafId = 0;

  const frame = (now: number) => {
    rafId = requestAnimationFrame(frame);
    if (document.visibilityState === 'hidden') {
      lastTime = now;
      return;
    }
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    sim.update(dt);
    renderer.render(dt, elapsed);
  };

  rafId = requestAnimationFrame(frame);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    saveToLocalStorage(sim);
    renderer.dispose();
  });
}

bootstrap();
