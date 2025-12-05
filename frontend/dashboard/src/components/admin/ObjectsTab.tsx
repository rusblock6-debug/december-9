import { useState, useEffect, useCallback } from 'react';

import { DraggableHierarchyTree } from './DraggableHierarchyTree';
import { ObjectForm } from './ObjectForm';
import { fetchObjectsTree } from '../../services/api';
import type { ProjectObject } from '../../types/domain';

const AVAILABLE_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const DEFAULT_LEVELS = [1, 2]; // Load only first 2 levels by default for performance

export const ObjectsTab = () => {
  const [rootObjects, setRootObjects] = useState<ProjectObject[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLevels, setSelectedLevels] = useState<number[]>(DEFAULT_LEVELS);
  
  const [selectedObjectId, setSelectedObjectId] = useState<string | undefined>();
  const [editingObject, setEditingObject] = useState<ProjectObject | undefined>();
  const [isCreating, setIsCreating] = useState(false);

  const loadObjects = useCallback(async (levels: number[]) => {
    setLoading(true);
    try {
      const objects = await fetchObjectsTree(levels);
      setRootObjects(objects);
    } catch (error) {
      console.error('Failed to load objects tree', error);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load objects on mount and when levels change
  useEffect(() => {
    loadObjects(selectedLevels);
  }, [loadObjects, selectedLevels]);

  const selectedObject = selectedObjectId ? findObject(rootObjects, selectedObjectId) : undefined;

  const handleLevelToggle = (level: number) => {
    setSelectedLevels(prev => {
      if (prev.includes(level)) {
        // Don't allow unchecking all levels
        if (prev.length === 1) return prev;
        return prev.filter(l => l !== level).sort((a, b) => a - b);
      } else {
        return [...prev, level].sort((a, b) => a - b);
      }
    });
  };

  const handleLoadAll = () => {
    setSelectedLevels(AVAILABLE_LEVELS);
  };

  const handleFormClose = () => {
    setIsCreating(false);
    setEditingObject(undefined);
  };

  const handleFormSave = async () => {
    await loadObjects(selectedLevels);
    handleFormClose();
  };

  const handleReorder = async () => {
    await loadObjects(selectedLevels);
  };

  return (
    <div className="objects-tab">
      <div className="objects-tab__header">
        <h2>Управление объектами</h2>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => setIsCreating(true)}
        >
          + Создать объект
        </button>
      </div>

      <div className="objects-tab__filters card" style={{ marginBottom: '1rem', padding: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 500 }}>Уровни:</span>
          {AVAILABLE_LEVELS.map(level => (
            <label key={level} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={selectedLevels.includes(level)}
                onChange={() => handleLevelToggle(level)}
              />
              {level}
            </label>
          ))}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleLoadAll}
            disabled={selectedLevels.length === AVAILABLE_LEVELS.length}
            style={{ marginLeft: 'auto' }}
          >
            Загрузить все
          </button>
        </div>
        {loading && <span style={{ fontSize: '0.875rem', color: '#666', marginLeft: '1rem' }}>Загрузка...</span>}
      </div>

      <div className="objects-tab__content">
        <div className="objects-tab__tree card">
          <DraggableHierarchyTree
            roots={rootObjects}
            selectedId={selectedObjectId}
            onSelect={setSelectedObjectId}
            onReorder={handleReorder}
          />
          {loading && rootObjects.length === 0 && (
            <div className="empty-state">
              <p>Загрузка объектов...</p>
            </div>
          )}
          {!loading && rootObjects.length === 0 && (
            <div className="empty-state">
              <p>Нет объектов. Создайте первый объект.</p>
            </div>
          )}
        </div>

        {selectedObject && (
          <div className="objects-tab__details card">
            <div className="object-details-header">
              <div>
                <h3>{selectedObject.name}</h3>
                <p className="label">Уровень {selectedObject.level}</p>
              </div>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setEditingObject(selectedObject)}
              >
                Редактировать
              </button>
            </div>

            <div className="object-details-grid">
              <div className="detail-item">
                <span className="label">Статус</span>
                <span className="value">{getStatusLabel(selectedObject.status)}</span>
              </div>

              {selectedObject.displayNumber && (
                <div className="detail-item">
                  <span className="label">Номер</span>
                  <span className="value">{selectedObject.displayNumber}</span>
                </div>
              )}

              <div className="detail-item">
                <span className="label">Процент готовности</span>
                <span className="value">{Math.round(selectedObject.completionPercentage)}%</span>
              </div>

              {selectedObject.contractEndDate && (
                <div className="detail-item">
                  <span className="label">Плановая дата по договору</span>
                  <span className="value">
                    {new Date(selectedObject.contractEndDate).toLocaleDateString('ru-RU')}
                  </span>
                </div>
              )}

              {selectedObject.actualEndDate && (
                <div className="detail-item">
                  <span className="label">Плановая дата по факту</span>
                  <span className="value">
                    {new Date(selectedObject.actualEndDate).toLocaleDateString('ru-RU')}
                  </span>
                </div>
              )}

              {selectedObject.leadLagDays !== null && selectedObject.leadLagDays !== undefined && (
                <div className="detail-item">
                  <span className="label">Отставание/опережение</span>
                  <span className="value">{selectedObject.leadLagDays > 0 ? '+' : ''}{selectedObject.leadLagDays} дней</span>
                </div>
              )}

              {selectedObject.blocker && (
                <div className="detail-item detail-item--full">
                  <span className="label">Блокер</span>
                  <span className="value">{selectedObject.blocker}</span>
                </div>
              )}

              {selectedObject.documentationStatus && (
                <div className="detail-item detail-item--full">
                  <span className="label">Статус документации</span>
                  <span className="value">{selectedObject.documentationStatus}</span>
                </div>
              )}

              {selectedObject.children && selectedObject.children.length > 0 && (
                <div className="detail-item detail-item--full">
                  <span className="label">Дочерние объекты</span>
                  <span className="value">{selectedObject.children.length} шт.</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {(isCreating || editingObject) && (
        <ObjectForm
          object={editingObject}
          onClose={handleFormClose}
          onSave={handleFormSave}
        />
      )}
    </div>
  );
};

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

function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    completed: 'Строительство завершено',
    delayed: 'Отклонение от сроков',
    watch: 'На контроле',
    in_progress: 'В работе',
  };
  return labels[status] || status;
}

