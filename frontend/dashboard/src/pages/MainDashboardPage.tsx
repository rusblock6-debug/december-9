import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CountdownPanel } from '../components/CountdownPanel';
import { HierarchyTree } from '../components/HierarchyTree';
import { MapCanvas } from '../components/MapCanvas';
import { ObjectCard } from '../components/ObjectCard';
import { RadialStat } from '../components/RadialStat';
import { getSurfaceGeometries } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useDashboardStore } from '../store/dashboardStore';
import type { DashboardMetrics, DashboardSurface, ObjectGeometry, ProjectObject } from '../types/domain';

type DashboardTab = 'vgok' | 'of';

export const MainDashboardPage = () => {
  const navigate = useNavigate();
  const currentUser = useAuthStore((state) => state.user);
  const {
    rootObjects,
    surfaces,
    metrics,
    loadOverview,
    selectedObjectId,
    setSelectedObject,
    deleteObject,
    // OF sub-dashboard
    ofObjects,
    ofMetrics,
    ofLoading,
    loadOfDashboard,
  } = useDashboardStore();

  // Active tab state
  const [activeTab, setActiveTab] = useState<DashboardTab>('vgok');
  
  // Surface geometries (loaded from API for all objects on the surface)
  const [vgokSurfaceGeometries, setVgokSurfaceGeometries] = useState<ObjectGeometry[]>([]);
  const [ofSurfaceGeometries, setOfSurfaceGeometries] = useState<ObjectGeometry[]>([]);

  useEffect(() => {
    if (!rootObjects.length) {
      void loadOverview();
    }
  }, [loadOverview, rootObjects.length]);

  // Get the default surface (map marked with isDefaultDashboard) or fall back to first surface
  const defaultSurface = useMemo(() => {
    const defaultMap = surfaces.find(s => s.attributes?.isDefaultDashboard === true);
    return defaultMap || surfaces[0];
  }, [surfaces]);

  // Get OF configuration from surface attributes
  const ofConfig = useMemo(() => {
    const ofParentObjectId = defaultSurface?.attributes?.ofParentObjectId as string | undefined;
    const ofSurfaceId = defaultSurface?.attributes?.ofSurfaceId as string | undefined;
    return { ofParentObjectId, ofSurfaceId };
  }, [defaultSurface]);

  // Get OF surface
  const ofSurface = useMemo(() => {
    if (ofConfig.ofSurfaceId) {
      return surfaces.find(s => s.id === ofConfig.ofSurfaceId) || defaultSurface;
    }
    return defaultSurface;
  }, [surfaces, ofConfig.ofSurfaceId, defaultSurface]);

  // Check if OF is configured
  const isOfConfigured = Boolean(ofConfig.ofParentObjectId);

  // Load OF data when switching to OF tab
  useEffect(() => {
    if (activeTab === 'of' && ofConfig.ofParentObjectId && ofObjects.length === 0) {
      void loadOfDashboard(ofConfig.ofParentObjectId);
    }
  }, [activeTab, ofConfig.ofParentObjectId, ofObjects.length, loadOfDashboard]);

  // Load all geometries for VGOK surface
  useEffect(() => {
    if (defaultSurface?.id) {
      getSurfaceGeometries(defaultSurface.id)
        .then(setVgokSurfaceGeometries)
        .catch(console.error);
    }
  }, [defaultSurface?.id]);

  // Load all geometries for OF surface
  useEffect(() => {
    if (ofSurface?.id && activeTab === 'of') {
      getSurfaceGeometries(ofSurface.id)
        .then(setOfSurfaceGeometries)
        .catch(console.error);
    }
  }, [ofSurface?.id, activeTab]);

  // Get the configured object levels from surface attributes (default: [1])
  const displayLevels = useMemo(() => {
    const levels = defaultSurface?.attributes?.dashboardObjectLevels;
    if (Array.isArray(levels) && levels.length > 0) {
      return levels;
    }
    // Fallback to old single level format
    const singleLevel = defaultSurface?.attributes?.dashboardObjectLevel;
    if (typeof singleLevel === 'number') {
      return [singleLevel];
    }
    return [1];
  }, [defaultSurface]);

  // Collect objects and their geometries filtered by configured levels (VGOK)
  const { allObjects: vgokObjects, geometries: vgokGeometries } = useMemo(
    () => collectObjectsByLevels(rootObjects, displayLevels, defaultSurface?.id),
    [rootObjects, displayLevels, defaultSurface],
  );

  // Get OF geometries
  const ofGeometries = useMemo(() => {
    const geometries: ObjectGeometry[] = [];
    const surfaceId = ofSurface?.id;
    for (const obj of ofObjects) {
      (obj.geometries ?? []).forEach((shape) => {
        if (!surfaceId || shape.surfaceId === surfaceId) {
          geometries.push(shape);
        }
      });
    }
    return geometries;
  }, [ofObjects, ofSurface]);

  // Current display data based on active tab
  const currentObjects = activeTab === 'vgok' ? vgokObjects : ofObjects;
  // Use surface geometries (all geometries on the map) instead of just object geometries
  const currentGeometries = activeTab === 'vgok' ? vgokSurfaceGeometries : ofSurfaceGeometries;
  const currentSurface = activeTab === 'vgok' ? defaultSurface : ofSurface;
  const currentMetrics = activeTab === 'vgok' ? metrics : ofMetrics;

  const selectedObject = useMemo(
    () => findObject(rootObjects, selectedObjectId ?? ''),
    [rootObjects, selectedObjectId],
  );

  const handleSelectObject = (objectId: string) => {
    setSelectedObject(objectId);
    navigate(`/tasks?parentId=${objectId}`);
  };

  const handleOpen = (objectId: string) => {
    navigate(`/tasks?parentId=${objectId}`);
  };

  const handleDeletion = async (objectId: string) => {
    if (window.confirm('Вы уверены, что хотите удалить этот объект?')) {
      await deleteObject(objectId);
    }
  };

  const handleTabChange = (tab: DashboardTab) => {
    if (tab === 'of' && !isOfConfigured) {
      return; // Don't switch if OF is not configured
    }
    setActiveTab(tab);
  };

  return (
    <div className="dashboard-layout-v2">
      <div className="dashboard-header-row">
        <h1 className="dashboard-header__title">Статус проведения работ</h1>
        <div className="current-date">
          <span className="current-date__value">
            {new Intl.DateTimeFormat('ru-RU', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            }).format(new Date())}
          </span>
          <svg 
            width="20" 
            height="20" 
            viewBox="0 0 24 24" 
            fill="none" 
            xmlns="http://www.w3.org/2000/svg" 
            className="current-date__icon"
            style={{ display: 'block', minWidth: '20px' }}
          >
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <line x1="16" y1="2" x2="16" y2="6" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <line x1="8" y1="2" x2="8" y2="6" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <line x1="3" y1="10" x2="21" y2="10" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
      </div>
      
      <div className="dashboard-map card">
        <div className="dashboard-tabs">
          <button 
            className={`dashboard-tab ${activeTab === 'vgok' ? 'dashboard-tab--active' : ''}`}
            onClick={() => handleTabChange('vgok')}
          >
            ВГОК
          </button>
          <button 
            className={`dashboard-tab ${activeTab === 'of' ? 'dashboard-tab--active' : ''} ${!isOfConfigured ? 'dashboard-tab--disabled' : ''}`}
            onClick={() => handleTabChange('of')}
            disabled={!isOfConfigured}
            title={!isOfConfigured ? 'Настройте объект ОФ в админ-панели' : undefined}
          >
            ОФ
          </button>
        </div>
        <div className="dashboard-map__content">
          {ofLoading && activeTab === 'of' ? (
            <div className="dashboard-map__loading">
              <div className="spinner" />
              <p>Загрузка данных ОФ...</p>
            </div>
          ) : (
            <MapCanvas
              surface={currentSurface}
              objects={currentObjects}
              geometries={currentGeometries}
              onSelectObject={handleSelectObject}
              showAllGeometries={true}
            />
          )}
          {activeTab === 'vgok' && defaultSurface?.attributes?.countdownTargetDate && (
            <div className="dashboard-map__countdown">
              <CountdownPanel
                targetDate={defaultSurface.attributes.countdownTargetDate}
                label={defaultSurface.attributes.countdownLabel || 'До запуска'}
              />
            </div>
          )}
          {activeTab === 'of' && defaultSurface?.attributes?.ofCountdownTargetDate && (
            <div className="dashboard-map__countdown">
              <CountdownPanel
                targetDate={defaultSurface.attributes.ofCountdownTargetDate}
                label={defaultSurface.attributes.ofCountdownLabel || 'До запуска'}
              />
            </div>
          )}
        </div>
      </div>

      <div className="objects-grid-v2">
        {currentObjects.map((object) => (
          <ObjectCard
            key={object.id}
            object={object}
            onOpen={handleOpen}
            onRequestDeletion={handleDeletion}
          />
        ))}
        {currentObjects.length === 0 && !ofLoading && (
          <div className="empty-state">
            {activeTab === 'of' 
              ? 'Нет объектов в составе ОФ'
              : 'Нет объектов для отображения'
            }
          </div>
        )}
      </div>

      <aside className="dashboard-metrics">
        <div className="metrics-panel-v2">
          <div className="metrics-panel__stats">
            <RadialStat
              label="С соблюдением сроков"
              value={currentMetrics?.onSchedule ?? 0}
              total={currentMetrics?.total ?? 0}
              color="#E86C3A"
            />
            <RadialStat
              label="Начато строительство"
              value={currentMetrics?.constructionStarted ?? 0}
              total={currentMetrics?.total ?? 0}
              color="#E86C3A"
            />
            <RadialStat
              label="На стадии строительства"
              value={currentMetrics?.underConstruction ?? 0}
              total={currentMetrics?.total ?? 0}
              color="#E86C3A"
            />
            <RadialStat
              label="Объектов завершено (по КС-14)"
              value={currentMetrics?.completed ?? 0}
              total={currentMetrics?.total ?? 0}
              color="#F4A261"
            />
          </div>
        </div>
      </aside>
    </div>
  );
};

// Collect objects of specific levels and their geometries
function collectObjectsByLevels(
  roots: ProjectObject[],
  targetLevels: number[],
  surfaceId?: string,
): { allObjects: ProjectObject[]; geometries: ObjectGeometry[] } {
  const allObjects: ProjectObject[] = [];
  const geometries: ObjectGeometry[] = [];

  const traverse = (node: ProjectObject) => {
    // Level in the model is 0-indexed, but user sees 1-indexed
    // So level 1 in model = level 1 for user
    if (targetLevels.includes(node.level)) {
      allObjects.push(node);
      (node.geometries ?? []).forEach((shape) => {
        if (!surfaceId || shape.surfaceId === surfaceId) {
          geometries.push(shape);
        }
      });
    }
    // Continue traversing children to find objects at target levels
    node.children?.forEach(traverse);
  };

  roots.forEach(traverse);
  return { allObjects, geometries };
}

function findObject(tree: ProjectObject[], objectId: string): ProjectObject | undefined {
  for (const node of tree) {
    if (node.id === objectId) {
      return node;
    }
    const found = node.children ? findObject(node.children, objectId) : undefined;
    if (found) {
      return found;
    }
  }
  return undefined;
}
