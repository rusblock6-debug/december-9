import axios from 'axios';

import {
  AnalysisResult,
  DashboardMetrics,
  DashboardSurface,
  ImportChangeLog,
  ImportConfig,
  ImportHistory,
  ImportHistoryList,
  ImportResult,
  ObjectGeometry,
  ObjectHistoryEntry,
  ProjectObject,
  ProjectTask,
  SystemStats,
  TaskRegistry,
  TaskRegistryItem,
  UserProfile,
} from '../types/domain';

const api = axios.create({
  baseURL: '/api',
  timeout: 60000, // 60 seconds
});

const mapSurface = (raw: any): DashboardSurface => ({
  id: raw.id,
  level: raw.level,
  name: raw.name,
  assetType: raw.asset_type ?? raw.assetType,
  assetUri: raw.asset_uri ?? raw.assetUri,
  thumbnailUri: raw.thumbnail_uri ?? raw.thumbnailUri ?? undefined,
  width: raw.width ?? undefined,
  height: raw.height ?? undefined,
  attributes: raw.attributes ?? {},
});

const mapGeometry = (raw: any): ObjectGeometry => ({
  id: raw.id,
  objectId: raw.object_id ?? raw.objectId,
  surfaceId: raw.surface_id ?? raw.surfaceId,
  geometry: raw.geometry,
  hotspotMetadata: raw.hotspot_metadata ?? raw.hotspotMetadata ?? undefined,
  displayOrder: raw.display_order ?? raw.displayOrder ?? 0,
});

const mapObject = (raw: any): ProjectObject => ({
  id: raw.id,
  parentId: raw.parent_id ?? raw.parentId ?? null,
  path: raw.path ?? undefined,
  name: raw.name?.trim() || raw.name,
  level: raw.level,
  sortIndex: raw.sort_index ?? raw.sortIndex ?? undefined,
  status: raw.status,
  blocker: raw.blocker ?? null,
  contractEndDate: raw.contract_end_date ?? raw.contractEndDate ?? null,
  actualEndDate: raw.actual_end_date ?? raw.actualEndDate ?? null,
  leadLagDays: raw.lead_lag_days ?? raw.leadLagDays ?? null,
  completionPercentage: raw.completion_percentage ?? raw.completionPercentage ?? 0,
  documentationStatus: raw.documentation_status ?? raw.documentationStatus ?? null,
  documentationPayload: raw.documentation_payload ?? raw.documentationPayload ?? null,
  attributes: raw.attributes ?? {},
  geometries: (raw.geometry ?? raw.geometries ?? []).map(mapGeometry),
  children: (raw.children ?? []).map(mapObject),
  displayNumber: raw.display_number ?? raw.displayNumber ?? null,
});

const mapTask = (raw: any): ProjectTask => ({
  id: raw.id,
  projectObjectId: raw.project_object_id ?? raw.projectObjectId,
  parentTaskId: raw.parent_task_id ?? raw.parentTaskId ?? null,
  name: raw.name?.trim() || raw.name,
  displayCode: raw.display_code ?? raw.displayCode ?? null,
  level: raw.level,
  status: raw.status,
  completionPercentage: raw.completion_percentage ?? raw.completionPercentage ?? 0,
  plannedStartDate: raw.planned_start_date ?? raw.plannedStartDate ?? null,
  plannedEndDate: raw.planned_end_date ?? raw.plannedEndDate ?? null,
  actualStartDate: raw.actual_start_date ?? raw.actualStartDate ?? null,
  actualEndDate: raw.actual_end_date ?? raw.actualEndDate ?? null,
  contractor: raw.contractor ?? null,
  durationDays: raw.duration_days ?? raw.durationDays ?? null,
  attributes: raw.attributes ?? {},
  subtasks: (raw.subtasks ?? []).map(mapTask),
});

const mapHistory = (raw: any): ObjectHistoryEntry => ({
  id: raw.id,
  eventType: raw.event_type ?? raw.eventType,
  actorId: raw.actor_id ?? raw.actorId ?? null,
  actorLabel: raw.actor_label ?? raw.actorLabel ?? null,
  summary: raw.summary ?? null,
  payload: raw.payload ?? null,
  createdAt: raw.created_at ?? raw.createdAt,
});

const mapMetrics = (raw: any): DashboardMetrics => ({
  total: raw.total ?? 0,
  completed: raw.completed ?? 0,
  inProgress: raw.inProgress ?? raw.in_progress ?? 0,
  notStarted: raw.notStarted ?? raw.not_started ?? 0,
  deviation: raw.deviation ?? 0,
  insufficientData: raw.insufficientData ?? raw.insufficient_data ?? 0,
  onSchedule: raw.onSchedule ?? raw.on_schedule ?? 0,
  constructionStarted: raw.constructionStarted ?? raw.construction_started ?? 0,
  underConstruction: raw.underConstruction ?? raw.under_construction ?? 0,
});

const mapUserProfile = (raw: any): UserProfile => ({
  id: raw.id,
  email: raw.email,
  fullName: raw.full_name ?? raw.fullName ?? null,
  roles: raw.roles ?? [],
});

export interface DashboardOverview {
  surfaces: DashboardSurface[];
  rootObjects: ProjectObject[];
  metrics: DashboardMetrics;
}

export async function fetchDashboardOverview(): Promise<DashboardOverview> {
  // First fetch surfaces to get dashboard config
  const { data: surfaces } = await api.get('/maps/levels');
  
  // Find default dashboard surface to get configured levels
  const defaultSurface = (surfaces as any[]).find(s => s.attributes?.isDefaultDashboard === true) || surfaces[0];
  const levels = defaultSurface?.attributes?.dashboardObjectLevels || 
                 (defaultSurface?.attributes?.dashboardObjectLevel ? [defaultSurface.attributes.dashboardObjectLevel] : [1]);
  
  // Fetch objects only for needed levels (much faster)
  const [{ data: rootObjects }, { data: metrics }] = await Promise.all([
    api.get('/objects/tree', { params: { levels: levels.join(',') } }),
    api.get('/dashboards/metrics'),
  ]);

  return {
    surfaces: (surfaces as any[]).map(mapSurface),
    rootObjects: (rootObjects as any[]).map(mapObject),
    metrics: mapMetrics(metrics),
  };
}

// Sub-dashboard data types
export interface SubDashboardData {
  objects: ProjectObject[];
  metrics: DashboardMetrics;
}

// Fetch sub-dashboard data for a specific parent object (e.g., OF)
export async function fetchSubDashboardData(parentId: string): Promise<SubDashboardData> {
  const [{ data: objects }, { data: metrics }] = await Promise.all([
    api.get('/objects/tree', { params: { parent_id: parentId } }),
    api.get('/dashboards/metrics', { params: { parent_id: parentId } }),
  ]);

  return {
    objects: (objects as any[]).map(mapObject),
    metrics: mapMetrics(metrics),
  };
}

export async function fetchSurfaces(): Promise<DashboardSurface[]> {
  const { data } = await api.get('/maps/levels');
  return (data as any[]).map(mapSurface);
}

export async function fetchObjectsTree(levels?: number[]): Promise<ProjectObject[]> {
  // Fetch objects, optionally filtered by levels
  const params = levels?.length ? { levels: levels.join(',') } : {};
  const { data } = await api.get('/objects/tree', { params });
  const flatObjects = (data as any[]).map(mapObject);
  
  // If levels specified, build tree from flat list
  if (levels?.length) {
    return buildTreeFromFlat(flatObjects);
  }
  return flatObjects;
}

// Build hierarchical tree from flat object list
function buildTreeFromFlat(objects: ProjectObject[]): ProjectObject[] {
  const byId = new Map<string, ProjectObject>();
  const roots: ProjectObject[] = [];

  // Index all objects
  for (const obj of objects) {
    byId.set(obj.id, { ...obj, children: [] });
  }

  // Build tree
  for (const obj of objects) {
    const node = byId.get(obj.id)!;
    if (obj.parentId && byId.has(obj.parentId)) {
      const parent = byId.get(obj.parentId)!;
      parent.children = parent.children || [];
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export interface ObjectDetails extends ProjectObject {
  history: ObjectHistoryEntry[];
  geometries: ObjectGeometry[];
  children: ProjectObject[];
}

export async function fetchObjectDetails(objectId: string): Promise<ObjectDetails> {
  const { data } = await api.get(`/objects/${objectId}`);
  const mapped = mapObject(data);
  return {
    ...mapped,
    history: (data.history ?? []).map(mapHistory),
    geometries: (data.geometries ?? []).map(mapGeometry),
    children: (data.children ?? []).map(mapObject),
  };
}

export interface UpdateObjectPayload {
  status?: string;
  blocker?: string | null;
  completionPercentage?: number;
}

export async function updateObject(objectId: string, payload: UpdateObjectPayload): Promise<ProjectObject> {
  const { data } = await api.patch(`/objects/${objectId}`, payload);
  return mapObject(data);
}

export async function deleteObject(objectId: string): Promise<void> {
  await api.delete(`/objects/${objectId}`);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserProfile;
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await api.post('/auth/login', payload);
  return {
    accessToken: data.access_token,
    tokenType: data.token_type,
    expiresIn: data.expires_in,
    user: mapUserProfile(data.user),
  };
}

export async function fetchProfile(): Promise<UserProfile> {
  const { data } = await api.get('/auth/me');
  return mapUserProfile(data);
}

export interface SurfacePayload {
  name?: string;
  level?: number;
  assetType?: string;
  assetUri?: string;
  thumbnailUri?: string | null;
  width?: number;
  height?: number;
  attributes?: Record<string, unknown>;
}

export async function createSurface(payload: SurfacePayload): Promise<DashboardSurface> {
  // Convert camelCase to snake_case for API
  const apiPayload: Record<string, unknown> = {};
  if (payload.name !== undefined) apiPayload.name = payload.name;
  if (payload.level !== undefined) apiPayload.level = payload.level;
  if (payload.assetType !== undefined) apiPayload.asset_type = payload.assetType;
  if (payload.assetUri !== undefined) apiPayload.asset_uri = payload.assetUri;
  if (payload.thumbnailUri !== undefined) apiPayload.thumbnail_uri = payload.thumbnailUri;
  if (payload.width !== undefined) apiPayload.width = payload.width;
  if (payload.height !== undefined) apiPayload.height = payload.height;
  if (payload.attributes !== undefined) apiPayload.attributes = payload.attributes;
  
  const { data } = await api.post('/maps', apiPayload);
  return mapSurface(data);
}

export async function updateSurface(surfaceId: string, payload: SurfacePayload): Promise<DashboardSurface> {
  // Convert camelCase to snake_case for API
  const apiPayload: Record<string, unknown> = {};
  if (payload.name !== undefined) apiPayload.name = payload.name;
  if (payload.level !== undefined) apiPayload.level = payload.level;
  if (payload.assetType !== undefined) apiPayload.asset_type = payload.assetType;
  if (payload.assetUri !== undefined) apiPayload.asset_uri = payload.assetUri;
  if (payload.thumbnailUri !== undefined) apiPayload.thumbnail_uri = payload.thumbnailUri;
  if (payload.width !== undefined) apiPayload.width = payload.width;
  if (payload.height !== undefined) apiPayload.height = payload.height;
  if (payload.attributes !== undefined) apiPayload.attributes = payload.attributes;
  
  const { data } = await api.patch(`/maps/${surfaceId}`, apiPayload);
  return mapSurface(data);
}

export async function deleteSurface(surfaceId: string): Promise<void> {
  await api.delete(`/maps/${surfaceId}`);
}

export interface CreateObjectPayload {
  name: string;
  displayNumber?: number | null;
  parentId?: string | null;
  status: string;
  blocker?: string | null;
  contractEndDate?: string | null;
  actualEndDate?: string | null;
  leadLagDays?: number | null;
  completionPercentage?: number;
  documentationStatus?: string | null;
  documentationPayload?: Record<string, unknown> | null;
  sortIndex?: number | null;
}

export async function createObject(payload: CreateObjectPayload): Promise<ProjectObject> {
  const { data } = await api.post('/objects', {
    name: payload.name,
    display_number: payload.displayNumber,
    parent_id: payload.parentId,
    status: payload.status,
    blocker: payload.blocker,
    contract_end_date: payload.contractEndDate,
    actual_end_date: payload.actualEndDate,
    lead_lag_days: payload.leadLagDays,
    completion_percentage: payload.completionPercentage ?? 0,
    documentation_status: payload.documentationStatus,
    documentation_payload: payload.documentationPayload,
    sort_index: payload.sortIndex,
  });
  return mapObject(data);
}

export interface UpdateObjectFullPayload {
  name?: string;
  displayNumber?: number | null;
  status?: string;
  blocker?: string | null;
  contractEndDate?: string | null;
  actualEndDate?: string | null;
  leadLagDays?: number | null;
  completionPercentage?: number;
  documentationStatus?: string | null;
  documentationPayload?: Record<string, unknown> | null;
  parentId?: string | null;
  sortIndex?: number | null;
}

export async function updateObjectFull(
  objectId: string,
  payload: UpdateObjectFullPayload
): Promise<ProjectObject> {
  const requestPayload: Record<string, unknown> = {};
  
  if (payload.name !== undefined) requestPayload.name = payload.name;
  if (payload.displayNumber !== undefined) requestPayload.display_number = payload.displayNumber;
  if (payload.status !== undefined) requestPayload.status = payload.status;
  if (payload.blocker !== undefined) requestPayload.blocker = payload.blocker;
  if (payload.contractEndDate !== undefined) requestPayload.contract_end_date = payload.contractEndDate;
  if (payload.actualEndDate !== undefined) requestPayload.actual_end_date = payload.actualEndDate;
  if (payload.leadLagDays !== undefined) requestPayload.lead_lag_days = payload.leadLagDays;
  if (payload.completionPercentage !== undefined) requestPayload.completion_percentage = payload.completionPercentage;
  if (payload.documentationStatus !== undefined) requestPayload.documentation_status = payload.documentationStatus;
  if (payload.documentationPayload !== undefined) requestPayload.documentation_payload = payload.documentationPayload;
  if (payload.parentId !== undefined) requestPayload.parent_id = payload.parentId;
  if (payload.sortIndex !== undefined) requestPayload.sort_index = payload.sortIndex;

  const { data } = await api.patch(`/objects/${objectId}`, requestPayload);
  return mapObject(data);
}

// ============================================================================
// User Management API
// ============================================================================

export interface User {
  id: string;
  email: string;
  fullName?: string | null;
  isActive: boolean;
  roles: string[];
  createdAt: string;
}

export interface CreateUserPayload {
  email: string;
  fullName?: string | null;
  password: string;
  isActive?: boolean;
  roleNames: string[];
}

export interface UpdateUserPayload {
  email?: string;
  fullName?: string | null;
  password?: string;
  isActive?: boolean;
  roleNames?: string[];
}

export async function fetchUsers(): Promise<User[]> {
  const { data } = await api.get('/users');
  
  return data.map((raw: any) => ({
    id: raw.id,
    email: raw.email,
    fullName: raw.full_name ?? raw.fullName,
    isActive: raw.is_active ?? raw.isActive,
    roles: raw.roles ?? [],
    createdAt: raw.created_at ?? raw.createdAt,
  }));
}

export async function createUser(payload: CreateUserPayload): Promise<User> {
  const { data } = await api.post('/users', {
    email: payload.email,
    full_name: payload.fullName,
    password: payload.password,
    is_active: payload.isActive ?? true,
    role_names: payload.roleNames, // Отправляем в теле запроса
  });
  
  return {
    id: data.id,
    email: data.email,
    fullName: data.full_name ?? data.fullName,
    isActive: data.is_active ?? data.isActive,
    roles: data.roles ?? [],
    createdAt: data.created_at ?? data.createdAt,
  };
}

export async function updateUser(userId: string, payload: UpdateUserPayload): Promise<User> {
  const requestBody: Record<string, any> = {};
  
  if (payload.email !== undefined) requestBody.email = payload.email;
  if (payload.fullName !== undefined) requestBody.full_name = payload.fullName;
  if (payload.password !== undefined) requestBody.password = payload.password;
  if (payload.isActive !== undefined) requestBody.is_active = payload.isActive;
  if (payload.roleNames !== undefined) requestBody.role_names = payload.roleNames; // Отправляем в теле
  
  const { data } = await api.patch(`/users/${userId}`, requestBody);
  
  return {
    id: data.id,
    email: data.email,
    fullName: data.full_name ?? data.fullName,
    isActive: data.is_active ?? data.isActive,
    roles: data.roles ?? [],
    createdAt: data.created_at ?? data.createdAt,
  };
}

export async function deleteUser(userId: string): Promise<void> {
  await api.delete(`/users/${userId}`);
}

// ============================================================================
// Role & Permission Management API
// ============================================================================

export interface Permission {
  code: string;
  description?: string | null;
}

export interface Role {
  id: string;
  name: string;
  label: string;
  description?: string | null;
  systemDefault?: string | null;
  permissions: Permission[];
}

export async function fetchRoles(): Promise<Role[]> {
  const { data } = await api.get('/roles');
  
  return data.map((raw: any) => ({
    id: raw.id,
    name: raw.name,
    label: raw.label,
    description: raw.description,
    systemDefault: raw.system_default ?? raw.systemDefault,
    permissions: (raw.permissions ?? []).map((perm: any) => ({
      code: perm.code,
      description: perm.description,
    })),
  }));
}

export async function fetchPermissions(): Promise<Permission[]> {
  const { data } = await api.get('/roles/permissions/all');
  
  return data.map((raw: any) => ({
    code: raw.code,
    description: raw.description,
  }));
}

export interface CreateRolePayload {
  name: string;
  label: string;
  description?: string | null;
  permissionCodes: string[];
}

export async function createRole(payload: CreateRolePayload): Promise<Role> {
  const requestPayload = {
    name: payload.name,
    label: payload.label,
    description: payload.description,
    permission_codes: payload.permissionCodes,
  };
  
  const { data } = await api.post('/roles', requestPayload);
  
  return {
    id: data.id,
    name: data.name,
    label: data.label,
    description: data.description,
    systemDefault: data.system_default ?? data.systemDefault ?? false,
    permissions: (data.permissions ?? []).map((p: any) => ({
      code: p.code,
      description: p.description,
    })),
  };
}

export async function deleteRole(roleId: string): Promise<void> {
  await api.delete(`/roles/${roleId}`);
}

export async function uploadMapAsset(file: File): Promise<{ uri: string }> {
  const formData = new FormData();
  formData.append('file', file);
  
  const { data } = await api.post('/maps/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  
  return { uri: data.uri || data.url || data.asset_uri };
}

export interface GeometryPayload {
  object_id: string;
  surface_id: string;
  geometry: {
    type: 'point' | 'rect' | 'polygon';
    coordinates: number[] | number[][] | number[][][];
  };
  hotspot_metadata?: Record<string, unknown>;
  display_order: number;
}

export async function saveObjectGeometries(
  objectId: string,
  geometries: GeometryPayload[],
  surfaceId?: string
): Promise<ObjectGeometry[]> {
  const url = surfaceId 
    ? `/objects/${objectId}/geometries?surface_id=${surfaceId}`
    : `/objects/${objectId}/geometries`;
  const { data } = await api.post(url, geometries);
  return data.map((g: any) => ({
    id: g.id,
    objectId: g.object_id,
    surfaceId: g.surface_id,
    geometry: g.geometry,
    hotspotMetadata: g.hotspot_metadata,
    displayOrder: g.display_order,
  }));
}

export async function reorderObjects(updates: Array<{ id: string; sortIndex: number }>): Promise<void> {
  await api.post('/objects/reorder', updates);
}

export async function getObjectGeometries(objectId: string): Promise<ObjectGeometry[]> {
  const { data } = await api.get(`/objects/${objectId}/geometries`);
  return data.map((g: any) => ({
    id: g.id,
    objectId: g.object_id,
    surfaceId: g.surface_id,
    geometry: g.geometry,
    hotspotMetadata: g.hotspot_metadata,
    displayOrder: g.display_order,
  }));
}

export async function getSurfaceGeometries(surfaceId: string): Promise<ObjectGeometry[]> {
  const { data } = await api.get(`/maps/${surfaceId}/geometries`);
  return data.map((g: any) => ({
    id: g.id,
    objectId: g.object_id,
    surfaceId: g.surface_id,
    geometry: g.geometry,
    hotspotMetadata: g.hotspot_metadata,
    displayOrder: g.display_order,
  }));
}

export interface UploadResult {
  file_id: string;
  filename: string;
}

export async function uploadSchedule(file: File): Promise<UploadResult> {
  const formData = new FormData();
  formData.append('file', file);
  
  const { data } = await api.post('/schedule/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return data;
}

export async function analyzeSchedule(fileId: string): Promise<AnalysisResult> {
  const { data } = await api.get(`/schedule/${fileId}/analyze`);
  return data;
}

export async function importSchedule(
  fileId: string, 
  config: ImportConfig,
  userEmail?: string,
  filename?: string
): Promise<ImportResult> {
  const headers: Record<string, string> = {};
  if (userEmail) {
    headers['X-User-Email'] = userEmail;
  }
  const params: Record<string, string> = {};
  if (filename) {
    params.filename = filename;
  }
  const { data } = await api.post(`/schedule/${fileId}/import`, config, { headers, params });
  return data;
}

// Import History API functions
export async function fetchLatestImport(): Promise<ImportHistory | null> {
  const { data } = await api.get('/imports/latest');
  return data;
}

export async function fetchImportHistory(page = 1, pageSize = 20): Promise<ImportHistoryList> {
  const { data } = await api.get('/imports/history', { params: { page, page_size: pageSize } });
  return data;
}

export async function fetchImportById(importId: string): Promise<ImportHistory> {
  const { data } = await api.get(`/imports/${importId}`);
  return data;
}

export async function fetchImportChanges(
  importId: string,
  entityType?: 'object' | 'task',
  changeType?: 'created' | 'updated' | 'deleted'
): Promise<ImportChangeLog[]> {
  const params: Record<string, string> = {};
  if (entityType) params.entity_type = entityType;
  if (changeType) params.change_type = changeType;
  const { data } = await api.get(`/imports/${importId}/changes`, { params });
  return data;
}

export async function fetchObjectTasks(objectId: string): Promise<ProjectTask[]> {
  const { data } = await api.get(`/objects/${objectId}/tasks`);
  return data.map(mapTask);
}

export async function fetchTaskRegistry(
  parentId?: string,
  sortBy: string = 'identifier',
  sortOrder: string = 'asc'
): Promise<TaskRegistry> {
  const params: Record<string, string> = { sort_by: sortBy, sort_order: sortOrder };
  if (parentId) params.parent_id = parentId;
  const { data } = await api.get('/tasks/registry', { params });
  return {
    stats: {
      total: data.stats.total,
      completedPercentage: data.stats.completedPercentage,
      completed: data.stats.completed,
      inProgress: data.stats.inProgress,
      notStarted: data.stats.notStarted,
      deviation: data.stats.deviation,
      insufficientData: data.stats.insufficientData,
    },
    viewType: data.viewType,
    breadcrumbs: data.breadcrumbs,
    parentObject: data.parentObject ? {
      id: data.parentObject.id,
      type: 'object',
      identifier: data.parentObject.identifier,
      name: data.parentObject.name?.trim() || data.parentObject.name,
      level: 0, // Not used for header
      status: data.parentObject.status,
      isDeviation: data.parentObject.isDeviation,
      plannedStartDate: data.parentObject.plannedStartDate,
      plannedEndDate: data.parentObject.plannedEndDate,
      actualStartDate: data.parentObject.actualStartDate,
      actualEndDate: data.parentObject.actualEndDate,
      leadLagDays: data.parentObject.leadLagDays,
    } : undefined,
    items: data.items.map((item: any) => ({
      id: item.id,
      type: item.type,
      identifier: item.identifier,
      name: item.name?.trim() || item.name,
      level: item.level,
      status: item.status,
      isDeviation: item.isDeviation,
      plannedStartDate: item.plannedStartDate,
      plannedEndDate: item.plannedEndDate,
      actualStartDate: item.actualStartDate,
      actualEndDate: item.actualEndDate,
      leadLagDays: item.leadLagDays,
      taskCounts: item.taskCounts,
      children: item.children,
      contractor: item.contractor,
      responsible: item.responsible,
    })),
  };
}

export async function fetchTaskRegistryFlat(): Promise<TaskRegistryItem[]> {
  const { data } = await api.get('/tasks/registry/flat');
  return data.map((item: any) => ({
    id: item.id,
    type: item.type,
    identifier: item.identifier,
    name: item.name?.trim() || item.name,
    level: item.level,
    status: item.status,
    isDeviation: item.isDeviation,
    plannedStartDate: item.plannedStartDate,
    plannedEndDate: item.plannedEndDate,
    actualStartDate: item.actualStartDate,
    actualEndDate: item.actualEndDate,
    leadLagDays: item.leadLagDays,
    taskCounts: item.taskCounts,
    children: item.children,
    contractor: item.contractor,
    responsible: item.responsible,
    parentId: item.parentId,
    projectObjectId: item.projectObjectId,
    parentTaskId: item.parentTaskId,
  }));
}

export async function fetchObjectsBatch(objectIds: string[]): Promise<TaskRegistryItem[]> {
  const { data } = await api.post('/objects/batch', objectIds);
  return data.map((item: any) => ({
    id: item.id,
    type: item.type,
    identifier: item.identifier,
    name: item.name?.trim() || item.name,
    level: item.level,
    status: item.status,
    plannedStartDate: item.plannedStartDate,
    plannedEndDate: item.plannedEndDate,
    actualStartDate: item.actualStartDate,
    actualEndDate: item.actualEndDate,
    leadLagDays: item.leadLagDays,
    taskCounts: item.taskCounts,
    children: item.children,
    contractor: item.contractor,
    responsible: item.responsible,
    parentId: item.parentId,
    projectObjectId: item.projectObjectId,
    parentTaskId: item.parentTaskId,
  }));
}

export async function resetSystemData(): Promise<void> {
  await api.post('/system/reset-data');
}

export async function fetchSystemStats(): Promise<SystemStats> {
  const { data } = await api.get('/system/stats');
  return data;
}

// ============================================================================
// Scheme Management API
// ============================================================================

export interface SchemeConfig {
  nodes: any[];
  edges: any[];
}

export async function fetchObjectScheme(objectId: string): Promise<SchemeConfig> {
  const { data } = await api.get(`/schemes/${objectId}`);
  return {
    nodes: data.nodes,
    edges: data.edges,
  };
}

export async function saveObjectScheme(objectId: string, config: SchemeConfig): Promise<SchemeConfig> {
  const { data } = await api.post(`/schemes/${objectId}`, config);
  return {
    nodes: data.nodes,
    edges: data.edges,
  };
}

// New independent scheme API
export interface Scheme {
  id: string;
  name: string;
  description?: string | null;
  nodes: any[];
  edges: any[];
  created_at: string;
  updated_at: string;
}

export interface SchemeListItem {
  id: string;
  name: string;
  description?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateSchemePayload {
  name: string;
  description?: string | null;
}

export interface UpdateSchemePayload {
  name?: string;
  description?: string | null;
  nodes?: any[];
  edges?: any[];
}

export async function fetchSchemes(): Promise<SchemeListItem[]> {
  const { data } = await api.get('/schemes-v2');
  return data;
}

export async function createScheme(payload: CreateSchemePayload): Promise<Scheme> {
  const { data } = await api.post('/schemes-v2', payload);
  return data;
}

export async function fetchSchemeById(schemeId: string): Promise<Scheme> {
  const { data } = await api.get(`/schemes-v2/${schemeId}`);
  return data;
}

export async function updateScheme(schemeId: string, payload: UpdateSchemePayload): Promise<Scheme> {
  const { data } = await api.patch(`/schemes-v2/${schemeId}`, payload);
  return data;
}

export async function deleteScheme(schemeId: string): Promise<void> {
  await api.delete(`/schemes-v2/${schemeId}`);
}

export interface IconItem {
  filename: string;
  url: string;
  original_name?: string;
}

export async function uploadIcon(file: File): Promise<IconItem> {
  const formData = new FormData();
  formData.append('file', file);
  
  const { data } = await api.post('/icons/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return data;
}

export async function fetchIcons(): Promise<IconItem[]> {
  const { data } = await api.get('/icons');
  return data;
}

function getAuthToken(): string {
  return localStorage.getItem('token') || '';
}
