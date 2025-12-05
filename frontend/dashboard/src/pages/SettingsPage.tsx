import { FormEvent, useState } from 'react';

import { useDashboardStore } from '../store/dashboardStore';

export const SettingsPage = () => {
  const { surfaces, updateSurfaceConfig, createSurfaceConfig, loadOverview } = useDashboardStore(
    (state) => ({
      surfaces: state.surfaces,
      updateSurfaceConfig: state.updateSurfaceConfig,
      createSurfaceConfig: state.createSurfaceConfig,
      loadOverview: state.loadOverview,
    }),
  );

  const [creating, setCreating] = useState(false);
  const [newSurface, setNewSurface] = useState({
    name: '',
    level: 0,
    assetUri: '/assets/maps/vgok-general-map.png',
    assetType: 'raster',
    width: 799,
    height: 1200,
  });

  const handleUpdate = async (
    event: FormEvent<HTMLFormElement>,
    surfaceId: string,
  ) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const payload = {
      name: formData.get('name')?.toString(),
      level: Number(formData.get('level')),
      assetUri: formData.get('assetUri')?.toString(),
      assetType: formData.get('assetType')?.toString(),
      width: Number(formData.get('width')),
      height: Number(formData.get('height')),
    };
    if (!payload.assetType) delete (payload as any).assetType;
    if (Number.isNaN(payload.width)) delete (payload as any).width;
    if (Number.isNaN(payload.height)) delete (payload as any).height;
    if (Number.isNaN(payload.level)) delete (payload as any).level;
    await updateSurfaceConfig(surfaceId, payload);
    await loadOverview();
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);
    try {
      await createSurfaceConfig({
        name: newSurface.name,
        level: newSurface.level,
        assetType: newSurface.assetType,
        assetUri: newSurface.assetUri,
        width: newSurface.width,
        height: newSurface.height,
      });
      await loadOverview();
      setNewSurface({
        name: '',
        level: 0,
        assetUri: '/assets/maps/vgok-general-map.png',
        assetType: 'raster',
        width: 799,
        height: 1200,
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="settings-page">
      <section>
        <h2>Карты и схемы</h2>
        <p className="settings-description">
          Загрузите изображение в директорию <code>frontend/dashboard/public/assets/maps</code>,
          затем укажите путь в поле «Ссылка на изображение». Размеры используются для корректной
          отрисовки координат объектов.
        </p>

        <div className="settings-grid">
          {surfaces.map((surface) => (
            <form
              key={surface.id}
              className="settings-card"
              onSubmit={(event) => handleUpdate(event, surface.id)}
            >
              <header>
                <h3>{surface.name}</h3>
                <span className="settings-level">Уровень {surface.level + 1}</span>
              </header>
              <label>
                <span>Название</span>
                <input defaultValue={surface.name} name="name" required />
              </label>
              <label>
                <span>Уровень вложенности</span>
                <input
                  type="number"
                  name="level"
                  min={0}
                  max={3}
                  defaultValue={surface.level}
                />
              </label>
              <label>
                <span>Ссылка на изображение</span>
                <input defaultValue={surface.assetUri} name="assetUri" required />
              </label>
              <label>
                <span>Тип схемы</span>
                <select name="assetType" defaultValue={surface.assetType}>
                  <option value="svg">SVG</option>
                  <option value="raster">Растровое изображение</option>
                </select>
              </label>
              <div className="settings-dimensions">
                <label>
                  <span>Ширина, px</span>
                  <input type="number" name="width" defaultValue={surface.width ?? 1600} />
                </label>
                <label>
                  <span>Высота, px</span>
                  <input type="number" name="height" defaultValue={surface.height ?? 900} />
                </label>
              </div>
              <button type="submit">Сохранить</button>
            </form>
          ))}
        </div>
      </section>

      <section className="settings-create">
        <h2>Добавить новую схему</h2>
        <form className="settings-card" onSubmit={handleCreate}>
          <label>
            <span>Название</span>
            <input
              value={newSurface.name}
              onChange={(event) => setNewSurface((prev) => ({ ...prev, name: event.target.value }))}
              required
            />
          </label>
          <label>
            <span>Уровень вложенности</span>
            <input
              type="number"
              min={0}
              max={3}
              value={newSurface.level}
              onChange={(event) =>
                setNewSurface((prev) => ({ ...prev, level: Number(event.target.value) }))
              }
            />
          </label>
          <label>
            <span>Ссылка на изображение</span>
            <input
              value={newSurface.assetUri}
              onChange={(event) =>
                setNewSurface((prev) => ({ ...prev, assetUri: event.target.value }))
              }
              required
            />
          </label>
          <label>
            <span>Тип схемы</span>
            <select
              value={newSurface.assetType}
              onChange={(event) =>
                setNewSurface((prev) => ({ ...prev, assetType: event.target.value }))
              }
            >
              <option value="svg">SVG</option>
              <option value="raster">Растровое изображение</option>
            </select>
          </label>
          <div className="settings-dimensions">
            <label>
              <span>Ширина, px</span>
              <input
                type="number"
                value={newSurface.width}
                onChange={(event) =>
                  setNewSurface((prev) => ({ ...prev, width: Number(event.target.value) }))
                }
              />
            </label>
            <label>
              <span>Высота, px</span>
              <input
                type="number"
                value={newSurface.height}
                onChange={(event) =>
                  setNewSurface((prev) => ({ ...prev, height: Number(event.target.value) }))
                }
              />
            </label>
          </div>
          <button type="submit" disabled={creating}>
            {creating ? 'Добавление…' : 'Создать'}
          </button>
        </form>
      </section>
    </div>
  );
};

