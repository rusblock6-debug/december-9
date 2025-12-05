import { useMemo } from 'react';

import type { DashboardSurface, ObjectGeometry, ObjectStatus, ProjectObject } from '../types/domain';

const STATUS_COLORS: Record<ObjectStatus, string> = {
  completed: '#9AA0A6',           // Серый - Завершено
  in_progress: '#4CAF50',         // Зелёный - В работе
  not_started: '#FFC107',         // Жёлтый - Не начато
  insufficient_data: '#FF9800',   // Оранжевый - Недостаточно данных
};

// Deviation overrides the status color when is_deviation flag is true
const DEVIATION_COLOR = '#F44336';  // Красный - Отклонение

interface MapCanvasProps {
  surface?: DashboardSurface;
  objects: ProjectObject[];
  geometries: ObjectGeometry[];
  onSelectObject?: (objectId: string) => void;
  showAllGeometries?: boolean; // Показывать все геометрии (для детальной страницы) или только главные маркеры (для главной)
}

export const MapCanvas = ({ surface, objects, geometries, onSelectObject, showAllGeometries = false }: MapCanvasProps) => {
  const width = surface?.width ?? 1600;
  const height = surface?.height ?? 900;

  // Group geometries by object ID
  const geometryByObject = useMemo(() => {
    const map = new Map<string, ObjectGeometry[]>();
    geometries.forEach((geometry) => {
      const list = map.get(geometry.objectId) ?? [];
      list.push(geometry);
      map.set(geometry.objectId, list);
    });
    return map;
  }, [geometries]);

  // Create a map of objects by ID for quick lookup
  const objectsById = useMemo(() => {
    const map = new Map<string, ProjectObject>();
    objects.forEach((obj) => map.set(obj.id, obj));
    return map;
  }, [objects]);

  // Get all unique object IDs from geometries
  const objectIdsWithGeometries = useMemo(() => {
    return Array.from(geometryByObject.keys());
  }, [geometryByObject]);

  if (!surface) {
    return (
      <div className="card" style={{ minHeight: 420, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: '#666' }}>
          Карта не загружена. Выберите схему или загрузите изображение в настройках.
        </span>
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', border: 'none' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '100%' }}>
        <image href={surface.assetUri} width={width} height={height} preserveAspectRatio="xMidYMid meet" />
        {objectIdsWithGeometries.map((objectId) => {
          const shapes = geometryByObject.get(objectId);
          if (!shapes?.length) {
            return null;
          }
          
          // Try to find the object in our objects list, or use a fallback
          const object = objectsById.get(objectId);
          const status = object?.status ?? 'in_progress';
          const displayNumber = object?.displayNumber ?? shapes[0]?.hotspotMetadata?.displayNumber;
          
          let shapesToRender: ObjectGeometry[];
          
          if (showAllGeometries) {
            // На детальной странице показываем ВСЕ геометрии
            shapesToRender = shapes;
          } else {
            // На главном дашборде показываем только главные маркеры (серые кружки с номерами)
            const mainMarkers = shapes.filter(
              (shape) => shape.geometry.type === 'point' && shape.hotspotMetadata?.isMainMarker === true
            );
            // Если главных маркеров нет, показываем первую геометрию
            shapesToRender = mainMarkers.length > 0 ? mainMarkers : [shapes[0]];
          }
          
          return (
            <g
              key={objectId}
              onClick={() => onSelectObject?.(objectId)}
              style={{ cursor: 'pointer' }}
            >
              {shapesToRender.map((shape, idx) => (
                <g key={`${objectId}-${idx}`}>
                  {renderShape(shape, status, { displayNumber } as ProjectObject, showAllGeometries)}
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

function renderShape(geometry: ObjectGeometry, status: ObjectStatus, object: ProjectObject, showAllGeometries: boolean) {
  const { type, coordinates } = geometry.geometry;
  const isMainMarker = geometry.hotspotMetadata?.isMainMarker === true;
  const color = (geometry.hotspotMetadata?.color as string | undefined) ?? STATUS_COLORS[status] ?? '#4CAF50';

  // Если это главный маркер или мы на главной странице (не showAllGeometries), показываем серый кружок с номером
  if (isMainMarker || !showAllGeometries) {
    let x = 0;
    let y = 0;

    // Calculate center position
    if (type === 'point') {
      [x, y] = coordinates as number[];
    } else if (type === 'rect') {
      const [[rectX, rectY], [w, h]] = coordinates as number[][];
      x = rectX + w / 2;
      y = rectY + h / 2;
    } else if (type === 'polygon') {
      const pts = coordinates as number[][];
      const sum = pts.reduce(
        (acc, [px, py]) => [acc[0] + px, acc[1] + py],
        [0, 0]
      );
      x = sum[0] / pts.length;
      y = sum[1] / pts.length;
    }

    // Get displayNumber from object or from geometry's hotspotMetadata
    const displayNumber = object?.displayNumber ?? geometry.hotspotMetadata?.displayNumber;
    const circleSize = 70; // Увеличили с 50 до 70
    const radius = circleSize / 2;

    // Серый кружок с номером
    return (
      <g key={`${geometry.id}-circle`} transform={`translate(${x}, ${y})`}>
        <circle
          r={radius}
          fill="#8E9AAF"
          opacity={0.9}
        />
        {displayNumber && (
          <text
            y="8"
            textAnchor="middle"
            fill="white"
            fontSize="28"
            fontWeight="700"
          >
            {displayNumber}
          </text>
        )}
      </g>
    );
  }

  // На детальной странице показываем геометрии как они есть (цветные)
  if (type === 'point') {
    const [x, y] = coordinates as number[];
    return (
      <circle
        key={geometry.id}
        cx={x}
        cy={y}
        r={8}
        fill={color}
        stroke="#fff"
        strokeWidth={2}
        opacity={0.9}
      />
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
        stroke="#fff"
        strokeWidth={2}
        opacity={0.7}
      />
    );
  }

  if (type === 'polygon') {
    const pts = coordinates as number[][];
    const pointsStr = pts.map(([px, py]) => `${px},${py}`).join(' ');
    return (
      <polygon
        key={geometry.id}
        points={pointsStr}
        fill={color}
        stroke="#fff"
        strokeWidth={2}
        opacity={0.7}
      />
    );
  }

  return null;
}

