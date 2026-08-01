export type AgentStatus =
  | 'idle'
  | 'working'
  | 'waiting'
  | 'completed'
  | 'failed';

export interface AgentActivity {
  at: string;
  label: string;
  detail?: string;
}

export interface OfficeAgent {
  id: string;
  name: string;
  avatar: 'man' | 'woman';
  deskIndex: number;
  source: 'codex-hook' | 'demo';
  status: AgentStatus;
  task: string;
  currentAction: string;
  cwd?: string;
  startedAt?: string;
  updatedAt: string;
  activities: AgentActivity[];
}

export const STATUS_LABELS: Record<AgentStatus, string> = {
  idle: 'Idle',
  working: 'Arbeitet',
  waiting: 'Wartet auf Freigabe',
  completed: 'Abgeschlossen',
  failed: 'Fehler',
};
