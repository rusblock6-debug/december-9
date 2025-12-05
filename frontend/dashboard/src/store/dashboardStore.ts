import { create } from 'zustand';

import type { DashboardOverview, ObjectDetails, SubDashboardData } from '../services/api';
import {
  createObject as createObjectAPI,
  createSurface,
  fetchDashboardOverview,
  fetchSurfaces,
  fetchObjectDetails,
  fetchSubDashboardData,
  deleteObject,
  updateObject,
  updateObjectFull,
  updateSurface,
  deleteSurface,
} from '../services/api';
import type { CreateObjectPayload, UpdateObjectFullPayload } from '../services/api';
import { createDashboardEventSource, parseEvent } from '../services/events';
import type { DashboardEvent } from '../services/events';
import type {
  DashboardMetrics,
  DashboardSurface,
  ObjectStatus,
  ProjectObject,
} from '../types/domain';
import type { SurfacePayload } from '../services/api';

interface DashboardState {
  surfaces: DashboardSurface[];
  rootObjects: ProjectObject[];
  metrics: DashboardMetrics | null;
  selectedObjectId?: string;
  objectDetails: Record<string, ObjectDetails>;
  loading: boolean;
  error?: string;
  eventSource?: EventSource;
  _loadingPromise?: Promise<void>;
  // OF sub-dashboard state
  ofObjects: ProjectObject[];
  ofMetrics: DashboardMetrics | null;
  ofLoading: boolean;
  _ofLoadingPromise?: Promise<void>;
  // Actions
  loadOverview: () => Promise<void>;
  loadSurfaces: (forceReload?: boolean) => Promise<void>;
  loadObject: (objectId: string) => Promise<ObjectDetails>;
  loadOfDashboard: (parentId: string) => Promise<void>;
  setSelectedObject: (objectId?: string) => void;
  updateObjectStatus: (objectId: string, status: ObjectStatus) => Promise<void>;
  deleteObject: (objectId: string) => Promise<void>;
  updateSurfaceConfig: (surfaceId: string, payload: SurfacePayload) => Promise<void>;
  createSurfaceConfig: (payload: SurfacePayload) => Promise<DashboardSurface>;
  deleteSurfaceConfig: (surfaceId: string) => Promise<void>;
  createObject: (payload: CreateObjectPayload) => Promise<ProjectObject>;
  updateObjectFull: (objectId: string, payload: UpdateObjectFullPayload) => Promise<ProjectObject>;
  subscribe: (token?: string) => void;
  disconnect: () => void;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  surfaces: [],
  rootObjects: [],
  metrics: null,
  selectedObjectId: undefined,
  objectDetails: {},
  loading: false,
  error: undefined,
  eventSource: undefined,
  _loadingPromise: undefined as Promise<void> | undefined,
  // OF sub-dashboard state
  ofObjects: [],
  ofMetrics: null,
  ofLoading: false,
  _ofLoadingPromise: undefined as Promise<void> | undefined,

  async loadOverview() {
    // Prevent duplicate concurrent calls
    const existing = get()._loadingPromise;
    if (existing) {
      return existing;
    }
    
    const promise = (async () => {
      set({ loading: true, error: undefined });
      try {
        const data: DashboardOverview = await fetchDashboardOverview();
        set({
          surfaces: data.surfaces,
          rootObjects: data.rootObjects,
          metrics: data.metrics,
          loading: false,
        });
      } catch (error) {
        set({ error: 'Не удалось загрузить дашборд', loading: false });
        console.error(error);
      } finally {
        set({ _loadingPromise: undefined });
      }
    })();
    
    set({ _loadingPromise: promise });
    return promise;
  },

  async loadSurfaces(forceReload = false) {
    // Quick load of just surfaces (for admin pages that don't need objects)
    if (!forceReload && get().surfaces.length > 0) return; // Already loaded
    
    try {
      const surfaces = await fetchSurfaces();
      set({ surfaces });
    } catch (error) {
      console.error('Failed to load surfaces', error);
    }
  },

  async loadOfDashboard(parentId: string) {
    // Prevent duplicate concurrent calls
    const existing = get()._ofLoadingPromise;
    if (existing) {
      return existing;
    }
    
    const promise = (async () => {
      set({ ofLoading: true });
      try {
        const data: SubDashboardData = await fetchSubDashboardData(parentId);
        set({
          ofObjects: data.objects,
          ofMetrics: data.metrics,
          ofLoading: false,
        });
      } catch (error) {
        console.error('Failed to load OF dashboard', error);
        set({ ofLoading: false });
      } finally {
        set({ _ofLoadingPromise: undefined });
      }
    })();
    
    set({ _ofLoadingPromise: promise });
    return promise;
  },

  async loadObject(objectId) {
    const existing = get().objectDetails[objectId];
    if (existing) {
      return existing;
    }
    const details = await fetchObjectDetails(objectId);
    set((state) => ({
      objectDetails: { ...state.objectDetails, [objectId]: details },
    }));
    return details;
  },

  setSelectedObject(objectId) {
    set({ selectedObjectId: objectId });
  },

  async updateObjectStatus(objectId, status) {
    const updated = await updateObject(objectId, { status });
    set((state) => ({
      rootObjects: propagateUpdate(state.rootObjects, updated),
      objectDetails: {
        ...state.objectDetails,
        [objectId]: state.objectDetails[objectId]
          ? { ...state.objectDetails[objectId], ...updated }
          : state.objectDetails[objectId],
      },
    }));
  },

  async deleteObject(objectId) {
    await deleteObject(objectId);
  },

  async updateSurfaceConfig(surfaceId, payload) {
    const updatedSurface = await updateSurface(surfaceId, payload);
    set((state) => ({
      surfaces: state.surfaces.map((surface) =>
        surface.id === updatedSurface.id ? updatedSurface : surface,
      ),
    }));
  },

  async createSurfaceConfig(payload) {
    const surface = await createSurface(payload);
    set((state) => ({ surfaces: [...state.surfaces, surface] }));
    return surface;
  },

  async deleteSurfaceConfig(surfaceId) {
    await deleteSurface(surfaceId);
    set((state) => ({
      surfaces: state.surfaces.filter((surface) => surface.id !== surfaceId),
    }));
  },

  async createObject(payload) {
    const newObject = await createObjectAPI(payload);
    await get().loadOverview(); // Reload tree to get updated hierarchy
    return newObject;
  },

  async updateObjectFull(objectId, payload) {
    const updated = await updateObjectFull(objectId, payload);
    set((state) => ({
      rootObjects: propagateUpdate(state.rootObjects, updated),
      objectDetails: {
        ...state.objectDetails,
        [objectId]: state.objectDetails[objectId]
          ? { ...state.objectDetails[objectId], ...updated }
          : state.objectDetails[objectId],
      },
    }));
    return updated;
  },

  subscribe(token) {
    get().disconnect();
    const eventSource = createDashboardEventSource(token);
    eventSource.onmessage = (event) => {
      const payload = parseEvent(event.data);
      if (payload) {
        handleEvent(payload, set);
        if (payload.type.startsWith('object.')) {
          void get().loadOverview();
        }
      }
    };
    eventSource.onerror = () => {
      console.warn('Event source disconnected, will retry');
      eventSource.close();
      set({ eventSource: undefined });
      setTimeout(() => get().subscribe(token), 5000);
    };
    set({ eventSource });
  },

  disconnect() {
    const source = get().eventSource;
    if (source) {
      source.close();
    }
    set({ eventSource: undefined });
  },
}));

function handleEvent(
  event: DashboardEvent,
  set: (partial: Partial<DashboardState> | ((state: DashboardState) => Partial<DashboardState>), replace?: boolean) => void,
) {
  set((state) => {
    switch (event.type) {
      case 'object.updated': {
        const updated: ProjectObject = {
          id: event.objectId,
          ...event.changes,
        } as ProjectObject;
        return {
          rootObjects: propagateUpdate(state.rootObjects, updated),
        };
      }
      case 'object.deleted':
        return {
          rootObjects: removeObject(state.rootObjects, event.objectId),
        };
      default:
        return {};
    }
  });
}

function propagateUpdate(tree: ProjectObject[], node: ProjectObject): ProjectObject[] {
  return tree.map((item) => {
    if (item.id === node.id) {
      return { ...item, ...node };
    }
    if (item.children) {
      return { ...item, children: propagateUpdate(item.children, node) };
    }
    return item;
  });
}

function removeObject(tree: ProjectObject[], objectId: string): ProjectObject[] {
  return tree
    .filter((item) => item.id !== objectId)
    .map((item) =>
      item.children
        ? { ...item, children: removeObject(item.children, objectId) }
        : item
    );
}

