import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Feather,
  Hammer,
  MessageSquare,
  Moon,
  Package,
  ScrollText,
  Send,
  Sun,
  Sunrise,
  Sunset,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AccountModal,
  MinecraftTitleOverlay,
  MultiplayerModal,
  OptionsModal,
  SingleplayerModal,
  type AuthUser,
  type RoomSummary,
} from './components/MinecraftMenu';
import { InventoryCraftingModal, NpcDialogModal, QuestJournalModal } from './components/RpgModals';
import { voxelAudio } from './world/audio';
import { BIOME_MAP, BIOMES, TIME_LABELS, type BiomeId, type TimeOfDay } from './world/biomes';
import { BLOCK, BLOCK_DEFS, DEFAULT_HOTBAR, type BlockId } from './world/blocks';
import {
  grantXp,
  loadRpgState,
  QUESTS,
  saveRpgState,
  TOOL_NAMES,
  xpForNextLevel,
  type CraftingRecipe,
  type QuestDefinition,
  type RpgState,
} from './world/rpg';
import { VoxelEngine, type EngineMode, type PlayerHudState } from './world/voxelEngine';

const TIME_ORDER: TimeOfDay[] = ['morning', 'day', 'sunset', 'night'];

interface ChatEntry {
  id: string;
  author: string;
  color: string;
  text: string;
  ts: number;
  system?: boolean;
}

interface RemotePlayerInfo {
  id: string;
  username: string;
  avatarColor: string;
}

function TimeIcon({ time }: { time: TimeOfDay }) {
  if (time === 'morning') return <Sunrise className="w-4 h-4" />;
  if (time === 'day') return <Sun className="w-4 h-4" />;
  if (time === 'sunset') return <Sunset className="w-4 h-4" />;
  return <Moon className="w-4 h-4" />;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VoxelEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const activeRoomRef = useRef<RoomSummary | null>(null);
  const reconnectTimer = useRef<number>(0);

  const [biomeId, setBiomeId] = useState<BiomeId>('emerald_grove');
  const [seed, setSeed] = useState<number>(4218);
  const [mode, setMode] = useState<EngineMode>('preview');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [sensitivity, setSensitivity] = useState<number>(1.0);
  const [hotbar, setHotbar] = useState<BlockId[]>(DEFAULT_HOTBAR);
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [dockOpen, setDockOpen] = useState<boolean>(true);

  // Title-screen & sub-modals
  const [menuModal, setMenuModal] = useState<'none' | 'singleplayer' | 'multiplayer' | 'account' | 'options'>('none');
  const [invTab, setInvTab] = useState<'inventory' | 'crafting' | null>(null);
  const [questsOpen, setQuestsOpen] = useState<boolean>(false);
  const [referenceOpen, setReferenceOpen] = useState<boolean>(false);
  const [dialogNpcId, setDialogNpcId] = useState<string | null>(null);

  // Account & SMTP state (token kept strictly in React memory)
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(false);
  const [guestName, setGuestName] = useState<string>('Wanderer');
  const [totalOnline, setTotalOnline] = useState<number>(0);

  // Multiplayer room & chat state
  const [activeRoom, setActiveRoom] = useState<RoomSummary | null>(null);
  const [mpConnected, setMpConnected] = useState<boolean>(false);
  const [mpPlayers, setMpPlayers] = useState<RemotePlayerInfo[]>([]);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<ChatEntry[]>([]);
  const [showPlayerList, setShowPlayerList] = useState<boolean>(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number>(0);
  const saveCloudTimer = useRef<number>(0);

  const [rpg, setRpg] = useState<RpgState>(() => loadRpgState());
  const rpgRef = useRef<RpgState>(rpg);
  rpgRef.current = rpg;

  const [hud, setHud] = useState<PlayerHudState>({
    x: 0,
    y: 18,
    z: 12,
    biomeId: 'emerald_grove',
    flying: false,
    locked: false,
    targetBlockName: null,
    nearbyNpcId: null,
    nearbyNpcName: null,
    editCount: 0,
    loadedChunks: 25,
  });

  const activeBiome = BIOME_MAP[hud.biomeId] ?? BIOME_MAP[biomeId];
  const activeBlock = hotbar[activeSlot] ?? DEFAULT_HOTBAR[0];
  const anyModalOpen =
    menuModal !== 'none' || invTab !== null || questsOpen || referenceOpen || dialogNpcId !== null || chatOpen;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Load initial auth session & online count
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((data) => {
        setSmtpConfigured(Boolean(data.smtpConfigured));
        if (data.user) setUser(data.user);
        if (data.rpgSave && typeof data.rpgSave === 'object') {
          const merged = { ...loadRpgState(), ...(data.rpgSave as Partial<RpgState>) };
          setRpg(merged);
          saveRpgState(merged);
        }
      })
      .catch(() => {});

    const refreshOnline = () => {
      fetch('/api/health')
        .then((r) => r.json())
        .then((d) => setTotalOnline(Number(d.onlinePlayers) || 0))
        .catch(() => {});
    };
    refreshOnline();
    const iv = window.setInterval(refreshOnline, 10000);
    return () => window.clearInterval(iv);
  }, []);

  const commitRpg = useCallback(
    (updater: (prev: RpgState) => RpgState) => {
      setRpg((prev) => {
        const next = updater(prev);
        saveRpgState(next);
        if (user) {
          window.clearTimeout(saveCloudTimer.current);
          saveCloudTimer.current = window.setTimeout(() => {
            fetch('/api/auth/rpg-save', {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
              },
              body: JSON.stringify(next),
            }).catch(() => {});
          }, 1200);
        }
        return next;
      });
    },
    [authToken, user],
  );

  const updateQuestProgress = useCallback(
    (
      prev: RpgState,
      match: (q: QuestDefinition) => boolean,
      inc = 1,
    ): { next: RpgState; newlyReady: string[] } => {
      const questProgress = { ...prev.questProgress };
      const questStatus = { ...prev.questStatus };
      const newlyReady: string[] = [];
      for (const q of QUESTS) {
        if (questStatus[q.id] !== 'active') continue;
        if (!match(q)) continue;
        const val = Math.min(q.targetCount, (questProgress[q.id] ?? 0) + inc);
        questProgress[q.id] = val;
        if (val >= q.targetCount) {
          questStatus[q.id] = 'ready';
          newlyReady.push(q.title);
        }
      }
      return {
        next: { ...prev, questProgress, questStatus },
        newlyReady,
      };
    },
    [],
  );

  const handleBreakBlock = useCallback(
    (blockId: BlockId, y: number, minedBiome: BiomeId) => {
      let leveled = false;
      let readyTitles: string[] = [];
      commitRpg((prev) => {
        const inventory = { ...prev.inventory };
        inventory[blockId] = (inventory[blockId] ?? 0) + 1;
        const qRes = updateQuestProgress(prev, (q) => {
          if (q.kind === 'mine_block' && q.targetBlocks?.includes(blockId)) return true;
          if (q.kind === 'mine_any_underground' && y <= 11 && q.targetBlocks?.includes(blockId)) return true;
          if (
            q.kind === 'visit_biome_and_mine' &&
            q.targetBiome === minedBiome &&
            q.targetBlocks?.includes(blockId)
          ) {
            return true;
          }
          return false;
        });
        const xpBonus = blockId === BLOCK.GOLD_ORE || blockId === BLOCK.SCULK ? 16 : 4;
        const res = grantXp(
          { ...qRes.next, inventory, totalMined: prev.totalMined + 1 },
          xpBonus + prev.toolTier,
        );
        leveled = res.leveledUp;
        readyTitles = qRes.newlyReady;
        return res.next;
      });
      if (leveled) {
        voxelAudio.playLevelUp();
        showToast(`Stufe ${rpgRef.current.level + 1} erreicht!`);
      } else if (readyTitles.length > 0) {
        voxelAudio.playQuestComplete();
        showToast(`Quest bereit: ${readyTitles[0]}`);
      }
    },
    [commitRpg, showToast, updateQuestProgress],
  );

  const handlePlaceBlock = useCallback(
    (blockId: BlockId): boolean => {
      const current = rpgRef.current;
      const have = current.inventory[blockId] ?? 0;
      if (have <= 0) {
        showToast(`Keine ${BLOCK_DEFS[blockId]?.name ?? 'Blöcke'} im Inventar`);
        return false;
      }
      let readyTitles: string[] = [];
      commitRpg((prev) => {
        const inventory = { ...prev.inventory };
        inventory[blockId] = Math.max(0, (inventory[blockId] ?? 0) - 1);
        const qRes = updateQuestProgress(prev, (q) => q.kind === 'place_any');
        const xpRes = grantXp({ ...qRes.next, inventory, totalPlaced: prev.totalPlaced + 1 }, 3);
        readyTitles = qRes.newlyReady;
        return xpRes.next;
      });
      if (readyTitles.length > 0) {
        voxelAudio.playQuestComplete();
        showToast(`Quest bereit: ${readyTitles[0]}`);
      }
      return true;
    },
    [commitRpg, showToast, updateQuestProgress],
  );

  const handlePickBlock = useCallback(
    (blockId: BlockId) => {
      setHotbar((prev) => {
        const idx = prev.indexOf(blockId);
        if (idx !== -1) {
          setActiveSlot(idx);
          return prev;
        }
        const next = [...prev];
        next[activeSlot] = blockId;
        return next;
      });
    },
    [activeSlot],
  );

  const disconnectWs = useCallback(() => {
    window.clearTimeout(reconnectTimer.current);
    activeRoomRef.current = null;
    setActiveRoom(null);
    setMpConnected(false);
    setMpPlayers([]);
    setChatMessages([]);
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    engineRef.current?.setMultiplayerActive(false);
  }, []);

  const connectWsToRoom = useCallback(
    (room: RoomSummary) => {
      window.clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
      activeRoomRef.current = room;
      setActiveRoom(room);

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setMpConnected(true);
        ws.send(
          JSON.stringify({
            type: 'join',
            roomId: room.id,
            token: authToken || undefined,
            guestName,
          }),
        );
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.type === 'init') {
          const players = (msg.players as Array<{
            id: string;
            username: string;
            avatarColor: string;
            x: number;
            y: number;
            z: number;
            yaw: number;
          }>) || [];
          setMpPlayers(players.map((p) => ({ id: p.id, username: p.username, avatarColor: p.avatarColor })));
          engineRef.current?.clearRemotePlayers();
          for (const p of players) engineRef.current?.upsertRemotePlayer(p);
          if (msg.edits && typeof msg.edits === 'object') {
            engineRef.current?.applyServerEdits(msg.edits as Record<string, number>);
          }
          if (typeof msg.timeOfDay === 'string') {
            setTimeOfDay(msg.timeOfDay as TimeOfDay);
            engineRef.current?.setTimeOfDay(msg.timeOfDay as TimeOfDay);
          }
          setChatMessages((msg.chatHistory as ChatEntry[]) || []);
        } else if (msg.type === 'player:joined' && msg.player) {
          const p = msg.player as {
            id: string;
            username: string;
            avatarColor: string;
            x: number;
            y: number;
            z: number;
            yaw: number;
          };
          setMpPlayers((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
          engineRef.current?.upsertRemotePlayer(p);
        } else if (msg.type === 'player:left') {
          const id = String(msg.id || '');
          setMpPlayers((prev) => prev.filter((p) => p.id !== id));
          engineRef.current?.removeRemotePlayer(id);
        } else if (msg.type === 'player:moved') {
          engineRef.current?.moveRemotePlayer(
            String(msg.id),
            Number(msg.x),
            Number(msg.y),
            Number(msg.z),
            Number(msg.yaw),
          );
        } else if (msg.type === 'block:updated') {
          engineRef.current?.applyRemoteBlock(
            Number(msg.x),
            Number(msg.y),
            Number(msg.z),
            Number(msg.blockId) as BlockId,
          );
        } else if (msg.type === 'time:updated' && typeof msg.time === 'string') {
          setTimeOfDay(msg.time as TimeOfDay);
          engineRef.current?.setTimeOfDay(msg.time as TimeOfDay);
        } else if (msg.type === 'chat:message' && msg.message) {
          setChatMessages((prev) => [...prev.slice(-39), msg.message as ChatEntry]);
        } else if (msg.type === 'error') {
          showToast(String(msg.message || 'Multiplayer-Fehler'));
        }
      };

      ws.onclose = () => {
        setMpConnected(false);
        if (activeRoomRef.current && activeRoomRef.current.id === room.id) {
          reconnectTimer.current = window.setTimeout(() => {
            if (activeRoomRef.current?.id === room.id) connectWsToRoom(room);
          }, 2500);
        }
      };
    },
    [authToken, guestName, showToast],
  );

  // Sync NPC markers & tool reach bonus & sensitivity
  useEffect(() => {
    engineRef.current?.updateNpcMarkers(rpg.questStatus, QUESTS);
    engineRef.current?.setToolTier(rpg.toolTier);
  }, [rpg.questStatus, rpg.toolTier]);

  useEffect(() => {
    engineRef.current?.setMouseSensitivity(sensitivity);
  }, [sensitivity]);

  // Mount Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new VoxelEngine(mountRef.current, 'emerald_grove', 4218, {
      onHudUpdate: (next) => setHud(next),
      onPickBlock: (id) => handlePickBlock(id),
      onThumbnailsReady: (thumbs) => setThumbnails(thumbs),
      onBreakBlock: (id, y, bId) => handleBreakBlock(id, y, bId),
      onPlaceBlock: (id) => handlePlaceBlock(id),
      onTalkNpc: (npcId) => setDialogNpcId(npcId),
      onDepthOrBiome: (_y, bId) => setBiomeId(bId),
      onLocalMove: (x, y, z, yaw, pitch) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'move', x, y, z, yaw, pitch }));
        }
      },
      onLocalBlockMutated: (x, y, z, blockId) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'block:set', x, y, z, blockId }));
        }
      },
    });
    engineRef.current = engine;
    const initialHotbar = BIOME_MAP.emerald_grove.hotbar;
    setHotbar(initialHotbar);
    engine.setSelectedBlock(initialHotbar[0]);
    engine.updateNpcMarkers(rpgRef.current.questStatus, QUESTS);
    engine.setToolTier(rpgRef.current.toolTier);

    return () => {
      disconnectWs();
      engine.dispose();
      engineRef.current = null;
      window.clearTimeout(toastTimer.current);
      window.clearTimeout(saveCloudTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setSelectedBlock(activeBlock);
  }, [activeBlock]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') {
        if (e.code === 'Escape') {
          setChatOpen(false);
        }
        return;
      }
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5));
        if (n >= 1 && n <= 9) setActiveSlot(n - 1);
      } else if (e.code === 'KeyT' && mode === 'play' && activeRoom) {
        e.preventDefault();
        engineRef.current?.exitPointerLock();
        setChatOpen(true);
      } else if (e.code === 'Tab' && mode === 'play' && activeRoom) {
        e.preventDefault();
        setShowPlayerList(true);
      } else if (e.code === 'KeyI' && mode === 'play') {
        engineRef.current?.exitPointerLock();
        setInvTab((prev) => (prev ? null : 'inventory'));
        setQuestsOpen(false);
        setDialogNpcId(null);
      } else if (e.code === 'KeyJ' && mode === 'play') {
        engineRef.current?.exitPointerLock();
        setQuestsOpen((prev) => !prev);
        setInvTab(null);
        setDialogNpcId(null);
      } else if (e.code === 'KeyH' && mode === 'play') {
        setDockOpen((v) => !v);
      } else if (e.code === 'Escape') {
        setMenuModal('none');
        setInvTab(null);
        setQuestsOpen(false);
        setReferenceOpen(false);
        setDialogNpcId(null);
        setChatOpen(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') setShowPlayerList(false);
    };
    const onWheel = (e: WheelEvent) => {
      if (mode !== 'play' || anyModalOpen) return;
      setActiveSlot((prev) => (prev + (e.deltaY > 0 ? 1 : -1) + 9) % 9);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [mode, anyModalOpen, activeRoom]);

  const switchBiome = useCallback(
    (nextBiome: BiomeId, nextSeed?: number) => {
      const def = BIOME_MAP[nextBiome];
      const targetSeed = nextSeed ?? seed;
      setBiomeId(nextBiome);
      setSeed(targetSeed);
      setTimeOfDay(def.defaultTime);
      setHotbar(def.hotbar);
      setActiveSlot(0);
      engineRef.current?.setBiome(nextBiome, targetSeed);
      engineRef.current?.setSelectedBlock(def.hotbar[0]);
      engineRef.current?.updateNpcMarkers(rpgRef.current.questStatus, QUESTS);
    },
    [seed],
  );

  const shuffleSeed = useCallback(() => {
    const nextSeed = Math.floor(1000 + Math.random() * 8999);
    switchBiome(biomeId, nextSeed);
  }, [biomeId, switchBiome]);

  const enterSingleplayer = useCallback(() => {
    disconnectWs();
    setMenuModal('none');
    setInvTab(null);
    setQuestsOpen(false);
    setReferenceOpen(false);
    setDialogNpcId(null);
    setMode('play');
    engineRef.current?.setMultiplayerActive(false);
    engineRef.current?.setBiome(biomeId, seed);
    engineRef.current?.setMode('play');
  }, [biomeId, disconnectWs, seed]);

  const joinMultiplayerRoom = useCallback(
    (room: RoomSummary) => {
      setMenuModal('none');
      setInvTab(null);
      setQuestsOpen(false);
      setReferenceOpen(false);
      setDialogNpcId(null);
      setBiomeId(room.biome);
      setSeed(room.seed);
      const def = BIOME_MAP[room.biome] ?? BIOME_MAP.emerald_grove;
      setHotbar(def.hotbar);
      setActiveSlot(0);
      engineRef.current?.setMultiplayerActive(true);
      engineRef.current?.setBiome(room.biome, room.seed);
      engineRef.current?.setSelectedBlock(def.hotbar[0]);
      engineRef.current?.updateNpcMarkers(rpgRef.current.questStatus, QUESTS);
      setMode('play');
      engineRef.current?.setMode('play');
      connectWsToRoom(room);
      showToast(`Verbunden mit ${room.name}`);
    },
    [connectWsToRoom, showToast],
  );

  const exitToMenu = useCallback(() => {
    disconnectWs();
    setChatOpen(false);
    setShowPlayerList(false);
    setMode('preview');
    engineRef.current?.setMode('preview');
  }, [disconnectWs]);

  const cycleTime = useCallback(() => {
    const next = TIME_ORDER[(TIME_ORDER.indexOf(timeOfDay) + 1) % TIME_ORDER.length];
    setTimeOfDay(next);
    engineRef.current?.setTimeOfDay(next);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'time:set', time: next }));
    }
  }, [timeOfDay]);

  const toggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      voxelAudio.setEnabled(next);
      return next;
    });
  }, []);

  const sendChat = useCallback(() => {
    const trimmed = chatInput.trim();
    if (trimmed && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat:send', text: trimmed }));
    }
    setChatInput('');
    setChatOpen(false);
  }, [chatInput]);

  const handleCraft = useCallback(
    (recipe: CraftingRecipe) => {
      let leveled = false;
      let readyTitles: string[] = [];
      commitRpg((prev) => {
        const hasAll = recipe.ingredients.every(
          (ing) => (prev.inventory[ing.blockId] ?? 0) >= ing.count,
        );
        if (!hasAll) return prev;
        const inventory = { ...prev.inventory };
        for (const ing of recipe.ingredients) {
          inventory[ing.blockId] = Math.max(0, (inventory[ing.blockId] ?? 0) - ing.count);
        }
        if (recipe.outputBlockId) {
          inventory[recipe.outputBlockId] = (inventory[recipe.outputBlockId] ?? 0) + recipe.outputCount;
        }
        const toolTier =
          recipe.toolUpgradeTier !== undefined
            ? Math.max(prev.toolTier, recipe.toolUpgradeTier)
            : prev.toolTier;
        const qRes = updateQuestProgress(prev, (q) => q.kind === 'craft_count');
        const xpRes = grantXp(
          { ...qRes.next, inventory, toolTier, totalCrafted: prev.totalCrafted + 1 },
          recipe.xpReward,
        );
        leveled = xpRes.leveledUp;
        readyTitles = qRes.newlyReady;
        return xpRes.next;
      });
      voxelAudio.playCraft();
      if (leveled) {
        voxelAudio.playLevelUp();
        showToast(`Stufe ${rpgRef.current.level + 1} erreicht!`);
      } else if (readyTitles.length > 0) {
        voxelAudio.playQuestComplete();
        showToast(`Quest bereit: ${readyTitles[0]}`);
      } else {
        showToast(
          recipe.toolUpgradeTier !== undefined
            ? `${TOOL_NAMES[recipe.toolUpgradeTier]} geschmiedet!`
            : `${recipe.outputCount}× ${recipe.name} hergestellt`,
        );
      }
    },
    [commitRpg, showToast, updateQuestProgress],
  );

  const handleAcceptQuest = useCallback(
    (q: QuestDefinition) => {
      commitRpg((prev) => ({
        ...prev,
        questStatus: { ...prev.questStatus, [q.id]: 'active' },
        trackedQuestId: q.id,
      }));
      showToast(`Quest angenommen: ${q.title}`);
    },
    [commitRpg, showToast],
  );

  const handleClaimQuest = useCallback(
    (q: QuestDefinition) => {
      let leveled = false;
      commitRpg((prev) => {
        const inventory = { ...prev.inventory };
        for (const it of q.reward.items) {
          inventory[it.blockId] = (inventory[it.blockId] ?? 0) + it.count;
        }
        const questStatus = { ...prev.questStatus, [q.id]: 'completed' as const };
        const nextActive = QUESTS.find((item) => questStatus[item.id] === 'active')?.id ?? null;
        const xpRes = grantXp(
          { ...prev, inventory, questStatus, trackedQuestId: nextActive },
          q.reward.xp,
        );
        leveled = xpRes.leveledUp;
        return xpRes.next;
      });
      voxelAudio.playQuestComplete();
      if (leveled) {
        voxelAudio.playLevelUp();
        showToast(`Quest erledigt · Stufe ${rpgRef.current.level + 1}!`);
      } else {
        showToast(`Belohnung erhalten (+${q.reward.xp} XP)`);
      }
    },
    [commitRpg, showToast],
  );

  const trackedQuest = useMemo(() => {
    if (!rpg.trackedQuestId) return null;
    return QUESTS.find((q) => q.id === rpg.trackedQuestId) ?? null;
  }, [rpg.trackedQuestId]);

  const readyQuestCount = useMemo(
    () => QUESTS.filter((q) => rpg.questStatus[q.id] === 'ready').length,
    [rpg.questStatus],
  );

  const nextXp = xpForNextLevel(rpg.level);
  const xpPct = Math.min(100, Math.round((rpg.xp / nextXp) * 100));

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e1419] text-stone-100">
      {/* Isolated Full-Viewport WebGL Panorama */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Minecraft Java Style Title Screen */}
      {mode === 'preview' && menuModal === 'none' && !referenceOpen && (
        <MinecraftTitleOverlay
          user={user}
          totalOnline={totalOnline}
          onSingleplayer={() => setMenuModal('singleplayer')}
          onMultiplayer={() => setMenuModal('multiplayer')}
          onAccount={() => setMenuModal('account')}
          onOptions={() => setMenuModal('options')}
          onZones={() => setReferenceOpen(true)}
        />
      )}

      {/* In-Game HUD */}
      {mode === 'play' && (
        <>
          <div className="pointer-events-none fixed top-4 left-4 z-20 flex flex-col items-start gap-2">
            <div
              className="pointer-events-auto flex items-center gap-3 rounded-lg border border-white/12 px-3.5 py-2"
              style={{ backgroundColor: 'rgba(13, 19, 25, 0.86)' }}
            >
              <span className="font-display text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
                {activeRoom ? activeRoom.name : 'OrbisCraft'}
              </span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span className="text-xs font-medium text-stone-200 whitespace-nowrap shrink-0">
                {activeBiome.name}
              </span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] tabular-nums text-stone-300 whitespace-nowrap shrink-0">
                {hud.x} / {hud.y} / {hud.z}
              </span>
              {activeRoom && (
                <>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-emerald-300 whitespace-nowrap shrink-0">
                    {mpConnected ? `${mpPlayers.length + 1} online` : 'Verbinde…'}
                  </span>
                </>
              )}
            </div>

            {trackedQuest && rpg.questStatus[trackedQuest.id] !== 'completed' && (
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.exitPointerLock();
                  setQuestsOpen(true);
                }}
                className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-white/10 px-3 py-1.5 text-left text-xs text-stone-200 hover:border-white/25 cursor-pointer"
                style={{ backgroundColor: 'rgba(13, 19, 25, 0.80)' }}
              >
                <ScrollText className="w-3.5 h-3.5 text-[#f3d078] shrink-0" />
                <span className="truncate max-w-[200px]">{trackedQuest.title}</span>
                <span className="font-mono text-[11px] tabular-nums text-stone-300">
                  {rpg.questProgress[trackedQuest.id] ?? 0}/{trackedQuest.targetCount}
                </span>
              </button>
            )}

            {hud.targetBlockName && (
              <div
                className="rounded-lg border border-white/10 px-3 py-1 text-[11px] text-stone-300 whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'rgba(13, 19, 25, 0.78)' }}
              >
                {hud.targetBlockName}
                {hud.y <= 11 ? ' · Höhlentiefe' : ''}
              </div>
            )}
          </div>

          <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                engineRef.current?.exitPointerLock();
                setQuestsOpen(true);
              }}
              className="flex items-center gap-2 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-stone-100 hover:border-white/30 cursor-pointer whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'rgba(13, 19, 25, 0.86)' }}
            >
              <ScrollText className="w-3.5 h-3.5 text-[#f3d078]" />
              <span>Quests{readyQuestCount > 0 ? ` (${readyQuestCount})` : ''}</span>
            </button>
            {activeRoom && (
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.exitPointerLock();
                  setChatOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-stone-100 hover:border-white/30 cursor-pointer whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'rgba(13, 19, 25, 0.86)' }}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Chat (T)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                engineRef.current?.exitPointerLock();
                setReferenceOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-stone-100 hover:border-white/30 cursor-pointer whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'rgba(13, 19, 25, 0.86)' }}
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleSound}
              className="flex items-center justify-center rounded-lg border border-white/12 p-2 text-stone-200 hover:border-white/30 cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 19, 25, 0.86)' }}
              aria-label={soundOn ? 'Ton ausschalten' : 'Ton einschalten'}
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-stone-400" />}
            </button>
          </div>

          {/* Multiplayer compact chat feed bottom-left */}
          {activeRoom && (chatMessages.length > 0 || chatOpen) && (
            <div className="fixed left-4 bottom-32 z-20 flex w-72 sm:w-80 flex-col gap-1.5">
              <div
                className="max-h-36 overflow-y-auto rounded-lg border border-white/10 p-2 text-xs space-y-1"
                style={{ backgroundColor: 'rgba(10, 15, 20, 0.72)' }}
              >
                {chatMessages.slice(-6).map((m) => (
                  <div key={m.id} className="leading-snug break-words">
                    <span className="font-semibold" style={{ color: m.color }}>
                      {m.system ? '' : `${m.author}: `}
                    </span>
                    <span className={m.system ? 'italic text-stone-300' : 'text-stone-100'}>
                      {m.text}
                    </span>
                  </div>
                ))}
              </div>
              {chatOpen && (
                <div className="flex gap-1.5">
                  <input
                    autoFocus
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') sendChat();
                      if (e.key === 'Escape') setChatOpen(false);
                    }}
                    placeholder="Nachricht oder /help…"
                    className="flex-1 rounded border border-white/25 bg-[#0f141a] px-2.5 py-1.5 text-xs text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={sendChat}
                    className="rounded border border-white/20 bg-[#f3d078] px-2.5 py-1.5 text-stone-950 cursor-pointer"
                    aria-label="Senden"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Tab Online Player List */}
          {showPlayerList && activeRoom && (
            <div
              className="pointer-events-none fixed top-20 left-1/2 z-30 -translate-x-1/2 min-w-[240px] rounded-lg border border-white/20 p-3 text-xs"
              style={{ backgroundColor: 'rgba(12, 17, 23, 0.90)' }}
            >
              <div className="mb-2 flex items-center gap-2 font-semibold text-[#f3d078]">
                <Users className="w-3.5 h-3.5" />
                <span>{activeRoom.name} ({mpPlayers.length + 1})</span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-white">
                  <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: user?.avatarColor || '#f3d078' }} />
                  <span>{user ? user.username : guestName} (Du)</span>
                </div>
                {mpPlayers.map((p) => (
                  <div key={p.id} className="flex items-center gap-2 text-stone-200">
                    <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: p.avatarColor }} />
                    <span>{p.username}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Center Crosshair + NPC Prompt */}
          {!anyModalOpen && (
            <>
              <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
                <div className="relative w-5 h-5">
                  <div className="absolute left-1/2 top-0 h-full w-[1.5px] -translate-x-1/2 bg-white/80" />
                  <div className="absolute top-1/2 left-0 w-full h-[1.5px] -translate-y-1/2 bg-white/80" />
                </div>
              </div>

              {hud.nearbyNpcId && hud.nearbyNpcName && (
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.exitPointerLock();
                    setDialogNpcId(hud.nearbyNpcId);
                  }}
                  className="fixed left-1/2 bottom-36 z-20 -translate-x-1/2 flex items-center gap-2 rounded-lg border border-[#f3d078]/60 px-4 py-2 text-xs font-medium text-white cursor-pointer"
                  style={{ backgroundColor: 'rgba(13, 19, 25, 0.92)' }}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#f3d078]" />
                  <span>E / G: Mit {hud.nearbyNpcName} sprechen</span>
                </button>
              )}
            </>
          )}

          {/* Unified Collapsible Bottom Dock */}
          <div
            className="fixed left-1/2 bottom-4 z-20 flex flex-col items-center transition-transform duration-200 ease-out"
            style={{
              maxWidth: 'min(980px, 95vw)',
              transform: dockOpen ? 'translate(-50%, 0)' : 'translate(-50%, calc(100% - 34px))',
            }}
          >
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/12 px-3 py-1 text-[11px] font-medium text-stone-300 hover:text-white cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 19, 25, 0.88)' }}
            >
              {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              <span>{dockOpen ? 'Leiste ausblenden (H)' : 'Leiste einblenden (H)'}</span>
            </button>

            <div
              className="flex flex-col gap-2 rounded-xl border border-white/12 px-3 py-2.5 w-full"
              style={{ backgroundColor: 'rgba(13, 19, 25, 0.90)' }}
            >
              <div className="flex items-center justify-between gap-3 px-1 text-[11px] text-stone-400">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[#f3d078] tabular-nums shrink-0">St. {rpg.level}</span>
                  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10 shrink-0">
                    <div className="h-full" style={{ width: `${xpPct}%`, backgroundColor: '#f3d078' }} />
                  </div>
                  <span className="truncate hidden sm:inline">{TOOL_NAMES[rpg.toolTier]}</span>
                </div>
                <span className="font-medium text-stone-200 whitespace-nowrap shrink-0">
                  {BLOCK_DEFS[activeBlock]?.name} ({rpg.inventory[activeBlock] ?? 0}×)
                </span>
              </div>

              <div className="flex items-center justify-between gap-2.5 overflow-x-auto">
                <div className="flex items-center gap-1.5 shrink-0">
                  {hotbar.map((id, idx) => {
                    const selected = idx === activeSlot;
                    const def = BLOCK_DEFS[id];
                    const qty = rpg.inventory[id] ?? 0;
                    return (
                      <button
                        key={`${idx}-${id}`}
                        type="button"
                        onClick={() => setActiveSlot(idx)}
                        className={`relative flex h-11 w-11 items-center justify-center rounded-lg border shrink-0 cursor-pointer transition-colors ${
                          selected
                            ? 'border-[#f3d078] bg-white/15'
                            : 'border-white/10 bg-black/25 hover:border-white/30'
                        } ${qty === 0 ? 'opacity-50' : ''}`}
                      >
                        {thumbnails[id] ? (
                          <img src={thumbnails[id]} alt={def?.name ?? 'Block'} className="h-8 w-8 pixelated pointer-events-none" />
                        ) : (
                          <span className="h-6 w-6 rounded-sm" style={{ backgroundColor: def?.breakColor ?? '#888' }} />
                        )}
                        <span className="absolute bottom-0.5 right-1 font-mono text-[9px] tabular-nums text-stone-100">
                          {qty}
                        </span>
                        <span className="absolute top-0.5 left-1 font-mono text-[8px] tabular-nums text-stone-400">
                          {idx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="h-7 w-px bg-white/12 shrink-0" aria-hidden="true" />

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.exitPointerLock();
                      setInvTab('inventory');
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-2 text-xs font-medium text-stone-200 hover:border-white/35 whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ backgroundColor: 'rgba(28, 38, 48, 0.85)' }}
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Inventar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.exitPointerLock();
                      setInvTab('crafting');
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-2 text-xs font-medium text-stone-200 hover:border-white/35 whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ backgroundColor: 'rgba(28, 38, 48, 0.85)' }}
                  >
                    <Hammer className="w-3.5 h-3.5" />
                    <span>Werkbank</span>
                  </button>
                  <button
                    type="button"
                    onClick={cycleTime}
                    className="flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-2 text-xs font-medium text-stone-200 hover:border-white/35 whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ backgroundColor: 'rgba(28, 38, 48, 0.85)' }}
                  >
                    <TimeIcon time={timeOfDay} />
                    <span>{TIME_LABELS[timeOfDay]}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleFly()}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      hud.flying ? 'border-[#f3d078] text-[#f3d078]' : 'border-white/12 text-stone-200 hover:border-white/35'
                    }`}
                    style={{ backgroundColor: 'rgba(28, 38, 48, 0.85)' }}
                  >
                    <Feather className="w-3.5 h-3.5" />
                    <span>Flug</span>
                  </button>
                  <button
                    type="button"
                    onClick={exitToMenu}
                    className="flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-2 text-xs font-medium text-stone-200 hover:border-white/35 whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ backgroundColor: 'rgba(28, 38, 48, 0.85)' }}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Menü</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Subtle Toast Banner */}
      {toast && (
        <div
          className="pointer-events-none fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[#f3d078]/50 px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'rgba(13, 19, 25, 0.94)' }}
        >
          {toast}
        </div>
      )}

      {/* Title Screen Sub-Modals */}
      {menuModal === 'singleplayer' && (
        <SingleplayerModal
          biomeId={biomeId}
          seed={seed}
          onSelectBiome={(b) => switchBiome(b)}
          onShuffleSeed={shuffleSeed}
          onSeedChange={(s) => switchBiome(biomeId, s)}
          onPlay={enterSingleplayer}
          onClose={() => setMenuModal('none')}
        />
      )}

      {menuModal === 'multiplayer' && (
        <MultiplayerModal
          user={user}
          authToken={authToken}
          guestName={guestName}
          onGuestNameChange={setGuestName}
          onJoinRoom={joinMultiplayerRoom}
          onOpenAccount={() => setMenuModal('account')}
          onClose={() => setMenuModal('none')}
        />
      )}

      {menuModal === 'account' && (
        <AccountModal
          user={user}
          authToken={authToken}
          smtpConfigured={smtpConfigured}
          onAuthChange={(nextUser, nextToken, rpgSave) => {
            setUser(nextUser);
            setAuthToken(nextToken);
            if (rpgSave && typeof rpgSave === 'object') {
              const merged = { ...loadRpgState(), ...(rpgSave as Partial<RpgState>) };
              setRpg(merged);
              saveRpgState(merged);
            }
          }}
          onClose={() => setMenuModal('none')}
        />
      )}

      {menuModal === 'options' && (
        <OptionsModal
          soundOn={soundOn}
          timeOfDay={timeOfDay}
          sensitivity={sensitivity}
          onToggleSound={toggleSound}
          onTimeChange={(t) => {
            setTimeOfDay(t);
            engineRef.current?.setTimeOfDay(t);
          }}
          onSensitivityChange={setSensitivity}
          onClose={() => setMenuModal('none')}
        />
      )}

      {/* RPG Modals */}
      {invTab && (
        <InventoryCraftingModal
          openTab={invTab}
          setTab={setInvTab}
          rpg={rpg}
          activeSlot={activeSlot}
          thumbnails={thumbnails}
          onEquipToHotbar={handlePickBlock}
          onCraft={handleCraft}
          onClose={() => setInvTab(null)}
        />
      )}

      {questsOpen && (
        <QuestJournalModal
          rpg={rpg}
          thumbnails={thumbnails}
          onAccept={handleAcceptQuest}
          onClaim={handleClaimQuest}
          onTrack={(id) => commitRpg((prev) => ({ ...prev, trackedQuestId: id }))}
          onTravelBiome={(b) => switchBiome(b)}
          onClose={() => setQuestsOpen(false)}
        />
      )}

      {dialogNpcId && (
        <NpcDialogModal
          npcId={dialogNpcId}
          rpg={rpg}
          thumbnails={thumbnails}
          onAccept={handleAcceptQuest}
          onClaim={handleClaimQuest}
          onClose={() => setDialogNpcId(null)}
        />
      )}

      {/* Zone Reference Modal */}
      {referenceOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(7, 11, 15, 0.80)' }}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-xl border border-white/15 p-5"
            style={{ backgroundColor: '#111921' }}
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Zonen- &amp; Biom-Referenz
                </h2>
                <p className="text-xs text-stone-400">
                  Offizielle Hytale-Orbis-Zonen und Minecraft-Biome mit unendlichem Terrain &amp; Höhlen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReferenceOpen(false)}
                className="rounded-lg border border-white/12 p-2 text-stone-300 hover:border-white/30 hover:text-white cursor-pointer"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 overflow-y-auto pr-1">
              {BIOMES.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col justify-between rounded-lg border border-white/10 bg-white/[0.03] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: b.accentHex }}
                          aria-hidden="true"
                        />
                        <h3 className="font-display text-base font-semibold text-white">{b.name}</h3>
                      </div>
                      <span className="text-xs text-stone-400 whitespace-nowrap shrink-0">{b.origin}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-stone-400">
                      Element: {b.element} · Fraktion: {b.faction} · Bauwerk: {b.structureName}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-stone-300">{b.summary}</p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3 pt-2 border-t border-white/8">
                    <div className="flex items-center gap-1">
                      {b.palette.slice(0, 6).map((pid) => (
                        <img
                          key={pid}
                          src={thumbnails[pid]}
                          alt={BLOCK_DEFS[pid]?.name ?? ''}
                          title={BLOCK_DEFS[pid]?.name ?? ''}
                          className="h-6 w-6 pixelated"
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        switchBiome(b.id);
                        setReferenceOpen(false);
                      }}
                      className="rounded-md border border-white/15 px-3 py-1.5 text-xs font-medium text-stone-100 hover:border-[#f3d078] hover:text-[#f3d078] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Zone laden
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
