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
      '<div style="padding:2rem;font-family:sans-serif"><h2>無法啟動 3D 畫面</h2><p>請使用支援 WebGL2 的現代瀏覽器開啟喔！</p></div>';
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
      sound.playPlace(false);
    },
    onClaimPiggyAid: () => {
      if (sim.claimPiggyBankAid()) {
        sound.playLevelUp();
        renderer.celebrateCenter();
        hud.showToast('🐷 領到了 $250 小豬撲滿補助金！');
      }
    },
    onResolveEvent: (choiceIndex) => {
      const msg = sim.resolveActiveEvent(choiceIndex);
      if (msg) {
        hud.closeEventModal();
        sound.playLevelUp();
        renderer.celebrateCenter();
        hud.showToast(msg);
      } else {
        sound.playError();
        hud.showToast('🪙 金幣不夠選這個喔，試試另一個選項吧！');
      }
    },
    onToggleMute: () => {
      sound.muted = !sound.muted;
      return sound.muted;
    },
    onResetCamera: () => {
      renderer.cameraRig.reset();
    },
    onRotateLeft: () => {
      renderer.cameraRig.orbitByDelta(-75);
    },
    onRotateRight: () => {
      renderer.cameraRig.orbitByDelta(75);
    },
    onZoomIn: () => {
      renderer.cameraRig.zoomByDelta(-220);
    },
    onZoomOut: () => {
      renderer.cameraRig.zoomByDelta(220);
    },
    onExport: () => {
      const payload = JSON.stringify(serializeSimulation(sim), null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clay-mayor-${sim.stats.year}-${sim.stats.month}.json`;
      a.click();
      URL.revokeObjectURL(url);
      hud.showToast('💾 已下載你的黏土小鎮存檔！');
    },
    onImport: (file) => {
      void file.text().then((text) => {
        try {
          const parsed = JSON.parse(text) as SavePayload;
          if (deserializeSimulation(sim, parsed)) {
            saveToLocalStorage(sim);
            hud.showToast('📂 讀取成功！歡迎回到你的小鎮！');
          } else {
            hud.showToast('這個存檔版本不相容喔！');
          }
        } catch {
          hud.showToast('讀取存檔失敗了');
        }
      });
    },
    onNewCity: () => {
      clearLocalStorageSave();
      sim.reset(Date.now() & 0xffff);
      sim.seedStarterTown();
      hud.showInspector(null);
      hud.showToast('🧱 已打造一座全新的黏土小鎮！');
    },
  });

  if (loaded) {
    hud.showToast('🧱 歡迎回來！已幫你恢復上次的黏土小鎮');
  }

  const refreshHud = () => {
    hud.updateStats(sim.stats, sim.getAdvisorTip(), sim.getActiveQuest(), sim.unlockedStickers);
  };

  sim.onChange = () => {
    refreshHud();
    renderer.syncGrid();
  };

  sim.onLevelUp = (tile) => {
    sound.playLevelUp();
    renderer.celebrateAtTile(tile.x, tile.z);
  };

  sim.onMilestone = (tier, bonus) => {
    sound.playLevelUp();
    renderer.celebrateCenter();
    hud.showToast(`🎉 恭喜！小鎮升級成「${tier}」，獲得 $${bonus} 獎勵！`);
  };

  sim.onQuestComplete = (quest) => {
    sound.playLevelUp();
    renderer.celebrateCenter();
    hud.showToast(`🎯 完成任務「${quest.title}」！獲得 $${quest.reward} 金幣！`);
  };

  sim.onStickerUnlock = (sticker) => {
    sound.playLevelUp();
    hud.showToast(`⭐ 收集到新貼紙：${sticker.emoji} ${sticker.title}！`);
  };

  sim.onEventTrigger = (event) => {
    sound.playBoing();
    hud.showEventModal(event, sim.stats.funds);
  };

  renderer.onTileAction = (x, z, tool) => {
    const res = sim.placeTool(x, z, tool);
    if (res.changed) {
      if (tool === 'bulldoze') {
        sound.playBulldoze();
      } else {
        sound.playPlace(tool === 'road');
        if (tool === 'ferris_wheel') {
          renderer.celebrateAtTile(x, z);
        }
      }
      saveToLocalStorage(sim);
    } else if (res.reason === 'insufficient_funds') {
      sound.playError();
      hud.showToast('🪙 金幣不夠囉！試試完成任務或開小豬撲滿！');
    } else if (res.reason === 'terrain_blocked') {
      sound.playError();
      hud.showToast('🌊 河面上只能蓋橋，小山丘上不能蓋房子喔！');
    }
  };

  renderer.onInspectTile = (tile) => {
    if (tile && tile.zone !== 'none') {
      sound.playBoing();
    }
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

  refreshHud();

  let lastTime = performance.now();
  let elapsed = 0;
  let rafId = 0;

  const frame = (now: number) => {
    rafId = requestAnimationFrame(frame);
    if (document.visibilityState === 'hidden') {
      lastTime = now;
      return;
    }
    const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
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
