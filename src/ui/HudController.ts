import { STICKER_LIST } from '../sim/QuestAndEvents';
import {
  type AdvisorTip,
  type CityEvent,
  type CityStats,
  type OverlayMode,
  type QuestProgress,
  type SimSpeed,
  type StickerId,
  TOOL_LIST,
  type TileData,
  type TimeOfDayMode,
  type ToolType,
} from '../sim/types';

const ZONE_LABELS: Record<string, string> = {
  none: '草地空地',
  road: '黏土馬路',
  residential: '住宅區',
  commercial: '商店區',
  industrial: '工廠區',
  power_plant: '發電廠',
  solar_plant: '太陽能廠',
  water_tower: '水塔',
  park: '小公園',
  clinic: '小診所',
  school: '快樂學校',
  safety_station: '消防警局',
  ferris_wheel: '七彩摩天輪',
};

const TERRAIN_LABELS: Record<string, string> = {
  grass: '草地',
  water: '河流',
  forest: '樹林',
  hill: '小山丘',
};

export class HudController {
  private tierEl = document.getElementById('hud-tier')!;
  private fundsEl = document.getElementById('hud-funds')!;
  private netEl = document.getElementById('hud-net')!;
  private popEl = document.getElementById('hud-pop')!;
  private jobsEl = document.getElementById('hud-jobs')!;
  private approvalEl = document.getElementById('hud-approval')!;
  private powerEl = document.getElementById('hud-power')!;
  private waterEl = document.getElementById('hud-water')!;
  private dateEl = document.getElementById('hud-date')!;
  private rciREl = document.getElementById('rci-r')!;
  private rciCEl = document.getElementById('rci-c')!;
  private rciIEl = document.getElementById('rci-i')!;
  private toolbarEl = document.getElementById('toolbar')!;

  private questCardEl = document.getElementById('quest-card')!;
  private questEmojiEl = document.getElementById('quest-emoji')!;
  private questTitleEl = document.getElementById('quest-title')!;
  private questRewardEl = document.getElementById('quest-reward')!;
  private questDescEl = document.getElementById('quest-desc')!;
  private questFillEl = document.getElementById('quest-fill')!;
  private questNumEl = document.getElementById('quest-num')!;

  private stickerCountEl = document.getElementById('sticker-count')!;
  private stickerDialogEl = document.getElementById('sticker-dialog') as HTMLDialogElement;
  private stickerGridEl = document.getElementById('sticker-grid')!;

  private eventDialogEl = document.getElementById('event-dialog') as HTMLDialogElement;
  private eventEmojiEl = document.getElementById('event-emoji')!;
  private eventTitleEl = document.getElementById('event-title')!;
  private eventDescEl = document.getElementById('event-desc')!;
  private eventChoice0El = document.getElementById('event-choice-0') as HTMLButtonElement;
  private eventChoice1El = document.getElementById('event-choice-1') as HTMLButtonElement;

  private inspectorEl = document.getElementById('inspector-panel')!;
  private inspectorTitleEl = document.getElementById('inspector-title')!;
  private inspectorBodyEl = document.getElementById('inspector-body')!;
  private budgetPanelEl = document.getElementById('budget-panel')!;
  private budgetIncomeEl = document.getElementById('budget-income')!;
  private budgetUpkeepEl = document.getElementById('budget-upkeep')!;
  private piggyAidBtn = document.getElementById('btn-piggy-aid') as HTMLButtonElement;

  private advisorBarEl = document.getElementById('advisor-bar')!;
  private advisorTextEl = document.getElementById('advisor-text')!;
  private toastEl = document.getElementById('toast')!;
  private muteBtn = document.getElementById('btn-mute')!;

  private toastTimer: number | undefined;
  private lastStickerKey = '';

  constructor(callbacks: {
    onSelectTool: (tool: ToolType) => void;
    onSelectSpeed: (speed: SimSpeed) => void;
    onSelectTimeMode: (mode: TimeOfDayMode) => void;
    onSelectOverlay: (mode: OverlayMode) => void;
    onTaxChange: (rate: number) => void;
    onClaimPiggyAid: () => void;
    onResolveEvent: (choiceIndex: 0 | 1) => void;
    onToggleMute: () => boolean;
    onResetCamera: () => void;
    onRotateLeft: () => void;
    onRotateRight: () => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onExport: () => void;
    onImport: (file: File) => void;
    onNewCity: () => void;
  }) {
    this.buildToolbar(callbacks.onSelectTool);

    document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const speed = Number(btn.dataset.speed) as SimSpeed;
        this.setActiveSpeed(speed);
        callbacks.onSelectSpeed(speed);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.time as TimeOfDayMode;
        document.querySelectorAll('[data-time]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        callbacks.onSelectTimeMode(mode);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-overlay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.overlay as OverlayMode;
        document.querySelectorAll('[data-overlay]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        callbacks.onSelectOverlay(mode);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-tax]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rate = Number(btn.dataset.tax);
        callbacks.onTaxChange(rate);
      });
    });

    document.getElementById('btn-stickers')!.addEventListener('click', () => {
      if (!this.stickerDialogEl.open) this.stickerDialogEl.showModal();
    });
    document.getElementById('sticker-close')!.addEventListener('click', () => {
      this.stickerDialogEl.close();
    });

    document.getElementById('btn-budget')!.addEventListener('click', () => {
      this.budgetPanelEl.classList.toggle('hidden');
    });
    document.getElementById('budget-close')!.addEventListener('click', () => {
      this.budgetPanelEl.classList.add('hidden');
    });

    this.piggyAidBtn.addEventListener('click', callbacks.onClaimPiggyAid);

    this.eventChoice0El.addEventListener('click', () => {
      callbacks.onResolveEvent(0);
    });
    this.eventChoice1El.addEventListener('click', () => {
      callbacks.onResolveEvent(1);
    });

    this.muteBtn.addEventListener('click', () => {
      const muted = callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? '🔇' : '🔊';
    });

    document.getElementById('btn-reset-cam')!.addEventListener('click', callbacks.onResetCamera);
    document.getElementById('btn-cam-rot-l')!.addEventListener('click', callbacks.onRotateLeft);
    document.getElementById('btn-cam-rot-r')!.addEventListener('click', callbacks.onRotateRight);
    document.getElementById('btn-cam-zoom-in')!.addEventListener('click', callbacks.onZoomIn);
    document.getElementById('btn-cam-zoom-out')!.addEventListener('click', callbacks.onZoomOut);
    document.getElementById('btn-export')!.addEventListener('click', callbacks.onExport);
    document.getElementById('btn-new-city')!.addEventListener('click', callbacks.onNewCity);
    document.getElementById('inspector-close')!.addEventListener('click', () => {
      this.inspectorEl.classList.add('hidden');
    });

    const importInput = document.getElementById('input-import') as HTMLInputElement;
    importInput.addEventListener('change', () => {
      const file = importInput.files?.[0];
      if (file) {
        callbacks.onImport(file);
        importInput.value = '';
      }
    });
  }

  private buildToolbar(onSelectTool: (tool: ToolType) => void): void {
    this.toolbarEl.innerHTML = '';
    for (const tool of TOOL_LIST) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn';
      btn.dataset.tool = tool.id;
      btn.style.setProperty('--tool-accent', tool.accent);
      btn.title = `${tool.label} (${tool.hotkey}) — ${tool.description}`;
      btn.innerHTML = `
        <span class="tool-hotkey">${tool.hotkey}</span>
        <span class="tool-emoji">${tool.emoji}</span>
        <span class="tool-name">${tool.label}</span>
        <span class="tool-cost">${tool.cost > 0 ? `$${tool.cost}` : '免費'}</span>
      `;
      btn.addEventListener('click', () => {
        this.setActiveTool(tool.id);
        onSelectTool(tool.id);
      });
      this.toolbarEl.appendChild(btn);
    }
    this.setActiveTool('road');
  }

  setActiveTool(tool: ToolType): void {
    this.toolbarEl.querySelectorAll('.tool-btn').forEach((el) => {
      el.classList.toggle('active', (el as HTMLElement).dataset.tool === tool);
    });
  }

  setActiveSpeed(speed: SimSpeed): void {
    document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === speed);
    });
  }

  updateStats(
    stats: CityStats,
    tip: AdvisorTip,
    activeQuest: QuestProgress | null,
    unlockedStickers: Set<StickerId>,
  ): void {
    this.tierEl.textContent = stats.cityTier;
    this.fundsEl.textContent = `$${stats.funds.toLocaleString()}`;
    const net = stats.incomePerMonth - stats.upkeepPerMonth;
    this.netEl.textContent = `${net >= 0 ? '+' : ''}$${net}/月`;
    this.netEl.className = `metric-sub ${net > 0 ? 'positive' : net < 0 ? 'negative' : ''}`;

    this.popEl.textContent = stats.population.toLocaleString();
    this.jobsEl.textContent = `${stats.jobs.toLocaleString()} 工作`;
    this.approvalEl.textContent = `${stats.approval}%`;

    this.powerEl.textContent = `${stats.powerDemand} / ${stats.powerSupply}`;
    this.waterEl.textContent = `${stats.waterDemand} / ${stats.waterSupply}`;
    this.dateEl.textContent = `${stats.year} 年 ${stats.month} 月 ${stats.day} 日`;

    this.rciREl.style.height = `${Math.max(10, (stats.demandR + 100) / 2)}%`;
    this.rciCEl.style.height = `${Math.max(10, (stats.demandC + 100) / 2)}%`;
    this.rciIEl.style.height = `${Math.max(10, (stats.demandI + 100) / 2)}%`;

    document.querySelectorAll<HTMLButtonElement>('[data-tax]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.tax) === stats.taxRate);
    });

    this.budgetIncomeEl.textContent = `+$${stats.incomePerMonth}`;
    this.budgetUpkeepEl.textContent = `-$${stats.upkeepPerMonth}`;

    const canClaim = stats.piggyBankCooldown === 0 && stats.funds < 250;
    this.piggyAidBtn.disabled = !canClaim;
    this.piggyAidBtn.textContent = canClaim
      ? '🐷 領取小豬撲滿補助 (+$250)'
      : stats.piggyBankCooldown > 0
        ? `🐷 撲滿充能中（還需 ${stats.piggyBankCooldown} 個月）`
        : '🐷 金幣低於 $250 時可領補助';

    this.advisorBarEl.className = `advisor-bar clay-card ${tip.level}`;
    this.advisorTextEl.textContent = tip.message;

    // Quest Card
    if (activeQuest) {
      this.questCardEl.classList.remove('hidden');
      this.questEmojiEl.textContent = activeQuest.emoji;
      this.questTitleEl.textContent = activeQuest.title;
      this.questRewardEl.textContent = `+$${activeQuest.reward}`;
      this.questDescEl.textContent = activeQuest.description;
      const pct = Math.min(100, Math.round((activeQuest.current / activeQuest.target) * 100));
      this.questFillEl.style.width = `${pct}%`;
      this.questNumEl.textContent = `${activeQuest.current} / ${activeQuest.target}`;
    } else {
      this.questEmojiEl.textContent = '🏆';
      this.questTitleEl.textContent = '所有任務大滿貫！';
      this.questRewardEl.textContent = '滿分';
      this.questDescEl.textContent = '你已經是超厲害的黏土大市長囉！';
      this.questFillEl.style.width = '100%';
      this.questNumEl.textContent = '完成';
    }

    // Sticker Album (only rebuild DOM when sticker set changes)
    const stickerKey = Array.from(unlockedStickers).sort().join(',');
    if (stickerKey !== this.lastStickerKey) {
      this.lastStickerKey = stickerKey;
      this.stickerCountEl.textContent = `${unlockedStickers.size}/${STICKER_LIST.length}`;
      this.stickerGridEl.innerHTML = STICKER_LIST.map((s) => {
        const unlocked = unlockedStickers.has(s.id);
        return `
          <div class="sticker-card ${unlocked ? '' : 'locked'}">
            <span class="sticker-icon">${s.emoji}</span>
            <div class="sticker-info">
              <strong>${s.title} ${unlocked ? '✅' : '🔒'}</strong>
              <span>${s.description}</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  showEventModal(event: CityEvent, currentFunds: number): void {
    this.eventEmojiEl.textContent = event.emoji;
    this.eventTitleEl.textContent = event.title;
    this.eventDescEl.textContent = event.description;

    this.eventChoice0El.textContent = event.choices[0].label;
    this.eventChoice0El.disabled = event.choices[0].cost > currentFunds;
    this.eventChoice1El.textContent = event.choices[1].label;
    this.eventChoice1El.disabled = event.choices[1].cost > currentFunds;

    if (!this.eventDialogEl.open) {
      this.eventDialogEl.showModal();
    }
  }

  closeEventModal(): void {
    if (this.eventDialogEl.open) {
      this.eventDialogEl.close();
    }
  }

  showInspector(tile: TileData | null): void {
    if (!tile) {
      this.inspectorEl.classList.add('hidden');
      return;
    }
    this.inspectorEl.classList.remove('hidden');
    const zoneName = tile.zone === 'road' && tile.terrain === 'water' ? '黏土小橋' : ZONE_LABELS[tile.zone] ?? tile.zone;
    this.inspectorTitleEl.textContent = `${zoneName} (${tile.x}, ${tile.z})`;

    const popLabel =
      tile.zone === 'residential' ? '住戶人數' : tile.zone === 'commercial' || tile.zone === 'industrial' ? '上班人數' : '規模';

    this.inspectorBodyEl.innerHTML = `
      <div class="inspector-row"><span>地形</span><strong>${TERRAIN_LABELS[tile.terrain] ?? tile.terrain}${tile.waterfront ? ' (河景第一排)' : ''}</strong></div>
      <div class="inspector-row"><span>房子等級</span><strong>Lv.${tile.level}</strong></div>
      <div class="inspector-row"><span>${popLabel}</span><strong>${tile.population}</strong></div>
      <div class="inspector-row"><span>喜歡程度</span><strong>${tile.desirability} / 100</strong></div>
      <div class="inspector-row"><span>空氣灰塵</span><strong>${tile.pollution} / 100</strong></div>
      <div class="status-pills">
        <span class="pill ${tile.powered ? 'ok' : 'warn'}">${tile.powered ? '⚡ 有電' : '⚡ 沒電'}</span>
        <span class="pill ${tile.watered ? 'ok' : 'warn'}">${tile.watered ? '💧 有水' : '💧 缺水'}</span>
        <span class="pill ${tile.roadAccess ? 'ok' : 'warn'}">${tile.roadAccess ? '🛣️ 有馬路' : '🛣️ 沒馬路'}</span>
        ${tile.hasClinic ? '<span class="pill ok">🏥 診所</span>' : ''}
        ${tile.hasSchool ? '<span class="pill ok">🏫 學校</span>' : ''}
        ${tile.hasSafety ? '<span class="pill ok">🚒 警消</span>' : ''}
        ${tile.hasFerris ? '<span class="pill ok">🎡 摩天輪</span>' : ''}
      </div>
    `;
  }

  showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 2800);
  }
}
