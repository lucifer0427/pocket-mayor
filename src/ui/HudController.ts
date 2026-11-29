import { type OverlayMode, type SimSpeed, TOOL_LIST, type TileData, type ToolType } from '../sim/types';

const ZONE_LABELS: Record<string, string> = {
  none: '空地',
  road: '道路',
  residential: '住宅區',
  commercial: '商業區',
  industrial: '工業區',
  power_plant: '發電廠',
  water_tower: '水塔',
  park: '公園',
};

export class HudController {
  private fundsEl = document.getElementById('hud-funds')!;
  private netEl = document.getElementById('hud-net')!;
  private popEl = document.getElementById('hud-pop')!;
  private jobsEl = document.getElementById('hud-jobs')!;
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
  private toastEl = document.getElementById('toast')!;
  private muteBtn = document.getElementById('btn-mute')!;

  private toastTimer: number | undefined;

  constructor(callbacks: {
    onSelectTool: (tool: ToolType) => void;
    onSelectSpeed: (speed: SimSpeed) => void;
    onSelectOverlay: (mode: OverlayMode) => void;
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

    document.querySelectorAll<HTMLButtonElement>('[data-overlay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.overlay as OverlayMode;
        document.querySelectorAll('[data-overlay]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        callbacks.onSelectOverlay(mode);
      });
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

  updateStats(stats: {
    funds: number;
    incomePerMonth: number;
    upkeepPerMonth: number;
    population: number;
    jobs: number;
    powerSupply: number;
    powerDemand: number;
    waterSupply: number;
    waterDemand: number;
    year: number;
    month: number;
    day: number;
    demandR: number;
    demandC: number;
    demandI: number;
  }): void {
    this.fundsEl.textContent = `$${stats.funds.toLocaleString()}`;
    const net = stats.incomePerMonth - stats.upkeepPerMonth;
    this.netEl.textContent = `${net >= 0 ? '+' : ''}$${net}/月`;
    this.netEl.className = `metric-sub ${net > 0 ? 'positive' : net < 0 ? 'negative' : ''}`;

    this.popEl.textContent = stats.population.toLocaleString();
    this.jobsEl.textContent = `${stats.jobs.toLocaleString()} 工作`;

    this.powerEl.textContent = `${stats.powerDemand} / ${stats.powerSupply}`;
    this.waterEl.textContent = `${stats.waterDemand} / ${stats.waterSupply}`;
    this.dateEl.textContent = `${stats.year} 年 ${stats.month} 月 ${stats.day} 日`;

    this.rciREl.style.height = `${Math.max(8, (stats.demandR + 100) / 2)}%`;
    this.rciCEl.style.height = `${Math.max(8, (stats.demandC + 100) / 2)}%`;
    this.rciIEl.style.height = `${Math.max(8, (stats.demandI + 100) / 2)}%`;
  }

  showInspector(tile: TileData | null): void {
    if (!tile) {
      this.inspectorEl.classList.add('hidden');
      return;
    }
    this.inspectorEl.classList.remove('hidden');
    this.inspectorTitleEl.textContent = `${ZONE_LABELS[tile.zone] ?? tile.zone} (${tile.x}, ${tile.z})`;

    const popLabel =
      tile.zone === 'residential' ? '居民數' : tile.zone === 'commercial' || tile.zone === 'industrial' ? '就業數' : '規模';

    this.inspectorBodyEl.innerHTML = `
      <div class="inspector-row"><span>建築等級</span><strong>Lv.${tile.level}</strong></div>
      <div class="inspector-row"><span>${popLabel}</span><strong>${tile.population}</strong></div>
      <div class="inspector-row"><span>宜居度</span><strong>${tile.desirability} / 100</strong></div>
      <div class="inspector-row"><span>工業污染</span><strong>${tile.pollution} / 100</strong></div>
      <div class="status-pills">
        <span class="pill ${tile.powered ? 'ok' : 'warn'}">${tile.powered ? '⚡ 已供電' : '⚡ 缺電'}</span>
        <span class="pill ${tile.watered ? 'ok' : 'warn'}">${tile.watered ? '💧 已供水' : '💧 缺水'}</span>
        <span class="pill ${tile.roadAccess ? 'ok' : 'warn'}">${tile.roadAccess ? '🛣️ 通路' : '🛣️ 無道路'}</span>
      </div>
    `;
  }

  showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 2200);
  }
}
