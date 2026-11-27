"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Search, Plus, Trash2, Package, Loader2, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchWithAuth } from "@/lib/cockpit/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface HsCode {
  hs: string;
  description: string;
  chapter: number;
  category: string;
  unit: string;
  dutyRateGeneral?: number;
}

interface CommodityDefault {
  hsCode: string;
  commodityName: string;
  defaultPackaging: string;
  cartonsPerPallet: number;
  netWeightPerCarton: number;
  grossWeightPerCarton: number;
  tarePerCarton: number;
  palletTareKg?: number;
  originCountry?: string;
}

interface Pack {
  packNo: number;
  label: string;
  weightKg: number;
}

const BOX_TYPES = [
  { value: "CORRUGATED_CARTON", label: "Corrugated Carton", defaultTare: 1.0 },
  { value: "TELESCOPIC_CARTON", label: "Telescopic Carton", defaultTare: 1.2 },
  { value: "CORRUGATED_CARTON_LINED_PE", label: "PE-Lined Carton", defaultTare: 1.1 },
  { value: "CLAMHELL_CARTON", label: "Clamshell Carton", defaultTare: 0.5 },
  { value: "PP_WOVEN_BAG", label: "PP Woven Bag", defaultTare: 0.2 },
  { value: "WOODEN_CRATE", label: "Wooden Crate", defaultTare: 3.0 },
  { value: "STEEL_DRUM", label: "Steel Drum", defaultTare: 20.0 },
];

export function MultiPackCalculator({ ustn, onCalculated }: {
  ustn?: string;
  onCalculated?: (result: { totalPacks: number; totalNetKg: number; totalGrossKg: number }) => void;
}) {
  const [hsSearch, setHsSearch] = useState("");
  const [hsResults, setHsResults] = useState<HsCode[]>([]);
  const [selectedHs, setSelectedHs] = useState<HsCode | null>(null);
  const [selectedCommodity, setSelectedCommodity] = useState<CommodityDefault | null>(null);
  const [commodities, setCommodities] = useState<CommodityDefault[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);

  const [boxType, setBoxType] = useState(BOX_TYPES[0]);
  const [tareWeightKg, setTareWeightKg] = useState(BOX_TYPES[0].defaultTare);
  const [packCount, setPackCount] = useState(3);
  const [packs, setPacks] = useState<Pack[]>([
    { packNo: 1, label: "Pack 1", weightKg: 2.5 },
    { packNo: 2, label: "Pack 2", weightKg: 3.0 },
    { packNo: 3, label: "Pack 3", weightKg: 2.8 },
  ]);
  const [saving, setSaving] = useState(false);

  // Load commodity defaults
  useEffect(() => {
    fetchWithAuth("/api/sgtx/packaging/commodities")
      .then(r => r.json())
      .then(d => setCommodities(d.commodities || []))
      .catch(() => {});
  }, []);

  // Debounced HS code search
  useEffect(() => {
    if (hsSearch.length < 2) { setHsResults([]); return; }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetchWithAuth(`/api/sgtx/packaging/hs-codes?search=${encodeURIComponent(hsSearch)}&limit=15`);
        const d = await res.json();
        setHsResults(d.codes || []);
        setShowResults(true);
      } catch { setHsResults([]); }
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [hsSearch]);

  // Sync packs array when pack count changes
  useEffect(() => {
    setPacks(prev => {
      const next = [...prev];
      while (next.length < packCount) {
        next.push({ packNo: next.length + 1, label: `Pack ${next.length + 1}`, weightKg: 0 });
      }
      while (next.length > packCount) next.pop();
      return next.map((p, i) => ({ ...p, packNo: i + 1, label: `Pack ${i + 1}` }));
    });
  }, [packCount]);

  const totalNetKg = useMemo(() => packs.reduce((s, p) => s + (Number(p.weightKg) || 0), 0), [packs]);
  const totalGrossKg = useMemo(() => totalNetKg + (Number(tareWeightKg) || 0), [totalNetKg, tareWeightKg]);

  const selectHsCode = (hs: HsCode) => {
    setSelectedHs(hs);
    setHsSearch(`${hs.hs} — ${hs.description}`);
    setShowResults(false);
    // Auto-match commodity default
    const match = commodities.find(c => c.hsCode.startsWith(hs.hs.replace(".", "")));
    if (match) {
      setSelectedCommodity(match);
      setTareWeightKg(match.tarePerCarton);
      const bt = BOX_TYPES.find(b => b.value === match.defaultPackaging);
      if (bt) setBoxType(bt);
      toast.success(`Auto-filled packaging for ${match.commodityName}`);
    }
  };

  const updatePackWeight = (idx: number, weightKg: number) => {
    setPacks(prev => prev.map((p, i) => i === idx ? { ...p, weightKg } : p));
  };

  const changeBoxType = (value: string) => {
    const bt = BOX_TYPES.find(b => b.value === value) || BOX_TYPES[0];
    setBoxType(bt);
    if (!selectedCommodity) setTareWeightKg(bt.defaultTare);
  };

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const res = await fetchWithAuth("/api/sgtx/packaging/calculate", {
        method: "POST",
        body: JSON.stringify({
          packs,
          tareWeightKg,
          boxType: boxType.value,
          hsCode: selectedHs?.hs,
          commodityName: selectedCommodity?.commodityName,
          ustn,
        }),
      });
      const d = await res.json();
      if (d.error) throw new Error(d.error);
      toast.success(`Saved: ${d.totalPacks} packs, ${d.totalGrossKg} kg total`);
      onCalculated?.({ totalPacks: d.totalPacks, totalNetKg: d.totalNetKg, totalGrossKg: d.totalGrossKg });
    } catch (e: any) {
      toast.error(e.message);
    }
    setSaving(false);
  }, [packs, tareWeightKg, boxType, selectedHs, selectedCommodity, ustn, onCalculated]);

  return (
    <div className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
            <Package className="w-4.5 h-4.5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-foreground">Multi-Pack Box Calculator</h3>
            <p className="text-[0.7rem] text-muted-foreground">Each pack can have a different weight — total auto-calculated</p>
          </div>
        </div>
      </div>

      {/* HS Code / Commodity search */}
      <div className="space-y-2">
        <Label className="text-xs font-medium text-muted-foreground">HS Code / Commodity (optional — auto-fills packaging defaults)</Label>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={hsSearch}
            onChange={e => { setHsSearch(e.target.value); setSelectedHs(null); }}
            placeholder="Search 4,479 HS codes or commodities (e.g. strawberries, coffee, rice)…"
            className="pl-9 text-sm"
          />
          {searching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />}
        </div>
        {showResults && hsResults.length > 0 && (
          <div className="absolute z-50 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border border-border bg-popover shadow-lg">
            {hsResults.map(hs => (
              <button
                key={hs.hs}
                onClick={() => selectHsCode(hs)}
                className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-muted/60 transition-colors border-b border-border/40 last:border-0"
              >
                <Badge variant="outline" className="font-mono text-[0.65rem] flex-shrink-0">{hs.hs}</Badge>
                <span className="text-xs text-foreground truncate">{hs.description}</span>
                <span className="text-[0.6rem] text-muted-foreground ml-auto flex-shrink-0">{hs.category}</span>
              </button>
            ))}
          </div>
        )}
        {selectedHs && (
          <div className="flex items-center gap-2 text-xs">
            <Badge className="bg-primary/10 text-primary border border-primary/30 font-mono">{selectedHs.hs}</Badge>
            <span className="text-muted-foreground">{selectedHs.category} · Ch.{selectedHs.chapter}</span>
            {selectedHs.dutyRateGeneral != null && (
              <Badge variant="outline" className="text-[0.6rem]">Duty ~{selectedHs.dutyRateGeneral}%</Badge>
            )}
          </div>
        )}
      </div>

      {/* Box type selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="text-xs font-medium text-muted-foreground">Box / Packaging Type</Label>
          <div className="relative">
            <select
              value={boxType.value}
              onChange={e => changeBoxType(e.target.value)}
              className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground appearance-none cursor-pointer focus:outline-none focus:border-primary/40"
            >
              {BOX_TYPES.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          </div>
        </div>
        <div className="space-y-2">
          <Label className="text-xs font-medium text-muted-foreground">Tare Weight (empty box) — kg</Label>
          <Input
            type="number"
            step="0.01"
            value={tareWeightKg}
            onChange={e => { setTareWeightKg(Number(e.target.value)); setSelectedCommodity(null); }}
            className="text-sm"
          />
        </div>
      </div>

      {/* Pack count selector */}
      <div className="flex items-center gap-3">
        <Label className="text-xs font-medium text-muted-foreground whitespace-nowrap">Number of packs in box:</Label>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setPackCount(Math.max(1, packCount - 1))} disabled={packCount <= 1}>–</Button>
          <Input
            type="number"
            value={packCount}
            onChange={e => setPackCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
            className="w-16 text-center text-sm font-semibold"
          />
          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setPackCount(Math.min(50, packCount + 1))} disabled={packCount >= 50}>+</Button>
        </div>
        <span className="text-[0.7rem] text-muted-foreground">max 50 packs per box</span>
      </div>

      {/* Per-pack weight entry */}
      <div className="space-y-2">
        <Label className="text-xs font-medium text-muted-foreground">Individual Pack Weights (kg) — each can be different</Label>
        <div className="rounded-lg border border-border/60 overflow-hidden">
          <div className="grid grid-cols-[2.5rem_1fr_5rem] gap-2 px-3 py-2 bg-muted/30 border-b border-border/60 text-[0.65rem] font-semibold text-muted-foreground uppercase tracking-wider">
            <span>#</span>
            <span>Pack Label</span>
            <span className="text-right">Weight (kg)</span>
          </div>
          <div className="max-h-56 overflow-y-auto">
            {packs.map((pack, idx) => (
              <div key={idx} className="grid grid-cols-[2.5rem_1fr_5rem] gap-2 px-3 py-2 items-center border-b border-border/30 last:border-0 hover:bg-muted/20 transition-colors">
                <span className="text-xs font-mono text-muted-foreground text-center">{pack.packNo}</span>
                <span className="text-xs text-foreground truncate">{pack.label}</span>
                <Input
                  type="number"
                  step="0.001"
                  value={pack.weightKg}
                  onChange={e => updatePackWeight(idx, Number(e.target.value))}
                  className="h-7 text-xs text-right font-mono"
                  placeholder="0.000"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Results summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-muted/40 border border-border/60 p-3 text-center">
          <p className="text-[0.6rem] text-muted-foreground uppercase tracking-wider mb-1">Total Packs</p>
          <p className="text-lg font-bold text-foreground tabular-nums">{packCount}</p>
        </div>
        <div className="rounded-lg bg-muted/40 border border-border/60 p-3 text-center">
          <p className="text-[0.6rem] text-muted-foreground uppercase tracking-wider mb-1">Net Weight</p>
          <p className="text-lg font-bold text-foreground tabular-nums">{totalNetKg.toFixed(3)} <span className="text-xs font-normal text-muted-foreground">kg</span></p>
        </div>
        <div className="rounded-lg bg-primary/10 border border-primary/30 p-3 text-center">
          <p className="text-[0.6rem] text-primary/80 uppercase tracking-wider mb-1">Total Box Weight</p>
          <p className="text-lg font-bold text-primary tabular-nums">{totalGrossKg.toFixed(3)} <span className="text-xs font-normal text-primary/70">kg</span></p>
        </div>
      </div>

      {/* Calculation breakdown */}
      <div className="rounded-lg bg-muted/20 border border-border/40 p-3 text-xs space-y-1">
        <div className="flex justify-between text-muted-foreground">
          <span>Sum of {packCount} pack weights</span>
          <span className="font-mono text-foreground">{totalNetKg.toFixed(3)} kg</span>
        </div>
        <div className="flex justify-between text-muted-foreground">
          <span>+ Tare (empty {boxType.label.toLowerCase()})</span>
          <span className="font-mono text-foreground">{Number(tareWeightKg).toFixed(3)} kg</span>
        </div>
        <div className="flex justify-between font-semibold text-foreground pt-1 border-t border-border/40">
          <span>= Total Box Weight (gross)</span>
          <span className="font-mono text-primary">{totalGrossKg.toFixed(3)} kg</span>
        </div>
      </div>

      {/* Save button */}
      <Button onClick={handleSave} disabled={saving} className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
        {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Package className="w-4 h-4 mr-2" />}
        {saving ? "Saving…" : "Save Packaging Configuration"}
      </Button>
    </div>
  );
}
