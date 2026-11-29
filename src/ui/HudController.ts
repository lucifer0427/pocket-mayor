import {
  type AdvisorTip,
  type CityStats,
  type OverlayMode,
  type SimSpeed,
  TOOL_LIST,
  type TileData,
  type TimeOfDayMode,
  type ToolType,
} from '../sim/types';

const ZONE_LABELS: Record<string, string> = {
  none: '空地',
  road: '道路',
  residential: '住宅區',
  commercial: '商業區',
  industrial: '工業區',
  power_plant: '燃煤電廠',
  solar_plant: '太陽能廠',
  water_tower: '水塔',
  park: '公園',
  clinic: '診所',
  school: '學校',
  safety_station: '警消局',
};

const TERRAIN_LABELS: Record<string, string> = {
  grass: '草地',
  water: '水域',
  forest: '樹林',
  hill: '高地',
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
  private inspectorEl = document.getElementById('inspector-panel')!;
  private inspectorTitleEl = document.getElementById('inspector-title')!;
  private inspectorBodyEl = document.getElementById('inspector-body')!;
  private budgetPanelEl = document.getElementById('budget-panel')!;
  private taxSliderEl = document.getElementById('tax-slider') as HTMLInputElement;
  private taxValEl = document.getElementById('tax-val')!;
  private budgetIncomeEl = document.getElementById('budget-income')!;
  private budgetUpkeepEl = document.getElementById('budget-upkeep')!;
  private budgetInterestEl = document.getElementById('budget-interest')!;
  private budgetDebtEl = document.getElementById('budget-debt')!;
  private advisorBarEl = document.getElementById('advisor-bar')!;
  private advisorTextEl = document.getElementById('advisor-text')!;
  private crisisDialogEl = document.getElementById('crisis-dialog') as HTMLDialogElement;
  private toastEl = document.getElementById('toast')!;
  private muteBtn = document.getElementById('btn-mute')!;

  private toastTimer: number | undefined;

  constructor(callbacks: {
    onSelectTool: (tool: ToolType) => void;
    onSelectSpeed: (speed: SimSpeed) => void;
    onSelectTimeMode: (mode: TimeOfDayMode) => void;
    onSelectOverlay: (mode: OverlayMode) => void;
    onTaxChange: (rate: number) => void;
    onTakeLoan: () => void;
    onRepayLoan: () => void;
    onToggleMute: () => boolean;
    onResetCamera: () => void;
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

    document.getElementById('btn-budget')!.addEventListener('click', () => {
      this.budgetPanelEl.classList.toggle('hidden');
    });
    document.getElementById('budget-close')!.addEventListener('click', () => {
      this.budgetPanelEl.classList.add('hidden');
    });

    this.taxSliderEl.addEventListener('input', () => {
      const rate = Number(this.taxSliderEl.value);
      this.taxValEl.textContent = `${rate}%`;
      callbacks.onTaxChange(rate);
    });

    document.getElementById('btn-loan')!.addEventListener('click', callbacks.onTakeLoan);
    document.getElementById('btn-repay')!.addEventListener('click', callbacks.onRepayLoan);

    document.getElementById('crisis-loan')!.addEventListener('click', () => {
      callbacks.onTakeLoan();
      this.crisisDialogEl.close();
    });
    document.getElementById('crisis-restart')!.addEventListener('click', () => {
      this.crisisDialogEl.close();
      callbacks.onNewCity();
    });

    this.muteBtn.addEventListener('click', () => {
      const muted = callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? '🔇' : '🔊';
    });

    document.getElementById('btn-reset-cam')!.addEventListener('click', callbacks.onResetCamera);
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
        <span class="tool-swatch"></span>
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

  updateStats(stats: CityStats, tip: AdvisorTip): void {
    this.tierEl.textContent = stats.cityTier;
    this.fundsEl.textContent = `$${stats.funds.toLocaleString()}`;
    const net = stats.incomePerMonth - stats.upkeepPerMonth - stats.loanInterestPerMonth;
    this.netEl.textContent = `${net >= 0 ? '+' : ''}$${net}/月`;
    this.netEl.className = `metric-sub ${net > 0 ? 'positive' : net < 0 ? 'negative' : ''}`;

    this.popEl.textContent = stats.population.toLocaleString();
    this.jobsEl.textContent = `${stats.jobs.toLocaleString()} 工作`;
    this.approvalEl.textContent = `${stats.approval}%`;

    this.powerEl.textContent = `${stats.powerDemand} / ${stats.powerSupply}`;
    this.waterEl.textContent = `${stats.waterDemand} / ${stats.waterSupply}`;
    this.dateEl.textContent = `${stats.year} 年 ${stats.month} 月 ${stats.day} 日`;

    this.rciREl.style.height = `${Math.max(8, (stats.demandR + 100) / 2)}%`;
    this.rciCEl.style.height = `${Math.max(8, (stats.demandC + 100) / 2)}%`;
    this.rciIEl.style.height = `${Math.max(8, (stats.demandI + 100) / 2)}%`;

    this.taxSliderEl.value = String(stats.taxRate);
    this.taxValEl.textContent = `${stats.taxRate}%`;
    this.budgetIncomeEl.textContent = `+$${stats.incomePerMonth}`;
    this.budgetUpkeepEl.textContent = `-$${stats.upkeepPerMonth}`;
    this.budgetInterestEl.textContent = `-$${stats.loanInterestPerMonth}`;
    this.budgetDebtEl.textContent = `$${stats.debt.toLocaleString()}`;

    this.advisorBarEl.className = `advisor-bar ${tip.level}`;
    this.advisorTextEl.textContent = tip.message;
  }

  showCrisisModal(): void {
    if (!this.crisisDialogEl.open) {
      this.crisisDialogEl.showModal();
    }
  }

  showInspector(tile: TileData | null): void {
    if (!tile) {
      this.inspectorEl.classList.add('hidden');
      return;
    }
    this.inspectorEl.classList.remove('hidden');
    const zoneName = tile.zone === 'road' && tile.terrain === 'water' ? '橋樑' : ZONE_LABELS[tile.zone] ?? tile.zone;
    this.inspectorTitleEl.textContent = `${zoneName} (${tile.x}, ${tile.z})`;

    const popLabel =
      tile.zone === 'residential' ? '居民數' : tile.zone === 'commercial' || tile.zone === 'industrial' ? '就業數' : '規模';

    this.inspectorBodyEl.innerHTML = `
      <div class="inspector-row"><span>地形</span><strong>${TERRAIN_LABELS[tile.terrain] ?? tile.terrain}${tile.waterfront ? ' (濱水)' : ''}</strong></div>
      <div class="inspector-row"><span>建築等級</span><strong>Lv.${tile.level}</strong></div>
      <div class="inspector-row"><span>${popLabel}</span><strong>${tile.population}</strong></div>
      <div class="inspector-row"><span>宜居度 / 服務</span><strong>${tile.desirability} / ${tile.serviceScore}%</strong></div>
      <div class="inspector-row"><span>工業污染</span><strong>${tile.pollution} / 100</strong></div>
      <div class="status-pills">
        <span class="pill ${tile.powered ? 'ok' : 'warn'}">${tile.powered ? '⚡ 已供電' : '⚡ 缺電'}</span>
        <span class="pill ${tile.watered ? 'ok' : 'warn'}">${tile.watered ? '💧 已供水' : '💧 缺水'}</span>
        <span class="pill ${tile.roadAccess ? 'ok' : 'warn'}">${tile.roadAccess ? '🛣️ 通路' : '🛣️ 無道路'}</span>
        ${tile.hasClinic ? '<span class="pill ok">🏥 醫療</span>' : ''}
        ${tile.hasSchool ? '<span class="pill ok">🏫 教育</span>' : ''}
        ${tile.hasSafety ? '<span class="pill ok">🚒 警消</span>' : ''}
      </div>
    `;
  }

  showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 2400);
  }
}
