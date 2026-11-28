import React, { useEffect, useState } from 'react';
import { RefreshCw, Share2 } from 'lucide-react';
import { fetchArchitectureTopology } from '../lib/SystemTopology';
import type { ArchitectureNodeRecord, ArchitectureTopology, Language } from '../types';
import { ArchitectureNode } from './ArchitectureNode';
import { ServiceDetailsPanel } from './ServiceDetailsPanel';

interface ArchitectureDiagramProps {
  lang: Language;
  onOpenDiagnostics?: (category?: 'ALL' | 'SYSTEM' | 'PIPELINES' | 'SECURITY') => void;
}

const LAYER_ORDER: { key: ArchitectureNodeRecord['layer']; label: string }[] = [
  { key: 'frontend', label: 'Layer 1 · Frontend & 3D Studio' },
  { key: 'gateway', label: 'Layer 2 · Express Gateway, Auth, RBAC & Billing' },
  { key: 'data', label: 'Layer 3 · SQLite WAL, PII Quarantine & Data Prep' },
  { key: 'ml', label: 'Layer 4 · CPU LoRA Training, Optional GPU & Artifact Vault' },
  { key: 'serving', label: 'Layer 5 · Inference Providers (Local LoRA, Ollama, Gemini)' },
  { key: 'ops', label: 'Layer 6 · Diagnostics & Cloud Companion Templates' },
];

export const ArchitectureDiagram: React.FC<ArchitectureDiagramProps> = ({
  lang,
  onOpenDiagnostics,
}) => {
  const isHe = lang === 'he';
  const [topology, setTopology] = useState<ArchitectureTopology | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('lora-trainer');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTopology = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchArchitectureTopology();
      setTopology(data);
      if (data.nodes.length > 0 && !data.nodes.some((n) => n.id === selectedNodeId)) {
        setSelectedNodeId(data.nodes[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to fetch live architecture topology.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTopology();
  }, []);

  const selectedNode =
    topology?.nodes.find((n) => n.id === selectedNodeId) || topology?.nodes[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isHe
              ? 'ארכיטקטורת מערכת חיה (19 צמתים)'
              : 'Live Interactive Architecture Topology (19 Services)'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'נקרא ישירות מ-GET /api/architecture/topology עם סטטוס שירותים חי ותלויות בין שכבות.'
              : 'Populated live from GET /api/architecture/topology. Select any node to inspect health, safe config, directed edges, and run its diagnostics.'}
          </p>
        </div>

        <button
          type="button"
          onClick={loadTopology}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono text-neutral-200 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Probing Topology...' : 'Refresh Topology'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      {topology && (
        <>
          <div className="flex flex-wrap items-center gap-4 p-3 bg-neutral-900/70 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-300">
            <span>
              Runtime Mode: <strong className="text-amber-400">{topology.runtimeMode}</strong>
            </span>
            <span>·</span>
            <span>
              Nodes: <strong className="text-white">{topology.nodes.length}</strong>
            </span>
            <span>·</span>
            <span>
              Directed Edges: <strong className="text-white">{topology.edges.length}</strong>
            </span>
            <span>·</span>
            <span className="text-neutral-500">
              Probed: {topology.generatedAt.slice(0, 19).replace('T', ' ')}
            </span>
          </div>

          <div className="space-y-4">
            {LAYER_ORDER.map((layer) => {
              const layerNodes = topology.nodes.filter((n) => n.layer === layer.key);
              if (layerNodes.length === 0) return null;
              return (
                <div key={layer.key} className="bg-neutral-900/60 border border-neutral-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase font-bold text-neutral-400">{layer.label}</span>
                    <span className="text-[10px] font-mono text-neutral-500">{layerNodes.length} nodes</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {layerNodes.map((n) => (
                      <ArchitectureNode
                        key={n.id}
                        node={n}
                        selected={selectedNode?.id === n.id}
                        onSelect={setSelectedNodeId}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedNode && (
            <ServiceDetailsPanel
              node={selectedNode}
              edges={topology.edges}
              onOpenDiagnostics={onOpenDiagnostics}
            />
          )}

          <div className="bg-neutral-900/50 border border-neutral-800 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-neutral-400 uppercase">
              <Share2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Service Dependency Graph ({topology.edges.length} Edges)</span>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono">
              {topology.edges.map((e, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedNodeId(e.to)}
                  className="px-2.5 py-1 bg-neutral-950 border border-neutral-800 hover:border-amber-400/50 rounded text-neutral-300 cursor-pointer"
                >
                  {e.from} → {e.to} <span className="text-neutral-500">({e.label})</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
