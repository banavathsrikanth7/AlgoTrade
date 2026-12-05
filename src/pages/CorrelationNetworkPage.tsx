import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../lib/api';
import { formatCurrency, formatPct } from '../lib/format';

interface NetworkEdge {
  source: string;
  target: string;
  correlation: number;
  distance: number;
}

interface NodeDetail {
  symbol: string;
  name: string;
  sector: string;
  latestPrice: number;
  totalReturnPct: number;
  annualizedVolatilityPct: number;
}

interface NetworkPayload {
  threshold: number;
  distanceFormula: string;
  nodes: string[];
  edges: NetworkEdge[];
  correlationMatrix: number[][];
  bfs: { start: string; order: string[] };
  dfs: { start: string; order: string[] };
  connectedComponents: string[][];
  shortestPath: {
    source: string;
    target: string;
    reachable: boolean;
    totalDistance: number;
    path: string[];
  };
  mst: {
    totalDistance: number;
    edges: NetworkEdge[];
  };
  nodeDetails: NodeDetail[];
}

const SECTOR_COLORS: Record<string, string> = {
  Technology: '#10B981',
  Semiconductors: '#38BDF8',
  Financials: '#F59E0B',
  Healthcare: '#A78BFA',
  Energy: '#F472B6',
  Industrials: '#94A3B8',
};

export function CorrelationNetworkPage() {
  const [threshold, setThreshold] = useState(0.35);
  const [startSymbol, setStartSymbol] = useState('AURA');
  const [targetSymbol, setTargetSymbol] = useState('PTRX');
  const [showMstOnly, setShowMstOnly] = useState(false);
  const [selectedNode, setSelectedNode] = useState<string>('AURA');

  const [network, setNetwork] = useState<NetworkPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive SVG zoom & pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get<NetworkPayload>('/network/correlation', {
        params: { threshold, start: startSymbol, target: targetSymbol },
      })
      .then((res) => {
        if (!active) return;
        setNetwork(res.data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to build stock correlation network.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [threshold, startSymbol, targetSymbol]);

  // Deterministic circular-sector layout for nodes in 760x440 SVG space
  const nodePositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number; detail: NodeDetail }>();
    if (!network) return map;
    const cx = 380;
    const cy = 220;
    const radius = 165;
    const count = network.nodeDetails.length;
    network.nodeDetails.forEach((detail, idx) => {
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const radialJitter = idx % 2 === 0 ? 1 : 0.86;
      map.set(detail.symbol, {
        x: cx + Math.cos(angle) * radius * radialJitter,
        y: cy + Math.sin(angle) * radius * radialJitter,
        detail,
      });
    });
    return map;
  }, [network]);

  const shortestPathEdgeSet = useMemo(() => {
    const set = new Set<string>();
    if (!network || !network.shortestPath.reachable) return set;
    const p = network.shortestPath.path;
    for (let i = 0; i + 1 < p.length; i++) {
      const key = [p[i], p[i + 1]].sort().join('--');
      set.add(key);
    }
    return set;
  }, [network]);

  const mstEdgeSet = useMemo(() => {
    const set = new Set<string>();
    if (!network) return set;
    for (const e of network.mst.edges) {
      set.add([e.source, e.target].sort().join('--'));
    }
    return set;
  }, [network]);

  const selectedDetail = useMemo(() => {
    if (!network) return null;
    return network.nodeDetails.find((n) => n.symbol === selectedNode) || null;
  }, [network, selectedNode]);

  const selectedEdges = useMemo(() => {
    if (!network) return [];
    return network.edges
      .filter((e) => e.source === selectedNode || e.target === selectedNode)
      .sort((a, b) => b.correlation - a.correlation);
  }, [network, selectedNode]);

  const onMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const onMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const onMouseUp = () => {
    dragRef.current.active = false;
  };

  const displayedEdges = network ? (showMstOnly ? network.mst.edges : network.edges) : [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Stock Correlation Network & Graph Algorithms
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              C++20 adjacency-list graph with Mantegna distance d(u,v) = √(2(1 − ρ)), BFS, DFS, DSU
              Connected Components, Dijkstra Shortest Path, and Kruskal Minimum Spanning Tree.
            </p>
          </div>
        </div>

        {/* Controls Strip */}
        <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B] grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-400">Correlation Threshold (ρ)</span>
              <span className="font-mono text-emerald-400">{threshold.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.85}
              step={0.05}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Source Node (BFS / DFS / Dijkstra)
            </label>
            <select
              value={startSymbol}
              onChange={(e) => {
                setStartSymbol(e.target.value);
                setSelectedNode(e.target.value);
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
            >
              {(network?.nodes || ['AURA', 'STRX', 'QNTM', 'VLTG', 'MRDN', 'VANG', 'HLIX', 'VITA', 'SOLR', 'PTRX', 'KINT', 'AERO']).map(
                (sym) => (
                  <option key={sym} value={sym}>
                    {sym}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Target Node (Dijkstra)</label>
            <select
              value={targetSymbol}
              onChange={(e) => setTargetSymbol(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
            >
              {(network?.nodes || ['AURA', 'STRX', 'QNTM', 'VLTG', 'MRDN', 'VANG', 'HLIX', 'VITA', 'SOLR', 'PTRX', 'KINT', 'AERO']).map(
                (sym) => (
                  <option key={sym} value={sym}>
                    {sym}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMstOnly((v) => !v)}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                showMstOnly
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#080B10] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              {showMstOnly ? 'Showing Kruskal MST' : 'Highlight Kruskal MST'}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl border border-red-900/60 bg-red-950/30 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Interactive Graph Canvas + Node Inspector */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8 p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs text-slate-400">
                Drag canvas to pan · Click any node to inspect · Emerald path = Dijkstra shortest
                distance · Amber edges = Kruskal MST
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
                  className="p-1.5 rounded bg-[#080B10] border border-slate-800 text-slate-300 hover:text-white"
                  title="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                  className="p-1.5 rounded bg-[#080B10] border border-slate-800 text-slate-300 hover:text-white"
                  title="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="p-1.5 rounded bg-[#080B10] border border-slate-800 text-slate-300 hover:text-white"
                  title="Reset view"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="w-full h-[440px] rounded-lg bg-[#080B10] border border-slate-800/80 overflow-hidden select-none">
              {loading && !network ? (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                  Computing C++20 correlation graph...
                </div>
              ) : (
                <svg
                  viewBox="0 0 760 440"
                  className="w-full h-full cursor-grab active:cursor-grabbing"
                  onMouseDown={onMouseDown}
                  onMouseMove={onMouseMove}
                  onMouseUp={onMouseUp}
                  onMouseLeave={onMouseUp}
                  onWheel={(e) => {
                    e.preventDefault();
                    setZoom((z) =>
                      Math.min(2.2, Math.max(0.6, Number((z - e.deltaY * 0.001).toFixed(2))))
                    );
                  }}
                >
                  <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                    {/* Edges */}
                    {displayedEdges.map((edge) => {
                      const u = nodePositions.get(edge.source);
                      const v = nodePositions.get(edge.target);
                      if (!u || !v) return null;
                      const key = [edge.source, edge.target].sort().join('--');
                      const isShortest = shortestPathEdgeSet.has(key);
                      const isMst = mstEdgeSet.has(key);
                      const isAdjacent =
                        edge.source === selectedNode || edge.target === selectedNode;

                      const stroke = isShortest
                        ? '#10B981'
                        : isMst
                        ? '#F59E0B'
                        : isAdjacent
                        ? '#64748B'
                        : '#1E293B';
                      const strokeWidth = isShortest ? 3 : isMst ? 2 : isAdjacent ? 1.5 : 1;

                      return (
                        <g key={key}>
                          <line
                            x1={u.x}
                            y1={u.y}
                            x2={v.x}
                            y2={v.y}
                            stroke={stroke}
                            strokeWidth={strokeWidth}
                            opacity={isShortest || isMst || isAdjacent ? 0.95 : 0.6}
                          />
                          {(isShortest || showMstOnly) && (
                            <text
                              x={(u.x + v.x) / 2}
                              y={(u.y + v.y) / 2 - 4}
                              fill={isShortest ? '#34D399' : '#FBBF24'}
                              fontSize={9}
                              fontFamily="IBM Plex Mono, monospace"
                              textAnchor="middle"
                            >
                              ρ={edge.correlation.toFixed(2)}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {/* Nodes */}
                    {Array.from(nodePositions.entries()).map(([sym, pos]) => {
                      const isSelected = sym === selectedNode;
                      const onPath = network?.shortestPath.path.includes(sym);
                      const fill = SECTOR_COLORS[pos.detail.sector] || '#94A3B8';
                      return (
                        <g
                          key={sym}
                          transform={`translate(${pos.x}, ${pos.y})`}
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedNode(sym);
                          }}
                        >
                          <circle
                            r={isSelected ? 22 : 18}
                            fill="#0D121B"
                            stroke={onPath ? '#10B981' : isSelected ? '#FFFFFF' : fill}
                            strokeWidth={isSelected || onPath ? 2.5 : 1.5}
                          />
                          <text
                            textAnchor="middle"
                            dy="4"
                            fill="#F8FAFC"
                            fontSize={10}
                            fontWeight={600}
                            fontFamily="IBM Plex Mono, monospace"
                          >
                            {sym}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              )}
            </div>
          </div>

          {/* Graph Algorithm Readout & Selected Node */}
          <div className="xl:col-span-4 space-y-4">
            {selectedDetail && (
              <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
                <p className="text-xs text-slate-400 mb-1">Selected Node</p>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-lg font-bold font-mono text-white">
                    {selectedDetail.symbol}
                  </h3>
                  <span className="text-xs font-mono text-emerald-400">
                    {formatCurrency(selectedDetail.latestPrice)} ({formatPct(selectedDetail.totalReturnPct)})
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedDetail.name} · {selectedDetail.sector}
                </p>

                <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-1.5 text-xs">
                  <p className="text-slate-400 font-medium mb-1">
                    Adjacent Correlated Assets ({selectedEdges.length})
                  </p>
                  {selectedEdges.length === 0 ? (
                    <p className="text-slate-500">
                      Isolated at ρ ≥ {threshold.toFixed(2)}. Lower the threshold slider.
                    </p>
                  ) : (
                    selectedEdges.slice(0, 5).map((e) => {
                      const peer = e.source === selectedNode ? e.target : e.source;
                      return (
                        <div key={peer} className="flex justify-between font-mono">
                          <span className="text-slate-200">{peer}</span>
                          <span className="text-slate-400">
                            ρ={e.correlation.toFixed(2)} · d={e.distance.toFixed(2)}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {network && (
              <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B] space-y-4 text-xs">
                <div>
                  <p className="text-slate-400 font-medium mb-1">
                    Dijkstra Shortest Path ({network.shortestPath.source} →{' '}
                    {network.shortestPath.target})
                  </p>
                  {network.shortestPath.reachable ? (
                    <>
                      <p className="font-mono text-emerald-400 font-semibold">
                        {network.shortestPath.path.join(' → ')}
                      </p>
                      <p className="text-slate-500 font-mono mt-0.5">
                        Total Mantegna distance: {network.shortestPath.totalDistance.toFixed(4)}
                      </p>
                    </>
                  ) : (
                    <p className="text-red-400">
                      Disconnected at ρ ≥ {threshold.toFixed(2)}. Lower threshold to link clusters.
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-800/80">
                  <p className="text-slate-400 font-medium mb-1">
                    Kruskal Minimum Spanning Tree (DSU)
                  </p>
                  <p className="font-mono text-amber-400">
                    {network.mst.edges.length} backbone edges · Total distance{' '}
                    {network.mst.totalDistance.toFixed(3)}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800/80">
                  <p className="text-slate-400 font-medium mb-1">
                    Connected Components ({network.connectedComponents.length})
                  </p>
                  <div className="space-y-1 font-mono text-slate-300">
                    {network.connectedComponents.map((comp, idx) => (
                      <p key={idx}>
                        C{idx + 1}: {comp.join(', ')}
                      </p>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/80 space-y-1.5">
                  <p className="text-slate-400">
                    BFS ({network.bfs.start}):{' '}
                    <span className="font-mono text-slate-200">{network.bfs.order.join(' → ')}</span>
                  </p>
                  <p className="text-slate-400">
                    DFS ({network.dfs.start}):{' '}
                    <span className="font-mono text-slate-200">{network.dfs.order.join(' → ')}</span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Pearson Correlation Matrix */}
        {network && (
          <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
            <h3 className="text-base font-semibold text-white mb-1">
              Pearson Daily Return Correlation Matrix
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Computed over trailing 252 synthetic trading sessions · Distance transformation:{' '}
              <span className="font-mono text-slate-300">{network.distanceFormula}</span>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px] font-mono tabular-nums">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-slate-500">Sym</th>
                    {network.nodes.map((sym) => (
                      <th key={sym} className="p-2 text-center text-slate-400">
                        {sym}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {network.nodes.map((rowSym, rIdx) => (
                    <tr key={rowSym} className="border-t border-slate-800/60">
                      <td className="p-2 font-semibold text-slate-200">{rowSym}</td>
                      {network.correlationMatrix[rIdx]?.map((val, cIdx) => {
                        const intensity = Math.max(0, Math.min(1, Math.abs(val)));
                        const bg =
                          rIdx === cIdx
                            ? 'rgba(51,65,85,0.4)'
                            : val >= threshold
                            ? `rgba(16,185,129,${(intensity * 0.35).toFixed(2)})`
                            : val < 0
                            ? `rgba(239,68,68,${(intensity * 0.25).toFixed(2)})`
                            : 'transparent';
                        return (
                          <td
                            key={cIdx}
                            style={{ backgroundColor: bg }}
                            className="p-2 text-center text-slate-200"
                          >
                            {val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
