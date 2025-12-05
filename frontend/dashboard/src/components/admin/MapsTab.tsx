import { ChangeEvent, FormEvent, KeyboardEvent, useCallback, useEffect, useState } from 'react';

import { uploadMapAsset } from '../../services/api';
import { useDashboardStore } from '../../store/dashboardStore';
import type { DashboardSurface } from '../../types/domain';

const ALLOWED_FILE_TYPES = ['image/svg+xml', 'image/png', 'image/jpeg', 'image/jpg'];
const ALLOWED_FILE_ACCEPT = '.svg,.png,.jpg,.jpeg';

export const MapsTab = () => {
  const { surfaces, updateSurfaceConfig, createSurfaceConfig, deleteSurfaceConfig, loadOverview } = useDashboardStore(
    (state) => ({
      surfaces: state.surfaces,
      updateSurfaceConfig: state.updateSurfaceConfig,
      createSurfaceConfig: state.createSurfaceConfig,
      deleteSurfaceConfig: state.deleteSurfaceConfig,
      loadOverview: state.loadOverview,
    }),
  );

  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState('');
  const [width, setWidth] = useState(1600);
  const [height, setHeight] = useState(900);

  // Select first map on mount or when surfaces change
  useEffect(() => {
    if (surfaces.length > 0 && !selectedMapId) {
      setSelectedMapId(surfaces[0].id);
    }
  }, [surfaces, selectedMapId]);

  // Update form when selected map changes
  useEffect(() => {
    const currentMap = surfaces.find((s) => s.id === selectedMapId);
    if (currentMap) {
      setName(currentMap.name);
      setWidth(currentMap.width ?? 1600);
      setHeight(currentMap.height ?? 900);
    }
  }, [selectedMapId, surfaces]);

  const currentMap = surfaces.find((s) => s.id === selectedMapId);

  const handleSelectMap = (mapId: string) => {
    setSelectedMapId(mapId);
  };

  const handleCreateNewMap = async () => {
    const newMap = await createSurfaceConfig({
      name: 'Новая карта',
      level: 0,
      assetType: 'svg',
      assetUri: '/api/maps/assets/placeholder.svg',
      width: 1600,
      height: 900,
      attributes: surfaces.length === 0 ? { isDefaultDashboard: true } : {},
    });
    setSelectedMapId(newMap.id);
  };

  const handleDeleteMap = async (mapId: string) => {
    if (surfaces.length === 1) {
      alert('Невозможно удалить последнюю карту');
      return;
    }

    if (!window.confirm('Вы уверены, что хотите удалить эту карту? Все связанные геометрии также будут удалены.')) {
      return;
    }

    await deleteSurfaceConfig(mapId);
    
    // Select another map after deletion
    const remainingSurfaces = surfaces.filter((s) => s.id !== mapId);
    if (remainingSurfaces.length > 0) {
      setSelectedMapId(remainingSurfaces[0].id);
    }
  };

  const handleSetDefaultMap = async (mapId: string) => {
    // Update all surfaces: set isDefaultDashboard to true for selected, false for others
    for (const surface of surfaces) {
      const isDefault = surface.id === mapId;
      const currentIsDefault = surface.attributes?.isDefaultDashboard === true;
      
      if (isDefault !== currentIsDefault) {
        await updateSurfaceConfig(surface.id, {
          attributes: {
            ...surface.attributes,
            isDefaultDashboard: isDefault,
          },
        });
      }
    }
    await loadOverview();
  };

  const handleImageClick = () => {
    document.getElementById('map-file-input')?.click();
  };

  const handleFileSelected = useCallback(
    async (file: File) => {
      if (!currentMap) return;

      setUploading(true);
      try {
        const [uploadResult, dimensions] = await Promise.all([
          uploadMapAsset(file),
          getImageDimensions(file),
        ]);

        const newWidth = dimensions?.width ?? width;
        const newHeight = dimensions?.height ?? height;

        await updateSurfaceConfig(currentMap.id, {
          assetUri: uploadResult.uri,
          width: newWidth,
          height: newHeight,
        });

        setWidth(newWidth);
        setHeight(newHeight);
        await loadOverview();
        alert('Изображение схемы обновлено.');
      } catch (error) {
        console.error('Не удалось загрузить файл схемы', error);
        alert('Ошибка при загрузке файла. Попробуйте еще раз.');
      } finally {
        setUploading(false);
      }
    },
    [currentMap, width, height, updateSurfaceConfig, loadOverview],
  );

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (currentMap) {
      await updateSurfaceConfig(currentMap.id, {
        name,
        width,
        height,
      });
      alert('Настройки схемы сохранены.');
    }
  };

  const defaultMapId = surfaces.find((s) => s.attributes?.isDefaultDashboard === true)?.id;

  return (
    <div className="maps-tab">
      <h2>Управление картами</h2>
      <p className="maps-tab__description">
        Создавайте и настраивайте карты для отображения объектов проекта.
      </p>

      <div className="maps-tab__layout">
        {/* Левая панель - список карт */}
        <div className="maps-tab__list">
          <h3>Список карт</h3>
          <div className="maps-list">
            {surfaces.map((surface) => (
              <div
                key={surface.id}
                className={`maps-list__item ${selectedMapId === surface.id ? 'maps-list__item--active' : ''}`}
                onClick={() => handleSelectMap(surface.id)}
              >
                <div className="maps-list__item-preview">
                  {surface.assetUri ? (
                    <img src={surface.assetUri} alt={surface.name} />
                  ) : (
                    <div className="maps-list__item-placeholder">Нет изображения</div>
                  )}
                </div>
                <div className="maps-list__item-info">
                  <div className="maps-list__item-header">
                    <input
                      type="radio"
                      name="defaultMap"
                      checked={defaultMapId === surface.id}
                      onChange={() => handleSetDefaultMap(surface.id)}
                      onClick={(e) => e.stopPropagation()}
                      title="Карта по умолчанию для дашборда"
                    />
                    <span className="maps-list__item-name">{surface.name}</span>
                  </div>
                  <span className="maps-list__item-size">
                    {surface.width} × {surface.height}
                  </span>
                  {surfaces.length > 1 && (
                    <button
                      type="button"
                      className="maps-list__item-delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteMap(surface.id);
                      }}
                      title="Удалить карту"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-secondary" onClick={handleCreateNewMap}>
            + Создать новую карту
          </button>
        </div>

        {/* Правая панель - редактор выбранной карты */}
        <div className="maps-tab__editor">
          {currentMap ? (
            <>
              <h3>Редактирование: {currentMap.name}</h3>
              <div className="maps-tab__preview">
                <div
                  className={`maps-tab__image ${uploading ? 'maps-tab__image--uploading' : ''}`}
                  onClick={handleImageClick}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleImageClick();
                    }
                  }}
                >
                  {currentMap.assetUri ? (
                    <img src={currentMap.assetUri} alt="Схема объекта" />
                  ) : (
                    <div className="maps-tab__placeholder">
                      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <rect x="3" y="3" width="18" height="18" rx="2" strokeWidth="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" />
                        <path d="M21 15l-5-5L5 21" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                      <p>Нажмите для загрузки схемы</p>
                    </div>
                  )}
                  {uploading && (
                    <div className="maps-tab__loading">
                      <div className="spinner" />
                      <p>Загрузка...</p>
                    </div>
                  )}
                </div>
                <input
                  id="map-file-input"
                  type="file"
                  accept={ALLOWED_FILE_ACCEPT}
                  style={{ display: 'none' }}
                  onChange={async (event: ChangeEvent<HTMLInputElement>) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      if (!ALLOWED_FILE_TYPES.includes(file.type)) {
                        alert('Поддерживаются только файлы SVG, PNG или JPG.');
                        return;
                      }
                      await handleFileSelected(file);
                    }
                    event.target.value = '';
                  }}
                />
              </div>

              <div className="maps-tab__settings">
                <form onSubmit={handleSave}>
                  <label>
                    <span>Название схемы</span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Общая схема"
                      required
                    />
                  </label>

                  <div className="maps-tab__dimensions">
                    <label>
                      <span>Ширина (px)</span>
                      <input
                        type="number"
                        value={width}
                        onChange={(e) => setWidth(Number(e.target.value))}
                        min={100}
                        max={10000}
                        required
                      />
                    </label>
                    <label>
                      <span>Высота (px)</span>
                      <input
                        type="number"
                        value={height}
                        onChange={(e) => setHeight(Number(e.target.value))}
                        min={100}
                        max={10000}
                        required
                      />
                    </label>
                  </div>

                  <div className="maps-tab__info">
                    <p>
                      <strong>Формат:</strong> SVG, PNG или JPG
                    </p>
                    <p>
                      <strong>Текущий файл:</strong>{' '}
                      {currentMap.assetUri ? currentMap.assetUri.split('/').pop() : 'Не загружен'}
                    </p>
                  </div>

                  <button type="submit" className="btn btn-primary">
                    Сохранить настройки
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <p>Выберите карту из списка или создайте новую</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

async function getImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  if (file.type === 'image/png' || file.type === 'image/jpeg' || file.type === 'image/jpg') {
    try {
      const bitmap = await createImageBitmap(file);
      const dimensions = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return dimensions;
    } catch (error) {
      console.warn('Не удалось определить размеры изображения', error);
      return null;
    }
  }

  if (file.type === 'image/svg+xml') {
    try {
      const text = await file.text();
      const widthMatch = text.match(/width="([0-9.]+)(px)?"/i);
      const heightMatch = text.match(/height="([0-9.]+)(px)?"/i);
      if (widthMatch && heightMatch) {
        return {
          width: Number.parseFloat(widthMatch[1]),
          height: Number.parseFloat(heightMatch[1]),
        };
      }
      const viewBoxMatch = text.match(/viewBox="([^"]+)"/i);
      if (viewBoxMatch) {
        const parts = viewBoxMatch[1].trim().split(/\s+/);
        if (parts.length === 4) {
          return {
            width: Number.parseFloat(parts[2]),
            height: Number.parseFloat(parts[3]),
          };
        }
      }
    } catch (error) {
      console.warn('Не удалось определить размеры SVG', error);
    }
  }

  return null;
}
