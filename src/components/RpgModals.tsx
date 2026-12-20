import { Check, Hammer, MapPin, Package, ScrollText, X } from 'lucide-react';
import { BIOME_MAP, type BiomeId } from '../world/biomes';
import { BLOCK_DEFS, PLACEABLE_BLOCKS, type BlockId } from '../world/blocks';
import {
  CRAFTING_RECIPES,
  NPCS,
  QUESTS,
  TOOL_NAMES,
  xpForNextLevel,
  type CraftingRecipe,
  type QuestDefinition,
  type RpgState,
} from '../world/rpg';

interface InventoryModalProps {
  openTab: 'inventory' | 'crafting';
  setTab: (tab: 'inventory' | 'crafting') => void;
  rpg: RpgState;
  activeSlot: number;
  thumbnails: Record<number, string>;
  onEquipToHotbar: (blockId: BlockId) => void;
  onCraft: (recipe: CraftingRecipe) => void;
  onClose: () => void;
}

export function InventoryCraftingModal({
  openTab,
  setTab,
  rpg,
  activeSlot,
  thumbnails,
  onEquipToHotbar,
  onCraft,
  onClose,
}: InventoryModalProps) {
  const nextXp = xpForNextLevel(rpg.level);
  const xpPct = Math.min(100, Math.round((rpg.xp / nextXp) * 100));

  const ownedBlocks = PLACEABLE_BLOCKS.filter((b) => (rpg.inventory[b.id] ?? 0) > 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 11, 15, 0.80)' }}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-3xl flex-col rounded-xl border border-white/15 p-5"
        style={{ backgroundColor: '#111921' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Inventar &amp; Werkbank
            </h2>
            <p className="text-xs text-stone-400">
              Stufe {rpg.level} · {rpg.xp} / {nextXp} XP · {TOOL_NAMES[rpg.toolTier]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/12 p-2 text-stone-300 hover:border-white/30 hover:text-white cursor-pointer"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* XP progress bar */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full transition-all duration-200"
            style={{ width: `${xpPct}%`, backgroundColor: '#f3d078' }}
          />
        </div>

        {/* Segmented tabs */}
        <div className="mt-4 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('inventory')}
            className={`flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              openTab === 'inventory'
                ? 'border-[#f3d078] bg-[#f3d078] text-stone-950'
                : 'border-white/10 bg-white/5 text-stone-300 hover:border-white/25 hover:text-white'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Inventar ({ownedBlocks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('crafting')}
            className={`flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              openTab === 'crafting'
                ? 'border-[#f3d078] bg-[#f3d078] text-stone-950'
                : 'border-white/10 bg-white/5 text-stone-300 hover:border-white/25 hover:text-white'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            <span>Handwerk ({CRAFTING_RECIPES.length})</span>
          </button>
        </div>

        {openTab === 'inventory' ? (
          <div className="mt-4 overflow-y-auto pr-1">
            <p className="mb-3 text-xs text-stone-400">
              Klicke auf einen Block, um ihn in den aktiven Slot ({activeSlot + 1}) zu legen.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {ownedBlocks.map((b) => {
                const count = rpg.inventory[b.id] ?? 0;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      onEquipToHotbar(b.id);
                      onClose();
                    }}
                    className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-left transition-colors hover:border-[#f3d078]/70 hover:bg-white/[0.08] cursor-pointer"
                  >
                    {thumbnails[b.id] ? (
                      <img src={thumbnails[b.id]} alt={b.name} className="h-9 w-9 pixelated shrink-0" />
                    ) : (
                      <span className="h-9 w-9 rounded shrink-0" style={{ backgroundColor: b.breakColor }} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-stone-100">{b.name}</div>
                      <div className="font-mono text-[11px] tabular-nums text-[#f3d078]">
                        {count}×
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1">
            {CRAFTING_RECIPES.map((recipe) => {
              const levelOk = rpg.level >= recipe.minLevel;
              const alreadyUpgraded =
                recipe.toolUpgradeTier !== undefined && rpg.toolTier >= recipe.toolUpgradeTier;
              const hasItems = recipe.ingredients.every(
                (ing) => (rpg.inventory[ing.blockId] ?? 0) >= ing.count,
              );
              const canCraft = levelOk && hasItems && !alreadyUpgraded;

              return (
                <div
                  key={recipe.id}
                  className="flex flex-col justify-between rounded-lg border border-white/10 bg-white/[0.03] p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {recipe.outputBlockId && thumbnails[recipe.outputBlockId] ? (
                          <img
                            src={thumbnails[recipe.outputBlockId]}
                            alt={recipe.name}
                            className="h-8 w-8 pixelated shrink-0"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded bg-white/10 text-[#f3d078] shrink-0">
                            <Hammer className="w-4 h-4" />
                          </div>
                        )}
                        <div>
                          <div className="text-xs font-semibold text-white">
                            {recipe.name}
                            {recipe.outputBlockId ? ` (${recipe.outputCount}×)` : ''}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            Stufe {recipe.minLevel} · +{recipe.xpReward} XP
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-stone-300">
                      {recipe.description}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                      {recipe.ingredients.map((ing) => {
                        const have = rpg.inventory[ing.blockId] ?? 0;
                        const ok = have >= ing.count;
                        return (
                          <span
                            key={ing.blockId}
                            className={`font-mono tabular-nums ${ok ? 'text-stone-300' : 'text-rose-400'}`}
                          >
                            {BLOCK_DEFS[ing.blockId]?.name} {have}/{ing.count}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-white/8 flex justify-end">
                    <button
                      type="button"
                      disabled={!canCraft}
                      onClick={() => onCraft(recipe)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        alreadyUpgraded
                          ? 'border border-emerald-500/40 text-emerald-300 cursor-default'
                          : canCraft
                            ? 'bg-[#f3d078] text-stone-950 hover:bg-[#f7dc92] cursor-pointer'
                            : 'border border-white/10 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      {alreadyUpgraded ? 'Bereits geschmiedet' : !levelOk ? `Ab Stufe ${recipe.minLevel}` : 'Herstellen'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface QuestJournalModalProps {
  rpg: RpgState;
  thumbnails: Record<number, string>;
  onAccept: (q: QuestDefinition) => void;
  onClaim: (q: QuestDefinition) => void;
  onTrack: (questId: string) => void;
  onTravelBiome: (biome: BiomeId) => void;
  onClose: () => void;
}

export function QuestJournalModal({
  rpg,
  thumbnails,
  onAccept,
  onClaim,
  onTrack,
  onTravelBiome,
  onClose,
}: QuestJournalModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 11, 15, 0.80)' }}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-3xl flex-col rounded-xl border border-white/15 p-5"
        style={{ backgroundColor: '#111921' }}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <ScrollText className="w-5 h-5 text-[#f3d078]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Aufgabenbuch</h2>
              <p className="text-xs text-stone-400">
                Quests aus den Fraktionen von Orbis – verdiene XP, Blöcke und Werkzeuge.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/12 p-2 text-stone-300 hover:border-white/30 hover:text-white cursor-pointer"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 overflow-y-auto pr-1">
          {QUESTS.map((q) => {
            const npc = NPCS.find((n) => n.id === q.npcId);
            const status = rpg.questStatus[q.id] ?? 'available';
            const prog = Math.min(q.targetCount, rpg.questProgress[q.id] ?? 0);
            const pct = Math.round((prog / q.targetCount) * 100);
            const isTracked = rpg.trackedQuestId === q.id;
            const biomeInfo = npc ? BIOME_MAP[npc.biome] : null;

            return (
              <div
                key={q.id}
                className={`rounded-lg border p-4 ${
                  status === 'ready'
                    ? 'border-emerald-400/50 bg-emerald-950/20'
                    : status === 'completed'
                      ? 'border-white/8 bg-white/[0.02] opacity-70'
                      : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">{q.title}</h3>
                    <p className="mt-0.5 text-xs text-stone-400">
                      {npc?.name} · {npc?.faction} · {biomeInfo?.name}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                      status === 'ready'
                        ? 'text-emerald-300'
                        : status === 'active'
                          ? 'text-[#f3d078]'
                          : status === 'completed'
                            ? 'text-stone-400'
                            : 'text-stone-300'
                    }`}
                  >
                    {status === 'ready'
                      ? 'Bereit zur Abgabe'
                      : status === 'active'
                        ? 'Aktiv'
                        : status === 'completed'
                          ? 'Erledigt'
                          : 'Offen'}
                  </span>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-stone-300">{q.description}</p>

                {status !== 'available' && (
                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${status === 'completed' ? 100 : pct}%`,
                          backgroundColor: status === 'ready' || status === 'completed' ? '#52e0b6' : '#f3d078',
                        }}
                      />
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-stone-300">
                      {status === 'completed' ? q.targetCount : prog}/{q.targetCount}
                    </span>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8">
                  <div className="flex items-center gap-2 text-[11px] text-stone-300">
                    <span className="font-mono text-[#f3d078]">+{q.reward.xp} XP</span>
                    {q.reward.items.map((it) => (
                      <span key={it.blockId} className="flex items-center gap-1">
                        {thumbnails[it.blockId] && (
                          <img src={thumbnails[it.blockId]} alt="" className="h-4 w-4 pixelated" />
                        )}
                        <span className="font-mono tabular-nums">{it.count}×</span>
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {npc && (
                      <button
                        type="button"
                        onClick={() => {
                          onTravelBiome(npc.biome);
                          onClose();
                        }}
                        className="flex items-center gap-1 rounded-md border border-white/12 px-2.5 py-1 text-[11px] text-stone-200 hover:border-white/30 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Hinreisen</span>
                      </button>
                    )}
                    {status === 'available' && (
                      <button
                        type="button"
                        onClick={() => onAccept(q)}
                        className="rounded-md bg-[#f3d078] px-3 py-1 text-[11px] font-semibold text-stone-950 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Annehmen
                      </button>
                    )}
                    {status === 'active' && !isTracked && (
                      <button
                        type="button"
                        onClick={() => onTrack(q.id)}
                        className="rounded-md border border-white/20 px-2.5 py-1 text-[11px] text-stone-200 hover:border-[#f3d078] hover:text-[#f3d078] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Verfolgen
                      </button>
                    )}
                    {status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => onClaim(q)}
                        className="flex items-center gap-1 rounded-md bg-emerald-400 px-3 py-1 text-[11px] font-semibold text-stone-950 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Abholen</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface NpcDialogModalProps {
  npcId: string;
  rpg: RpgState;
  thumbnails: Record<number, string>;
  onAccept: (q: QuestDefinition) => void;
  onClaim: (q: QuestDefinition) => void;
  onClose: () => void;
}

export function NpcDialogModal({
  npcId,
  rpg,
  thumbnails,
  onAccept,
  onClaim,
  onClose,
}: NpcDialogModalProps) {
  const npc = NPCS.find((n) => n.id === npcId);
  if (!npc) return null;
  const npcQuests = QUESTS.filter((q) => q.npcId === npcId);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 11, 15, 0.72)' }}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-white/15 p-5"
        style={{ backgroundColor: '#111921' }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <p className="text-xs text-stone-400">
              {npc.faction} · {npc.role}
            </p>
            <h2 className="font-display text-xl font-semibold text-white">{npc.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/12 p-2 text-stone-300 hover:border-white/30 hover:text-white cursor-pointer"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-stone-200">{npc.greeting}</p>

        <div className="mt-4 flex flex-col gap-2.5">
          {npcQuests.map((q) => {
            const status = rpg.questStatus[q.id] ?? 'available';
            const prog = Math.min(q.targetCount, rpg.questProgress[q.id] ?? 0);
            return (
              <div key={q.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{q.title}</span>
                  <span className="font-mono text-[11px] tabular-nums text-stone-400">
                    {status === 'completed' ? 'Erledigt' : `${prog}/${q.targetCount}`}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-stone-300">
                  {status === 'ready' ? q.dialogComplete : q.dialogOffer}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-stone-300">
                    <span className="font-mono text-[#f3d078]">+{q.reward.xp} XP</span>
                    {q.reward.items.map((it) => (
                      <span key={it.blockId} className="flex items-center gap-1">
                        {thumbnails[it.blockId] && (
                          <img src={thumbnails[it.blockId]} alt="" className="h-4 w-4 pixelated" />
                        )}
                        <span className="font-mono tabular-nums">{it.count}×</span>
                      </span>
                    ))}
                  </div>
                  {status === 'available' && (
                    <button
                      type="button"
                      onClick={() => onAccept(q)}
                      className="rounded-md bg-[#f3d078] px-3 py-1.5 text-xs font-semibold text-stone-950 cursor-pointer"
                    >
                      Quest annehmen
                    </button>
                  )}
                  {status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => onClaim(q)}
                      className="rounded-md bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-stone-950 cursor-pointer"
                    >
                      Belohnung abholen
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
