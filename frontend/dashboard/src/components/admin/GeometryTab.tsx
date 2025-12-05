import { useState, useRef, MouseEvent, useEffect } from 'react';

import { useDashboardStore } from '../../store/dashboardStore';
import type { ProjectObject, ObjectGeometry } from '../../types/domain';
import { getSurfaceGeometries, saveObjectGeometries, getObjectGeometries, fetchObjectsTree, type GeometryPayload } from '../../services/api';

type DrawMode = 'point' | 'rect' | 'polygon' | 'number';

// Предустановленные цвета
const PRESET_COLORS = [
  '#FF6B35', // Оранжевый (по умолчанию)
  '#4CAF50', // Зеленый
  '#2196F3', // Синий
  '#F44336', // Красный
  '#9C27B0', // Фиолетовый
  '#FFC107', // Желтый
  '#00BCD4', // Голубой
  '#8E9AAF', // Серый
];

export const GeometryTab = () => {
  const { surfaces, loadOverview, loadSurfaces } = useDashboardStore((state) => ({
    surfaces: state.surfaces,
    loadOverview: state.loadOverview,
    loadSurfaces: state.loadSurfaces,
  }));

  // Local state for objects (loads levels 1-3 for geometry editing)
  const [localObjects, setLocalObjects] = useState<ProjectObject[]>([]);
  const [objectsLoading, setObjectsLoading] = useState(true);

  const [selectedObjectId, setSelectedObjectId] = useState<string>('');
  const [drawMode, setDrawMode] = useState<DrawMode>('point');
  const [isDrawing, setIsDrawing] = useState(false);
  const [tempPoints, setTempPoints] = useState<number[][]>([]);
  const [geometries, setGeometries] = useState<ObjectGeometry[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currentColor, setCurrentColor] = useState<string>(PRESET_COLORS[0]);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [highlightedGeometryId, setHighlightedGeometryId] = useState<string | null>(null);
  
  // Filter states
  const [selectedSurfaceId, setSelectedSurfaceId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedLevels, setSelectedLevels] = useState<number[]>([]);
  
  // All geometries for current surface (overview mode)
  const [allSurfaceGeometries, setAllSurfaceGeometries] = useState<ObjectGeometry[]>([]);
  const [expandedObjects, setExpandedObjects] = useState<Set<string>>(new Set());
  
  const svgRef = useRef<SVGSVGElement>(null);

  // Load objects for geometry editing (levels 1-3)
  useEffect(() => {
    async function loadObjects() {
      setObjectsLoading(true);
      try {
        const objects = await fetchObjectsTree([1, 2, 3]);
        setLocalObjects(objects);
      } catch (error) {
        console.error('Failed to load objects for geometry:', error);
      } finally {
        setObjectsLoading(false);
      }
    }
    loadObjects();
  }, []);

  // Load surfaces if not loaded
  useEffect(() => {
    loadSurfaces();
  }, [loadSurfaces]);

  const allObjects = collectAllObjects(localObjects);
  
  // Set default surface when surfaces load
  useEffect(() => {
    if (surfaces.length > 0 && !selectedSurfaceId) {
      const defaultSurface = surfaces.find(s => s.attributes?.isDefaultDashboard === true) || surfaces[0];
      setSelectedSurfaceId(defaultSurface.id);
    }
  }, [surfaces, selectedSurfaceId]);
  
  // Load all geometries for current surface (overview mode)
  useEffect(() => {
    async function loadAllGeometries() {
      if (!selectedSurfaceId || selectedObjectId) return;
      
      setLoading(true);
      try {
        const allGeoms = await getSurfaceGeometries(selectedSurfaceId);
        setAllSurfaceGeometries(allGeoms);
      } catch (error) {
        console.error('Failed to load geometries:', error);
      } finally {
        setLoading(false);
      }
    }
    
    loadAllGeometries();
  }, [selectedSurfaceId, selectedObjectId]);
  
  // Filter objects based on search and level filters
  const filteredObjects = allObjects.filter((obj) => {
    const matchesSearch = obj.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesLevel = selectedLevels.length === 0 || selectedLevels.includes(obj.level);
    return matchesSearch && matchesLevel;
  });
  
  // Get objects with geometries (for tree view)
  const objectsWithGeometries = filteredObjects.filter(obj => {
    return allSurfaceGeometries.some(g => g.objectId === obj.id);
  });
  
  // Get objects WITHOUT geometries (for adding new)
  const objectsWithoutGeometries = filteredObjects.filter(obj => {
    return !allSurfaceGeometries.some(g => g.objectId === obj.id);
  });
  
  const selectedObject = allObjects.find((obj) => obj.id === selectedObjectId);
  const currentSurface = surfaces.find((s) => s.id === selectedSurfaceId);
  
  const handleToggleLevel = (level: number) => {
    setSelectedLevels((prev) =>
      prev.includes(level) ? prev.filter((l) => l !== level) : [...prev, level]
    );
  };
  
  const handleToggleObject = (objectId: string) => {
    setExpandedObjects(prev => {
      const next = new Set(prev);
      if (next.has(objectId)) {
        next.delete(objectId);
      } else {
        next.add(objectId);
      }
      return next;
    });
  };
  
  const handleSelectObjectForEditing = (objectId: string) => {
    setSelectedObjectId(objectId);
    setTempPoints([]);
    setIsDrawing(false);
  };
  
  const handleBackToOverview = () => {
    setSelectedObjectId('');
    setGeometries([]);
    setTempPoints([]);
    setIsDrawing(false);
  };

  // Load geometries when object is selected for editing
  useEffect(() => {
    async function loadGeometries() {
      if (!selectedObjectId || !currentSurface) return;
      
      setLoading(true);
      try {
        const loadedGeometries = await getObjectGeometries(selectedObjectId);
        // Filter by current surface
        const surfaceGeoms = loadedGeometries.filter(g => g.surfaceId === selectedSurfaceId);
        setGeometries(surfaceGeoms);
      } catch (error) {
        console.error('Failed to load geometries:', error);
        setGeometries([]);
      } finally {
        setLoading(false);
      }
    }
    
    if (selectedObjectId) {
      loadGeometries();
    }
  }, [selectedObjectId, currentSurface, selectedSurfaceId]);

  const handleSvgClick = (event: MouseEvent<SVGSVGElement>) => {
    // Only allow drawing when an object is selected
    if (!selectedObjectId || !currentSurface) return;

    const svg = svgRef.current;
    if (!svg) return;

    const rect = svg.getBoundingClientRect();
    const viewBox = svg.viewBox.baseVal;
    const scaleX = viewBox.width / rect.width;
    const scaleY = viewBox.height / rect.height;

    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;

    if (drawMode === 'point') {
      // Create point immediately
      const newGeometry: ObjectGeometry = {
        id: `temp-${Date.now()}`,
        objectId: selectedObjectId,
        surfaceId: currentSurface.id,
        geometry: {
          type: 'point',
          coordinates: [Math.round(x), Math.round(y)],
        },
        hotspotMetadata: { color: currentColor },
        displayOrder: geometries.length,
      };
      setGeometries([...geometries, newGeometry]);
    } else if (drawMode === 'number') {
      // Create number marker with displayNumber saved in metadata
      const newGeometry: ObjectGeometry = {
        id: `temp-${Date.now()}`,
        objectId: selectedObjectId,
        surfaceId: currentSurface.id,
        geometry: {
          type: 'point',
          coordinates: [Math.round(x), Math.round(y)],
        },
        hotspotMetadata: { 
          isMainMarker: true,
          displayNumber: selectedObject?.displayNumber || null,
        },
        displayOrder: geometries.length,
      };
      setGeometries([...geometries, newGeometry]);
    } else if (drawMode === 'rect') {
      if (!isDrawing) {
        setTempPoints([[Math.round(x), Math.round(y)]]);
        setIsDrawing(true);
      } else {
        const [x1, y1] = tempPoints[0];
        const width = Math.round(x) - x1;
        const height = Math.round(y) - y1;
        
        const newGeometry: ObjectGeometry = {
          id: `temp-${Date.now()}`,
          objectId: selectedObjectId,
          surfaceId: currentSurface.id,
          geometry: {
            type: 'rect',
            coordinates: [[x1, y1], [width, height]],
          },
          hotspotMetadata: { color: currentColor },
          displayOrder: geometries.length,
        };
        setGeometries([...geometries, newGeometry]);
        setTempPoints([]);
        setIsDrawing(false);
      }
    } else if (drawMode === 'polygon') {
      if (!isDrawing) {
        setIsDrawing(true);
        setTempPoints([[Math.round(x), Math.round(y)]]);
      } else {
        setTempPoints([...tempPoints, [Math.round(x), Math.round(y)]]);
      }
    }
  };

  const handleCompletePolygon = () => {
    if (tempPoints.length < 3 || !currentSurface) {
      alert('Полигон должен иметь минимум 3 точки');
      return;
    }

    const newGeometry: ObjectGeometry = {
      id: `temp-${Date.now()}`,
      objectId: selectedObjectId!,
      surfaceId: currentSurface.id,
      geometry: {
        type: 'polygon',
        coordinates: tempPoints,
      },
      hotspotMetadata: { color: currentColor },
      displayOrder: geometries.length,
    };
    setGeometries([...geometries, newGeometry]);
    setTempPoints([]);
    setIsDrawing(false);
  };

  const handleCancelDrawing = () => {
    setTempPoints([]);
    setIsDrawing(false);
  };

  const handleDeleteGeometry = (id: string | undefined) => {
    setGeometries(geometries.filter((g) => g.id !== id));
  };

  const handleSave = async () => {
    if (!selectedObjectId || !currentSurface) return;

    setSaving(true);
    try {
      const payload: GeometryPayload[] = geometries.map((geom) => ({
        object_id: geom.objectId,
        surface_id: geom.surfaceId,
        geometry: geom.geometry,
        hotspot_metadata: geom.hotspotMetadata,
        display_order: geom.displayOrder,
      }));

      // Pass surfaceId to handle deletion when payload is empty
      await saveObjectGeometries(selectedObjectId, payload, currentSurface.id);
      await loadOverview();
      alert('Геометрия сохранена успешно!');
      handleBackToOverview(); // Return to overview after saving
    } catch (error) {
      console.error('Failed to save geometry:', error);
      alert('Ошибка при сохранении геометрии');
    } finally {
      setSaving(false);
    }
  };

  const width = currentSurface?.width ?? 1600;
  const height = currentSurface?.height ?? 900;

  // Get geometries to display on map
  const displayGeometries = selectedObjectId ? geometries : allSurfaceGeometries;
  const displayObjects = selectedObjectId 
    ? (selectedObject ? [selectedObject] : [])
    : objectsWithGeometries;

  return (
    <div className="geometry-tab">
      <div className="geometry-tab__header">
        <h2>Редактор геометрии</h2>
        
        {/* Filters panel */}
        <div className="geometry-filters">
          <div className="geometry-filters__row">
            <div className="geometry-filters__item">
              <label>Карта:</label>
              <select
                value={selectedSurfaceId}
                onChange={(e) => {
                  setSelectedSurfaceId(e.target.value);
                  setSelectedObjectId(''); // Reset selection when changing map
                }}
                className="form-select"
              >
                {surfaces.map((surface) => (
                  <option key={surface.id} value={surface.id}>
                    {surface.name}
                  </option>
                ))}
              </select>
            </div>
            
            {!selectedObjectId && (
              <>
                <div className="geometry-filters__item geometry-filters__item--grow">
                  <label>Поиск объектов:</label>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Введите название объекта..."
                    className="form-input"
                  />
                </div>
                
                <div className="geometry-filters__item">
                  <label>Фильтр по уровню:</label>
                  <div className="level-filters">
                    {[1, 2, 3].map((level) => (
                      <button
                        key={level}
                        type="button"
                        className={`level-filter-btn ${selectedLevels.includes(level) ? 'level-filter-btn--active' : ''}`}
                        onClick={() => handleToggleLevel(level)}
                      >
                        Уровень {level}
                      </button>
                    ))}
                    {selectedLevels.length > 0 && (
                      <button
                        type="button"
                        className="level-filter-btn level-filter-btn--clear"
                        onClick={() => setSelectedLevels([])}
                      >
                        Сбросить
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
        
        {selectedObjectId && (
          <div className="geometry-tab__selected-info">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleBackToOverview}
            >
              ← Назад к обзору
            </button>
            <span className="geometry-tab__selected-name">
              Редактирование: <strong>{selectedObject?.name}</strong>
            </span>
          </div>
        )}
      </div>

      {currentSurface ? (
        loading ? (
          <div className="empty-state" style={{ padding: '60px 20px' }}>
            <p>Загрузка геометрии...</p>
          </div>
        ) : (
          <div className="geometry-tab__content">
            <div className="geometry-editor">
              {/* Drawing toolbar - only show when object is selected */}
              {selectedObjectId && (
                <div className="geometry-toolbar">
                  <div className="toolbar-group">
                    <label>Режим рисования:</label>
                    <button
                      type="button"
                      className={`toolbar-btn ${drawMode === 'number' ? 'toolbar-btn--active' : ''}`}
                      onClick={() => { setDrawMode('number'); handleCancelDrawing(); }}
                      title="Установить серый кружок с номером объекта"
                    >
                      Номер
                    </button>
                    <button
                      type="button"
                      className={`toolbar-btn ${drawMode === 'point' ? 'toolbar-btn--active' : ''}`}
                      onClick={() => { setDrawMode('point'); handleCancelDrawing(); }}
                    >
                      Точка
                    </button>
                    <button
                      type="button"
                      className={`toolbar-btn ${drawMode === 'rect' ? 'toolbar-btn--active' : ''}`}
                      onClick={() => { setDrawMode('rect'); handleCancelDrawing(); }}
                    >
                      Прямоугольник
                    </button>
                    <button
                      type="button"
                      className={`toolbar-btn ${drawMode === 'polygon' ? 'toolbar-btn--active' : ''}`}
                      onClick={() => { setDrawMode('polygon'); handleCancelDrawing(); }}
                    >
                      Полигон
                    </button>
                  </div>

                  {drawMode !== 'number' && (
                    <div className="toolbar-group">
                      <label>Цвет:</label>
                      <div className="color-picker-wrapper">
                        <button
                          type="button"
                          className="color-picker-btn"
                          style={{ backgroundColor: currentColor }}
                          onClick={() => setShowColorPicker(!showColorPicker)}
                          title="Выбрать цвет"
                        />
                        {showColorPicker && (
                          <div className="color-picker-dropdown">
                            {PRESET_COLORS.map((color) => (
                              <button
                                key={color}
                                type="button"
                                className={`color-option ${color === currentColor ? 'color-option--active' : ''}`}
                                style={{ backgroundColor: color }}
                                onClick={() => {
                                  setCurrentColor(color);
                                  setShowColorPicker(false);
                                }}
                                title={color}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {isDrawing && drawMode === 'polygon' && (
                    <div className="toolbar-group">
                      <button type="button" className="btn btn--primary" onClick={handleCompletePolygon}>
                        Завершить полигон ({tempPoints.length} точек)
                      </button>
                      <button type="button" className="btn btn--secondary" onClick={handleCancelDrawing}>
                        Отменить
                      </button>
                    </div>
                  )}

                  {isDrawing && drawMode === 'rect' && (
                    <div className="toolbar-group">
                      <span className="toolbar-hint">Кликните второй раз для завершения прямоугольника</span>
                      <button type="button" className="btn btn--secondary" onClick={handleCancelDrawing}>
                        Отменить
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="geometry-canvas">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${width} ${height}`}
                  onClick={selectedObjectId ? handleSvgClick : undefined}
                  style={{ 
                    width: '100%', 
                    height: '100%', 
                    cursor: selectedObjectId ? 'crosshair' : 'default', 
                    border: '1px solid #ddd' 
                  }}
                >
                  <image href={currentSurface.assetUri} width={width} height={height} />
                  
                  {/* Display geometries */}
                  {displayGeometries.map((geometry) => {
                    const obj = allObjects.find(o => o.id === geometry.objectId);
                    return renderGeometry(geometry, highlightedGeometryId === geometry.id, obj);
                  })}

                  {/* Temporary drawing (only in edit mode) */}
                  {selectedObjectId && isDrawing && tempPoints.length > 0 && (
                    <>
                      {drawMode === 'rect' && tempPoints.length === 1 && (
                        <circle cx={tempPoints[0][0]} cy={tempPoints[0][1]} r={4} fill={currentColor} />
                      )}
                      {drawMode === 'polygon' && (
                        <>
                          {tempPoints.map((point, idx) => (
                            <circle key={idx} cx={point[0]} cy={point[1]} r={4} fill={currentColor} />
                          ))}
                          {tempPoints.length > 1 && (
                            <polyline
                              points={tempPoints.map((p) => `${p[0]},${p[1]}`).join(' ')}
                              fill="none"
                              stroke={currentColor}
                              strokeWidth={2}
                              strokeDasharray="5,5"
                            />
                          )}
                        </>
                      )}
                    </>
                  )}
                </svg>
              </div>
            </div>

            {/* Right panel - Overview or Edit mode */}
            <div className="geometry-list card">
              {selectedObjectId ? (
                // Edit mode - show geometries for selected object
                <>
                  <h3>Фигуры объекта ({geometries.length})</h3>
                  <div className="geometry-items">
                    {geometries.map((geometry) => {
                      const color = (geometry.hotspotMetadata?.color as string) || '#8E9AAF';
                      const isHighlighted = highlightedGeometryId === geometry.id;
                      const isMainMarker = geometry.hotspotMetadata?.isMainMarker === true;
                      const displayType = isMainMarker ? 'Номер' : getGeometryLabel(geometry.geometry.type);
                      
                      return (
                        <div
                          key={geometry.id}
                          className={`geometry-item ${isHighlighted ? 'geometry-item--highlighted' : ''} ${isMainMarker ? 'geometry-item--main-marker' : ''}`}
                          onClick={() => setHighlightedGeometryId(isHighlighted ? null : (geometry.id || null))}
                          style={{ cursor: 'pointer' }}
                        >
                          <div className="geometry-item__color" style={{ backgroundColor: color }} title={color} />
                          <div className="geometry-item__info">
                            <span className="geometry-item__type">{displayType}</span>
                            <span className="geometry-item__coords">
                              {formatCoordinates(geometry.geometry)}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="geometry-item__delete"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteGeometry(geometry.id);
                            }}
                          >
                            Удалить
                          </button>
                        </div>
                      );
                    })}
                    {geometries.length === 0 && (
                      <p className="empty-state">Нет фигур на карте</p>
                    )}
                  </div>

                  <div className="geometry-actions">
                    <button type="button" className="btn btn--primary" onClick={handleSave} disabled={saving}>
                      {saving ? 'Сохранение...' : 'Сохранить геометрию'}
                    </button>
                  </div>
                </>
              ) : (
                // Overview mode - show tree of objects with geometries
                <>
                  <h3>Объекты с геометрией ({objectsWithGeometries.length})</h3>
                  <div className="geometry-tree">
                    {objectsWithGeometries.length === 0 && objectsWithoutGeometries.length === 0 ? (
                      <p className="empty-state">
                        {searchQuery || selectedLevels.length > 0 
                          ? 'Нет объектов, соответствующих фильтрам'
                          : 'Нет объектов для отображения'}
                      </p>
                    ) : (
                      <>
                        {/* Section 1: Objects with Geometries */}
                        {objectsWithGeometries.length > 0 && (
                          <div className="geometry-tree__section">
                            <h4>Объекты с геометрией ({objectsWithGeometries.length})</h4>
                            {objectsWithGeometries.map((obj) => {
                              const objGeoms = allSurfaceGeometries.filter(g => g.objectId === obj.id);
                              const isExpanded = expandedObjects.has(obj.id);
                              
                              return (
                                <div key={obj.id} className="geometry-tree__item">
                                  <div className="geometry-tree__header">
                                    <button
                                      type="button"
                                      className="geometry-tree__toggle"
                                      onClick={() => handleToggleObject(obj.id)}
                                    >
                                      {isExpanded ? '▼' : '▶'}
                                    </button>
                                    <span 
                                      className="geometry-tree__name"
                                      style={{ paddingLeft: `${obj.level * 12}px` }}
                                    >
                                      {obj.name}
                                    </span>
                                    <span className="geometry-tree__count">
                                      {objGeoms.length} фигур
                                    </span>
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-secondary"
                                      onClick={() => handleSelectObjectForEditing(obj.id)}
                                    >
                                      Редактировать
                                    </button>
                                  </div>
                                  
                                  {isExpanded && (
                                    <div className="geometry-tree__geometries">
                                      {objGeoms.map((geom) => {
                                        const color = (geom.hotspotMetadata?.color as string) || '#8E9AAF';
                                        const isMainMarker = geom.hotspotMetadata?.isMainMarker === true;
                                        const displayType = isMainMarker ? 'Номер' : getGeometryLabel(geom.geometry.type);
                                        
                                        return (
                                          <div
                                            key={geom.id}
                                            className="geometry-tree__geom-item"
                                            onMouseEnter={() => setHighlightedGeometryId(geom.id || null)}
                                            onMouseLeave={() => setHighlightedGeometryId(null)}
                                          >
                                            <div 
                                              className="geometry-item__color" 
                                              style={{ backgroundColor: color }} 
                                              title={color}
                                            />
                                            <span className="geometry-item__type">{displayType}</span>
                                            <span className="geometry-item__coords">
                                              {formatCoordinates(geom.geometry)}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Section 2: Add Geometry (Objects without geometries) */}
                        {objectsWithoutGeometries.length > 0 && (
                          <div className="geometry-tree__section" style={{ marginTop: '24px' }}>
                            <h4>Добавить геометрию ({objectsWithoutGeometries.length})</h4>
                            <div className="geometry-add-list">
                              {objectsWithoutGeometries.map((obj) => (
                                <div key={obj.id} className="geometry-tree__item geometry-tree__item--simple">
                                  <div className="geometry-tree__header">
                                    <span 
                                      className="geometry-tree__name"
                                      style={{ paddingLeft: `${obj.level * 12}px` }}
                                    >
                                      {obj.name}
                                    </span>
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-primary"
                                      onClick={() => handleSelectObjectForEditing(obj.id)}
                                    >
                                      + Добавить
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )
      ) : (
        <div className="empty-state" style={{ padding: '60px 20px' }}>
          <p>Выберите карту для просмотра геометрии</p>
        </div>
      )}
    </div>
  );
};

function collectAllObjects(roots: ProjectObject[]): ProjectObject[] {
  const allObjects: ProjectObject[] = [];
  const traverse = (node: ProjectObject) => {
    allObjects.push(node);
    node.children?.forEach(traverse);
  };
  roots.forEach(traverse);
  return allObjects;
}

function renderGeometry(geometry: ObjectGeometry, isHighlighted: boolean = false, object?: ProjectObject) {
  const { type, coordinates } = geometry.geometry;
  const isMainMarker = geometry.hotspotMetadata?.isMainMarker === true;
  
  if (isMainMarker && type === 'point') {
    const [x, y] = coordinates as number[];
    const displayNumber = object?.displayNumber;
    const radius = 25;
    
    return (
      <g key={geometry.id} transform={`translate(${x}, ${y})`}>
        <circle
          r={radius}
          fill="#8E9AAF"
          opacity={isHighlighted ? 1 : 0.9}
          stroke={isHighlighted ? '#FFC107' : 'none'}
          strokeWidth={isHighlighted ? 3 : 0}
        />
        {displayNumber && (
          <text
            y="6"
            textAnchor="middle"
            fill="white"
            fontSize="18"
            fontWeight="700"
          >
            {displayNumber}
          </text>
        )}
        {isHighlighted && (
          <circle r={radius + 5} fill="none" stroke="#FFC107" strokeWidth={2} opacity={0.5}>
            <animate attributeName="r" from={radius + 5} to={radius + 10} dur="1s" repeatCount="indefinite" />
            <animate attributeName="opacity" from="0.5" to="0" dur="1s" repeatCount="indefinite" />
          </circle>
        )}
      </g>
    );
  }
  
  const color = (geometry.hotspotMetadata?.color as string) || '#FF6B35';
  const opacity = isHighlighted ? 0.7 : 0.3;
  const strokeWidth = isHighlighted ? 4 : 2;

  if (type === 'point') {
    const [x, y] = coordinates as number[];
    return (
      <g key={geometry.id}>
        <circle cx={x} cy={y} r={isHighlighted ? 12 : 8} fill={color} opacity={opacity} />
        {isHighlighted && (
          <circle cx={x} cy={y} r={16} fill="none" stroke={color} strokeWidth={2} opacity={0.5}>
            <animate attributeName="r" from="16" to="20" dur="1s" repeatCount="indefinite" />
            <animate attributeName="opacity" from="0.5" to="0" dur="1s" repeatCount="indefinite" />
          </circle>
        )}
      </g>
    );
  }

  if (type === 'rect') {
    const [[x, y], [w, h]] = coordinates as number[][];
    return (
      <rect
        key={geometry.id}
        x={x}
        y={y}
        width={w}
        height={h}
        fill={color}
        opacity={opacity}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    );
  }

  if (type === 'polygon') {
    const points = (coordinates as number[][]).map(([x, y]) => `${x},${y}`).join(' ');
    return (
      <polygon
        key={geometry.id}
        points={points}
        fill={color}
        opacity={opacity}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    );
  }

  return null;
}

function getGeometryLabel(type: string): string {
  const labels: Record<string, string> = {
    point: 'Точка',
    rect: 'Прямоугольник',
    polygon: 'Полигон',
  };
  return labels[type] || type;
}

function formatCoordinates(geometry: { type: string; coordinates: any }): string {
  if (geometry.type === 'point') {
    const [x, y] = geometry.coordinates;
    return `(${x}, ${y})`;
  }
  if (geometry.type === 'rect') {
    const [[x, y], [w, h]] = geometry.coordinates;
    return `(${x}, ${y}) ${w}×${h}`;
  }
  if (geometry.type === 'polygon') {
    return `${geometry.coordinates.length} точек`;
  }
  return '';
}
