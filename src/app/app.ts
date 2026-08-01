import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { AgentStore } from './agent-store.service';
import { STATUS_LABELS } from './agent.model';
import { OfficeSceneComponent } from './office-scene.component';

@Component({
  selector: 'app-root',
  imports: [DatePipe, OfficeSceneComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly store = inject(AgentStore);
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly demoActive = computed(() =>
    this.store.agents().some((agent) => agent.source === 'demo'),
  );
}
