import { liveScoresChannel } from '../services/liveScoresChannel';
import { subscribeCourtReadiness } from '../utils/socketSubscriptions';
import type { ServerSaveStatus } from '../utils/serverSaveStatus';
import { createTournamentStore, TournamentStateScope, useTournamentSelector } from './TournamentStore';
export { useTournamentSelector, useTournamentFields, useTournamentStateReader, shallowEqual } from './TournamentStore';
import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo, ReactNode } from 'react';
import { io } from 'socket.io-client';
import { AppSocket, OnlineSocket } from '../services/OnlineSocket';
import { getOnlineSession, roomScope } from '../services/onlineSession';
import { TournamentState, TournamentAction } from '../types';
import { initialData } from '../data/initialData';
import { tournamentReducer } from './tournamentReducer';
import { globalReducer } from './reducers/globalReducer';
import { saveTournamentState, loadTournamentState } from '../utils/db';
import { applyStatePatch, shareUnchanged, StatePatch } from '../utils/statePatch';
import { createCoalescedSave } from '../utils/coalescedSave';
import { ClockSnapshot } from '../utils/tournamentFlow';
import { generateId } from '../utils/id';
import { receiveMusicCommand, setMusicSender } from '../services/musicChannel';

const LEGACY_KEY = 'tournament_preview_state' + (roomScope() === 'local' ? '' : ':' + roomScope());
const QUEUE_KEY = 'tournament_pending_actions_v2' + (roomScope() === 'local' ? '' : ':' + roomScope());
const SERVER_KEY = 'tournament_local_server_seen' + (roomScope() === 'local' ? '' : ':' + roomScope());
type ActionReply = { status: 'received' | 'rejected'; error?: string };
type ActionDispatch = (action: TournamentAction, onComplete?: (reply: ActionReply) => void) => void;
interface Pending { id: string; action: TournamentAction }
async function loadLocal(): Promise<TournamentState> {
  try { const saved = await loadTournamentState(); if (saved) return saved; } catch {}
  try { const raw = localStorage.getItem(LEGACY_KEY); if (raw) return JSON.parse(raw); } catch {}
  return initialData;
}
const critical = (action: TournamentAction) => ['UPDATE_MATCH_SCORE', 'UPDATE_FINAL_MATCH_SCORE', 'SET_STATE', 'NEXT_SESSION', 'PREVIOUS_SESSION', 'CLEAR_DATA', 'RESET_TOURNAMENT'].includes(action.type);
const ClockContext = createContext<ClockSnapshot | null>(null);
const CourtReadinessContext = createContext<[number[], React.Dispatch<React.SetStateAction<number[]>>]>([[], () => {}]);
export const useCourtReadiness = () => useContext(CourtReadinessContext);
type LocalSaveStatus = 'unknown' | 'pending' | 'saved' | 'error';
const SaveStatusContext = createContext<{ local: LocalSaveStatus; queued: number; queueError: boolean; server: ServerSaveStatus | null }>({ local: 'unknown', queued: 0, queueError: false, server: null });
export const useSaveStatus = () => useContext(SaveStatusContext);
const TournamentContext = createContext<{
  dispatch: ActionDispatch;
  emitAudioEvent: (data: any) => void; emitMusicCommand: (data: any) => void;
  isLoaded: boolean; isPreviewMode: boolean; socket: AppSocket | null;
} | undefined>(undefined);

export const TournamentProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [store] = useState(() => createTournamentStore(initialData));
  const [readyCourts, setReadyCourts] = useState<number[]>([]);
  const readiness = useMemo<[number[], React.Dispatch<React.SetStateAction<number[]>>]>(() => [readyCourts, setReadyCourts], [readyCourts]);
  const [localSave, setLocalSave] = useState<LocalSaveStatus>('unknown');
  const [serverSave, setServerSave] = useState<ServerSaveStatus | null>(null);
  const [queued, setQueued] = useState(0);
  const [queueError, setQueueError] = useState(false);
  const saveSequence = useRef(0);
  const stateRef = useRef(store.getState());
  const [clock, setClock] = useState<ClockSnapshot | null>(null);
  const clockRef = useRef<ClockSnapshot | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [connectionIssue, setConnectionIssue] = useState('');
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [socket, setSocket] = useState<AppSocket | null>(null);
  const socketRef = useRef<AppSocket | null>(null);
  const serverReady = useRef(false);
  const hadServer = useRef(false);
  const revision = useRef(0);
  const queue = useRef<Pending[]>([]);
  const completions = useRef(new Map<string, NonNullable<Parameters<ActionDispatch>[1]>>());
  const inFlight = useRef(new Set<string>());
  const flushQueue = useRef<() => void>(() => {});
  const remoteView = new URLSearchParams(window.location.search).get('view');
  const isRemote = remoteView === 'court' || !!remoteView?.startsWith('tv');
  const saveRef = useRef(createCoalescedSave<TournamentState>(async value => {
    try { await saveTournamentState(value); }
    catch { localStorage.setItem(LEGACY_KEY, JSON.stringify(value)); }
  }, 300));
  const commit = useCallback((next: TournamentState, immediate = false) => {
    if (next === stateRef.current) return;
    stateRef.current = next; store.setState(next);
    if (!isRemote) {
      const sequence = ++saveSequence.current;
      setLocalSave('pending');
      void saveRef.current.save(next, immediate).then(() => {
        if (sequence === saveSequence.current) setLocalSave('saved');
      }, error => {
        if (sequence === saveSequence.current) setLocalSave('error');
        console.error('Copie locale non enregistrée:', error);
      });
    }
  }, [isRemote, store]);
  const persistQueue = useCallback(() => {
    setQueued(queue.current.length);
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.current)); setQueueError(false); }
    catch (error) { setQueueError(true); console.error('Commandes en attente non copiées:', error); }
  }, []);
  const dispatch = useCallback<ActionDispatch>((action, onComplete) => {
    if (isRemote) {
      onComplete?.({ status: 'rejected', error: 'Cette commande est réservée à la régie.' });
      return;
    }
    if (getOnlineSession() || hadServer.current || socketRef.current?.connected) {
      const id = generateId();
      if (onComplete) completions.current.set(id, onComplete);
      queue.current.push({ id, action }); persistQueue(); flushQueue.current();
    } else {
      try {
        commit(tournamentReducer(stateRef.current, action), critical(action));
        onComplete?.({ status: 'received' });
      } catch (error) {
        if (!onComplete) throw error;
        onComplete({ status: 'rejected', error: 'Modification impossible. Vérifiez les données saisies.' });
      }
    }
  }, [isRemote, commit, persistQueue]);

  useEffect(() => {
    let disposed = false, loaded = false;
    if (new URLSearchParams(window.location.search).has('room') && !getOnlineSession()) {
      setConnectionIssue('Ce lien de tournoi est incomplet. Demandez à l’organisateur le lien complet avec son code d’accès.');
      return;
    }
    try { hadServer.current = !!getOnlineSession() || localStorage.getItem(SERVER_KEY) === 'true'; queue.current = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch {}
    setQueued(queue.current.length);
    const fallback = async () => {
      if (loaded || disposed) return;
      const saved = await loadLocal(); if (loaded || disposed) return;
      if (getOnlineSession() && (isRemote || !localStorage.getItem(SERVER_KEY))) {
        setConnectionIssue('Connexion au tournoi impossible pour le moment. Vérifiez Internet et le lien complet fourni par l’organisateur.');
        return;
      }
      loaded = true; commit(globalReducer(stateRef.current, { type: 'SET_STATE', payload: saved }));
      setIsLoaded(true); setIsPreviewMode(true);
    };
    const fallbackTimer = setTimeout(fallback, 1200);
    const online = getOnlineSession();
    const connection: AppSocket = online ? new OnlineSocket(online) : io({ timeout: 3000, reconnectionAttempts: Infinity, auth: { role: isRemote ? remoteView : 'admin', protocol: 2 } });
    socketRef.current = connection; setSocket(connection);
    const sendPending = () => {
      if (!connection.connected || !serverReady.current) return;
      for (const item of queue.current.slice(0, 32)) {
        if (inFlight.current.has(item.id)) continue;
        inFlight.current.add(item.id);
        connection.timeout(8000).emit('tournament_action', item, (error: unknown, reply: { status: string; error?: string }) => {
          inFlight.current.delete(item.id);
          if (disposed || error) return;
          if (reply?.status === 'received' || reply?.status === 'rejected') {
            queue.current = queue.current.filter(p => p.id !== item.id); persistQueue();
            const complete = completions.current.get(item.id);
            completions.current.delete(item.id);
            if (complete) complete({ status: reply.status, error: reply.error });
            else if (reply.status === 'rejected') window.alert(reply.error || 'Le PC n’a pas accepté cette modification.');
            sendPending();
          }
        });
      }
    };
    flushQueue.current = sendPending;
    const retry = setInterval(sendPending, 2000);
    // Conserver les événements reçus même lorsque la régie n'est pas affichée.
    const stopReadiness = subscribeCourtReadiness(connection, setReadyCourts);
    connection.on('connect', () => { setReadyCourts([]); liveScoresChannel.clear(); clearTimeout(fallbackTimer); serverReady.current = false; inFlight.current.clear(); window.dispatchEvent(new Event('tournament_music_connected')); });
    connection.on('disconnect', () => { setReadyCourts([]); serverReady.current = false; inFlight.current.clear(); setServerSave(null); setIsPreviewMode(true); });
    connection.on('server_save_status', (status: ServerSaveStatus) => { if (!isRemote && !disposed) setServerSave(status); });
    connection.on('connect_error', fallback);
    connection.on('server_empty', async () => {
      if (disposed) return;
      if (isRemote) { loaded = true; setIsLoaded(true); setIsPreviewMode(false); return; }
      const saved = await loadLocal();
      if (!disposed) connection.emit('initialize_state', saved);
    });
    connection.on('state_update', (incoming: TournamentState, metadata?: { revision?: number }) => {
      if (disposed) return;
      loaded = true; setConnectionIssue(''); clearTimeout(fallbackTimer); serverReady.current = true; hadServer.current = true;
      try { localStorage.setItem(SERVER_KEY, 'true'); } catch {}
      revision.current = metadata?.revision ?? 0;
      const normalized = globalReducer(stateRef.current, { type: 'SET_STATE', payload: incoming });
      commit(shareUnchanged(stateRef.current, normalized));
      setIsLoaded(true); setIsPreviewMode(false); sendPending();
    });
    connection.on('state_patch', (message: { baseRevision: number; revision: number; patches: StatePatch[] }) => {
      if (message.baseRevision !== revision.current) { connection.emit('state_request'); return; }
      try { commit(applyStatePatch(stateRef.current, message.patches)); revision.current = message.revision; }
      catch { connection.emit('state_request'); }
    });
    const receiveClock = (snapshot: ClockSnapshot) => {
      if (snapshot.type === 'timer_end') liveScoresChannel.clear();
      clockRef.current = snapshot; setClock(snapshot);
      window.dispatchEvent(new CustomEvent('tournament_clock_sync', { detail: snapshot }));
    };
    connection.on('live_score_update', liveScoresChannel.receive);
    connection.on('courts_reset', liveScoresChannel.clear);
    connection.on('timer_sync', receiveClock);
    connection.on('audio_event', data => {
      // Compatibilité avec un ancien serveur : le nouveau n’envoie plus les ticks ici.
      if (['timer_start', 'timer_tick', 'timer_pause', 'timer_end', 'timer_reset', 'prestart_begin'].includes(data.type)) receiveClock(data);
      window.dispatchEvent(new CustomEvent('tournament_audio_event', { detail: data }));
    });
    connection.on('music_sync', receiveMusicCommand);
    setMusicSender(data => connection.emit('music_command', data));
    const flush = () => { void saveRef.current.flush().catch(() => {}); persistQueue(); };
    window.addEventListener('pagehide', flush);
    return () => {
      disposed = true; clearTimeout(fallbackTimer); clearInterval(retry); stopReadiness(); flush();
      window.removeEventListener('pagehide', flush); connection.disconnect(); setMusicSender(() => {});
    };
  }, [isRemote, remoteView, commit, persistQueue]);

  const emitAudioEvent = useCallback((data: any) => {
    const current = stateRef.current, previous = clockRef.current;
    const timed = ['timer_start', 'timer_tick', 'timer_pause', 'timer_end', 'timer_reset', 'prestart_begin'].includes(data.type);
    const snapshot = timed ? { ...data, session: current.currentSession, finals: current.isFinalPhase,
      matchIds: current.isFinalPhase ? Object.values(current.finalMatches).flat().filter(m => m.isReady && m.status !== 'finished').map(m => m.id) : current.matches.filter(m => m.sessionNumber === current.currentSession).map(m => m.id),
      endsAt: data.type === 'prestart_begin' ? Date.now() + 5000 : data.type === 'timer_start' ? Date.now() + (data.payload?.timeLeft ?? current.timerDuration) * 1000 : data.type === 'timer_tick' ? previous?.endsAt : undefined,
      breakEndsAt: data.type === 'timer_end' ? Date.now() + current.breakDuration * 1000 : undefined,
      payload: data.type === 'timer_pause' ? { timeLeft: previous?.endsAt ? Math.max(0, Math.ceil((previous.endsAt - Date.now()) / 1000)) : previous?.payload?.timeLeft } : data.payload,
    } : data;
    if (timed && (data.type !== 'timer_tick' || !socketRef.current?.connected)) { clockRef.current = snapshot; setClock(snapshot); }
    socketRef.current?.emit('play_audio', snapshot);
  }, []);
  const emitMusicCommand = useCallback((data: any) => { socketRef.current?.emit('music_command', data); }, []);
  const value = useMemo(() => ({ dispatch, emitAudioEvent, emitMusicCommand, isLoaded, isPreviewMode, socket }), [dispatch, emitAudioEvent, emitMusicCommand, isLoaded, isPreviewMode, socket]);
  const saveStatus = useMemo(() => ({ local: localSave, queued, queueError, server: serverSave }), [localSave, queued, queueError, serverSave]);
  if (!isLoaded) return <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900"><div className="text-center"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4" /><p className="text-gray-600 dark:text-gray-400">{connectionIssue || 'Chargement des données...'}</p>{connectionIssue && <a href={window.location.origin} className="block mt-4 text-blue-600">Revenir à la configuration</a>}</div></div>;
  return <TournamentContext.Provider value={value}><TournamentStateScope store={store}><ClockContext.Provider value={clock}><SaveStatusContext.Provider value={saveStatus}><CourtReadinessContext.Provider value={readiness}>{children}</CourtReadinessContext.Provider></SaveStatusContext.Provider></ClockContext.Provider></TournamentStateScope></TournamentContext.Provider>;
};
export const useOfficialClock = () => useContext(ClockContext);
export const useTournamentControls = () => {
  const context = useContext(TournamentContext);
  if (!context) throw new Error('useTournament must be used within a TournamentProvider');
  return context;
};
export const useTournament = () => {
  const controls = useTournamentControls();
  const state = useTournamentSelector(state => state);
  return { ...controls, state };
};
export const useTournamentContext = useTournament;
