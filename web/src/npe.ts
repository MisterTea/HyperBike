import { ActionName } from "./types";

interface NpeControlDef {
  action: ActionName;
  keyLabel: string;
  touchLabel: string;
  name: string;
}

const NPE_CONTROLS: NpeControlDef[] = [
  { action: "gas", keyLabel: "X", touchLabel: "GAS", name: "Gas" },
  { action: "turbo", keyLabel: "SPACE", touchLabel: "TURBO", name: "Turbo" },
  { action: "brake", keyLabel: "Z", touchLabel: "BRAKE", name: "Brake" },
  { action: "laneUp", keyLabel: "↑", touchLabel: "▲", name: "Lane Up" },
  { action: "laneDown", keyLabel: "↓", touchLabel: "▼", name: "Lane Dn" },
  { action: "leanBack", keyLabel: "←", touchLabel: "◀", name: "Lean Back" },
  { action: "leanFwd", keyLabel: "→", touchLabel: "▶", name: "Lean Fwd" },
  { action: "stunt", keyLabel: "S", touchLabel: "STUNT", name: "Air Stunt" },
];

export class ControlsOnboarding {
  private container: HTMLElement;
  private grid: HTMLElement;
  private progressEl: HTMLElement;
  private items = new Map<ActionName, HTMLElement>();
  private completed = new Set<ActionName>();
  private dismissed = false;
  private hideTimer: number | null = null;
  private isTouch = false;

  constructor() {
    this.container = document.getElementById("npe-controls")!;
    this.grid = document.getElementById("npe-grid")!;
    this.progressEl = document.getElementById("npe-progress")!;
    this.renderItems();
  }

  public setTouchMode(touch: boolean): void {
    this.isTouch = touch;
    if (touch) {
      this.hide();
      return;
    }
    this.renderItems();
  }

  private renderItems(): void {
    this.grid.innerHTML = "";
    this.items.clear();
    for (const def of NPE_CONTROLS) {
      const el = document.createElement("div");
      el.className = "npe-item";
      if (this.completed.has(def.action)) el.classList.add("done");
      const keySpan = document.createElement("span");
      keySpan.className = "npe-key";
      keySpan.textContent = this.isTouch ? def.touchLabel : def.keyLabel;
      el.append(keySpan);
      // Avoid redundant "GAS Gas" / "TURBO Turbo" in touch mode; keep concise badge label
      const redundantTouch =
        this.isTouch && def.touchLabel.toUpperCase() === def.name.toUpperCase();
      if (!redundantTouch) {
        const nameSpan = document.createElement("span");
        nameSpan.textContent = def.name;
        el.append(nameSpan);
      }
      this.grid.appendChild(el);
      this.items.set(def.action, el);
    }
    this.updateProgress();
  }

  public isVisible(): boolean {
    return !this.container.classList.contains("hidden");
  }

  public toggle(): void {
    if (this.isTouch) {
      this.hide();
      return;
    }
    if (this.isVisible()) {
      this.hide();
    } else {
      this.show(true);
    }
  }

  public show(reset = false): void {
    if (this.isTouch) {
      this.hide();
      return;
    }
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (reset) {
      this.completed.clear();
      this.dismissed = false;
      this.renderItems();
    }
    if (!this.dismissed) {
      this.container.classList.remove("hidden", "npe-done");
    }
  }

  public hide(): void {
    this.container.classList.add("hidden");
  }

  public setActionPressed(action: ActionName, pressed: boolean): void {
    if (this.dismissed) return;
    const el = this.items.get(action);
    if (!el) return;

    if (pressed) {
      el.classList.add("active");
      if (!this.completed.has(action)) {
        this.completed.add(action);
        el.classList.add("done");
        this.updateProgress();

        if (this.completed.size >= NPE_CONTROLS.length) {
          this.progressEl.textContent = "ALL CONTROLS READY! ✓";
          this.dismissed = true;
          this.hideTimer = window.setTimeout(() => {
            this.container.classList.add("npe-done");
            window.setTimeout(() => {
              this.container.classList.add("hidden");
            }, 460);
          }, 650);
        }
      }
    } else {
      el.classList.remove("active");
    }
  }

  private updateProgress(): void {
    this.progressEl.textContent = `${this.completed.size} / ${NPE_CONTROLS.length}`;
  }
}
