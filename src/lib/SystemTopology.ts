import { apiFetch } from './api';
import type { ArchitectureTopology } from '../types';

export async function fetchArchitectureTopology(): Promise<ArchitectureTopology> {
  return apiFetch<ArchitectureTopology>('/api/architecture/topology');
}
