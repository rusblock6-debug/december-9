export type ObjectStatus = 
  | 'completed'           // Завершено
  | 'in_progress'         // В работе
  | 'not_started'         // Не начато
  | 'insufficient_data';  // Недостаточно данных

// is_deviation is now a separate boolean flag, not a status

export interface DashboardSurface {
  id: string;
  name: string;
  level: number;
  assetType: 'raster' | 'svg';
  assetUri: string;
  thumbnailUri?: string;
  width: number;
  height: number;
  attributes?: Record<string, any>;
}

export interface ObjectGeometry {
  id?: string;
  objectId: string;
  surfaceId: string;
  geometry: any;
  hotspotMetadata?: any;
  displayOrder: number;
}

export interface ProjectObject {
  id: string;
  parentId?: string;
  name: string;
  level: number;
  path: string;
  status: ObjectStatus;
  completionPercentage: number;
  contractEndDate?: string;
  actualEndDate?: string;
  leadLagDays?: number;
  children?: ProjectObject[];
  geometries?: ObjectGeometry[];
  blocker?: string;
  documentationStatus?: string;
  displayNumber?: number | string;
  attributes?: {
    code?: string;
    contract_start_date?: string;
    actual_start_date?: string;
    [key: string]: any;
  };
}

export interface ProjectTask {
  id: string;
  project_object_id: string;
  parent_task_id?: string;
  name: string;
  status: string;
  completion_percentage: number;
  planned_start_date?: string;
  planned_end_date?: string;
  actual_start_date?: string;
  actual_end_date?: string;
  contractor?: string;
  duration_days?: number;
  subtasks?: ProjectTask[];
  attributes?: Record<string, any>;
}

export interface DashboardMetrics {
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  deviation: number;
  insufficientData: number;
  onSchedule: number;
  constructionStarted: number;
  underConstruction: number;
}

export interface TaskStats {
  total: number;
  completedPercentage: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  deviation: number;
  insufficientData: number;
}

export interface TaskCounts {
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  deviation: number;
  insufficientData: number;
}

export interface TaskRegistryItem {
  id: string;
  type: 'object' | 'task';
  identifier: string;
  name: string;
  level: number;
  status: string;
  isDeviation?: boolean;  // Флаг отклонения (отображается поверх базового статуса)
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  actualStartDate: string | null;
  actualEndDate: string | null;
  leadLagDays: number | null;
  taskCounts?: TaskCounts;
  children?: TaskRegistryItem[];
  contractor?: string;
  responsible?: string;
  parentId?: string | null;
  projectObjectId?: string | null;
  parentTaskId?: string | null;
}

export interface BreadcrumbItem {
  id: string;
  name: string;
  identifier?: string;
}

export interface TaskRegistry {
  stats: TaskStats;
  items: TaskRegistryItem[];
  viewType?: 'objects' | 'tasks';
  breadcrumbs: BreadcrumbItem[];
  parentObject?: TaskRegistryItem;
}

// Import configuration types
export type RootRowBehavior = 'skip' | 'create_root' | 'ignore';

export interface ImportConfig {
  skip_header_row: boolean;
  root_row_behavior: RootRowBehavior;
}

export interface AnalysisResult {
  total_rows: number;
  objects_count: number;
  tasks_count: number;
  object_levels: number[];
  task_levels: number[];
  sample_objects: Record<number, string>;  // level -> example
  sample_tasks: Record<number, string>;    // level -> example
}

export interface ImportStatsDetail {
  created: number;
  updated: number;
  unchanged: number;
  total: number;
}

export interface ImportStatsEntity {
  created: number;
  updated: number;
  unchanged: number;
  total: number;
  by_level: Record<string, ImportStatsDetail>;
}

export interface ImportResult {
  import_id: string;
  objects: ImportStatsEntity;
  tasks: ImportStatsEntity;
}

// Import History types
export type ImportStatus = 'pending' | 'completed' | 'failed';
export type ChangeType = 'created' | 'updated' | 'deleted';

export interface ImportSummaryStats {
  objects: {
    created: number;
    updated: number;
    unchanged: number;
    deleted: number;
    total: number;
    by_level: Record<string, ImportStatsDetail>;
  };
  tasks: {
    created: number;
    updated: number;
    unchanged: number;
    deleted: number;
    total: number;
    by_level: Record<string, ImportStatsDetail>;
  };
}

export interface ImportHistory {
  id: string;
  filename: string;
  user_email: string | null;
  started_at: string;
  completed_at: string | null;
  status: ImportStatus;
  summary_stats: ImportSummaryStats | null;
  error_message: string | null;
}

export interface ImportChangeLog {
  id: number;
  import_id: string;
  entity_type: 'object' | 'task';
  entity_id: string;
  entity_path: string;
  entity_name: string;
  entity_level: number;
  change_type: ChangeType;
  old_values: Record<string, any> | null;
  new_values: Record<string, any> | null;
  changed_fields: string[] | null;
  created_at: string;
}

export interface ImportHistoryList {
  items: ImportHistory[];
  total: number;
  page: number;
  page_size: number;
}

export interface SystemStats {
  objects: Record<string, number>;
  tasks: Record<string, number>;
}

// User types
export interface UserProfile {
  id: string;
  email: string;
  fullName?: string | null;
  roles: string[];
}

// History types
export interface ObjectHistoryEntry {
  id: string;
  eventType: string;
  actorId?: string | null;
  actorLabel?: string | null;
  summary?: string | null;
  payload?: Record<string, any> | null;
  createdAt: string;
}
