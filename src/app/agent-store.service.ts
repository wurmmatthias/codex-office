import { Injectable, computed, signal } from '@angular/core';
import { OfficeAgent } from './agent.model';

@Injectable({ providedIn: 'root' })
export class AgentStore {
  readonly agents = signal<OfficeAgent[]>([]);
  readonly connected = signal(false);
  readonly selectedId = signal<string | null>(null);
  readonly selectedAgent = computed(() => {
    const id = this.selectedId();
    return this.agents().find((agent) => agent.id === id) ?? null;
  });

  private events?: EventSource;

  constructor() {
    void this.loadSnapshot();
    this.connectEvents();
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  async startDemo(): Promise<void> {
    await fetch('/api/demo/start', { method: 'POST' });
  }

  async stopDemo(): Promise<void> {
    await fetch('/api/demo/stop', { method: 'POST' });
  }

  private async loadSnapshot(): Promise<void> {
    try {
      const response = await fetch('/api/agents');
      if (!response.ok) return;
      this.applySnapshot((await response.json()) as OfficeAgent[]);
      this.connected.set(true);
    } catch {
      this.connected.set(false);
    }
  }

  private connectEvents(): void {
    if (typeof EventSource === 'undefined') return;
    this.events = new EventSource('/api/events');
    this.events.addEventListener('snapshot', (event) => {
      this.applySnapshot(JSON.parse((event as MessageEvent).data) as OfficeAgent[]);
      this.connected.set(true);
    });
    this.events.addEventListener('open', () => this.connected.set(true));
    this.events.addEventListener('error', () => this.connected.set(false));
  }

  private applySnapshot(agents: OfficeAgent[]): void {
    this.agents.set(agents.slice(0, 2));
    const selected = this.selectedId();
    if (selected && !agents.some((agent) => agent.id === selected)) {
      this.selectedId.set(null);
    }
  }
}
